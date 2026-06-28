import fetch from 'node-fetch';

const API_BASE = process.env.API_BASE || 'http://localhost:4000/api';

async function runBenchmarkMetrics() {
  console.log('📈 FreightSync Operational Performance & Resiliency Benchmarks');
  console.log('================================================================');

  const truckId = '11111111-1111-1111-1111-111111111111';

  // 1. Measure Corridor Search Latency & Route Source
  console.log('\n--- 1. Route Caching & Retrieval Latency Benchmark ---');

  // Cold Fetch
  const t1 = Date.now();
  const res1 = await fetch(`${API_BASE}/corridor/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ truckId, maxDetourKm: 15 }),
  });
  const data1 = await res1.json();
  const d1 = Date.now() - t1;

  console.log(`🔹 Fetch #1 (Cold / Fallback / Live ORS): ${d1} ms (Route Source: ${data1.routeSource})`);

  // Warm Fetch (Cached)
  const t2 = Date.now();
  const res2 = await fetch(`${API_BASE}/corridor/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ truckId, maxDetourKm: 15 }),
  });
  const data2 = await res2.json();
  const d2 = Date.now() - t2;

  console.log(`🔹 Fetch #2 (Warm / Cached): ${d2} ms (Route Source: ${data2.routeSource})`);

  // 2. Candidate Evaluation & Ranking Breakdown
  console.log('\n--- 2. Geospatial Candidate Search & Scoring Metrics ---');
  console.log(`   - Total Candidates Evaluated: ${data2.totalCandidatesEvaluated}`);
  console.log(`   - Backtracking Shipments Dropped: ${data2.backtrackingDroppedCount}`);
  console.log(`   - Top Candidates Ranked: ${data2.topCandidates?.length || 0}`);

  if (data2.topCandidates && data2.topCandidates.length > 0) {
    console.log('\n🏆 Top Ranked Candidate Sample:');
    const top = data2.topCandidates[0];
    console.log(`   - ID: ${top.id}`);
    console.log(`   - Route: ${top.pickup_location_name} -> ${top.delivery_location_name}`);
    console.log(`   - Score: ${top.score} (Badge: ${top.colorCode.toUpperCase()})`);
    console.log(`   - Detours: Pickup ${top.pickup_detour_km} km | Delivery ${top.delivery_detour_km} km`);
    console.log(`   - Assumed Profit: ₹${top.assumed_profit}`);
  }

  console.log('\n================================================================');
  console.log('✅ Benchmarks completed successfully.');
}

runBenchmarkMetrics().catch(console.error);
