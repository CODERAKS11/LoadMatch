import React, { useState, useEffect } from 'react';
import HeaderBar from './HeaderBar.jsx';
import MileMarkerStrip from './MileMarkerStrip.jsx';
import TruckSelector from './TruckSelector.jsx';
import ShipmentTable from './ShipmentTable.jsx';
import MapView from './MapView.jsx';
import MetricsPanel from './MetricsPanel.jsx';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

export default function Dashboard() {
  const [trucks, setTrucks] = useState([]);
  const [selectedTruck, setSelectedTruck] = useState(null);
  const [maxDetourKm, setMaxDetourKm] = useState(20);
  const [searchLoading, setSearchLoading] = useState(false);

  const [candidates, setCandidates] = useState([]);
  const [routeGeometry, setRouteGeometry] = useState(null);
  const [activeOptimizedRoute, setActiveOptimizedRoute] = useState(null);
  const [metrics, setMetrics] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);

  const [dispatching, setDispatching] = useState(false);
  const [dispatchResult, setDispatchResult] = useState(null);
  const [dispatchError, setDispatchError] = useState(null);

  // Fetch initial fleet manifest on mount
  useEffect(() => {
    fetchTrucks();
  }, []);

  const fetchTrucks = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/trucks`);
      const data = await res.json();
      if (data && data.length > 0) {
        setTrucks(data);
        setSelectedTruck(data[0]);
        // Run corridor search
        handleSearch(data[0].id, maxDetourKm);
      }
    } catch (err) {
      console.error('Failed to load fleet manifest:', err);
    }
  };

  const fetchTrucksOnly = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/trucks`);
      const data = await res.json();
      if (data && data.length > 0) {
        setTrucks(data);
        setSelectedTruck(data[0]);
      }
    } catch (err) {
      console.error('Failed to update truck status:', err);
    }
  };

  const handleSearch = async (truckId = selectedTruck?.id, detourKm = maxDetourKm) => {
    if (!truckId) return;
    setSearchLoading(true);
    setDispatchError(null);

    try {
      const res = await fetch(`${API_BASE_URL}/api/corridor/search`, {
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
        console.error('Corridor search error:', data.error);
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
      setActiveOptimizedRoute(null);
      setDispatchResult(null);
      await fetch(`${API_BASE_URL}/api/shipments`, {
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
    if (selectedIds.length === 0 || !selectedTruck) return;
    setDispatching(true);
    setDispatchError(null);

    const idempotencyKey = `dispatch-${selectedTruck.id}-${Date.now()}`;

    try {
      const res = await fetch(`${API_BASE_URL}/api/corridor/dispatch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          truckId: selectedTruck.id,
          shipmentIds: selectedIds,
          idempotencyKey,
        }),
      });

      const data = await res.json();

      if (res.ok) {
        setDispatchResult(data);
        if (data.optimizedRouteGeometry) {
          setActiveOptimizedRoute(data.optimizedRouteGeometry);
        }
        // Update truck capacity gauges WITHOUT clearing the map route!
        await fetchTrucksOnly();
      } else if (res.status === 409) {
        setDispatchError(data.error || 'Selected cargo was already assigned by another dispatcher.');
      } else {
        setDispatchError(data.error || 'Dispatch operation failed');
      }
    } catch (err) {
      setDispatchError('Network error during dispatch execution');
    } finally {
      setDispatching(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0D1420] text-[#E8ECF2] flex flex-col justify-between">
      {/* 1. Header Bar */}
      <div>
        <HeaderBar
          trucks={trucks}
          selectedTruck={selectedTruck}
          onSelectTruck={(tr) => {
            setSelectedTruck(tr);
            setActiveOptimizedRoute(null);
            handleSearch(tr.id, maxDetourKm);
          }}
          onResetSeed={handleResetSeed}
        />

        {/* 2. Signature Element: Mile-Marker Strip Ribbon */}
        <MileMarkerStrip
          candidates={candidates}
          selectedIds={selectedIds}
          onToggleSelect={handleToggleSelect}
          isSearching={searchLoading}
        />

        {/* 3. Main Operational Grid */}
        <div className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Column (5/12): Vehicle Manifest + Ranked Candidates Table */}
          <div className="lg:col-span-5 flex flex-col">
            <TruckSelector
              truck={selectedTruck}
              maxDetourKm={maxDetourKm}
              setMaxDetourKm={setMaxDetourKm}
              onSearch={() => handleSearch(selectedTruck?.id, maxDetourKm)}
              loading={searchLoading}
            />

            <ShipmentTable
              candidates={candidates}
              selectedIds={selectedIds}
              onToggleSelect={handleToggleSelect}
              onSelectAll={handleSelectAll}
              onDispatch={handleDispatch}
              onResetSeed={handleResetSeed}
              dispatching={dispatching}
              dispatchResult={dispatchResult}
              dispatchError={dispatchError}
            />
          </div>

          {/* Right Column (7/12): Highway Corridor Route Map */}
          <div className="lg:col-span-7">
            <MapView
              routeGeometry={routeGeometry}
              optimizedRouteGeometry={activeOptimizedRoute}
              candidates={candidates}
              selectedIds={selectedIds}
              maxDetourKm={maxDetourKm}
            />
          </div>
        </div>
      </div>

      {/* 4. Systems Telemetry Footer */}
      <MetricsPanel metrics={metrics} />
    </div>
  );
}
