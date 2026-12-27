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
    const refMs = now ? now.getTime() : Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const last24h = visibleThreats.filter(
      (t) => {
        const diff = refMs - new Date(t.timestamp).getTime();
        return diff >= 0 && diff <= dayMs;
      },
    ).length;
    const prev24h = visibleThreats.filter((t) => {
      const age = refMs - new Date(t.timestamp).getTime();
      return age > dayMs && age <= dayMs * 2;
    }).length;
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

  const severityTag = (classification: string) => {
    if (classification === 'Malicious') {
      return 'bg-[#DA1E28]/15 text-[#FA4D56] border-[#DA1E28]/50';
    }
    if (classification === 'Suspicious') {
      return 'bg-[#FF832B]/15 text-[#FF9D57] border-[#FF832B]/50';
    }
    return 'bg-[#24A148]/15 text-[#42BE65] border-[#24A148]/50';
  };

  const handleSimulate = async () => {
    await simulateAttack();
    toast.success('Ingested 3 simulated offense events (tagged SIM).');
  };

  const pct = (value: number) =>
    metrics.total > 0 ? Math.round((value / metrics.total) * 100) : 0;

  return (
    <div className="space-y-4 pb-8">
      {/* Operational Header Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-3 border-b border-[#26303D]">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-white">
            Security Operations Command Overview
          </h1>
          <p className="text-[11px] font-mono text-[#7E8B9B] mt-0.5">
            WINDOW: LAST 7 DAYS · INDEXED INDICATORS: {metrics.uniqueIocs} · FILTER:{' '}
            {preferences.hideSimulated ? 'LIVE ONLY' : 'ALL SOURCES'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 no-print">
          <Link
            href="/analyzer"
            className="h-8 px-3.5 bg-[#0F62FE] hover:bg-[#0353E9] text-white text-[11px] font-mono uppercase tracking-[0.06em] font-semibold rounded-[2px] flex items-center gap-1.5 transition-colors"
          >
            + Analyze Artifact
          </Link>
          <button
            type="button"
            onClick={() => void handleSimulate()}
            className="h-8 px-3.5 bg-[#12171F] hover:bg-[#181F29] text-[#D0D8E2] border border-[#384658] text-[11px] font-mono uppercase tracking-[0.06em] rounded-[2px] transition-colors"
          >
            Run Simulation
          </button>
        </div>
      </div>

      {/* Flush Hairline KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-[#12171F] border border-[#26303D] divide-x divide-y lg:divide-y-0 divide-[#26303D]">
        <div className="p-4 border-l-2 border-l-[#0F62FE]">
          <div className="soc-label">Total Indexed Events</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl md:text-3xl font-semibold text-white font-mono tabular">
              {metrics.total}
            </span>
            <span className="text-[10px] font-mono text-[#7E8B9B] tabular">
              24H: {metrics.last24h}
            </span>
          </div>
          <div className="mt-1.5 text-[10px] font-mono text-[#7E8B9B]">
            {metrics.deltaPct !== null
              ? `${metrics.deltaPct >= 0 ? '+' : ''}${metrics.deltaPct}% vs prior 24h`
              : 'No prior 24h baseline'}
          </div>
        </div>

        <Link href="/cases?severity=Malicious" className="p-4 border-l-2 border-l-[#DA1E28] hover:bg-[#181F29] transition-colors block">
          <div className="soc-label">Critical / Malicious</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl md:text-3xl font-semibold text-[#FA4D56] font-mono tabular">
              {metrics.malicious}
            </span>
            <span className="text-[10px] font-mono text-[#FA4D56] tabular">
              {pct(metrics.malicious)}%
            </span>
          </div>
          <div className="mt-2 h-1 bg-[#1C2430]">
            <div
              className="h-full bg-[#DA1E28]"
              style={{ width: `${pct(metrics.malicious)}%` }}
            />
          </div>
        </Link>

        <div className="p-4 border-l-2 border-l-[#08BDBA]">
          <div className="soc-label">Mean Confidence Score</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl md:text-3xl font-semibold text-white font-mono tabular">
              {metrics.avgConfidence}%
            </span>
            <span className="text-[10px] font-mono text-[#08BDBA]">
              {metrics.uniqueIocs} IOCs
            </span>
          </div>
          <div className="mt-2 h-1 bg-[#1C2430]">
            <div
              className="h-full bg-[#08BDBA]"
              style={{ width: `${metrics.avgConfidence}%` }}
            />
          </div>
        </div>

        <Link href="/cases?status=Open" className="p-4 border-l-2 border-l-[#FF832B] hover:bg-[#181F29] transition-colors block">
          <div className="soc-label">Active Offenses</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl md:text-3xl font-semibold text-white font-mono tabular">
              {metrics.activeCases}
            </span>
            <span className="text-[10px] font-mono text-[#FF9D57]">
              OPEN / INV
            </span>
          </div>
          <div className="mt-2 h-1 bg-[#1C2430]">
            <div
              className="h-full bg-[#FF832B]"
              style={{ width: `${pct(metrics.activeCases)}%` }}
            />
          </div>
        </Link>
      </div>

      {/* Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Stacked Ingestion Timeline */}
        <section className="lg:col-span-8 soc-panel flex flex-col">
          <div className="h-9 px-4 border-b border-[#26303D] bg-[#181F29] flex items-center justify-between">
            <h2 className="text-[11px] font-mono font-semibold uppercase tracking-[0.08em] text-[#E6EBF1]">
              Event Ingestion Timeline (7D Stacked by Severity)
            </h2>
            <div className="hidden sm:flex items-center gap-3 text-[10px] font-mono text-[#7E8B9B]">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 bg-[#DA1E28]" /> MAL
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 bg-[#FF832B]" /> SUS
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 bg-[#24A148]" /> BEN
              </span>
            </div>
          </div>
          <div className="p-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trendData} barCategoryGap="28%">
                <CartesianGrid strokeDasharray="2 2" stroke="var(--border-subtle)" vertical={false} />
                <XAxis
                  dataKey="day"
                  stroke="var(--text-muted)"
                  fontSize={10}
                  tickLine={false}
                  axisLine={{ stroke: 'var(--border-main)' }}
                  style={{ fontFamily: 'monospace' }}
                />
                <YAxis
                  allowDecimals={false}
                  stroke="var(--text-muted)"
                  fontSize={10}
                  tickLine={false}
                  axisLine={false}
                  style={{ fontFamily: 'monospace' }}
                />
                <Tooltip
                  cursor={{ fill: 'var(--accent-soft)' }}
                  contentStyle={{
                    backgroundColor: 'var(--bg-sidebar)',
                    borderColor: 'var(--border-strong)',
                    borderRadius: 'var(--radius-active)',
                    color: 'var(--text-primary)',
                    fontSize: '11px',
                    fontFamily: 'monospace',
                  }}
                />
                <Bar dataKey="malicious" stackId="a" fill="#DA1E28" name="Malicious" />
                <Bar dataKey="suspicious" stackId="a" fill="#FF832B" name="Suspicious" />
                <Bar dataKey="benign" stackId="a" fill="#24A148" name="Benign" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Severity Distribution Matrix */}
        <section className="lg:col-span-4 soc-panel flex flex-col">
          <div className="h-9 px-4 border-b border-[#26303D] bg-[#181F29] flex items-center justify-between">
            <h2 className="text-[11px] font-mono font-semibold uppercase tracking-[0.08em] text-[#E6EBF1]">
              Severity Distribution
            </h2>
            <span className="text-[10px] font-mono text-[#7E8B9B] tabular">
              N={metrics.total}
            </span>
          </div>
          <div className="p-4 flex-1 flex flex-col justify-between gap-4">
            {metrics.total === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 py-8">
                <p className="text-xs font-mono text-[#7E8B9B]">NO TELEMETRY RECORDED</p>
                <Link
                  href="/analyzer"
                  className="text-[11px] font-mono text-[#4589FF] hover:underline"
                >
                  &gt; Launch Artifact Analyzer
                </Link>
              </div>
            ) : (
              <>
                {/* Segmented bar */}
                <div>
                  <div className="h-4 w-full flex bg-[#0B0F14] border border-[#26303D] overflow-hidden">
                    {metrics.malicious > 0 && (
                      <div
                        className="h-full bg-[#DA1E28]"
                        style={{ width: `${(metrics.malicious / metrics.total) * 100}%` }}
                      />
                    )}
                    {metrics.suspicious > 0 && (
                      <div
                        className="h-full bg-[#FF832B]"
                        style={{ width: `${(metrics.suspicious / metrics.total) * 100}%` }}
                      />
                    )}
                    {metrics.benign > 0 && (
                      <div
                        className="h-full bg-[#24A148]"
                        style={{ width: `${(metrics.benign / metrics.total) * 100}%` }}
                      />
                    )}
                  </div>
                </div>

                {/* Breakdown rows */}
                <div className="divide-y divide-[#1C2430] border-t border-b border-[#1C2430] text-xs font-mono">
                  {[
                    { label: 'CRITICAL / MALICIOUS', count: metrics.malicious, color: 'bg-[#DA1E28]', text: 'text-[#FA4D56]' },
                    { label: 'HIGH / SUSPICIOUS', count: metrics.suspicious, color: 'bg-[#FF832B]', text: 'text-[#FF9D57]' },
                    { label: 'LOW / BENIGN', count: metrics.benign, color: 'bg-[#24A148]', text: 'text-[#42BE65]' },
                  ].map((row) => (
                    <div key={row.label} className="py-2.5 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-[10px] text-[#C2CCD8]">
                        <span className={`w-2 h-2 ${row.color}`} />
                        {row.label}
                      </span>
                      <span className={`tabular font-semibold ${row.text}`}>
                        {row.count}{' '}
                        <span className="text-[#7E8B9B] font-normal">({pct(row.count)}%)</span>
                      </span>
                    </div>
                  ))}
                </div>

                <div className="text-[10px] font-mono text-[#7E8B9B] flex justify-between">
                  <span>CLOSED / CONTAINED</span>
                  <span className="text-[#E6EBF1] tabular">
                    {metrics.total - metrics.activeCases} / {metrics.total}
                  </span>
                </div>
              </>
            )}
          </div>
        </section>
      </div>

      {/* Lower Operational Row: Offenses Queue + Live IOC/MITRE Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Recent Offenses Table */}
        <section className="lg:col-span-8 soc-panel flex flex-col overflow-hidden">
          <div className="h-9 px-4 border-b border-[#26303D] bg-[#181F29] flex items-center justify-between">
            <h2 className="text-[11px] font-mono font-semibold uppercase tracking-[0.08em] text-[#E6EBF1]">
              Recent Offenses &amp; Incidents
            </h2>
            <Link
              href="/cases"
              className="text-[10px] font-mono uppercase tracking-[0.06em] text-[#4589FF] hover:text-white no-print"
            >
              Open Full Queue →
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#0E131A] border-b border-[#26303D] text-[10px] font-mono uppercase tracking-[0.08em] text-[#7E8B9B]">
                  <th className="px-3 py-2 font-semibold">Case ID</th>
                  <th className="px-3 py-2 font-semibold">Severity</th>
                  <th className="px-3 py-2 font-semibold">Threat Vector</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                  <th className="px-3 py-2 font-semibold">Timestamp ({activeTzLabel})</th>
                  <th className="px-3 py-2 font-semibold text-right no-print">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1C2430] text-xs">
                {visibleThreats.slice(0, 8).map((threat) => (
                  <tr key={threat.id} className="hover:bg-[#181F29] transition-colors">
                    <td className="px-3 py-2 whitespace-nowrap font-mono text-[#E6EBF1]">
                      <span className="inline-flex items-center gap-1.5">
                        {threat.id}
                        {threat.analysisSource === 'simulation' && (
                          <span className="px-1 py-0.2 text-[9px] font-mono bg-[#222B38] text-[#A8B3C2] border border-[#384658]">
                            SIM
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span
                        className={`inline-block px-1.5 py-0.5 text-[10px] font-mono uppercase font-semibold border rounded-[2px] ${severityTag(threat.classification)}`}
                      >
                        {threat.classification}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-[#D0D8E2] max-w-[200px] truncate">
                      {threat.threatType}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap font-mono text-[11px] text-[#A8B3C2]">
                      {threat.status.toUpperCase()}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap font-mono text-[11px] text-[#7E8B9B] tabular">
                      {formatDateTime(threat.timestamp, clockSettings)}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-right no-print">
                      <Link
                        href={`/cases?id=${encodeURIComponent(threat.id)}`}
                        className="text-[11px] font-mono text-[#4589FF] hover:text-white uppercase"
                      >
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
                {visibleThreats.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center font-mono text-xs text-[#7E8B9B]">
                      QUEUE EMPTY — INGEST AN ARTIFACT OR RUN SIMULATION
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Live IOCs & MITRE ATT&CK Matrix Summary */}
        <section className="lg:col-span-4 soc-panel flex flex-col">
          <div className="h-9 px-4 border-b border-[#26303D] bg-[#181F29] flex items-center justify-between">
            <h2 className="text-[11px] font-mono font-semibold uppercase tracking-[0.08em] text-[#E6EBF1]">
              Top IOCs &amp; ATT&amp;CK Techniques
            </h2>
          </div>
          <div className="p-3.5 space-y-4 flex-1">
            <div>
              <div className="soc-label mb-2">Observed Indicators</div>
              {topIndicators.length === 0 ? (
                <p className="text-[11px] font-mono text-[#5C6A7B]">No indicators extracted yet.</p>
              ) : (
                <div className="space-y-1">
                  {topIndicators.map(([ioc, count]) => (
                    <Link
                      key={ioc}
                      href={`/cases?q=${encodeURIComponent(ioc)}`}
                      className="flex items-center justify-between gap-2 px-2 py-1 bg-[#0B0F14] border border-[#1C2430] hover:border-[#0F62FE] transition-colors text-[11px] font-mono"
                    >
                      <span className="text-[#08BDBA] truncate">{ioc}</span>
                      <span className="text-[#7E8B9B] tabular shrink-0">×{count}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            <div className="border-t border-[#1C2430] pt-3">
              <div className="soc-label mb-2">MITRE ATT&amp;CK Hits</div>
              {topMitre.length === 0 ? (
                <p className="text-[11px] font-mono text-[#5C6A7B]">No technique mappings yet.</p>
              ) : (
                <div className="space-y-1">
                  {topMitre.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-2 px-2 py-1.5 bg-[#0B0F14] border border-[#1C2430] text-[11px]"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-semibold text-[#4589FF]">{m.id}</span>
                        <span className="text-[#C2CCD8] ml-1.5 truncate">{m.name}</span>
                      </div>
                      <span className="font-mono text-[#7E8B9B] tabular shrink-0">{m.count}</span>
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
