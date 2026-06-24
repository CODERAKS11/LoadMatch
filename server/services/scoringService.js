/**
 * Business Scoring Engine
 * Combines detour distance, assumed profitability, and capacity utilization.
 *
 * Weights:
 * - Detour Score: 0.4 (Rewards minimal detour from truck's main route)
 * - Profit Score: 0.4 (Rewards higher revenue cargo relative to pool max)
 * - Capacity Utilization: 0.2 (Rewards high vehicle capacity fit)
 */
export function scoreShipments(shipments, maxDetourKm, truckRemainingWeight, truckRemainingVolume) {
  if (!shipments || shipments.length === 0) return [];

  // Find maximum observed profit for normalization
  const maxObservedProfit = Math.max(...shipments.map(s => Number(s.assumed_profit) || 0), 1000);

  const scored = shipments.map(s => {
    const pickupDetour = Number(s.pickup_detour_km) || 0;
    const deliveryDetour = Number(s.delivery_detour_km) || 0;
    const totalDetour = pickupDetour + deliveryDetour;

    // 1. Detour score (1.0 = zero detour, 0.0 = max allowed detour)
    const detourScore = Math.max(0, 1 - (totalDetour / (2 * Math.max(1, maxDetourKm))));

    // 2. Profitability score (normalized against max profit in current candidate pool)
    const profitScore = Math.min(1, Math.max(0, Number(s.assumed_profit) / maxObservedProfit));

    // 3. Capacity utilization score (average fraction of available weight and volume consumed)
    const weightRatio = Math.min(1, Number(s.weight_kg) / Math.max(1, truckRemainingWeight));
    const volumeRatio = Math.min(1, Number(s.volume_m3) / Math.max(1, truckRemainingVolume));
    const capacityScore = (weightRatio + volumeRatio) / 2;

    // Final weighted score
    const finalScore = (0.4 * detourScore) + (0.4 * profitScore) + (0.2 * capacityScore);
    const score = Number(Math.max(0, Math.min(1, finalScore)).toFixed(3));

    // Assign color badge
    let colorCode = 'red';
    if (score >= 0.7) colorCode = 'green';
    else if (score >= 0.4) colorCode = 'yellow';

    return {
      ...s,
      score,
      colorCode,
      metricsBreakdown: {
        detourScore: Number(detourScore.toFixed(3)),
        profitScore: Number(profitScore.toFixed(3)),
        capacityScore: Number(capacityScore.toFixed(3)),
      }
    };
  });

  // Sort descending by score
  scored.sort((a, b) => b.score - a.score);

  // Return Top 15 candidates
  return scored.slice(0, 15);
}
