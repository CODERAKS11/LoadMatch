import React, { useState, useEffect } from 'react';
import TruckSelector from './TruckSelector.jsx';
import ShipmentTable from './ShipmentTable.jsx';
import MapView from './MapView.jsx';
import MetricsPanel from './MetricsPanel.jsx';
import { Layers, ShieldCheck } from 'lucide-react';

export default function Dashboard() {
  const [truck, setTruck] = useState(null);
  const [maxDetourKm, setMaxDetourKm] = useState(15);
  const [searchLoading, setSearchLoading] = useState(false);
  const [candidates, setCandidates] = useState([]);
  const [routeGeometry, setRouteGeometry] = useState(null);
  const [metrics, setMetrics] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);

  const [dispatching, setDispatching] = useState(false);
  const [dispatchResult, setDispatchResult] = useState(null);
  const [dispatchError, setDispatchError] = useState(null);

  // Fetch registered truck on initial mount
  useEffect(() => {
    fetchTrucks();
  }, []);

  const fetchTrucks = async () => {
    try {
      const res = await fetch('/api/trucks');
      const data = await res.json();
      if (data && data.length > 0) {
        setTruck(data[0]);
        // Trigger initial corridor search
        handleSearch(data[0].id, maxDetourKm);
      }
    } catch (err) {
      console.error('Failed to load trucks:', err);
    }
  };

  const handleSearch = async (truckId = truck?.id, detourKm = maxDetourKm) => {
    if (!truckId) return;
    setSearchLoading(true);
    setDispatchResult(null);
    setDispatchError(null);

    try {
      const res = await fetch('/api/corridor/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ truckId, maxDetourKm: detourKm }),
      });
      const data = await res.json();

      if (res.ok) {
        setCandidates(data.topCandidates || []);
        setRouteGeometry(data.routeGeometry);
        setMetrics({
          queryLatencyMs: data.queryLatencyMs,
          routeSource: data.routeSource,
          totalCandidatesEvaluated: data.totalCandidatesEvaluated,
          backtrackingDroppedCount: data.backtrackingDroppedCount,
        });
        setSelectedIds([]);
      } else {
        console.error('Search error:', data.error);
      }
    } catch (err) {
      console.error('Failed to run corridor search:', err);
    } finally {
      setSearchLoading(false);
    }
  };

  const handleToggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    if (selectedIds.length === candidates.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(candidates.map((c) => c.id));
    }
  };

  const handleResetSeed = async () => {
    try {
      await fetch('/api/shipments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'seed' }),
      });
      await fetchTrucks();
    } catch (e) {
      console.error('Re-seed failed:', e);
    }
  };

  const handleDispatch = async () => {
    if (selectedIds.length === 0 || !truck) return;
    setDispatching(true);
    setDispatchResult(null);
    setDispatchError(null);

    const idempotencyKey = `dispatch-${truck.id}-${Date.now()}`;

    try {
      const res = await fetch('/api/corridor/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          truckId: truck.id,
          shipmentIds: selectedIds,
          idempotencyKey,
        }),
      });

      const data = await res.json();

      if (res.ok) {
        setDispatchResult(data);
        // Refresh truck and candidate recommendations
        await fetchTrucks();
      } else {
        setDispatchError(data.error || 'Dispatch operation failed');
      }
    } catch (err) {
      setDispatchError('Network or server error during dispatch');
    } finally {
      setDispatching(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0b0f19] text-gray-100 p-4 md:p-6">
      {/* Header Bar */}
      <header className="flex flex-col md:flex-row items-start md:items-center justify-between pb-4 mb-6 border-b border-gray-800/80 gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 shadow-lg shadow-blue-500/20 text-white">
              <Layers size={24} />
            </div>
            <div>
              <h1 className="text-2xl font-black tracking-tight text-white flex items-center gap-3">
                FreightSync <span className="gradient-text text-lg">Decision-Support System</span>
              </h1>
              <p className="text-xs text-gray-400">
                Human-in-the-loop corridor cargo matching & concurrency-safe dispatch engine
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 bg-gray-900/60 border border-gray-800 px-3 py-1.5 rounded-full text-xs font-medium text-emerald-400">
          <ShieldCheck size={16} />
          Pessimistic Row Locking (`FOR UPDATE`) Active
        </div>
      </header>

      {/* Operational Metrics Panel */}
      <MetricsPanel metrics={metrics} />

      {/* Main Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column (5/12): Truck Controls + Candidate Table */}
        <div className="lg:col-span-5 flex flex-col">
          <TruckSelector
            truck={truck}
            maxDetourKm={maxDetourKm}
            setMaxDetourKm={setMaxDetourKm}
            onSearch={() => handleSearch(truck?.id, maxDetourKm)}
            onResetSeed={handleResetSeed}
            loading={searchLoading}
          />

          <ShipmentTable
            candidates={candidates}
            selectedIds={selectedIds}
            onToggleSelect={handleToggleSelect}
            onSelectAll={handleSelectAll}
            onDispatch={handleDispatch}
            dispatching={dispatching}
            dispatchResult={dispatchResult}
            dispatchError={dispatchError}
          />
        </div>

        {/* Right Column (7/12): Leaflet Map View */}
        <div className="lg:col-span-7">
          <MapView
            routeGeometry={routeGeometry}
            candidates={candidates}
            selectedIds={selectedIds}
          />
        </div>
      </div>
    </div>
  );
}
