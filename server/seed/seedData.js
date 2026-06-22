import { pool, isPostgresAvailable, embeddedDb } from '../db.js';
import * as turf from '@turf/turf';
import { v4 as uuidv4 } from 'uuid';

export const CORRIDOR_LOCATIONS = [
  { name: 'Kochi Port (Origin)', coords: [76.2711, 9.9312] },
  { name: 'Thrissur Logistics Hub', coords: [76.2144, 10.5276] },
  { name: 'Palakkad Bypass Yard', coords: [76.6548, 10.7867] },
  { name: 'Coimbatore Industrial Estate', coords: [76.9558, 11.0168] },
  { name: 'Tiruppur Textile Park', coords: [77.3411, 11.1085] },
  { name: 'Erode Cargo Terminal', coords: [77.7172, 11.3410] },
  { name: 'Salem Junction Freight Yard', coords: [78.1460, 11.6643] },
  { name: 'Dharmapuri Transport Zone', coords: [78.1582, 12.1211] },
  { name: 'Hosur Tech Hub', coords: [77.8253, 12.7409] },
  { name: 'Electronic City Bengaluru', coords: [77.6701, 12.8452] },
  { name: 'Krishnagiri Storage Facility', coords: [78.2138, 12.5266] },
  { name: 'Vellore Distribution Center', coords: [79.1325, 12.9165] },
  { name: 'Ranipet Industrial Area', coords: [79.3331, 12.9298] },
  { name: 'Sriperumbudur Auto Belt', coords: [79.9483, 12.9691] },
  { name: 'Chennai Port (Destination)', coords: [80.2707, 13.0827] },
];

/**
 * Calculates synthetic profit according to explicit formula:
 * assumed_profit = (base_rate_per_km * distance) + (weight_kg * rate_per_kg)
 */
export function calculateAssumedProfit(originCoords, destCoords, weightKg) {
  const p1 = turf.point(originCoords);
  const p2 = turf.point(destCoords);
  const distanceKm = turf.distance(p1, p2, { units: 'kilometers' });

  const BASE_RATE_PER_KM = 35; // ₹35 per km
  const RATE_PER_KG = 3.5;    // ₹3.5 per kg

  const total = (BASE_RATE_PER_KM * distanceKm) + (weightKg * RATE_PER_KG);
  return Math.round(total);
}

/**
 * Seeds initial trucks and 30+ realistic candidate shipments along the Kochi-Chennai corridor.
 */
