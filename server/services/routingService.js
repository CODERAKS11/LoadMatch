import { createClient } from 'redis';
import { pool, isPostgresAvailable, embeddedDb } from '../db.js';
import { getCoordinates, buildStraightLineFallback, nearestNeighborFallbackSequence } from './spatialService.js';
import * as turf from '@turf/turf';

// Redis Client Setup (Optional - degrades to memory cache if Redis unavailable)
const redis = createClient({
  url: process.env.REDIS_URL || 'redis://localhost:6379',
});

let isRedisConnected = false;
const memoryCache = new Map();

redis.on('error', () => {
  isRedisConnected = false;
});

redis.connect()
  .then(() => {
    isRedisConnected = true;
    console.log('✅ Connected to Redis cache service');
  })
  .catch(() => {
    isRedisConnected = false;
    console.warn('⚠️  Redis unavailable. Using in-memory route cache.');
  });

/**
 * Fetch helper with strict timeout control
 */
async function fetchWithTimeout(url, options = {}, timeoutMs = 5000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    clearTimeout(timeout);
    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }
    return await response.json();
  } catch (err) {
    clearTimeout(timeout);
    throw err;
  }
}

/**
 * Corridor Route Fetcher with Redis + DB Caching + ORS + Graceful Fallback
 */
export async function getCorridor(originName, destinationName, originPt, destPt) {
  const cacheKey = `corridor:${originName}:${destinationName}`;

  if (isRedisConnected) {
    try {
      const cached = await redis.get(cacheKey);
      if (cached) {
        return { source: 'redis-cache', geometry: JSON.parse(cached) };
      }
    } catch (e) {}
  } else if (memoryCache.has(cacheKey)) {
    return { source: 'memory-cache', geometry: memoryCache.get(cacheKey) };
  }

  if (isPostgresAvailable) {
    try {
      const dbCached = await pool.query(
        `SELECT ST_AsGeoJSON(route_geom) as route_geom FROM route_cache WHERE origin_name=$1 AND destination_name=$2`,
        [originName, destinationName]
      );
      if (dbCached.rows.length) {
        const lineString = JSON.parse(dbCached.rows[0].route_geom);
        if (isRedisConnected) await redis.set(cacheKey, JSON.stringify(lineString), { EX: 86400 });
        memoryCache.set(cacheKey, lineString);
        return { source: 'db-cache', geometry: lineString };
      }
    } catch (err) {}
  } else if (embeddedDb.routeCache.has(cacheKey)) {
    const lineString = embeddedDb.routeCache.get(cacheKey);
    memoryCache.set(cacheKey, lineString);
    return { source: 'embedded-db-cache', geometry: lineString };
  }

  const orsApiKey = process.env.ORS_API_KEY;
  const orsUrl = process.env.ORS_DIRECTIONS_URL || 'https://api.openrouteservice.org/v2/directions/driving-car/geojson';

  if (orsApiKey) {
    try {
      const originCoords = getCoordinates(originPt) || [76.2711, 9.9312];
      const destCoords = getCoordinates(destPt) || [80.2707, 13.0827];

      const orsResponse = await fetchWithTimeout(
        orsUrl,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': orsApiKey,
          },
          body: JSON.stringify({
            coordinates: [originCoords, destCoords],
          }),
        },
        5000
      );

      const lineString = orsResponse?.features?.[0]?.geometry || orsResponse?.geometry;
      if (lineString) {
        if (isPostgresAvailable) {
          await pool.query(
            `INSERT INTO route_cache (origin_name, destination_name, route_geom)
             VALUES ($1, $2, ST_GeomFromGeoJSON($3))
             ON CONFLICT (origin_name, destination_name) DO NOTHING`,
            [originName, destinationName, JSON.stringify(lineString)]
          );
        } else {
          embeddedDb.routeCache.set(cacheKey, lineString);
        }

        if (isRedisConnected) await redis.set(cacheKey, JSON.stringify(lineString), { EX: 86400 });
        memoryCache.set(cacheKey, lineString);

        return { source: 'ors-live-api', geometry: lineString };
      }
    } catch (err) {
      console.warn('⚠️  ORS API unavailable or timed out. Falling back to interpolated corridor geometry.', err.message);
    }
  }

  const fallbackLine = buildStraightLineFallback(originPt, destPt);
  memoryCache.set(cacheKey, fallbackLine);
  if (!isPostgresAvailable) embeddedDb.routeCache.set(cacheKey, fallbackLine);

  return { source: 'straight-line-fallback', geometry: fallbackLine };
}

/**
 * Fetches exact multi-stop road polyline geometry from ORS Directions API
 * given an ordered list of waypoints [[lng, lat], [lng, lat], ...]
 */
