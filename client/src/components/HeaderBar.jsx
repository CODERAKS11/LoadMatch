import React from 'react';
import { Truck, RefreshCw, ChevronDown } from 'lucide-react';

export default function HeaderBar({ trucks, selectedTruck, onSelectTruck, onResetSeed }) {
  return (
    <header className="w-full bg-[#15202E] border-b border-[#26334A] px-5 py-3 flex items-center justify-between">
      {/* Left: Industrial Fleet Wordmark */}
      <div className="flex items-center gap-3">
        <div className="w-7 h-7 rounded bg-[#1C2A3B] border border-[#26334A] flex items-center justify-center text-[#F0C443] font-bold">
          🛣️
        </div>
        <div>
          <h1 className="font-display font-extrabold text-xl tracking-tight leading-none text-[#E8ECF2]">
            freight<span className="text-[#F0C443]">sync</span>
          </h1>
          <span className="eyebrow text-[9px] text-[#8994A8] tracking-widest block mt-0.5">
            DISPATCHER CONTROL CONSOLE v2.4
          </span>
        </div>
      </div>

      {/* Center-Right Controls: Fleet Manifest Dropdown + Seed */}
      <div className="flex items-center gap-4">
        {/* Truck Manifest Selector Dropdown */}
        <div className="relative">
          <div className="flex items-center gap-2 bg-[#1C2A3B] border border-[#26334A] px-3 py-1.5 rounded text-xs">
            <Truck size={14} className="text-[#F0C443]" />
            <span className="eyebrow text-[9px]">ACTIVE VEHICLE:</span>
            <select
              value={selectedTruck?.id || ''}
              onChange={(e) => {
                const tr = trucks.find((t) => t.id === e.target.value);
                if (tr) onSelectTruck(tr);
              }}
              className="bg-transparent font-mono font-bold text-[#E8ECF2] focus:outline-none cursor-pointer pr-4"
            >
              {trucks.map((t) => (
                <option key={t.id} value={t.id} className="bg-[#15202E] text-[#E8ECF2]">
                  [{t.plate_number}] {t.origin_name} ➔ {t.destination_name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          onClick={onResetSeed}
          title="Re-seed synthetic cargo manifest and reset vehicle capacity"
          className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#1C2A3B] hover:bg-[#26334A] border border-[#F0C443]/40 text-[#F0C443] hover:text-white font-mono text-xs font-bold transition-all shadow-sm cursor-pointer"
        >
          <RefreshCw size={13} className="text-[#F0C443]" />
          <span>RESET TEST DATA</span>
        </button>
      </div>

      {/* Right: Live Status Indicator */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2 bg-[#0D1420] border border-[#26334A] px-3 py-1.5 rounded text-xs font-mono">
          <div className="dot-signal-go" />
          <span className="text-[#3EA662] font-semibold">LIVE DISPATCH SYSTEM</span>
        </div>
      </div>
    </header>
  );
}
