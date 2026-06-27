import React from 'react';
import { CheckCircle2, AlertCircle, DollarSign, Weight, Box, MapPin, Send } from 'lucide-react';

export default function ShipmentTable({
  candidates,
  selectedIds,
  onToggleSelect,
  onSelectAll,
  onDispatch,
  dispatching,
  dispatchResult,
  dispatchError,
}) {
  const allSelected = candidates.length > 0 && selectedIds.length === candidates.length;

  return (
    <div className="glass-panel p-4 flex flex-col h-[calc(100vh-280px)] min-h-[400px]">
      <div className="flex items-center justify-between pb-3 mb-3 border-b border-gray-800">
        <div>
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            Candidate Cargo Recommendations
            <span className="bg-blue-500/20 text-blue-400 text-xs px-2 py-0.5 rounded-full font-mono">
              Top {candidates.length} Ranked
            </span>
          </h3>
          <p className="text-xs text-gray-400">
            Multi-criteria scored by Detour (40%), Assumed Profit (40%), and Capacity Fit (20%).
          </p>
        </div>

        <button
          onClick={onDispatch}
          disabled={selectedIds.length === 0 || dispatching}
          className="btn-success text-sm px-4 py-2"
        >
          <Send size={16} />
          {dispatching ? 'Dispatching...' : `Dispatch Selected (${selectedIds.length})`}
        </button>
      </div>

      {/* Feedback Messages */}
      {dispatchError && (
        <div className="mb-3 p-3 rounded-lg bg-red-950/60 border border-red-800/80 text-red-200 text-xs flex items-center gap-2">
          <AlertCircle size={16} className="text-red-400 shrink-0" />
          <span>{dispatchError}</span>
        </div>
      )}

      {dispatchResult && (
        <div className="mb-3 p-3 rounded-lg bg-emerald-950/60 border border-emerald-800/80 text-emerald-200 text-xs flex items-center gap-2">
          <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
          <div>
            <p className="font-semibold">{dispatchResult.message}</p>
            <p className="text-[11px] text-emerald-300 opacity-90">
              Assigned {dispatchResult.assignedCount} cargo items. Route Optimization: {dispatchResult.routeOptimization?.source || 'VROOM'}.
            </p>
          </div>
        </div>
      )}

      {/* Candidates Table */}
      <div className="flex-1 overflow-y-auto pr-1">
        {candidates.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-gray-500 text-sm py-12">
            <Box size={36} className="mb-2 opacity-40" />
            No candidates matched within current corridor detour threshold.
          </div>
        ) : (
          <div className="space-y-2">
            {candidates.map((s) => {
              const isSelected = selectedIds.includes(s.id);
              const badgeClass =
                s.colorCode === 'green'
                  ? 'badge-green'
                  : s.colorCode === 'yellow'
                  ? 'badge-yellow'
                  : 'badge-red';

              return (
                <div
                  key={s.id}
                  onClick={() => onToggleSelect(s.id)}
                  className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                    isSelected
                      ? 'bg-blue-950/40 border-blue-500/60 shadow-lg shadow-blue-950/20'
                      : 'bg-gray-900/40 border-gray-800/80 hover:border-gray-700/80 hover:bg-gray-800/30'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => {}} // Handled by parent div onClick
                      className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 bg-gray-800 border-gray-700 cursor-pointer"
                    />

                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`badge ${badgeClass}`}>
                          {s.score} SCORE
                        </span>
                        <span className="text-xs font-semibold text-gray-200 flex items-center gap-1">
                          <MapPin size={12} className="text-blue-400" />
                          {s.pickup_location_name} ➔ {s.delivery_location_name}
                        </span>
                      </div>

                      <div className="flex items-center gap-4 text-xs text-gray-400 font-mono">
                        <span>
                          Detour: <strong className="text-gray-300">{(s.pickup_detour_km + s.delivery_detour_km).toFixed(1)} km</strong>
                        </span>
                        <span className="flex items-center gap-0.5 text-emerald-400">
                          <DollarSign size={12} />
                          <strong>₹{s.assumed_profit.toLocaleString()}</strong>
                        </span>
                        <span className="flex items-center gap-0.5 text-purple-300">
                          <Weight size={12} />
                          {s.weight_kg} kg
                        </span>
                        <span className="flex items-center gap-0.5 text-pink-300">
                          <Box size={12} />
                          {s.volume_m3} m³
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="pt-2 mt-2 border-t border-gray-800/80 text-[11px] text-gray-500 flex justify-between">
        <span>* assumed_profit is a synthetic proxy formula based on distance and payload weight.</span>
        <span>{selectedIds.length} selected</span>
      </div>
    </div>
  );
}
