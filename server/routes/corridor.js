import express from 'express';
import { pool, isPostgresAvailable, embeddedDb } from '../db.js';
import { getCorridor, callVroomWithFallback } from '../services/routingService.js';
import { scoreShipments } from '../services/scoringService.js';
import { validateNoLargeGaps } from '../services/spatialService.js';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();

/**
 * Endpoint 2 — POST /api/corridor/search
 * Spatial filtering along truck corridor + business multi-criteria scoring
 */
router.post('/corridor/search', async (req, res) => {
  const startTime = Date.now();
  try {
    const { truckId, maxDetourKm = 10 } = req.body;

    let truck;
    if (isPostgresAvailable) {
      const truckRes = await pool.query(
        `SELECT id, plate_number, max_weight_kg, max_volume_m3, current_weight_kg, current_volume_m3,
                origin_name, destination_name, max_detour_km, departure_time, arrival_deadline,
                ST_AsGeoJSON(origin_point) as origin_point, ST_AsGeoJSON(destination_point) as destination_point,
                ST_AsGeoJSON(route_geom) as route_geom FROM trucks WHERE id = $1`,
        [truckId]
      );
      if (truckRes.rows.length === 0) return res.status(404).json({ error: `Truck ${truckId} not found` });
      truck = truckRes.rows[0];
    } else {
      truck = embeddedDb.trucks.get(truckId);
      if (!truck) return res.status(404).json({ error: `Truck ${truckId} not found` });
    }

    const effectiveMaxDetourKm = Number(maxDetourKm) || Number(truck.max_detour_km) || 10;
    const originPt = typeof truck.origin_point === 'string' ? JSON.parse(truck.origin_point) : truck.origin_point;
    const destPt = typeof truck.destination_point === 'string' ? JSON.parse(truck.destination_point) : truck.destination_point;

    // Step A — Corridor generation (Redis + DB Cache + ORS + Fallback)
    const corridorResult = await getCorridor(truck.origin_name, truck.destination_name, originPt, destPt);

    let candidates = [];

    // Step B — Spatial & constraint filtering (PostGIS or Embedded Spatial Engine)
    if (isPostgresAvailable) {
      const spatialQuery = `
        SELECT
            s.id, s.pickup_location_name, s.delivery_location_name,
            s.weight_kg, s.volume_m3, s.assumed_profit,
            ST_AsGeoJSON(s.pickup_geom) as pickup_geom,
            ST_AsGeoJSON(s.delivery_geom) as delivery_geom,
            ST_Distance(ST_Transform(t.route_geom, 3857), ST_Transform(s.pickup_geom, 3857)) / 1000.0 AS pickup_detour_km,
            ST_Distance(ST_Transform(t.route_geom, 3857), ST_Transform(s.delivery_geom, 3857)) / 1000.0 AS delivery_detour_km,
            ST_LineLocatePoint(t.route_geom, s.pickup_geom) AS pickup_fraction,
            ST_LineLocatePoint(t.route_geom, s.delivery_geom) AS delivery_fraction
        FROM shipments s, trucks t
        WHERE t.id = $1
          AND s.status = 'available'
          AND s.weight_kg <= (t.max_weight_kg - t.current_weight_kg)
          AND s.volume_m3 <= (t.max_volume_m3 - t.current_volume_m3)
          AND ST_DWithin(ST_Transform(t.route_geom, 3857), ST_Transform(s.pickup_geom, 3857), $2 * 1000)
          AND ST_DWithin(ST_Transform(t.route_geom, 3857), ST_Transform(s.delivery_geom, 3857), $2 * 1000)
      `;
      const spatialRes = await pool.query(spatialQuery, [truckId, effectiveMaxDetourKm]);
      candidates = spatialRes.rows;
    } else {
      candidates = embeddedDb.queryCorridorShipments(truckId, effectiveMaxDetourKm);
    }

    // Filter out shipments requiring driving backward (delivery_fraction <= pickup_fraction)
    const validCandidates = candidates.filter(s => Number(s.delivery_fraction) > Number(s.pickup_fraction));

    // Step C — Business scoring & ranking
    const remainingWeight = truck.max_weight_kg - truck.current_weight_kg;
    const remainingVolume = truck.max_volume_m3 - truck.current_volume_m3;

    const rankedShipments = scoreShipments(validCandidates, effectiveMaxDetourKm, remainingWeight, remainingVolume);

    const queryLatencyMs = Date.now() - startTime;

    return res.json({
      truckId: truck.id,
      routeSource: corridorResult.source,
      routeGeometry: corridorResult.geometry,
      queryLatencyMs,
      totalCandidatesEvaluated: candidates.length,
      backtrackingDroppedCount: candidates.length - validCandidates.length,
      topCandidates: rankedShipments,
    });
  } catch (err) {
    return res.status(500).json({ error: 'Corridor search failed', details: err.message });
  }
});

