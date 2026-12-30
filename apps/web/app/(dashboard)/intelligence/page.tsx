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
      if (force) toast.success(`Refreshed ${json.items.length} briefings.`);
    } catch {
      setError('Unable to reach live intel briefing feeds.');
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
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="ui-page-title">Intel Briefings</h1>
          <p className="ui-page-subtitle">
            Live advisories from CISA and BleepingComputer, correlated against {knownCaseIocs.size} workspace indicator{knownCaseIocs.size === 1 ? '' : 's'}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void fetchFeed(true)}
          disabled={loading}
          className="ui-btn-primary self-start sm:self-auto no-print"
        >
          {loading ? 'Refreshing...' : 'Refresh feeds'}
        </button>
      </div>

      {/* Sources + Filter */}
      <div className="ui-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-4 text-[12px]">
          {(data?.sources ?? []).map((src) => (
            <span key={src.name} className="flex items-center gap-2 text-[var(--text-body)]">
              <span
                className={`w-2 h-2 rounded-full ${
                  src.status === 'ok' ? 'bg-[var(--success)]' : 'bg-[var(--danger)]'
                }`}
              />
              <span>{src.name}</span>
              <span className="text-[var(--text-muted)] tabular">({src.count})</span>
            </span>
          ))}
          {!data && !loading && (
            <span className="text-[var(--text-muted)]">Source status unavailable</span>
          )}
        </div>
        <input
          type="text"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter CVE, vendor, or keyword..."
          className="ui-input w-full sm:w-64"
        />
      </div>

      {error && (
        <div className="p-3.5 rounded-[var(--radius-active)] bg-[var(--warning-soft)] border border-[var(--warning-border)] text-[var(--warning-text)] text-[13px]">
          {error}
        </div>
      )}

      {/* Feed */}
      <div className="ui-card overflow-hidden">
        <div className="ui-card-header">
          <h2 className="ui-card-title">
            Briefing stream ({filteredItems.length})
          </h2>
          {data?.fetchedAt && (
            <span className="text-[11px] font-mono text-[var(--text-muted)] tabular">
              Updated {formatDateTime(data.fetchedAt, clockSettings)}{' '}
              {getTzShortLabel(new Date(data.fetchedAt), clockSettings.timezone)}
            </span>
          )}
        </div>

        {loading ? (
          <div className="py-14 flex flex-col items-center gap-3 text-[13px] text-[var(--text-muted)]">
            <span className="w-6 h-6 rounded-full border-2 border-[var(--border-strong)] border-t-[var(--accent)] animate-spin" />
            <span>Loading latest briefings...</span>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-14 text-center">
            <p className="text-[13px] font-medium text-[var(--text-primary)]">
              {data?.items.length
                ? 'No briefings match your filter'
                : 'No briefings loaded'}
            </p>
            <p className="text-[12px] text-[var(--text-muted)] mt-1">
              {data?.items.length
                ? 'Try clearing the search box.'
                : 'Check your connection and click Refresh feeds.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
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
                  className="block px-5 py-4 hover:bg-[var(--bg-elevated)] transition-colors group"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-1">
                    <span className="text-[12px] font-medium text-[var(--accent-text)]">
                      {item.source}
                    </span>
                    <span className="text-[11px] font-mono text-[var(--text-muted)] tabular">
                      {formatDateOnly(item.publishedAt, clockSettings)}
                    </span>
                  </div>
                  <h3 className="text-[14px] font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-text)] transition-colors leading-snug">
                    {item.title}
                  </h3>
                  {item.summary && (
                    <p className="text-[13px] text-[var(--text-secondary)] mt-1 leading-relaxed">
                      {item.summary}
                    </p>
                  )}
                  {item.indicators.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-3">
                      {item.indicators.map((ioc) => {
                        const isMatch = matchedIocs.includes(ioc);
                        return (
                          <span
                            key={ioc}
                            className={`px-2 py-0.5 rounded-full font-mono text-[11px] border ${
                              isMatch
                                ? 'bg-[var(--danger-soft)] border-[var(--danger-border)] text-[var(--danger-text)] font-medium'
                                : 'bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--accent-secondary)]'
                            }`}
                          >
                            {isMatch ? `Match: ${ioc}` : ioc}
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