export async function seedInitialData() {
  console.log('🌱 Seeding FreightSync cargo and truck database...');

  // Default Primary Truck: Kochi to Chennai
  const defaultTruck = {
    id: '11111111-1111-1111-1111-111111111111',
    plate_number: 'KL-07-CC-9988',
    max_weight_kg: 18000,
    max_volume_m3: 65,
    current_weight_kg: 2500,
    current_volume_m3: 10,
    origin_name: 'Kochi Port, Kerala',
    destination_name: 'Chennai Port, Tamil Nadu',
    origin_point: turf.point([76.2711, 9.9312]).geometry,
    destination_point: turf.point([80.2707, 13.0827]).geometry,
    route_geom: turf.lineString(CORRIDOR_LOCATIONS.map(l => l.coords)).geometry,
    max_detour_km: 25,
    departure_time: new Date().toISOString(),
    arrival_deadline: new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
    status: 'planning',
  };

  // Seed Shipments
  const shipmentsList = [];

  for (let i = 0; i < CORRIDOR_LOCATIONS.length - 1; i++) {
    for (let j = i + 1; j < CORRIDOR_LOCATIONS.length; j++) {
      // Pick subset to create ~30 candidate shipments
      if ((i + j) % 2 === 0 || j - i <= 3) {
        const pickupLoc = CORRIDOR_LOCATIONS[i];
        const deliveryLoc = CORRIDOR_LOCATIONS[j];

        // Add slight random spatial offset off main highway to simulate detours (0.5 to 15 km)
        const offsetDist = Math.random() * 0.12; 
        const pickupCoords = [
          pickupLoc.coords[0] + (Math.random() - 0.5) * offsetDist,
          pickupLoc.coords[1] + (Math.random() - 0.5) * offsetDist,
        ];
        const deliveryCoords = [
          deliveryLoc.coords[0] + (Math.random() - 0.5) * offsetDist,
          deliveryLoc.coords[1] + (Math.random() - 0.5) * offsetDist,
        ];

        const weightKg = Math.round(1500 + Math.random() * 4500);
        const volumeM3 = Number((4 + Math.random() * 12).toFixed(1));
        const assumedProfit = calculateAssumedProfit(pickupCoords, deliveryCoords, weightKg);

        const shipment = {
          id: uuidv4(),
          pickup_location_name: pickupLoc.name,
          delivery_location_name: deliveryLoc.name,
          pickup_geom: turf.point(pickupCoords).geometry,
          delivery_geom: turf.point(deliveryCoords).geometry,
          weight_kg: weightKg,
          volume_m3: volumeM3,
          assumed_profit: assumedProfit,
          pickup_window_start: new Date(Date.now() - 3600 * 1000).toISOString(),
          pickup_window_end: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
          delivery_deadline: new Date(Date.now() + 60 * 3600 * 1000).toISOString(),
          status: 'available',
          created_at: new Date().toISOString(),
        };

        shipmentsList.push(shipment);
      }
    }
  }

  // Populate Database
  if (isPostgresAvailable) {
    try {
      await pool.query('TRUNCATE TABLE assignments, shipments, trucks CASCADE');
      
      // Insert Truck
      await pool.query(
        `INSERT INTO trucks (id, plate_number, max_weight_kg, max_volume_m3, current_weight_kg, current_volume_m3, origin_name, destination_name, origin_point, destination_point, route_geom, max_detour_km, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, ST_GeomFromGeoJSON($9), ST_GeomFromGeoJSON($10), ST_GeomFromGeoJSON($11), $12, $13)`,
        [
          defaultTruck.id, defaultTruck.plate_number, defaultTruck.max_weight_kg, defaultTruck.max_volume_m3,
          defaultTruck.current_weight_kg, defaultTruck.current_volume_m3, defaultTruck.origin_name, defaultTruck.destination_name,
          JSON.stringify(defaultTruck.origin_point), JSON.stringify(defaultTruck.destination_point),
          JSON.stringify(defaultTruck.route_geom), defaultTruck.max_detour_km, defaultTruck.status
        ]
      );

      // Insert Shipments
      for (const s of shipmentsList) {
        await pool.query(
          `INSERT INTO shipments (id, pickup_location_name, delivery_location_name, pickup_geom, delivery_geom, weight_kg, volume_m3, assumed_profit, status)
           VALUES ($1, $2, $3, ST_GeomFromGeoJSON($4), ST_GeomFromGeoJSON($5), $6, $7, $8, $9)`,
          [
            s.id, s.pickup_location_name, s.delivery_location_name,
            JSON.stringify(s.pickup_geom), JSON.stringify(s.delivery_geom),
            s.weight_kg, s.volume_m3, s.assumed_profit, s.status
          ]
        );
      }
      console.log(`✅ Seeded 1 Truck and ${shipmentsList.length} Shipments into PostgreSQL`);
    } catch (err) {
      console.error('❌ Database seeding error:', err.message);
    }
  }

  // Always seed Embedded Store for fallback & zero-dependency execution
  embeddedDb.trucks.clear();
  embeddedDb.shipments.clear();
  embeddedDb.assignments.clear();

  embeddedDb.trucks.set(defaultTruck.id, defaultTruck);
  for (const s of shipmentsList) {
    embeddedDb.shipments.set(s.id, s);
  }

  console.log(`✅ Seeded 1 Truck and ${shipmentsList.length} Shipments into Embedded Spatial Store`);
  return { truckCount: 1, shipmentCount: shipmentsList.length };
}