export async function getMultiStopDirections(orderedWaypoints) {
  const orsApiKey = process.env.ORS_API_KEY;
  const orsUrl = process.env.ORS_DIRECTIONS_URL || 'https://api.openrouteservice.org/v2/directions/driving-car/geojson';

  if (orsApiKey && orderedWaypoints && orderedWaypoints.length >= 2) {
    try {
      const response = await fetchWithTimeout(
        orsUrl,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': orsApiKey,
          },
          body: JSON.stringify({
            coordinates: orderedWaypoints,
          }),
        },
        6000
      );

      const lineGeometry = response?.features?.[0]?.geometry || response?.geometry;
      if (lineGeometry) {
        return { source: 'ors-multi-stop-directions', geometry: lineGeometry };
      }
    } catch (err) {
      console.warn('⚠️  Multi-stop ORS Directions call failed. Using interpolated polyline fallback.', err.message);
    }
  }

  // Fallback: Segment-by-segment straight-line interpolation
  const line = turf.lineString(orderedWaypoints);
  return { source: 'multi-stop-fallback', geometry: line.geometry };
}

/**
 * Call OpenRouteService VROOM Optimization API (Path A) with paired pickup/delivery shipments,
 * followed by ORS Directions API multi-stop routing to generate exact road polyline.
 */
export async function callVroomWithFallback(truck, shipments) {
  const orsApiKey = process.env.ORS_API_KEY;
  const orsOptUrl = process.env.ORS_OPTIMIZATION_URL || 'https://api.openrouteservice.org/optimization';

  const truckOriginCoords = getCoordinates(truck?.origin_point) || [76.2711, 9.9312];
  const truckDestCoords = getCoordinates(truck?.destination_point) || [80.2707, 13.0827];

  if (orsApiKey && shipments && shipments.length > 0) {
    try {
      const payload = {
        vehicles: [
          {
            id: 1,
            profile: 'driving-hgv', // Heavy goods vehicle profile
            start: [truckOriginCoords[0], truckOriginCoords[1]], // [lng, lat]
            end: [truckDestCoords[0], truckDestCoords[1]],       // [lng, lat]
            capacity: [Math.round(Number(truck?.max_weight_kg || 18000)), Math.round(Number(truck?.max_volume_m3 || 65))],
          },
        ],
        shipments: shipments.map((s, i) => {
          const pickupCoords = getCoordinates(s.pickup_geom) || truckOriginCoords;
          const deliveryCoords = getCoordinates(s.delivery_geom) || truckDestCoords;
          return {
            amount: [Math.round(Number(s.weight_kg)), Math.round(Number(s.volume_m3))],
            pickup: {
              id: (i + 1) * 2 - 1,
              location: [pickupCoords[0], pickupCoords[1]], // [lng, lat]
              service: 300,
            },
            delivery: {
              id: (i + 1) * 2,
              location: [deliveryCoords[0], deliveryCoords[1]], // [lng, lat]
              service: 300,
            },
          };
        }),
      };

      const vroomResult = await fetchWithTimeout(
        orsOptUrl,
        {
          method: 'POST',
          headers: {
            'Authorization': orsApiKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        },
        6000
      );

      if (vroomResult && vroomResult.routes && vroomResult.routes.length > 0) {
        const routeSteps = vroomResult.routes[0].steps || [];

        // Extract ordered waypoints from optimization steps
        const orderedWaypoints = routeSteps.map((step) => step.location);

        // Call ORS Directions API to get full driving road polyline for the optimized stop order!
        const multiStopRoute = await getMultiStopDirections(orderedWaypoints);

        return {
          source: 'ors-vroom-optimization-api',
          code: vroomResult.code || 0,
          summary: vroomResult.summary,
          requestPayload: payload,
          responsePayload: vroomResult,
          steps: routeSteps,
          orderedWaypoints,
          optimizedRouteGeometry: multiStopRoute.geometry,
        };
      }
    } catch (err) {
      console.warn('⚠️  ORS VROOM Optimization API call failed or timed out. Falling back to Nearest-Neighbor heuristic.', err.message);
    }
  }

  // FALLBACK: Nearest-Neighbor sequencing heuristic
  const fallbackSeq = nearestNeighborFallbackSequence(truckOriginCoords, shipments);

  // Extract ordered waypoints for fallback sequence
  const orderedWaypoints = [truckOriginCoords];
  shipments.forEach((s) => {
    const p = getCoordinates(s.pickup_geom);
    const d = getCoordinates(s.delivery_geom);
    if (p) orderedWaypoints.push(p);
    if (d) orderedWaypoints.push(d);
  });
  orderedWaypoints.push(truckDestCoords);

  const fallbackPolyline = await getMultiStopDirections(orderedWaypoints);

  return {
    ...fallbackSeq,
    requestPayload: { truck, shipments },
    responsePayload: fallbackSeq,
    orderedWaypoints,
    optimizedRouteGeometry: fallbackPolyline.geometry,
  };
}
