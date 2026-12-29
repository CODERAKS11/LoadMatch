import pg from 'pg';
import * as turf from '@turf/turf';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const { Pool } = pg;

const connectionString = process.env.DATABASE_URL?.trim();
const isRemoteDb = !!connectionString && (connectionString.includes('supabase') || connectionString.includes('neon') || connectionString.includes('render'));

// PostgreSQL Connection Pool (Optional - degrades to embedded spatial engine if DB unreachable)
const pool = connectionString ? new Pool({
  connectionString,
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 10000,
  ssl: isRemoteDb ? { rejectUnauthorized: false } : false,
}) : null;

let isPostgresAvailable = false;

// Embedded Spatial Database Store (In-Memory Fallback Engine)
class EmbeddedSpatialDB {
  constructor() {
    this.trucks = new Map();
    this.shipments = new Map();
    this.assignments = new Map();
    this.routeCache = new Map();
    this.optimizationLogs = new Map();
    this.locks = new Set(); // Row locks for FOR UPDATE simulation
  }

  // Helper to standardise GeoJSON Point
  toPoint(pointOrGeom) {
    if (typeof pointOrGeom === 'string') {
      try {
        const parsed = JSON.parse(pointOrGeom);
        if (parsed.type === 'Point') return parsed;
        if (parsed.coordinates) return turf.point(parsed.coordinates);
      } catch (e) {
        // Fallback or ignore
      }
    }
    if (pointOrGeom?.type === 'Point') return pointOrGeom;
    if (Array.isArray(pointOrGeom)) return turf.point(pointOrGeom);
    return turf.point([76.2711, 9.9312]); // Default fallback coord
  }

  // Helper to standardise GeoJSON LineString
  toLineString(lineOrGeom) {
    if (typeof lineOrGeom === 'string') {
      try {
        const parsed = JSON.parse(lineOrGeom);
        if (parsed.type === 'LineString') return parsed;
        if (parsed.coordinates) return turf.lineString(parsed.coordinates);
      } catch (e) {}
    }
    if (lineOrGeom?.type === 'LineString') return lineOrGeom;
    if (Array.isArray(lineOrGeom)) return turf.lineString(lineOrGeom);
    return turf.lineString([[76.27, 9.93], [80.27, 13.08]]);
  }

  // Spatial corridor query simulation
  queryCorridorShipments(truckId, maxDetourKm) {
    const truck = this.trucks.get(truckId);
    if (!truck) throw new Error(`Truck with ID ${truckId} not found`);

    const routeLine = this.toLineString(truck.route_geom);
    const remWeight = truck.max_weight_kg - truck.current_weight_kg;
    const remVolume = truck.max_volume_m3 - truck.current_volume_m3;

    const results = [];

    for (const [id, s] of this.shipments.entries()) {
      if (s.status !== 'available') continue;
      if (s.weight_kg > remWeight || s.volume_m3 > remVolume) continue;

      const pickupPt = this.toPoint(s.pickup_geom);
      const deliveryPt = this.toPoint(s.delivery_geom);

      // Distance from route in km
      const pickupDetourKm = turf.pointToLineDistance(pickupPt, routeLine, { units: 'kilometers' });
      const deliveryDetourKm = turf.pointToLineDistance(deliveryPt, routeLine, { units: 'kilometers' });

      if (pickupDetourKm > maxDetourKm || deliveryDetourKm > maxDetourKm) continue;

      // Line location fraction (0.0 to 1.0 along the route)
      const totalLen = turf.length(routeLine, { units: 'kilometers' }) || 1;
      const pickupNp = turf.nearestPointOnLine(routeLine, pickupPt, { units: 'kilometers' });
      const deliveryNp = turf.nearestPointOnLine(routeLine, deliveryPt, { units: 'kilometers' });
      const pickupFraction = (pickupNp.properties.location || 0) / totalLen;
      const deliveryFraction = (deliveryNp.properties.location || 0) / totalLen;

      // Time window checks if provided
      if (s.pickup_window_start && truck.departure_time && new Date(s.pickup_window_start) > new Date(truck.departure_time)) {
        continue;
      }
      if (s.delivery_deadline && truck.arrival_deadline && new Date(s.delivery_deadline) < new Date(truck.arrival_deadline)) {
        continue;
      }

      results.push({
        id: s.id,
        pickup_location_name: s.pickup_location_name,
        delivery_location_name: s.delivery_location_name,
        weight_kg: s.weight_kg,
        volume_m3: s.volume_m3,
        assumed_profit: s.assumed_profit,
        pickup_geom: pickupPt,
        delivery_geom: deliveryPt,
        pickup_detour_km: Number(pickupDetourKm.toFixed(2)),
        delivery_detour_km: Number(deliveryDetourKm.toFixed(2)),
        pickup_fraction: Number(pickupFraction.toFixed(4)),
        delivery_fraction: Number(deliveryFraction.toFixed(4)),
        status: s.status,
      });
    }

    return results;
  }
}

export const embeddedDb = new EmbeddedSpatialDB();

// Test connection and initialize schema on startup
export async function initializeDatabase() {
  if (!pool) {
    isPostgresAvailable = false;
    console.warn('DATABASE_URL is not set. Using the embedded spatial demo engine.');
    return;
  }
  try {
    const client = await pool.connect();
    const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
    await client.query(schemaSql);
    client.release();
    isPostgresAvailable = true;
    console.log('✅ Connected & initialized live PostgreSQL + PostGIS database (Supabase)');
  } catch (err) {
    isPostgresAvailable = false;
    console.warn('⚠️  PostgreSQL connection failed. Fallback to Embedded Spatial DB Engine (Turf.js mode). Reason:', err.message);
  }
}

export { pool, isPostgresAvailable };
