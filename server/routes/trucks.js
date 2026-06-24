import express from 'express';
import { pool, isPostgresAvailable, embeddedDb } from '../db.js';
import * as turf from '@turf/turf';
import { v4 as uuidv4 } from 'uuid';
import { CORRIDOR_LOCATIONS } from '../seed/seedData.js';

const router = express.Router();

// GET /api/trucks — Get active trucks
router.get('/trucks', async (req, res) => {
  try {
    if (isPostgresAvailable) {
      const result = await pool.query(
        `SELECT id, plate_number, max_weight_kg, max_volume_m3, current_weight_kg, current_volume_m3,
                origin_name, destination_name, max_detour_km, departure_time, arrival_deadline, status,
                ST_AsGeoJSON(origin_point) as origin_point, ST_AsGeoJSON(destination_point) as destination_point,
                ST_AsGeoJSON(route_geom) as route_geom FROM trucks`
      );
      return res.json(result.rows);
    }

    const trucksList = Array.from(embeddedDb.trucks.values());
    return res.json(trucksList);
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch trucks', details: err.message });
  }
});

// POST /api/trucks — Register a new truck
router.post('/trucks', async (req, res) => {
  try {
    const { plateNumber, maxWeightKg, maxVolumeM3, originName, destinationName, maxDetourKm } = req.body;

    const originCoords = CORRIDOR_LOCATIONS[0].coords;
    const destCoords = CORRIDOR_LOCATIONS[CORRIDOR_LOCATIONS.length - 1].coords;

    const newTruck = {
      id: uuidv4(),
      plate_number: plateNumber || 'KL-07-FT-1001',
      max_weight_kg: Number(maxWeightKg) || 16000,
      max_volume_m3: Number(maxVolumeM3) || 60,
      current_weight_kg: 0,
      current_volume_m3: 0,
      origin_name: originName || 'Kochi Port',
      destination_name: destinationName || 'Chennai Port',
      origin_point: turf.point(originCoords).geometry,
      destination_point: turf.point(destCoords).geometry,
      route_geom: turf.lineString(CORRIDOR_LOCATIONS.map(l => l.coords)).geometry,
      max_detour_km: Number(maxDetourKm) || 20,
      status: 'planning',
    };

    if (isPostgresAvailable) {
      await pool.query(
        `INSERT INTO trucks (id, plate_number, max_weight_kg, max_volume_m3, origin_name, destination_name, origin_point, destination_point, route_geom, max_detour_km, status)
         VALUES ($1, $2, $3, $4, $5, $6, ST_GeomFromGeoJSON($7), ST_GeomFromGeoJSON($8), ST_GeomFromGeoJSON($9), $10, $11)`,
        [
          newTruck.id, newTruck.plate_number, newTruck.max_weight_kg, newTruck.max_volume_m3,
          newTruck.origin_name, newTruck.destination_name,
          JSON.stringify(newTruck.origin_point), JSON.stringify(newTruck.destination_point),
          JSON.stringify(newTruck.route_geom), newTruck.max_detour_km, newTruck.status
        ]
      );
    }

    embeddedDb.trucks.set(newTruck.id, newTruck);
    return res.status(201).json({ message: 'Truck created successfully', truck: newTruck });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to create truck', details: err.message });
  }
});

export default router;
