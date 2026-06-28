import fetch from 'node-fetch';

const API_BASE = process.env.API_BASE || 'http://localhost:4000/api';

async function runConcurrencyTest() {
  console.log('⚡ Starting Concurrency Load Test (SELECT ... FOR UPDATE Locking Verification)');
  console.log('--------------------------------------------------------------------------------');

  // 1. Fetch available shipments
  const shipmentsRes = await fetch(`${API_BASE}/shipments`);
  const shipments = await shipmentsRes.json();
  const available = shipments.filter(s => s.status === 'available');

  if (available.length === 0) {
    console.error('❌ No available shipments found to test. Re-seeding database first...');
    await fetch(`${API_BASE}/shipments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'seed' }),
    });
    return runConcurrencyTest();
  }

  // Pick target shipment & truck
  const targetShipment = available[0];
  const truckId = '11111111-1111-1111-1111-111111111111';
  const N = 20; // 20 simultaneous dispatch requests

  console.log(`🎯 Target Shipment ID: ${targetShipment.id} (${targetShipment.pickup_location_name} -> ${targetShipment.delivery_location_name})`);
  console.log(`🚀 Launching N = ${N} simultaneous dispatch requests...`);

  const promises = [];
  const startTime = Date.now();

  for (let i = 0; i < N; i++) {
    const idempotencyKey = `concurrency-test-${targetShipment.id}-req-${i}`;
    const promise = fetch(`${API_BASE}/corridor/dispatch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        truckId,
        shipmentIds: [targetShipment.id],
        idempotencyKey,
      }),
    }).then(async res => ({
      reqIndex: i,
      status: res.status,
      data: await res.json(),
    }));

    promises.push(promise);
  }

  const results = await Promise.all(promises);
  const totalDuration = Date.now() - startTime;

  const successCount = results.filter(r => r.status === 200).length;
  const conflictCount = results.filter(r => r.status === 409).length;
  const errorCount = results.filter(r => r.status !== 200 && r.status !== 409).length;

  console.log('\n📊 Concurrency Load Test Results:');
  console.log(`   - Total Simultaneous Requests: ${N}`);
  console.log(`   - Successful Dispatches (200 OK): ${successCount}`);
  console.log(`   - Prevented Conflicts (409 Conflict): ${conflictCount}`);
  console.log(`   - Unexpected Errors: ${errorCount}`);
  console.log(`   - Total Execution Time: ${totalDuration} ms`);

  if (successCount === 1 && conflictCount === N - 1) {
    console.log('\n✅ TEST PASSED: Zero double-assignments occurred! Pessimistic locking (FOR UPDATE) effectively protected state integrity.');
  } else {
    console.log('\n❌ TEST FAILED: Unexpected concurrency result!');
  }
}

runConcurrencyTest().catch(console.error);
