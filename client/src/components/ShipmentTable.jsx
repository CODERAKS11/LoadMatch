import React, { useState } from 'react';
import { Send, AlertCircle, CheckCircle2, ArrowRight, Info, Search } from 'lucide-react';

export default function ShipmentTable({
  candidates,
  selectedIds,
  onToggleSelect,
  onSelectAll,
  onDispatch,
  onResetSeed,
  dispatching,
  dispatchResult,
  dispatchError,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTier, setFilterTier] = useState('all'); // 'all' | 'green' | 'yellow'

  const filteredCandidates = candidates.filter((c) => {
    if (filterTier === 'green' && c.colorCode !== 'green') return false;
    if (filterTier === 'yellow' && c.colorCode === 'red') return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        (c.pickup_location_name || '').toLowerCase().includes(q) ||
        (c.delivery_location_name || '').toLowerCase().includes(q) ||
        (c.id || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const selectedCount = selectedIds.length;

  return (
    <div className="console-panel flex flex-col h-[calc(100vh-210px)] min-h-[460px] relative">
      {/* Panel Section Header */}
      <div className="p-3 border-b border-[#26334A] flex items-center justify-between bg-[#15202E]">
        <div>
          <span className="eyebrow block">RANKED CARGO CANDIDATES</span>
          <h2 className="font-display font-bold text-sm text-[#E8ECF2]">
            Corridor Payload Recommendations
          </h2>
        </div>

        {/* Filter Badges & Reset Data Button */}
        <div className="flex items-center gap-2 font-mono text-[11px]">
          <button
            onClick={() => setFilterTier('all')}
            className={`px-2 py-0.5 rounded border transition-colors ${
              filterTier === 'all'
                ? 'bg-[#1C2A3B] border-[#F0C443] text-[#F0C443]'
                : 'border-[#26334A] text-[#8994A8] hover:text-[#E8ECF2]'
            }`}
          >
            ALL ({candidates.length})
          </button>
          <button
            onClick={() => setFilterTier('green')}
            className={`px-2 py-0.5 rounded border transition-colors ${
              filterTier === 'green'
                ? 'bg-[rgba(62,166,98,0.2)] border-[#3EA662] text-[#3EA662]'
                : 'border-[#26334A] text-[#8994A8] hover:text-[#E8ECF2]'
            }`}
          >
            GO TIER
          </button>
          {onResetSeed && (
            <button
              onClick={onResetSeed}
              title="Reset dataset back to initial 75 candidate shipments"
              className="px-2 py-0.5 rounded border border-[#F0C443]/40 text-[#F0C443] hover:text-white bg-[#1C2A3B] hover:bg-[#26334A] font-bold transition-all"
            >
              RESET DATA
            </button>
          )}
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="p-2 border-b border-[#26334A] bg-[#0D1420] flex items-center gap-2 text-xs">
        <div className="relative flex-1">
          <Search size={13} className="absolute left-2.5 top-2.5 text-[#8994A8]" />
          <input
            type="text"
            placeholder="Filter by city or shipment ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-[#15202E] border border-[#26334A] rounded px-8 py-1.5 font-mono text-xs text-[#E8ECF2] placeholder-[#8994A8] focus:outline-none focus:border-[#F0C443]"
          />
        </div>

        {candidates.length > 0 && (
          <button
            onClick={onSelectAll}
            className="font-mono text-[11px] text-[#8994A8] hover:text-[#F0C443] px-2 py-1"
          >
            {selectedCount === candidates.length ? 'DESELECT ALL' : 'SELECT ALL'}
          </button>
        )}
      </div>

      {/* Feedback Alerts */}
      {dispatchError && (
        <div className="m-3 p-3 rounded bg-[rgba(194,76,76,0.15)] border border-[#C24C4C] text-[#C24C4C] text-xs font-mono flex items-center gap-2">
          <AlertCircle size={15} className="shrink-0" />
          <span>{dispatchError}</span>
        </div>
      )}

      {dispatchResult && (
        <div className="m-3 p-3 rounded bg-[rgba(62,166,98,0.15)] border border-[#3EA662] text-[#3EA662] text-xs font-mono flex items-center gap-2">
          <CheckCircle2 size={15} className="shrink-0" />
          <div>
            <p className="font-bold">{dispatchResult.message}</p>
            <p className="text-[10px] text-[#8994A8]">
              Assigned {dispatchResult.assignedCount} cargo items to vehicle.
            </p>
          </div>
        </div>
      )}

      {/* Candidate Rows Container */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#26334A]">
        {filteredCandidates.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-[#8994A8] text-xs p-6 text-center font-mono">
            <Info size={28} className="mb-2 opacity-50" />
            <p>No shipments fall within current detour radius.</p>
            <p className="text-[11px] text-[#8994A8] mt-1">Try increasing Max Detour slider.</p>
          </div>
        ) : (
          filteredCandidates.map((c) => {
            const isSelected = selectedIds.includes(c.id);

            const badgeStyle =
              c.colorCode === 'green'
                ? 'badge-go'
                : c.colorCode === 'yellow'
                ? 'badge-caution'
                : 'badge-stop';

            const totalDetour = (c.pickup_detour_km + c.delivery_detour_km).toFixed(1);

            return (
              <div
                key={c.id}
                onClick={() => onToggleSelect(c.id)}
                className={`p-3 transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                  isSelected ? 'selected-candidate-row' : 'hover:bg-[#1C2A3B]'
                }`}
              >
                {/* Left: Checkbox + Square Badge + Route Info */}
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => {}}
                    className="mt-1 w-4 h-4 rounded-sm border-[#26334A] bg-[#0D1420] accent-[#F0C443] cursor-pointer"
                  />

                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      {/* Square Signal Badge (Signage aesthetic) */}
                      <span className={`badge-square ${badgeStyle}`}>
                        {c.score}
                      </span>
                      <span className="font-mono text-xs font-semibold text-[#E8ECF2] flex items-center gap-1">
                        {c.pickup_location_name}
                        <ArrowRight size={11} className="text-[#8994A8]" />
                        {c.delivery_location_name}
                      </span>
                    </div>

                    <div className="font-mono text-[11px] text-[#8994A8] flex items-center gap-3">
                      <span>ID: <strong className="text-[#E8ECF2]">SH-{c.id.substring(0, 4)}</strong></span>
                      <span>DETOUR: <strong className="text-[#E8ECF2]">+{totalDetour}km</strong></span>
                      <span>PAYLOAD: <strong className="text-[#E8ECF2]">{c.weight_kg}kg / {c.volume_m3}m³</strong></span>
                    </div>
                  </div>
                </div>

                {/* Right: Assumed Profit Waybill Display */}
                <div className="text-right font-mono">
                  <div className="text-xs font-bold text-[#3EA662]">
                    ₹{c.assumed_profit?.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-[#8994A8]">PROFIT PROXY</div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Sticky Bottom Dispatch Action CTA */}
      <div className="p-3 border-t border-[#26334A] bg-[#15202E] sticky bottom-0">
        <button
          onClick={onDispatch}
          disabled={selectedCount === 0 || dispatching}
          className="btn-go w-full py-2.5 text-xs font-bold font-mono tracking-wide uppercase"
        >
          <Send size={15} />
          {dispatching ? 'DISPATCHING TRANSACTION...' : `DISPATCH SELECTED (${selectedCount})`}
        </button>
      </div>
    </div>
  );
}
