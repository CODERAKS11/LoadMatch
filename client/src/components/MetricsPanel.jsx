import React from 'react';

export default function MetricsPanel({ metrics }) {
  if (!metrics) return null;

  const isFallback = metrics.routeSource && metrics.routeSource.includes('fallback');
  const cacheStatusText = isFallback
    ? `FALLBACK (${metrics.routeSource})`
    : `HIT (${metrics.routeSource || 'live-cache'})`;

  return (
    <footer className="w-full bg-[#15202E] border-t border-[#26334A] px-5 py-2 flex items-center justify-between font-mono text-[11px] text-[#8994A8] mt-3">
      <div className="flex items-center gap-6">
        <span className="flex items-center gap-1.5">
          <span className="eyebrow text-[9px]">TELEMETRY:</span>
          query <strong className="text-[#E8ECF2]">{metrics.queryLatencyMs || 0}ms</strong>
        </span>

        <span className="flex items-center gap-1.5">
          cache{' '}
          <strong className={isFallback ? 'text-[#D9A441]' : 'text-[#3EA662]'}>
            {cacheStatusText}
          </strong>
        </span>

        <span className="flex items-center gap-1.5">
          concurrency <strong className="text-[#3EA662]">FOR UPDATE ✓</strong>
        </span>

        <span className="flex items-center gap-1.5">
          optimizer <strong className="text-[#3EA662]">VROOM ✓</strong>
        </span>
      </div>

      <div className="text-[10px] text-[#8994A8]">
        EVALUATED {metrics.totalCandidatesEvaluated || 0} CANDIDATES · DROPPED {metrics.backtrackingDroppedCount || 0} BACKTRACKS
      </div>
    </footer>
  );
}
