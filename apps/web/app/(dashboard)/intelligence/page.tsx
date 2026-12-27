"use client";

import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useThreats } from '../../../hooks/useThreats';
import { formatDateOnly, formatDateTime, getTzShortLabel } from '../../../lib/datetime';

type IntelItem = {
  id: string;
  title: string;
  link: string;
  source: string;
  publishedAt: string;
  summary: string;
  indicators: string[];
};

type IntelResponse = {
  fetchedAt: string;
  items: IntelItem[];
  sources: { name: string; status: 'ok' | 'error'; count: number }[];
  degraded: boolean;
};

export default function IntelligencePage() {
  const { threats, clockSettings } = useThreats();
  const [data, setData] = useState<IntelResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('');

  const knownCaseIocs = useMemo(() => {
    const set = new Set<string>();
    for (const t of threats) {
      for (const ioc of t.indicators) {
        set.add(ioc.toLowerCase());
      }
    }
    return set;
  }, [threats]);

  const fetchFeed = useCallback(async (force = false) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/intel${force ? '?refresh=1' : ''}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as IntelResponse;
      setData(json);
      if (force) toast.success(`Refreshed ${json.items.length} advisories.`);
    } catch {
      setError('Unable to reach live threat advisory feeds.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchFeed(false);
  }, [fetchFeed]);

  const filteredItems = useMemo(() => {
    const items = data?.items ?? [];
    const q = filter.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.source.toLowerCase().includes(q) ||
        item.indicators.some((i) => i.toLowerCase().includes(q)),
    );
  }, [data, filter]);

  return (
    <div className="space-y-4 pb-8">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-3 border-b border-[#26303D]">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-white">
            Threat Intelligence Advisories
          </h1>
          <p className="text-[11px] font-mono text-[#7E8B9B] mt-0.5">
            FEEDS: CISA &amp; BLEEPINGCOMPUTER · AUTO-CORRELATED AGAINST {knownCaseIocs.size} WORKSPACE IOC(S)
          </p>
        </div>
        <button
          type="button"
          onClick={() => void fetchFeed(true)}
          disabled={loading}
          className="h-8 px-3.5 bg-[#0F62FE] hover:bg-[#0353E9] disabled:opacity-50 text-white text-[11px] font-mono font-semibold uppercase tracking-[0.06em] rounded-[2px] self-start md:self-auto no-print"
        >
          {loading ? 'SYNCING...' : 'REFRESH FEEDS'}
        </button>
      </div>

      {/* Status + filter bar */}
      <div className="soc-panel p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-3 text-[11px] font-mono">
          {(data?.sources ?? []).map((src) => (
            <span key={src.name} className="flex items-center gap-1.5 text-[#D0D8E2]">
              <span
                className={`w-2 h-2 ${
                  src.status === 'ok' ? 'bg-[#24A148]' : 'bg-[#DA1E28]'
                }`}
              />
              {src.name.toUpperCase()} ({src.count})
            </span>
          ))}
          {!data && !loading && (
            <span className="text-[#7E8B9B]">FEED TELEMETRY UNAVAILABLE</span>
          )}
        </div>
        <input
          type="text"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter CVE, vendor, IOC, keyword..."
          className="w-full sm:w-64 h-8 bg-[#0B0F14] border border-[#26303D] px-3 text-xs font-mono text-white focus:outline-none focus:border-[#0F62FE]"
        />
      </div>

      {error && (
        <div className="p-3 bg-[#F1C21B]/10 border border-[#F1C21B]/30 text-[#F1C21B] text-xs font-mono">
          DEGRADED: {error}
        </div>
      )}

      {/* Advisory Table / Feed */}
      <div className="soc-panel overflow-hidden">
        <div className="h-9 px-4 border-b border-[#26303D] bg-[#181F29] flex items-center justify-between">
          <span className="text-[11px] font-mono font-semibold uppercase tracking-[0.08em] text-[#E6EBF1]">
            Advisory Stream ({filteredItems.length})
          </span>
          {data?.fetchedAt && (
            <span className="text-[10px] font-mono text-[#7E8B9B] tabular">
              SYNCED: {formatDateTime(data.fetchedAt, clockSettings)}{' '}
              {getTzShortLabel(new Date(data.fetchedAt), clockSettings.timezone)}
            </span>
          )}
        </div>

        {loading ? (
          <div className="p-8 text-center font-mono text-xs text-[#7E8B9B] animate-pulse">
            &gt; polling allowlisted advisory feeds...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-10 text-center font-mono text-xs text-[#7E8B9B]">
            {data?.items.length
              ? 'NO ADVISORIES MATCH FILTER'
              : 'NO ADVISORIES LOADED — RETRY WHEN ONLINE'}
          </div>
        ) : (
          <div className="divide-y divide-[#1C2430]">
            {filteredItems.map((item) => {
              const matchedIocs = item.indicators.filter((ioc) =>
                knownCaseIocs.has(ioc.toLowerCase()),
              );
              return (
                <a
                  key={item.id}
                  href={item.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block p-4 hover:bg-[#181F29] transition-colors group"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-1.5">
                    <span className="text-[10px] font-mono uppercase tracking-[0.08em] text-[#4589FF] font-semibold">
                      {item.source}
                    </span>
                    <span className="text-[10px] font-mono text-[#7E8B9B] tabular">
                      {formatDateOnly(item.publishedAt, clockSettings)}
                    </span>
                  </div>
                  <h2 className="text-sm font-semibold text-white group-hover:text-[#4589FF] transition-colors">
                    {item.title}
                  </h2>
                  {item.summary && (
                    <p className="text-xs text-[#9AA6B5] mt-1 leading-relaxed">
                      {item.summary}
                    </p>
                  )}
                  {item.indicators.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2.5">
                      {item.indicators.map((ioc) => {
                        const isMatch = matchedIocs.includes(ioc);
                        return (
                          <span
                            key={ioc}
                            className={`px-2 py-0.5 font-mono text-[10px] border ${
                              isMatch
                                ? 'bg-[#DA1E28]/20 border-[#DA1E28]/60 text-[#FA4D56] font-bold'
                                : 'bg-[#0B0F14] border-[#26303D] text-[#08BDBA]'
                            }`}
                          >
                            {isMatch ? `MATCH: ${ioc}` : ioc}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </a>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
