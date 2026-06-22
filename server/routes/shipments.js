import express from 'express';
import { pool, isPostgresAvailable, embeddedDb } from '../db.js';
import { seedInitialData, calculateAssumedProfit } from '../seed/seedData.js';
import * as turf from '@turf/turf';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();

// Endpoint 1 — POST /api/shipments (Create cargo or reset seed)
router.post('/shipments', async (req, res) => {
  try {
    const { action, pickupName, deliveryName, pickupCoords, deliveryCoords, weightKg, volumeM3 } = req.body;

    if (action === 'seed') {
      const seedResult = await seedInitialData();
      return res.json({ message: 'Database seeded successfully', ...seedResult });
    }

    // Manual custom shipment creation
    if (!pickupCoords || !deliveryCoords || !weightKg || !volumeM3) {
      return res.status(400).json({ error: 'Missing required shipment parameters: pickupCoords, deliveryCoords, weightKg, volumeM3' });
    }

    const pickupGeom = turf.point(pickupCoords).geometry;
    const deliveryGeom = turf.point(deliveryCoords).geometry;
    const assumedProfit = calculateAssumedProfit(pickupCoords, deliveryCoords, Number(weightKg));

    const newShipment = {
      id: uuidv4(),
      pickup_location_name: pickupName || 'Custom Pickup Point',
      delivery_location_name: deliveryName || 'Custom Delivery Point',
      pickup_geom: pickupGeom,
      delivery_geom: deliveryGeom,
      weight_kg: Number(weightKg),
      volume_m3: Number(volumeM3),
      assumed_profit: assumedProfit,
      status: 'available',
      created_at: new Date().toISOString()
    };

    if (isPostgresAvailable) {
      await pool.query(
        `INSERT INTO shipments (id, pickup_location_name, delivery_location_name, pickup_geom, delivery_geom, weight_kg, volume_m3, assumed_profit, status)
         VALUES ($1, $2, $3, ST_GeomFromGeoJSON($4), ST_GeomFromGeoJSON($5), $6, $7, $8, $9)`,
        [
          newShipment.id, newShipment.pickup_location_name, newShipment.delivery_location_name,
          JSON.stringify(pickupGeom), JSON.stringify(deliveryGeom),
          newShipment.weight_kg, newShipment.volume_m3, newShipment.assumed_profit, 'available'
        ]
      );
    }

    embeddedDb.shipments.set(newShipment.id, newShipment);

    return res.status(201).json({ message: 'Shipment created successfully', shipment: newShipment });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to create shipment', details: err.message });
  }
});

// GET /api/shipments — List all shipments
router.get('/shipments', async (req, res) => {
  try {
    if (isPostgresAvailable) {
      const result = await pool.query(`SELECT id, pickup_location_name, delivery_location_name, weight_kg, volume_m3, assumed_profit, status, ST_AsGeoJSON(pickup_geom) as pickup_geom, ST_AsGeoJSON(delivery_geom) as delivery_geom FROM shipments ORDER BY created_at DESC`);
      return res.json(result.rows);
    }

    const shipmentsList = Array.from(embeddedDb.shipments.values());
    return res.json(shipmentsList);
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch shipments', details: err.message });
  }
});

export default router;
