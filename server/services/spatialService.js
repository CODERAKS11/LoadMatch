import * as turf from '@turf/turf';

/**
 * Validates that consecutive stops do not leave a large unexplained empty gap along the route corridor.
 * @param {Array} shipments - Array of shipments to be dispatched
 * @param {number} maxGapKm - Maximum allowable distance between consecutive pickup/delivery stops in km
 */
export function validateNoLargeGaps(shipments, maxGapKm = 250) {
  if (!shipments || shipments.length <= 1) {
    return { valid: true };
  }

  // Sort shipments by pickup location coordinate or position
  const sorted = [...shipments].sort((a, b) => {
    const latA = a.pickup_geom?.geometry?.coordinates?.[1] || a.pickup_geom?.coordinates?.[1] || 0;
    const latB = b.pickup_geom?.geometry?.coordinates?.[1] || b.pickup_geom?.coordinates?.[1] || 0;
    return latA - latB;
  });

  for (let i = 0; i < sorted.length - 1; i++) {
    const currentPickup = getCoordinates(sorted[i].pickup_geom);
    const nextPickup = getCoordinates(sorted[i + 1].pickup_geom);

    if (currentPickup && nextPickup) {
      const dist = turf.distance(turf.point(currentPickup), turf.point(nextPickup), { units: 'kilometers' });
      if (dist > maxGapKm) {
        return {
          valid: false,
          reason: `Unexplained route gap of ${dist.toFixed(1)} km between ${sorted[i].pickup_location_name || 'Stop A'} and ${sorted[i + 1].pickup_location_name || 'Stop B'} exceeds max allowed gap of ${maxGapKm} km.`,
        };
      }
    }
  }

  return { valid: true };
}

/**
 * Converts various GeoJSON format representations into standard [longitude, latitude] array.
 */
export function getCoordinates(geom) {
  if (!geom) return null;
  if (Array.isArray(geom)) return geom;
  if (geom.coordinates) return geom.coordinates;
  if (geom.geometry && geom.geometry.coordinates) return geom.geometry.coordinates;
  return null;
}

/**
 * Builds a straight-line GeoJSON LineString interpolated with waypoint nodes between origin and destination.
 */
export function buildStraightLineFallback(originPt, destPt) {
  const originCoords = getCoordinates(originPt) || [76.2711, 9.9312]; // Kochi
  const destCoords = getCoordinates(destPt) || [80.2707, 13.0827];   // Chennai

  // Generate 5 intermediate interpolated points along the geodesic line
  const p1 = turf.point(originCoords);
  const p2 = turf.point(destCoords);
  const distance = turf.distance(p1, p2, { units: 'kilometers' });
  
  const coordinates = [originCoords];
  const steps = 10;
  for (let i = 1; i < steps; i++) {
    const fraction = i / steps;
    const interpolated = turf.along(turf.lineString([originCoords, destCoords]), distance * fraction, { units: 'kilometers' });
    coordinates.push(interpolated.geometry.coordinates);
  }
  coordinates.push(destCoords);

  return turf.lineString(coordinates).geometry;
}

/**
 * Simple Nearest-Neighbor route sequencing fallback when VROOM is unavailable or offline.
 */
export function nearestNeighborFallbackSequence(truckOrigin, shipments) {
  const unvisited = [...shipments];
  const sequence = [];

  let currentCoord = getCoordinates(truckOrigin) || [76.2711, 9.9312];

  while (unvisited.length > 0) {
    let nearestIndex = 0;
    let minDistance = Infinity;

    for (let i = 0; i < unvisited.length; i++) {
      const pickupCoord = getCoordinates(unvisited[i].pickup_geom);
      if (pickupCoord) {
        const dist = turf.distance(turf.point(currentCoord), turf.point(pickupCoord), { units: 'kilometers' });
        if (dist < minDistance) {
          minDistance = dist;
          nearestIndex = i;
        }
      }
    }

    const nextShipment = unvisited.splice(nearestIndex, 1)[0];
    sequence.push(nextShipment);
    currentCoord = getCoordinates(nextShipment.delivery_geom) || currentCoord;
  }

  return {
    code: 0,
    summary: {
      cost: 0,
      unassigned: 0,
      description: 'Nearest-Neighbor Heuristic Fallback Sequence (VROOM API Offline)',
    },
    routes: [
      {
        steps: sequence.map((s, idx) => ({
          type: 'job',
          id: s.id,
          sequence_position: idx + 1,
          location_name: s.pickup_location_name,
        })),
      },
    ],
  };
}
