"use client";

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { defangIOC } from '@repo/shared';
import { useThreats } from '../../../hooks/useThreats';

type GraphNode = {
  id: string;
  label: string;
  kind: 'case' | 'ioc' | 'mitre';
  sublabel?: string;
  degree: number;
  x: number;
  y: number;
  severity?: 'Malicious' | 'Suspicious' | 'Benign';
};

type GraphEdge = {
  from: string;
  to: string;
};

export default function GraphPage() {
  const { threats } = useThreats();
  const [sharedOnly, setSharedOnly] = useState(true);
  const [includeMitre, setIncludeMitre] = useState(true);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const { nodes, edges, sharedCount, totalLinks } = useMemo(() => {
    const entityCases = new Map<string, { label: string; kind: 'ioc' | 'mitre'; cases: Set<string> }>();

    for (const t of threats) {
      for (const ioc of t.indicators) {
        const key = `ioc:${ioc.toLowerCase()}`;
        const existing = entityCases.get(key) ?? {
          label: defangIOC(ioc),
          kind: 'ioc' as const,
          cases: new Set<string>(),
        };
        existing.cases.add(t.id);
        entityCases.set(key, existing);
      }
      if (includeMitre) {
        for (const m of t.mitreTechniques ?? []) {
          const key = `mitre:${m.techniqueId}`;
          const existing = entityCases.get(key) ?? {
            label: `${m.techniqueId} ${m.techniqueName}`,
            kind: 'mitre' as const,
            cases: new Set<string>(),
          };
          existing.cases.add(t.id);
          entityCases.set(key, existing);
        }
      }
    }

    const allEntities = Array.from(entityCases.entries());
    const totalShared = allEntities.filter(([, v]) => v.cases.size >= 2).length;
    const activeEntities = (
      sharedOnly ? allEntities.filter(([, v]) => v.cases.size >= 2) : allEntities
    )
      .sort((a, b) => b[1].cases.size - a[1].cases.size)
      .slice(0, 28);

    const activeCaseIds = new Set<string>();
    const edgeList: GraphEdge[] = [];
    for (const [eKey, entity] of activeEntities) {
      for (const cid of entity.cases) {
        activeCaseIds.add(cid);
        edgeList.push({ from: `case:${cid}`, to: eKey });
      }
    }

    const caseList = threats.filter((t) => activeCaseIds.has(t.id)).slice(0, 24);
    const caseIdSet = new Set(caseList.map((c) => `case:${c.id}`));
    const finalEdges = edgeList.filter((e) => caseIdSet.has(e.from));

    const leftX = 190;
    const rightX = 720;
    const rowCount = Math.max(caseList.length, activeEntities.length, 4);
    const height = Math.max(420, rowCount * 46 + 80);

    const degreeMap = new Map<string, number>();
    for (const e of finalEdges) {
      degreeMap.set(e.from, (degreeMap.get(e.from) ?? 0) + 1);
      degreeMap.set(e.to, (degreeMap.get(e.to) ?? 0) + 1);
    }

    const caseNodes: GraphNode[] = caseList.map((c, idx) => ({
      id: `case:${c.id}`,
      label: c.id,
      sublabel: c.threatType,
      kind: 'case',
      severity: c.classification,
      degree: degreeMap.get(`case:${c.id}`) ?? 0,
      x: leftX,
      y: 52 + ((idx + 0.5) * (height - 104)) / Math.max(1, caseList.length),
    }));

    const entityNodes: GraphNode[] = activeEntities.map(([eKey, val], idx) => ({
      id: eKey,
      label: val.label.length > 34 ? `${val.label.slice(0, 32)}…` : val.label,
      kind: val.kind,
      degree: degreeMap.get(eKey) ?? 0,
      x: rightX,
      y: 52 + ((idx + 0.5) * (height - 104)) / Math.max(1, activeEntities.length),
    }));

    return {
      nodes: [...caseNodes, ...entityNodes],
      edges: finalEdges,
      sharedCount: totalShared,
      totalLinks: finalEdges.length,
    };
  }, [threats, sharedOnly, includeMitre]);

  const nodeById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const selectedNode = selectedNodeId ? nodeById.get(selectedNodeId) ?? null : null;

  const connectedIds = useMemo(() => {
    const set = new Set<string>();
    if (!selectedNodeId) return set;
    set.add(selectedNodeId);
    for (const e of edges) {
      if (e.from === selectedNodeId) set.add(e.to);
      if (e.to === selectedNodeId) set.add(e.from);
    }
    return set;
  }, [edges, selectedNodeId]);

  const svgHeight = Math.max(
    420,
    Math.max(
      nodes.filter((n) => n.kind === 'case').length,
      nodes.filter((n) => n.kind !== 'case').length,
      4,
    ) *
      46 +
      80,
  );

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="ui-page-title">Link Graph</h1>
          <p className="ui-page-subtitle tabular">
            {sharedCount} shared indicator{sharedCount === 1 ? '' : 's'} / technique{sharedCount === 1 ? '' : 's'} across {threats.length} case{threats.length === 1 ? '' : 's'} ({totalLinks} link{totalLinks === 1 ? '' : 's'} shown).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={() => setSharedOnly((v) => !v)}
            className={`px-3 py-1.5 rounded-full text-[12px] font-medium border transition-colors ${
              sharedOnly
                ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]'
                : 'bg-[var(--bg-input)] border-[var(--border-main)] text-[var(--text-secondary)]'
            }`}
          >
            {sharedOnly ? 'Shared links only (2+ cases)' : 'All links'}
          </button>
          <button
            type="button"
            onClick={() => setIncludeMitre((v) => !v)}
            className={`px-3 py-1.5 rounded-full text-[12px] font-medium border transition-colors ${
              includeMitre
                ? 'bg-[var(--bg-elevated)] border-[var(--accent)] text-[var(--text-primary)]'
                : 'bg-[var(--bg-input)] border-[var(--border-main)] text-[var(--text-muted)]'
            }`}
          >
            {includeMitre ? 'Include MITRE IDs' : 'IOCs only'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-9 ui-card overflow-hidden">
          <div className="ui-card-header">
            <h2 className="ui-card-title">Case ↔ Indicator relationships</h2>
            <div className="flex items-center gap-4 text-[11px] text-[var(--text-muted)]">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[var(--danger)]" /> Malicious
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[var(--warning)]" /> Suspicious
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[var(--accent-secondary)]" /> IOC
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[var(--accent)]" /> MITRE
              </span>
            </div>
          </div>

          {nodes.length === 0 ? (
            <div className="py-20 text-center px-6">
              <p className="text-[14px] font-medium text-[var(--text-primary)]">
                {sharedOnly
                  ? 'No shared indicators or techniques yet'
                  : 'No linked indicators recorded yet'}
              </p>
              <p className="text-[12px] text-[var(--text-muted)] mt-1 mb-4">
                {sharedOnly
                  ? 'Switch to "All links" to inspect single-case indicators, or analyze related artifacts.'
                  : 'Analyze artifacts in Artifact Analyzer or load sample cases on Command Overview.'}
              </p>
              {sharedOnly && threats.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSharedOnly(false)}
                  className="ui-btn-secondary"
                >
                  Show all links
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto bg-[var(--bg-input)]">
              <svg
                viewBox={`0 0 920 ${svgHeight}`}
                className="w-full min-w-[680px] h-auto block"
                role="img"
                aria-label="Case relationship link graph"
              >
                {/* Column labels */}
                <text x={190} y={28} textAnchor="end" fontSize={11} fontWeight={600} fill="var(--text-muted)">
                  Cases
                </text>
                <text x={720} y={28} textAnchor="start" fontSize={11} fontWeight={600} fill="var(--text-muted)">
                  Shared IOCs &amp; Techniques
                </text>

                {/* Curves */}
                {edges.map((e, i) => {
                  const a = nodeById.get(e.from);
                  const b = nodeById.get(e.to);
                  if (!a || !b) return null;
                  const active =
                    !selectedNodeId ||
                    e.from === selectedNodeId ||
                    e.to === selectedNodeId;
                  const mx = (a.x + b.x) / 2;
                  return (
                    <path
                      key={`${e.from}-${e.to}-${i}`}
                      d={`M ${a.x + 8} ${a.y} C ${mx} ${a.y}, ${mx} ${b.y}, ${b.x - 8} ${b.y}`}
                      fill="none"
                      stroke={
                        active && selectedNodeId
                          ? 'var(--accent)'
                          : 'var(--border-strong)'
                      }
                      strokeOpacity={active ? (selectedNodeId ? 0.95 : 0.45) : 0.12}
                      strokeWidth={active && selectedNodeId ? 2 : 1.25}
                    />
                  );
                })}

                {/* Nodes */}
                {nodes.map((node) => {
                  const isActive = !selectedNodeId || connectedIds.has(node.id);
                  const isSelected = selectedNodeId === node.id;
                  const fill =
                    node.kind === 'case'
                      ? node.severity === 'Malicious'
                        ? 'var(--danger)'
                        : node.severity === 'Suspicious'
                        ? 'var(--warning)'
                        : 'var(--success)'
                      : node.kind === 'ioc'
                      ? 'var(--accent-secondary)'
                      : 'var(--accent)';

                  return (
                    <g
                      key={node.id}
                      className="cursor-pointer"
                      opacity={isActive ? 1 : 0.25}
                      onClick={() =>
                        setSelectedNodeId((prev) => (prev === node.id ? null : node.id))
                      }
                    >
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={isSelected ? 8 : Math.min(8, 4.5 + node.degree * 0.6)}
                        fill={fill}
                        stroke={isSelected ? 'var(--text-primary)' : 'var(--bg-input)'}
                        strokeWidth={isSelected ? 2 : 1.5}
                      />
                      <text
                        x={node.kind === 'case' ? node.x - 14 : node.x + 14}
                        y={node.y + 4}
                        textAnchor={node.kind === 'case' ? 'end' : 'start'}
                        fontSize={11}
                        fontFamily="ui-monospace, SFMono-Regular, Consolas, monospace"
                        fill={isSelected ? 'var(--text-primary)' : 'var(--text-body)'}
                      >
                        {node.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </section>

        {/* Selection Details */}
        <section className="lg:col-span-3 ui-card flex flex-col">
          <div className="ui-card-header">
            <h2 className="ui-card-title">Node details</h2>
          </div>
          <div className="p-5 space-y-4 flex-1 text-[13px]">
            {!selectedNode ? (
              <p className="text-[12px] text-[var(--text-muted)]">
                Click any case, indicator, or MITRE node to highlight its connections.
              </p>
            ) : (
              <>
                <div className="space-y-1">
                  <span className="ui-badge ui-badge-neutral">
                    {selectedNode.kind === 'case'
                      ? 'Case'
                      : selectedNode.kind === 'ioc'
                      ? 'Indicator'
                      : 'MITRE ATT&CK'}
                  </span>
                  <div className="font-mono text-[13px] font-semibold text-[var(--text-primary)] break-all pt-1">
                    {selectedNode.label}
                  </div>
                  {selectedNode.sublabel && (
                    <div className="text-[12px] text-[var(--text-secondary)]">
                      {selectedNode.sublabel}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
                  <div className="ui-label">Connected ({connectedIds.size - 1})</div>
                  <div className="space-y-1 max-h-60 overflow-y-auto">
                    {Array.from(connectedIds)
                      .filter((id) => id !== selectedNode.id)
                      .map((id) => {
                        const target = nodeById.get(id);
                        if (!target) return null;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setSelectedNodeId(id)}
                            className="w-full text-left px-2.5 py-1.5 rounded-[var(--radius-active)] bg-[var(--bg-input)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-[11px] font-mono text-[var(--text-body)] truncate"
                          >
                            {target.label}
                          </button>
                        );
                      })}
                  </div>
                </div>

                {selectedNode.kind === 'case' ? (
                  <Link
                    href={`/cases?id=${encodeURIComponent(selectedNode.label)}`}
                    className="ui-btn-primary w-full"
                  >
                    Open case inspector
                  </Link>
                ) : (
                  <Link
                    href={`/cases?q=${encodeURIComponent(
                      selectedNode.id.replace(/^(ioc|mitre):/, '').split(' ')[0] ?? '',
                    )}`}
                    className="ui-btn-secondary w-full"
                  >
                    Filter matching cases
                  </Link>
                )}
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
