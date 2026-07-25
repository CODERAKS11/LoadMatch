import React, { useState } from 'react';

// Pre-calculated major waypoint cities along the highway corridor with approximate route fractions (0.0 to 1.0)
const WAYPOINT_TICKS = [
  { name: 'KOCHI', fraction: 0.0 },
  { name: 'COIMBATORE', fraction: 0.22 },
  { name: 'SALEM', fraction: 0.44 },
  { name: 'HOSUR', fraction: 0.62 },
  { name: 'BENGALURU', fraction: 0.72 },
  { name: 'VELLORE', fraction: 0.86 },
  { name: 'CHENNAI', fraction: 1.0 },
];

export default function MileMarkerStrip({ candidates, selectedIds, onToggleSelect, isSearching }) {
  const [hoveredCandidate, setHoveredCandidate] = useState(null);

  return (
    <div className="relative w-full h-[84px] bg-[#15202E] border-y border-[#26334A] px-6 py-2 overflow-hidden select-none flex flex-col justify-between">
      {/* Radar Scan-line Sweep Animation (Active during search) */}
      {isSearching && <div className="radar-sweep" />}

      {/* Top Header Label */}
      <div className="flex items-center justify-between text-[10px] font-mono text-[#8994A8] uppercase tracking-wider">
        <span className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[#F0C443]" />
          HIGHWAY ROUTE CORRIDOR RIBBON (NH-544 / NH-44 / NH-48)
        </span>
        <span>750 KM TOTAL CORRIDOR DISTANCE</span>
      </div>

      {/* Center Highway Ribbon Line with Waypoint Ticks */}
      <div className="relative w-full my-auto flex items-center h-[20px]">
        {/* Main Ribbon Asphalt Line */}
        <div className="w-full h-[4px] bg-[#26334A] rounded-full relative">
          <div className="absolute inset-0 bg-[#F0C443] opacity-40 rounded-full" />
        </div>

        {/* Waypoint Ticks & Place Labels */}
        {WAYPOINT_TICKS.map((wp) => (
          <div
            key={wp.name}
            className="absolute flex flex-col items-center -translate-x-1/2"
            style={{ left: `${wp.fraction * 100}%` }}
          >
            {/* Reflective Dot */}
            <div className="w-2.5 h-2.5 rounded-full bg-[#0D1420] border-2 border-[#F0C443] shadow-sm z-10" />
            <span className="font-mono text-[9px] font-semibold text-[#8994A8] mt-1 tracking-wider">
              {wp.name}
            </span>
          </div>
        ))}

        {/* Candidate Cargo Exit-Sign Hanging Tabs */}
        {candidates.map((c) => {
          const leftPercent = Math.max(2, Math.min(98, (c.pickup_fraction || 0) * 100));
          const isSelected = selectedIds.includes(c.id);
          const isHovered = hoveredCandidate?.id === c.id;

          const signalColor =
            c.colorCode === 'green'
              ? '#3EA662'
              : c.colorCode === 'yellow'
              ? '#D9A441'
              : '#C24C4C';

          return (
            <div
              key={c.id}
              onClick={() => onToggleSelect(c.id)}
              onMouseEnter={() => setHoveredCandidate(c)}
              onMouseLeave={() => setHoveredCandidate(null)}
              className="absolute cursor-pointer group -translate-x-1/2 z-20"
              style={{ left: `${leftPercent}%`, top: '10px' }}
            >
              {/* Connecting Stem */}
              <div
                className="w-[1px] h-[10px] mx-auto transition-all"
                style={{ backgroundColor: signalColor }}
              />

              {/* Exit Sign Hanging Tab Badge */}
              <div
                className={`px-1.5 py-0.5 rounded-[2px] font-mono text-[9px] font-bold border transition-all flex items-center gap-1 ${
                  isSelected ? 'ring-2 ring-[#F0C443] scale-110 shadow-lg' : ''
                } ${isHovered ? '-translate-y-0.5' : ''}`}
                style={{
                  backgroundColor: `${signalColor}20`,
                  color: signalColor,
                  borderColor: `${signalColor}60`,
                }}
              >
                <span>SH-{c.id.substring(0, 4)}</span>
                <span className="opacity-80">{(c.score || 0).toFixed(2)}</span>
              </div>

              {/* Waybill Hover Tooltip */}
              {isHovered && (
                <div className="absolute top-[28px] left-1/2 -translate-x-1/2 bg-[#1C2A3B] border border-[#26334A] text-[#E8ECF2] p-2 rounded shadow-2xl z-50 whitespace-nowrap text-[10px] font-mono space-y-0.5 pointer-events-none">
                  <div className="font-bold text-[#F0C443] border-b border-[#26334A] pb-1">
                    WAYBILL #{c.id.substring(0, 8)}
                  </div>
                  <div>
                    ROUTE: {c.pickup_location_name} ➔ {c.delivery_location_name}
                  </div>
                  <div>DETOUR: {(c.pickup_detour_km + c.delivery_detour_km).toFixed(1)} KM</div>
                  <div className="text-[#3EA662]">PROFIT: ₹{c.assumed_profit?.toLocaleString()}</div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