/**
 * Endpoint 3 — POST /api/corridor/dispatch (Concurrency-Safe Dispatch)
 * Atomically locks shipments using FOR UPDATE, validates gap, updates status, & invokes VROOM
 */
router.post('/corridor/dispatch', async (req, res) => {
  const { truckId, shipmentIds, idempotencyKey } = req.body;

  if (!truckId || !shipmentIds || !Array.isArray(shipmentIds) || shipmentIds.length === 0 || !idempotencyKey) {
    return res.status(400).json({ error: 'Missing required dispatch parameters: truckId, shipmentIds (array), idempotencyKey' });
  }

  // 1. Live PostgreSQL DB Transaction
  if (isPostgresAvailable) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // Lock and validate every selected shipment is still available
      const lockedShipments = [];
      for (const shipmentId of shipmentIds) {
        const result = await client.query(
          `SELECT id, pickup_location_name, delivery_location_name, weight_kg, volume_m3, assumed_profit, ST_AsGeoJSON(pickup_geom) as pickup_geom, ST_AsGeoJSON(delivery_geom) as delivery_geom FROM shipments WHERE id = $1 AND status = 'available' FOR UPDATE`,
          [shipmentId]
        );
        if (result.rows.length === 0) {
          await client.query('ROLLBACK');
          return res.status(409).json({
            error: `Shipment ${shipmentId} was already assigned by another dispatcher`,
            conflictedShipmentId: shipmentId,
          });
        }
        lockedShipments.push(result.rows[0]);
      }

      // Gap validation — reject dispatch if consecutive stops leave a large unexplained empty gap
      const gapCheck = validateNoLargeGaps(lockedShipments, 250);
      if (!gapCheck.valid) {
        await client.query('ROLLBACK');
        return res.status(422).json({ error: 'Gap validation failed', details: gapCheck.reason });
      }

      // Mark shipments assigned + insert assignment rows (idempotent)
      for (const shipment of lockedShipments) {
        await client.query(`UPDATE shipments SET status = 'assigned' WHERE id = $1`, [shipment.id]);
        await client.query(
          `INSERT INTO assignments (shipment_id, truck_id, idempotency_key)
           VALUES ($1, $2, $3)
           ON CONFLICT (idempotency_key) DO NOTHING
           ON CONFLICT (shipment_id) DO NOTHING`,
          [shipment.id, truckId, `${idempotencyKey}-${shipment.id}`]
        );
      }

      // Update truck capacity
      const totalWeight = lockedShipments.reduce((acc, cur) => acc + Number(cur.weight_kg), 0);
      const totalVolume = lockedShipments.reduce((acc, cur) => acc + Number(cur.volume_m3), 0);
      await client.query(
        `UPDATE trucks SET current_weight_kg = current_weight_kg + $1, current_volume_m3 = current_volume_m3 + $2, status = 'dispatched' WHERE id = $3`,
        [totalWeight, totalVolume, truckId]
      );

      await client.query('COMMIT');

      // Post-commit external VROOM routing call
      const truckRes = await client.query(`SELECT *, ST_AsGeoJSON(origin_point) as origin_point, ST_AsGeoJSON(destination_point) as destination_point FROM trucks WHERE id = $1`, [truckId]);
      const truckObj = truckRes.rows[0];
      const vroomResult = await callVroomWithFallback(truckObj, lockedShipments);

      // Persist optimization audit trail log
      try {
        await pool.query(
          `INSERT INTO optimization_logs (truck_id, idempotency_key, request_payload, response_payload, ordered_sequence)
           VALUES ($1, $2, $3, $4, $5)`,
          [
            truckId,
            idempotencyKey,
            JSON.stringify(vroomResult.requestPayload || {}),
            JSON.stringify(vroomResult.responsePayload || {}),
            JSON.stringify(vroomResult.orderedWaypoints || []),
          ]
        );
      } catch (logErr) {}

      return res.json({
        status: 'success',
        message: 'Dispatch confirmed concurrency-safely',
        assignedCount: lockedShipments.length,
        assignedShipments: lockedShipments,
        routeOptimization: vroomResult,
        optimizedRouteGeometry: vroomResult.optimizedRouteGeometry,
      });
    } catch (err) {
      await client.query('ROLLBACK');
      return res.status(500).json({ error: 'Dispatch transaction failed', details: err.message });
    } finally {
      client.release();
    }
  }

  // 2. Embedded Spatial DB Concurrency Execution (In-Memory Mutex Simulation)
  try {
    const lockedShipments = [];

    // Atomic row locking check
    for (const shipmentId of shipmentIds) {
      if (embeddedDb.locks.has(shipmentId)) {
        return res.status(409).json({
          error: `Shipment ${shipmentId} is locked in another active transaction`,
          conflictedShipmentId: shipmentId,
        });
      }
      embeddedDb.locks.add(shipmentId);

      const shipment = embeddedDb.shipments.get(shipmentId);
      if (!shipment || shipment.status !== 'available') {
        // Release locks
        shipmentIds.forEach(id => embeddedDb.locks.delete(id));
        return res.status(409).json({
          error: `Shipment ${shipmentId} was already assigned by another dispatcher`,
          conflictedShipmentId: shipmentId,
        });
      }
      lockedShipments.push(shipment);
    }

    // Gap validation
    const gapCheck = validateNoLargeGaps(lockedShipments, 250);
    if (!gapCheck.valid) {
      shipmentIds.forEach(id => embeddedDb.locks.delete(id));
      return res.status(422).json({ error: 'Gap validation failed', details: gapCheck.reason });
    }

    // Check Idempotency key uniqueness
    const existingAssignmentKey = Array.from(embeddedDb.assignments.values()).find(
      a => a.idempotency_key === idempotencyKey
    );

    if (existingAssignmentKey) {
      shipmentIds.forEach(id => embeddedDb.locks.delete(id));
      return res.json({
        status: 'success',
        message: 'Idempotent dispatch request already processed',
        assignedCount: lockedShipments.length,
        assignedShipments: lockedShipments,
      });
    }

    // Execute atomic update
    for (const s of lockedShipments) {
      s.status = 'assigned';
      embeddedDb.assignments.set(s.id, {
        id: uuidv4(),
        shipment_id: s.id,
        truck_id: truckId,
        idempotency_key: `${idempotencyKey}-${s.id}`,
        assigned_at: new Date().toISOString(),
      });
    }

    // Update truck state
    const truck = embeddedDb.trucks.get(truckId);
    if (truck) {
      truck.current_weight_kg += lockedShipments.reduce((acc, cur) => acc + Number(cur.weight_kg), 0);
      truck.current_volume_m3 += lockedShipments.reduce((acc, cur) => acc + Number(cur.volume_m3), 0);
      truck.status = 'dispatched';
    }

    // Release locks
    shipmentIds.forEach(id => embeddedDb.locks.delete(id));

    // Post-commit VROOM routing optimization
    const vroomResult = await callVroomWithFallback(truck, lockedShipments);

    // Persist optimization audit trail log
    embeddedDb.optimizationLogs.set(idempotencyKey, {
      id: uuidv4(),
      truck_id: truckId,
      idempotency_key: idempotencyKey,
      request_payload: vroomResult.requestPayload,
      response_payload: vroomResult.responsePayload,
      ordered_sequence: vroomResult.orderedWaypoints,
      created_at: new Date().toISOString(),
    });

    return res.json({
      status: 'success',
      message: 'Dispatch confirmed concurrency-safely (Embedded DB Mode)',
      assignedCount: lockedShipments.length,
      assignedShipments: lockedShipments,
      routeOptimization: vroomResult,
      optimizedRouteGeometry: vroomResult.optimizedRouteGeometry,
    });
  } catch (err) {
    shipmentIds.forEach(id => embeddedDb.locks.delete(id));
    return res.status(500).json({ error: 'Dispatch operation failed', details: err.message });
  }
});

export default router;
