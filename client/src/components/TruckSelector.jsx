import React from 'react';
import { Truck, Navigation, ShieldCheck, RefreshCw, Sliders } from 'lucide-react';

export default function TruckSelector({
  truck,
  maxDetourKm,
  setMaxDetourKm,
  onSearch,
  onResetSeed,
  loading,
}) {
  if (!truck) {
    return (
      <div className="glass-panel p-4 text-center text-muted">
        <Truck className="animate-bounce mx-auto mb-2 opacity-50" size={28} />
        Loading truck configuration...
      </div>
    );
  }

  const weightPercent = Math.min(100, Math.round((truck.current_weight_kg / truck.max_weight_kg) * 100));
  const volumePercent = Math.min(100, Math.round((truck.current_volume_m3 / truck.max_volume_m3) * 100));

  return (
    <div className="glass-panel p-5 mb-4 border-l-4 border-blue-500">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-blue-500/20 text-blue-400">
            <Truck size={22} />
          </div>
          <div>
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              {truck.plate_number}
              <span className="badge badge-green text-xs font-mono">
                {truck.status?.toUpperCase()}
              </span>
            </h3>
            <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5">
              <Navigation size={12} className="text-cyan-400" />
              {truck.origin_name} ➔ {truck.destination_name}
            </p>
          </div>
        </div>

        <button
          onClick={onResetSeed}
          title="Re-seed synthetic cargo along corridor"
          className="p-2 rounded-lg bg-gray-800/60 hover:bg-gray-700 text-gray-300 transition-colors border border-gray-700/50"
        >
          <RefreshCw size={16} />
        </button>
      </div>

      {/* Capacity Indicators */}
      <div className="grid grid-cols-2 gap-3 my-3">
        <div className="glass-card">
          <div className="flex justify-between text-xs mb-1">
            <span className="text-gray-400">Weight Capacity</span>
            <span className="font-mono text-gray-200">
              {truck.current_weight_kg} / {truck.max_weight_kg} kg
            </span>
          </div>
          <div className="w-full bg-gray-800 rounded-full h-2 overflow-hidden">
            <div
              className="bg-gradient-to-r from-blue-500 to-cyan-400 h-2 rounded-full transition-all"
              style={{ width: `${weightPercent}%` }}
            />
          </div>
        </div>

        <div className="glass-card">
          <div className="flex justify-between text-xs mb-1">
            <span className="text-gray-400">Volume Capacity</span>
            <span className="font-mono text-gray-200">
              {truck.current_volume_m3} / {truck.max_volume_m3} m³
            </span>
          </div>
          <div className="w-full bg-gray-800 rounded-full h-2 overflow-hidden">
            <div
              className="bg-gradient-to-r from-purple-500 to-pink-500 h-2 rounded-full transition-all"
              style={{ width: `${volumePercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Detour Threshold Controls */}
      <div className="flex items-center justify-between gap-4 mt-4 pt-3 border-t border-gray-800">
        <div className="flex-1">
          <div className="flex justify-between text-xs mb-1">
            <span className="text-gray-400 flex items-center gap-1">
              <Sliders size={14} className="text-blue-400" />
              Max Corridor Detour:
            </span>
            <span className="font-bold text-blue-400 font-mono">{maxDetourKm} km</span>
          </div>
          <input
            type="range"
            min="5"
            max="50"
            step="1"
            value={maxDetourKm}
            onChange={(e) => setMaxDetourKm(Number(e.target.value))}
            className="w-full h-1.5 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
          />
        </div>

        <button
          onClick={onSearch}
          disabled={loading}
          className="btn-primary whitespace-nowrap text-sm px-4 py-2"
        >
          {loading ? (
            <RefreshCw className="animate-spin" size={16} />
          ) : (
            <Navigation size={16} />
          )}
          Search Corridor
        </button>
      </div>
    </div>
  );
}
