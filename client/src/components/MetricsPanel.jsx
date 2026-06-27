import React from 'react';
import { Cpu, Zap, Database, Shield, Activity } from 'lucide-react';

export default function MetricsPanel({ metrics }) {
  if (!metrics) return null;

  return (
    <div className="glass-panel p-4 mb-4 grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
      <div className="flex items-center gap-3 glass-card">
        <div className="p-2 rounded-lg bg-blue-500/20 text-blue-400">
          <Zap size={18} />
        </div>
        <div>
          <p className="text-gray-400 font-medium">Search Latency</p>
          <p className="text-sm font-bold text-white font-mono">{metrics.queryLatencyMs || 0} ms</p>
        </div>
      </div>

      <div className="flex items-center gap-3 glass-card">
        <div className="p-2 rounded-lg bg-cyan-500/20 text-cyan-400">
          <Database size={18} />
        </div>
        <div>
          <p className="text-gray-400 font-medium">Route Cache</p>
          <p className="text-xs font-bold text-cyan-300 font-mono truncate max-w-[120px]">
            {metrics.routeSource || 'Live Cache'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3 glass-card">
        <div className="p-2 rounded-lg bg-emerald-500/20 text-emerald-400">
          <Shield size={18} />
        </div>
        <div>
          <p className="text-gray-400 font-medium">Concurrency Lock</p>
          <p className="text-xs font-bold text-emerald-400 font-mono">FOR UPDATE (Active)</p>
        </div>
      </div>

      <div className="flex items-center gap-3 glass-card">
        <div className="p-2 rounded-lg bg-purple-500/20 text-purple-400">
          <Activity size={18} />
        </div>
        <div>
          <p className="text-gray-400 font-medium">Directionality Filter</p>
          <p className="text-xs font-bold text-purple-300 font-mono">
            Dropped {metrics.backtrackingDroppedCount || 0} Backtracks
          </p>
        </div>
      </div>
    </div>
  );
}
