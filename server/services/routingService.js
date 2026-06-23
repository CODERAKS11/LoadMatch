import { createClient } from 'redis';
import { pool, isPostgresAvailable, embeddedDb } from '../db.js';
import { buildStraightLineFallback, nearestNeighborFallbackSequence } from './spatialService.js';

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

  // 1. Redis Cache Check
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

  // 2. Persistent Database Cache Check (PostgreSQL or Embedded DB)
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

  // 3. Live OpenRouteService (ORS) API Call
  const orsApiKey = process.env.ORS_API_KEY;
  const orsUrl = process.env.ORS_DIRECTIONS_URL || 'https://api.openrouteservice.org/v2/directions/driving-car/geojson';

  if (orsApiKey) {
    try {
      const originCoords = originPt?.coordinates || [76.2711, 9.9312];
      const destCoords = destPt?.coordinates || [80.2707, 13.0827];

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
        // Save to DB Cache & Redis Cache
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

  // 4. FALLBACK: Straight-Line Corridor Interpolation (Resilience Guarantee)
  const fallbackLine = buildStraightLineFallback(originPt, destPt);
  memoryCache.set(cacheKey, fallbackLine);
  if (!isPostgresAvailable) embeddedDb.routeCache.set(cacheKey, fallbackLine);

  return { source: 'straight-line-fallback', geometry: fallbackLine };
}

/**
 * Call VROOM Optimization Engine with Graceful Nearest-Neighbor Fallback
 */
export async function callVroomWithFallback(truckId, shipments) {
  const vroomUrl = process.env.VROOM_URL || 'http://localhost:3000';

  try {
    const payload = {
      jobs: shipments.map((s, index) => ({
        id: index + 1,
        location: s.pickup_geom?.coordinates || [76.2711, 9.9312],
        pickup: [s.weight_kg],
        delivery: [s.weight_kg],
      })),
      vehicles: [
        {
          id: 1,
          start: [76.2711, 9.9312], // Truck Origin
          end: [80.2707, 13.0827],   // Truck Destination
        },
      ],
    };

    const vroomResult = await fetchWithTimeout(
      vroomUrl,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      6000
    );

    return { source: 'vroom-live-api', ...vroomResult };
  } catch (err) {
    console.warn('⚠️  VROOM API unavailable. Falling back to Nearest-Neighbor sequencing heuristic.', err.message);
    return nearestNeighborFallbackSequence([76.2711, 9.9312], shipments);
  }
}
