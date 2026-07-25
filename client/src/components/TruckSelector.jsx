import React from 'react';
import { Truck, Navigation, RefreshCw, Sliders } from 'lucide-react';

export default function TruckSelector({
  truck,
  maxDetourKm,
  setMaxDetourKm,
  onSearch,
  loading,
}) {
  if (!truck) return null;

  const weightPercent = Math.min(100, Math.round((truck.current_weight_kg / truck.max_weight_kg) * 100));
  const volumePercent = Math.min(100, Math.round((truck.current_volume_m3 / truck.max_volume_m3) * 100));

  return (
    <div className="console-panel p-3 mb-3 border-l-4 border-[#F0C443]">
      <div className="flex items-center justify-between mb-2">
        <div>
          <span className="eyebrow block">FLEET MANIFEST & CAPACITY</span>
          <div className="flex items-center gap-2 mt-0.5">
            <h3 className="font-mono font-bold text-sm text-[#E8ECF2]">{truck.plate_number}</h3>
            <span className="badge-square badge-go text-[10px] uppercase">
              {truck.status || 'PLANNING'}
            </span>
          </div>
        </div>

        <div className="text-right font-mono text-[11px] text-[#8994A8]">
          <div>ORIGIN: <strong className="text-[#E8ECF2]">{truck.origin_name}</strong></div>
          <div>DEST: <strong className="text-[#E8ECF2]">{truck.destination_name}</strong></div>
        </div>
      </div>

      {/* Payload Weight & Volume Capacity Gauges */}
      <div className="grid grid-cols-2 gap-2 my-2 font-mono text-xs">
        <div className="bg-[#0D1420] border border-[#26334A] p-2 rounded">
          <div className="flex justify-between text-[11px] mb-1">
            <span className="text-[#8994A8]">PAYLOAD WEIGHT</span>
            <span className="text-[#E8ECF2] font-bold">
              {truck.current_weight_kg.toLocaleString()} / {truck.max_weight_kg.toLocaleString()} kg
            </span>
          </div>
          <div className="w-full bg-[#15202E] rounded-full h-1.5 overflow-hidden border border-[#26334A]">
            <div
              className="bg-[#F0C443] h-1.5 rounded-full transition-all duration-300"
              style={{ width: `${weightPercent}%` }}
            />
          </div>
        </div>

        <div className="bg-[#0D1420] border border-[#26334A] p-2 rounded">
          <div className="flex justify-between text-[11px] mb-1">
            <span className="text-[#8994A8]">VOLUMETRIC SPACE</span>
            <span className="text-[#E8ECF2] font-bold">
              {truck.current_volume_m3} / {truck.max_volume_m3} m³
            </span>
          </div>
          <div className="w-full bg-[#15202E] rounded-full h-1.5 overflow-hidden border border-[#26334A]">
            <div
              className="bg-[#3EA662] h-1.5 rounded-full transition-all duration-300"
              style={{ width: `${volumePercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Detour Radius Slider & Search Button */}
      <div className="flex items-center justify-between gap-4 pt-2 border-t border-[#26334A]">
        <div className="flex-1 font-mono text-xs">
          <div className="flex justify-between mb-1">
            <span className="text-[#8994A8]">CORRIDOR DETOUR TOLERANCE:</span>
            <span className="text-[#F0C443] font-bold">+{maxDetourKm} KM</span>
          </div>
          <input
            type="range"
            min="5"
            max="50"
            step="1"
            value={maxDetourKm}
            onChange={(e) => setMaxDetourKm(Number(e.target.value))}
            className="w-full h-1.5 bg-[#0D1420] rounded appearance-none cursor-pointer accent-[#F0C443]"
          />
        </div>

        <button
          onClick={onSearch}
          disabled={loading}
          className="btn-lane text-xs px-3 py-1.5 font-bold"
        >
          {loading ? (
            <RefreshCw className="animate-spin" size={14} />
          ) : (
            <Navigation size={14} />
          )}
          RE-EVALUATE CORRIDOR
        </button>
      </div>
    </div>
  );
}
