"use client";

import { useMemo } from 'react';
import Link from 'next/link';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { toast } from 'sonner';
import {
  formatDateTime,
  formatDayKey,
  getTzShortLabel,
  zonedWallTimeToIso,
  getWallParts,
} from '../../lib/datetime';
import { useClock } from '../../hooks/useClock';
import { useThreats } from '../../hooks/useThreats';

export default function Dashboard() {
  const { threats, preferences, simulateAttack } = useThreats();
  const { mounted, now, clockSettings, resolvedZone } = useClock();

  const visibleThreats = useMemo(
    () =>
      preferences.hideSimulated
        ? threats.filter((t) => t.analysisSource !== 'simulation')
        : threats,
    [threats, preferences.hideSimulated],
  );

  const metrics = useMemo(() => {
    const refMs = now ? now.getTime() : 0;
    const dayMs = 24 * 60 * 60 * 1000;
    const last24h = refMs
      ? visibleThreats.filter((t) => {
          const diff = refMs - new Date(t.timestamp).getTime();
          return diff >= 0 && diff <= dayMs;
        }).length
      : 0;
    const prev24h = refMs
      ? visibleThreats.filter((t) => {
          const age = refMs - new Date(t.timestamp).getTime();
          return age > dayMs && age <= dayMs * 2;
        }).length
      : 0;
    const deltaPct =
      prev24h > 0 ? Math.round(((last24h - prev24h) / prev24h) * 100) : null;

    const malicious = visibleThreats.filter((t) => t.classification === 'Malicious').length;
    const suspicious = visibleThreats.filter((t) => t.classification === 'Suspicious').length;
    const benign = visibleThreats.filter((t) => t.classification === 'Benign').length;

    return {
      total: visibleThreats.length,
      last24h,
      deltaPct,
      malicious,
      suspicious,
      benign,
      avgConfidence: visibleThreats.length
        ? Math.round(
            visibleThreats.reduce((acc, t) => acc + t.confidenceScore, 0) /
              visibleThreats.length,
          )
        : 0,
      activeCases: visibleThreats.filter(
        (t) => t.status === 'Open' || t.status === 'Investigating',
      ).length,
      uniqueIocs: new Set(visibleThreats.flatMap((t) => t.indicators)).size,
    };
  }, [visibleThreats, now]);

  const trendData = useMemo(() => {
    const refDate = now ?? new Date();
    const refWall = getWallParts(refDate, resolvedZone);
    const data = [];
    for (let i = 6; i >= 0; i--) {
      const middayIso = zonedWallTimeToIso(
        refWall.year,
        refWall.month,
        refWall.day - i,
        12,
        0,
        0,
        resolvedZone,
      );
      const dayKey = formatDayKey(middayIso, resolvedZone);
      const dayLabel = dayKey.slice(5, 10);
      const dayThreats = visibleThreats.filter(
        (t) => formatDayKey(t.timestamp, resolvedZone) === dayKey,
      );
      data.push({
        day: dayLabel,
        malicious: dayThreats.filter((t) => t.classification === 'Malicious').length,
        suspicious: dayThreats.filter((t) => t.classification === 'Suspicious').length,
        benign: dayThreats.filter((t) => t.classification === 'Benign').length,
      });
    }
    return data;
  }, [visibleThreats, now, resolvedZone]);

  const activeTzLabel = mounted && now ? getTzShortLabel(now, resolvedZone) : 'UTC';

  const topIndicators = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of visibleThreats) {
      for (const ioc of t.indicators) {
        counts.set(ioc, (counts.get(ioc) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [visibleThreats]);

  const topMitre = useMemo(() => {
    const map = new Map<string, { id: string; name: string; tactic: string; count: number }>();
    for (const t of visibleThreats) {
      for (const m of t.mitreTechniques ?? []) {
        const existing = map.get(m.techniqueId);
        if (existing) {
          existing.count += 1;
        } else {
          map.set(m.techniqueId, {
            id: m.techniqueId,
            name: m.techniqueName,
            tactic: m.tactic,
            count: 1,
          });
        }
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [visibleThreats]);

  const severityBadge = (classification: string) => {
    if (classification === 'Malicious') return 'ui-badge ui-badge-danger';
    if (classification === 'Suspicious') return 'ui-badge ui-badge-warning';
    return 'ui-badge ui-badge-success';
  };

  const severityDot = (classification: string) => {
    if (classification === 'Malicious') return 'bg-[var(--danger)]';
    if (classification === 'Suspicious') return 'bg-[var(--warning)]';
    return 'bg-[var(--success)]';
  };

  const handleSimulate = async () => {
    await simulateAttack();
    toast.success('Added 3 sample cases (tagged SIM).');
  };

  const pct = (value: number) =>
    metrics.total > 0 ? Math.round((value / metrics.total) * 100) : 0;

  return (
    <div className="space-y-6 pb-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="ui-page-title">Command Overview</h1>
          <p className="ui-page-subtitle">
            Monitor recent cases, severity trends, and extracted indicators over the last 7 days
            {preferences.hideSimulated ? ' (live events only).' : '.'}
          </p>
        </div>
        <div className="flex items-center gap-2 no-print">
          <button
            type="button"
            onClick={() => void handleSimulate()}
            className="ui-btn-secondary"
          >
            Load sample data
          </button>
          <Link href="/analyzer" className="ui-btn-primary">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Analyze artifact
          </Link>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="ui-card p-5">
          <div className="flex items-center justify-between">
            <span className="ui-label">Total cases</span>
            <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="text-[28px] font-semibold tracking-tight text-[var(--text-primary)] tabular leading-none">
              {metrics.total}
            </span>
            <span className="text-[12px] text-[var(--text-muted)] tabular">
              {metrics.last24h} in 24h
            </span>
          </div>
          <p className="mt-2.5 text-[12px] text-[var(--text-muted)]">
            {metrics.deltaPct !== null
              ? `${metrics.deltaPct >= 0 ? '+' : ''}${metrics.deltaPct}% vs previous 24h`
              : 'No prior 24h baseline yet'}
          </p>
        </div>

        <Link
          href="/cases?severity=Malicious"
          className="ui-card p-5 hover:border-[var(--border-strong)] transition-colors block"
        >
          <div className="flex items-center justify-between">
            <span className="ui-label">Malicious</span>
            <span className="w-2 h-2 rounded-full bg-[var(--danger)]" />
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="text-[28px] font-semibold tracking-tight text-[var(--text-primary)] tabular leading-none">
              {metrics.malicious}
            </span>
            <span className="text-[12px] text-[var(--danger-text)] tabular font-medium">
              {pct(metrics.malicious)}%
            </span>
          </div>
          <div className="mt-3 h-1.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--danger)] transition-all"
              style={{ width: `${pct(metrics.malicious)}%` }}
            />
          </div>
        </Link>

        <div className="ui-card p-5">
          <div className="flex items-center justify-between">
            <span className="ui-label">Average confidence</span>
            <span className="w-2 h-2 rounded-full bg-[var(--accent-secondary)]" />
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="text-[28px] font-semibold tracking-tight text-[var(--text-primary)] tabular leading-none">
              {metrics.avgConfidence}%
            </span>
            <span className="text-[12px] text-[var(--text-muted)] tabular">
              {metrics.uniqueIocs} IOCs
            </span>
          </div>
          <div className="mt-3 h-1.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--accent-secondary)] transition-all"
              style={{ width: `${metrics.avgConfidence}%` }}
            />
          </div>
        </div>

        <Link
          href="/cases?status=Open"
          className="ui-card p-5 hover:border-[var(--border-strong)] transition-colors block"
        >
          <div className="flex items-center justify-between">
            <span className="ui-label">Open &amp; investigating</span>
            <span className="w-2 h-2 rounded-full bg-[var(--warning)]" />
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="text-[28px] font-semibold tracking-tight text-[var(--text-primary)] tabular leading-none">
              {metrics.activeCases}
            </span>
            <span className="text-[12px] text-[var(--text-muted)] tabular">
              {pct(metrics.activeCases)}% active
            </span>
          </div>
          <div className="mt-3 h-1.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--warning)] transition-all"
              style={{ width: `${pct(metrics.activeCases)}%` }}
            />
          </div>
        </Link>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-8 ui-card flex flex-col">
          <div className="ui-card-header">
            <div>
              <h2 className="ui-card-title">Case volume (last 7 days)</h2>
            </div>
            <div className="hidden sm:flex items-center gap-4 text-[12px] text-[var(--text-muted)]">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#EF4444]" /> Malicious
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#F59E0B]" /> Suspicious
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#22C55E]" /> Benign
              </span>
            </div>
          </div>
          <div className="p-5 h-64">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={220}>
              <BarChart data={trendData} barCategoryGap="32%">
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="var(--border-subtle)"
                  vertical={false}
                />
                <XAxis
                  dataKey="day"
                  stroke="var(--text-muted)"
                  fontSize={11}
                  tickLine={false}
                  axisLine={{ stroke: 'var(--border-subtle)' }}
                />
                <YAxis
                  allowDecimals={false}
                  stroke="var(--text-muted)"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'var(--accent-soft)' }}
                  contentStyle={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-strong)',
                    borderRadius: 'var(--radius-active)',
                    color: 'var(--text-primary)',
                    fontSize: '12px',
                    boxShadow: 'var(--shadow-overlay)',
                  }}
                />
                <Bar dataKey="malicious" stackId="a" fill="#EF4444" name="Malicious" radius={[0, 0, 0, 0]} />
                <Bar dataKey="suspicious" stackId="a" fill="#F59E0B" name="Suspicious" radius={[0, 0, 0, 0]} />
                <Bar dataKey="benign" stackId="a" fill="#22C55E" name="Benign" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-4 ui-card flex flex-col">
          <div className="ui-card-header">
            <h2 className="ui-card-title">Severity breakdown</h2>
            <span className="text-[12px] text-[var(--text-muted)] tabular">
              {metrics.total} total
            </span>
          </div>
          <div className="p-5 flex-1 flex flex-col justify-between gap-5">
            {metrics.total === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 py-8">
                <div className="w-10 h-10 rounded-full bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--text-muted)] mb-1">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.6} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                </div>
                <p className="text-[13px] font-medium text-[var(--text-primary)]">
                  No severity data yet
                </p>
                <p className="text-[12px] text-[var(--text-muted)]">
                  Analyze an artifact or load sample data to populate charts.
                </p>
              </div>
            ) : (
              <>
                <div className="h-2.5 w-full rounded-full flex bg-[var(--bg-elevated)] overflow-hidden">
                  {metrics.malicious > 0 && (
                    <div
                      className="h-full bg-[#EF4444]"
                      style={{ width: `${(metrics.malicious / metrics.total) * 100}%` }}
                    />
                  )}
                  {metrics.suspicious > 0 && (
                    <div
                      className="h-full bg-[#F59E0B]"
                      style={{ width: `${(metrics.suspicious / metrics.total) * 100}%` }}
                    />
                  )}
                  {metrics.benign > 0 && (
                    <div
                      className="h-full bg-[#22C55E]"
                      style={{ width: `${(metrics.benign / metrics.total) * 100}%` }}
                    />
                  )}
                </div>

                <div className="space-y-3 text-[13px]">
                  {[
                    { label: 'Malicious', count: metrics.malicious, dot: 'bg-[#EF4444]' },
                    { label: 'Suspicious', count: metrics.suspicious, dot: 'bg-[#F59E0B]' },
                    { label: 'Benign', count: metrics.benign, dot: 'bg-[#22C55E]' },
                  ].map((row) => (
                    <div key={row.label} className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-[var(--text-body)]">
                        <span className={`w-2 h-2 rounded-full ${row.dot}`} />
                        {row.label}
                      </span>
                      <span className="tabular font-medium text-[var(--text-primary)]">
                        {row.count}{' '}
                        <span className="text-[var(--text-muted)] font-normal">
                          ({pct(row.count)}%)
                        </span>
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-4 border-t border-[var(--border-subtle)] text-[12px] text-[var(--text-muted)] flex justify-between">
                  <span>Contained or closed</span>
                  <span className="text-[var(--text-primary)] font-medium tabular">
                    {metrics.total - metrics.activeCases} / {metrics.total}
                  </span>
                </div>
              </>
            )}
          </div>
        </section>
      </div>

      {/* Lower Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-8 ui-card overflow-hidden flex flex-col">
          <div className="ui-card-header">
            <h2 className="ui-card-title">Recent docket activity</h2>
            <Link
              href="/cases"
              className="text-[12px] font-medium text-[var(--accent-text)] hover:underline no-print"
            >
              View all →
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="ui-table">
              <thead>
                <tr>
                  <th>Case ID</th>
                  <th>Severity</th>
                  <th>Summary</th>
                  <th>Status</th>
                  <th>Timestamp ({activeTzLabel})</th>
                  <th className="text-right no-print">Action</th>
                </tr>
              </thead>
              <tbody>
                {visibleThreats.slice(0, 8).map((threat) => (
                  <tr key={threat.id}>
                    <td className="whitespace-nowrap font-mono text-[12px] text-[var(--text-primary)]">
                      <span className="inline-flex items-center gap-1.5">
                        {threat.id}
                        {threat.analysisSource === 'simulation' && (
                          <span className="px-1.5 py-0.5 text-[10px] font-sans font-medium rounded-full bg-[var(--bg-hover)] text-[var(--text-secondary)]">
                            Sample
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="whitespace-nowrap">
                      <span className={severityBadge(threat.classification)}>
                        <span className={`w-1.5 h-1.5 rounded-full ${severityDot(threat.classification)}`} />
                        {threat.classification}
                      </span>
                    </td>
                    <td className="max-w-[210px] truncate text-[var(--text-primary)]">
                      {threat.threatType}
                    </td>
                    <td className="whitespace-nowrap text-[12px] text-[var(--text-secondary)]">
                      {threat.status}
                    </td>
                    <td className="whitespace-nowrap font-mono text-[12px] text-[var(--text-muted)] tabular">
                      {formatDateTime(threat.timestamp, clockSettings)}
                    </td>
                    <td className="whitespace-nowrap text-right no-print">
                      <Link
                        href={`/cases?id=${encodeURIComponent(threat.id)}`}
                        className="text-[12px] font-medium text-[var(--accent-text)] hover:underline"
                      >
                        Inspect
                      </Link>
                    </td>
                  </tr>
                ))}
                {visibleThreats.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-12 text-center">
                      <p className="text-[13px] font-medium text-[var(--text-primary)]">
                        No cases in the docket yet
                      </p>
                      <p className="text-[12px] text-[var(--text-muted)] mt-1 mb-4">
                        Start by analyzing a suspicious URL, log, or file, or load 3 sample cases.
                      </p>
                      <div className="inline-flex gap-2 no-print">
                        <Link href="/analyzer" className="ui-btn-primary h-8 text-[12px]">
                          Analyze artifact
                        </Link>
                        <button
                          type="button"
                          onClick={() => void handleSimulate()}
                          className="ui-btn-secondary h-8 text-[12px]"
                        >
                          Load sample data
                        </button>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-4 ui-card flex flex-col">
          <div className="ui-card-header">
            <h2 className="ui-card-title">Top indicators &amp; techniques</h2>
          </div>
          <div className="p-5 space-y-5 flex-1">
            <div>
              <div className="ui-label mb-2.5">Observed IOCs</div>
              {topIndicators.length === 0 ? (
                <p className="text-[12px] text-[var(--text-muted)]">
                  No indicators extracted yet.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {topIndicators.map(([ioc, count]) => (
                    <Link
                      key={ioc}
                      href={`/cases?q=${encodeURIComponent(ioc)}`}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-active)] bg-[var(--bg-input)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] transition-colors text-[12px] font-mono"
                    >
                      <span className="text-[var(--accent-secondary)] truncate">{ioc}</span>
                      <span className="text-[var(--text-muted)] tabular shrink-0">×{count}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-4">
              <div className="ui-label mb-2.5">MITRE ATT&amp;CK hits</div>
              {topMitre.length === 0 ? (
                <p className="text-[12px] text-[var(--text-muted)]">
                  No technique mappings recorded yet.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {topMitre.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-active)] bg-[var(--bg-input)] border border-[var(--border-subtle)] text-[12px]"
                    >
                      <div className="min-w-0 truncate">
                        <span className="font-mono font-medium text-[var(--accent-text)]">
                          {m.id}
                        </span>
                        <span className="text-[var(--text-body)] ml-1.5">{m.name}</span>
                      </div>
                      <span className="font-mono text-[var(--text-muted)] tabular shrink-0">
                        {m.count}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
