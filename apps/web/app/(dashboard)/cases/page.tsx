"use client";

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  defangIOC,
  extractIOCs,
  type ArtifactType,
  type CaseStatus,
  type ThreatClassification,
} from '@repo/shared';
import { useThreats } from '../../../hooks/useThreats';
import { exportThreatsCsv, exportThreatsJson } from '../../../lib/export';
import { formatDateTime, getTzShortLabel } from '../../../lib/datetime';
import { DateTimeTimezonePicker } from '../../../components/DateTimeTimezonePicker';

const STATUSES: CaseStatus[] = ['Open', 'Investigating', 'Contained', 'Closed'];
const SEVERITIES: ThreatClassification[] = ['Malicious', 'Suspicious', 'Benign'];
const ARTIFACT_TYPES: ArtifactType[] = [
  'Web Link / Email',
  'Network Traffic',
  'System Logs',
  'Suspicious File',
  'Database Query',
  'Other / Raw Text',
];

function CasesContent() {
  const searchParams = useSearchParams();
  const {
    threats,
    clockSettings,
    addThreat,
    updateCaseStatus,
    assignCase,
    addCaseNote,
    deleteThreat,
    appendCustodyLog,
  } = useThreats();

  const [query, setQuery] = useState(searchParams.get('q') ?? '');
  const [statusFilter, setStatusFilter] = useState<'All' | CaseStatus>(() => {
    const s = searchParams.get('status');
    return s && STATUSES.includes(s as CaseStatus) ? (s as CaseStatus) : 'All';
  });
  const [severityFilter, setSeverityFilter] = useState<'All' | ThreatClassification>(() => {
    const sev = searchParams.get('severity');
    return sev && SEVERITIES.includes(sev as ThreatClassification)
      ? (sev as ThreatClassification)
      : 'All';
  });
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'score' | 'severity'>('newest');
  const [selectedId, setSelectedId] = useState<string | null>(searchParams.get('id'));
  const [showNewModal, setShowNewModal] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [newTitle, setNewTitle] = useState('');
  const [newType, setNewType] = useState<ArtifactType>('Other / Raw Text');
  const [newSeverity, setNewSeverity] = useState<ThreatClassification>('Suspicious');
  const [newAssignee, setNewAssignee] = useState('');
  const [newDetails, setNewDetails] = useState('');
  const [useCustomIncidentTime, setUseCustomIncidentTime] = useState(false);
  const [incidentTimeVal, setIncidentTimeVal] = useState(() => ({
    iso: new Date().toISOString(),
    timezone: clockSettings.timezone,
  }));

  const [noteInput, setNoteInput] = useState('');
  const [assigneeDraft, setAssigneeDraft] = useState('');

  useEffect(() => {
    const q = searchParams.get('q');
    const id = searchParams.get('id');
    const s = searchParams.get('status');
    const sev = searchParams.get('severity');
    if (q !== null) setQuery(q);
    if (id !== null) setSelectedId(id);
    if (s && STATUSES.includes(s as CaseStatus)) setStatusFilter(s as CaseStatus);
    if (sev && SEVERITIES.includes(sev as ThreatClassification)) {
      setSeverityFilter(sev as ThreatClassification);
    }
  }, [searchParams]);

  const selectedCase = useMemo(
    () => threats.find((t) => t.id === selectedId) ?? null,
    [threats, selectedId],
  );

  useEffect(() => {
    setAssigneeDraft(selectedCase?.assignee ?? 'Unassigned');
  }, [selectedCase?.id, selectedCase?.assignee]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showNewModal) setShowNewModal(false);
        else if (selectedId) setSelectedId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showNewModal, selectedId]);

  const filteredThreats = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = threats.filter((t) => {
      if (statusFilter !== 'All' && t.status !== statusFilter) return false;
      if (severityFilter !== 'All' && t.classification !== severityFilter) return false;
      if (!q) return true;
      return (
        t.id.toLowerCase().includes(q) ||
        t.threatType.toLowerCase().includes(q) ||
        t.type.toLowerCase().includes(q) ||
        t.assignee.toLowerCase().includes(q) ||
        t.analysis.toLowerCase().includes(q) ||
        (t.sha256 ?? '').toLowerCase().includes(q) ||
        t.indicators.some((ioc) => ioc.toLowerCase().includes(q))
      );
    });
    const sevRank: Record<ThreatClassification, number> = {
      Malicious: 3,
      Suspicious: 2,
      Benign: 1,
    };
    return [...list].sort((a, b) => {
      if (sortBy === 'oldest') return new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
      if (sortBy === 'score') return b.confidenceScore - a.confidenceScore;
      if (sortBy === 'severity') {
        const diff = sevRank[b.classification] - sevRank[a.classification];
        return diff !== 0 ? diff : b.confidenceScore - a.confidenceScore;
      }
      return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
    });
  }, [threats, query, statusFilter, severityFilter, sortBy]);

  const handleExportCsv = () => {
    if (filteredThreats.length === 0) {
      toast.error('No cases match current filters.');
      return;
    }
    exportThreatsCsv(filteredThreats);
    toast.success(`Exported ${filteredThreats.length} case(s) to CSV.`);
  };

  const handleCreateCase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      toast.error('Case title / vector is required.');
      return;
    }
    const iocs = extractIOCs(newDetails);
    const created = await addThreat({
      type: newType,
      classification: newSeverity,
      confidenceScore: newSeverity === 'Malicious' ? 90 : newSeverity === 'Suspicious' ? 70 : 40,
      threatType: newTitle.trim(),
      analysis: newDetails.trim() || 'Manual case opened by investigator.',
      indicators: iocs,
      recommendation: 'Complete triage, preserve forensic artifacts, and document findings in case notes.',
      assignee: newAssignee.trim() || 'Unassigned',
      rawArtifact: newDetails.trim() || newTitle.trim(),
      analysisSource: 'manual-entry',
      timestamp: useCustomIncidentTime ? incidentTimeVal.iso : undefined,
    });
    setShowNewModal(false);
    setNewTitle('');
    setNewAssignee('');
    setNewDetails('');
    setUseCustomIncidentTime(false);
    setSelectedId(created.id);
    toast.success(`Created case ${created.id}`);
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCase || !noteInput.trim()) return;
    await addCaseNote(selectedCase.id, noteInput);
    setNoteInput('');
    toast.success('Note logged & hash-chained.');
  };

  const severityBadge = (c: ThreatClassification) => {
    if (c === 'Malicious') return 'bg-[#DA1E28]/15 text-[#FA4D56] border-[#DA1E28]/50';
    if (c === 'Suspicious') return 'bg-[#FF832B]/15 text-[#FF9D57] border-[#FF832B]/50';
    return 'bg-[#24A148]/15 text-[#42BE65] border-[#24A148]/50';
  };

  const statusBadge = (status: CaseStatus) => {
    if (status === 'Investigating') return 'border-[#DA1E28]/50 text-[#FA4D56] bg-[#DA1E28]/10';
    if (status === 'Open') return 'border-[#FF832B]/50 text-[#FF9D57] bg-[#FF832B]/10';
    if (status === 'Contained') return 'border-[#0F62FE]/50 text-[#4589FF] bg-[#0F62FE]/10';
    return 'border-[#384658] text-[#9AA6B5] bg-[#181F29]';
  };

  return (
    <div className="space-y-4 pb-8">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-3 border-b border-[#26303D]">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-white">
            Incident &amp; Offense Queue
          </h1>
          <p className="text-[11px] font-mono text-[#7E8B9B] mt-0.5 tabular">
            SHOWING {filteredThreats.length} OF {threats.length} RECORD(S) · CLICK ROW TO INSPECT
          </p>
        </div>
        <div className="flex flex-wrap gap-2 no-print">
          <button
            type="button"
            onClick={handleExportCsv}
            className="h-8 px-3 bg-[#12171F] hover:bg-[#181F29] text-[#D0D8E2] border border-[#384658] text-[11px] font-mono uppercase tracking-[0.06em] rounded-[2px]"
          >
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setIncidentTimeVal({
                iso: new Date().toISOString(),
                timezone: clockSettings.timezone,
              });
              setShowNewModal(true);
            }}
            className="h-8 px-3.5 bg-[#0F62FE] hover:bg-[#0353E9] text-white text-[11px] font-mono font-semibold uppercase tracking-[0.06em] rounded-[2px]"
          >
            + New Case File
          </button>
        </div>
      </div>

      {/* Dense Queue Panel */}
      <div className="soc-panel overflow-hidden">
        <div className="p-3 border-b border-[#26303D] bg-[#181F29] flex flex-col md:flex-row gap-2 no-print">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by Case ID, vector, IOC, SHA-256, assignee..."
            className="flex-1 h-8 bg-[#0B0F14] border border-[#26303D] rounded-[2px] px-3 text-xs font-mono text-white focus:outline-none focus:border-[#0F62FE]"
          />
          <div className="flex gap-2">
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'All' | CaseStatus)}
              className="h-8 bg-[#0B0F14] border border-[#26303D] rounded-[2px] px-2.5 text-[11px] font-mono text-[#D0D8E2]"
            >
              <option value="All">STATUS: ALL</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>{s.toUpperCase()}</option>
              ))}
            </select>
            <select
              aria-label="Filter by severity"
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value as 'All' | ThreatClassification)}
              className="h-8 bg-[#0B0F14] border border-[#26303D] rounded-[2px] px-2.5 text-[11px] font-mono text-[#D0D8E2]"
            >
              <option value="All">SEVERITY: ALL</option>
              {SEVERITIES.map((s) => (
                <option key={s} value={s}>{s.toUpperCase()}</option>
              ))}
            </select>
            <select
              aria-label="Sort cases"
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as 'newest' | 'oldest' | 'score' | 'severity')
              }
              className="h-8 bg-[#0B0F14] border border-[#26303D] rounded-[2px] px-2.5 text-[11px] font-mono text-[#D0D8E2]"
            >
              <option value="newest">SORT: NEWEST</option>
              <option value="oldest">SORT: OLDEST</option>
              <option value="severity">SORT: SEVERITY</option>
              <option value="score">SORT: SCORE</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#0E131A] border-b border-[#26303D] text-[10px] font-mono uppercase tracking-[0.08em] text-[#7E8B9B]">
                <th className="px-3 py-2 font-semibold">Case ID</th>
                <th className="px-3 py-2 font-semibold">Severity</th>
                <th className="px-3 py-2 font-semibold">Score</th>
                <th className="px-3 py-2 font-semibold">Threat Vector</th>
                <th className="px-3 py-2 font-semibold">IOCs</th>
                <th className="px-3 py-2 font-semibold">Owner</th>
                <th className="px-3 py-2 font-semibold">Status</th>
                <th className="px-3 py-2 font-semibold text-right no-print">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1C2430] text-xs">
              {filteredThreats.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center font-mono text-xs text-[#7E8B9B]">
                    {threats.length === 0
                      ? 'NO CASES IN QUEUE — ANALYZE AN ARTIFACT OR CREATE A CASE'
                      : 'NO RECORDS MATCH CURRENT FILTER'}
                  </td>
                </tr>
              ) : (
                filteredThreats.map((threat) => (
                  <tr
                    key={threat.id}
                    onClick={() => setSelectedId(threat.id)}
                    className={`hover:bg-[#181F29] transition-colors cursor-pointer ${
                      selectedId === threat.id ? 'bg-[#0F62FE]/10' : ''
                    }`}
                  >
                    <td className="px-3 py-2.5 whitespace-nowrap font-mono text-[#E6EBF1]">
                      <span className="inline-flex items-center gap-1.5">
                        {threat.id}
                        {threat.analysisSource === 'simulation' && (
                          <span className="px-1 text-[9px] font-mono bg-[#222B38] text-[#A8B3C2] border border-[#384658]">
                            SIM
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span className={`px-1.5 py-0.5 text-[10px] font-mono uppercase font-semibold border rounded-[2px] ${severityBadge(threat.classification)}`}>
                        {threat.classification}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap font-mono text-[11px] tabular text-[#D0D8E2]">
                      {threat.confidenceScore}%
                    </td>
                    <td className="px-3 py-2.5 text-[#D0D8E2] max-w-[220px] truncate">
                      {threat.threatType}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap font-mono text-[11px] tabular text-[#08BDBA]">
                      {threat.indicators.length}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap text-[#9AA6B5]">
                      {threat.assignee}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span className={`px-1.5 py-0.5 text-[10px] font-mono uppercase border rounded-[2px] ${statusBadge(threat.status)}`}>
                        {threat.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap text-right no-print">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedId(threat.id);
                        }}
                        className="text-[11px] font-mono uppercase text-[#4589FF] hover:text-white"
                      >
                        Open
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Right-docked Inspector Panel */}
      {selectedCase && (
        <div
          className="fixed inset-0 z-[120] bg-black/70 flex justify-end no-print"
          onClick={() => setSelectedId(null)}
        >
          <div
            className="w-full max-w-2xl bg-[#0E131A] border-l border-[#384658] h-full overflow-y-auto flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-[#181F29] border-b border-[#26303D] flex items-start justify-between gap-3 sticky top-0 z-10">
              <div className="min-w-0">
                <div className="flex items-center gap-2 font-mono text-[11px]">
                  <span className="text-[#4589FF] font-semibold">{selectedCase.id}</span>
                  <span className={`px-1.5 py-0.5 text-[9px] uppercase font-bold border ${severityBadge(selectedCase.classification)}`}>
                    {selectedCase.classification}
                  </span>
                </div>
                <h2 className="text-base font-semibold text-white mt-1 truncate">
                  {selectedCase.threatType}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close inspector"
                onClick={() => setSelectedId(null)}
                className="h-7 px-2 border border-[#384658] bg-[#12171F] text-xs font-mono text-[#A8B3C2] hover:text-white"
              >
                ESC
              </button>
            </div>

            <div className="p-5 space-y-5 flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="soc-label block mb-1">Status</label>
                  <select
                    value={selectedCase.status}
                    onChange={(e) =>
                      void updateCaseStatus(selectedCase.id, e.target.value as CaseStatus)
                    }
                    className="w-full h-9 bg-[#0B0F14] border border-[#26303D] px-3 text-xs font-mono text-white"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>{s.toUpperCase()}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="soc-label block mb-1">Assigned Owner</label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={assigneeDraft}
                      onChange={(e) => setAssigneeDraft(e.target.value)}
                      className="flex-1 h-9 bg-[#0B0F14] border border-[#26303D] px-3 text-xs font-mono text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        void assignCase(selectedCase.id, assigneeDraft);
                        toast.success('Assignee updated.');
                      }}
                      className="h-9 px-3 bg-[#0F62FE] text-white text-[10px] font-mono uppercase font-semibold"
                    >
                      Save
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <div className="soc-label mb-1">Assessment</div>
                <p className="p-3 bg-[#12171F] border border-[#26303D] text-xs text-[#D0D8E2] leading-relaxed">
                  {selectedCase.analysis}
                </p>
              </div>

              <div>
                <div className="soc-label mb-1">Recommended Action</div>
                <p className="p-3 bg-[#0F62FE]/10 border border-[#0F62FE]/30 text-xs text-[#C7DCFF] leading-relaxed">
                  {selectedCase.recommendation}
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <div className="soc-label">Indicators ({selectedCase.indicators.length})</div>
                  {selectedCase.indicators.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(
                          selectedCase.indicators.map(defangIOC).join('\n'),
                        );
                        toast.success('Copied defanged IOCs.');
                      }}
                      className="text-[10px] font-mono text-[#08BDBA] hover:underline uppercase"
                    >
                      Copy Defanged
                    </button>
                  )}
                </div>
                {selectedCase.indicators.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {selectedCase.indicators.map((ioc, i) => (
                      <div
                        key={`${ioc}-${i}`}
                        className="px-2.5 py-1 bg-[#0B0F14] border border-[#1C2430] font-mono text-[11px] text-[#08BDBA] break-all"
                      >
                        {defangIOC(ioc)}
                      </div>
                    ))}
                  </div>
                ) : (
                  <span className="text-xs font-mono text-[#5C6A7B]">None extracted.</span>
                )}
              </div>

              {selectedCase.mitreTechniques && selectedCase.mitreTechniques.length > 0 && (
                <div>
                  <div className="soc-label mb-1">MITRE ATT&amp;CK Techniques</div>
                  <div className="border border-[#26303D] divide-y divide-[#1C2430] bg-[#0B0F14]">
                    {selectedCase.mitreTechniques.map((m) => (
                      <div
                        key={m.techniqueId}
                        className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <span className="text-[#E6EBF1]">
                          <span className="font-mono font-semibold text-[#4589FF]">{m.techniqueId}</span>{' '}
                          {m.techniqueName}
                        </span>
                        <span className="font-mono text-[10px] text-[#7E8B9B] uppercase shrink-0">
                          {m.tactic}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedCase.sha256 && (
                <div>
                  <div className="soc-label mb-1">Artifact SHA-256</div>
                  <p className="font-mono text-[10px] text-[#42BE65] bg-[#0B0F14] border border-[#26303D] p-2.5 break-all">
                    {selectedCase.sha256}
                  </p>
                </div>
              )}

              <div className="border-t border-[#26303D] pt-4 space-y-2.5">
                <div className="soc-label">Analyst Log Notes ({selectedCase.notes.length})</div>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {selectedCase.notes.map((n) => (
                    <div key={n.id} className="p-2.5 bg-[#12171F] border border-[#26303D] text-xs">
                      <div className="flex justify-between text-[10px] font-mono text-[#7E8B9B] mb-1">
                        <span className="text-[#D0D8E2]">{n.author}</span>
                        <span>
                          {formatDateTime(n.timestamp, clockSettings)}{' '}
                          {getTzShortLabel(new Date(n.timestamp), clockSettings.timezone)}
                        </span>
                      </div>
                      <p className="text-[#C2CCD8]">{n.text}</p>
                    </div>
                  ))}
                  {selectedCase.notes.length === 0 && (
                    <p className="text-xs font-mono text-[#5C6A7B]">No analyst notes recorded.</p>
                  )}
                </div>
                <form onSubmit={(e) => void handleAddNote(e)} className="flex gap-1.5">
                  <input
                    type="text"
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Append forensic finding..."
                    className="flex-1 h-8 bg-[#0B0F14] border border-[#26303D] px-3 text-xs font-mono text-white"
                  />
                  <button
                    type="submit"
                    className="h-8 px-3 bg-[#0F62FE] text-white text-[10px] font-mono uppercase font-semibold"
                  >
                    Log
                  </button>
                </form>
              </div>
            </div>

            <div className="px-5 py-3 bg-[#12171F] border-t border-[#26303D] flex flex-wrap items-center justify-between gap-2 sticky bottom-0">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    exportThreatsJson([selectedCase], `${selectedCase.id.toLowerCase()}.json`);
                    void appendCustodyLog(selectedCase.id, 'Exported', 'Exported case record JSON.');
                    toast.success(`Exported ${selectedCase.id}.json`);
                  }}
                  className="h-8 px-3 bg-[#181F29] border border-[#384658] text-[11px] font-mono text-[#E6EBF1] hover:bg-[#222B38]"
                >
                  Export JSON
                </button>
                <Link
                  href="/evidence"
                  className="h-8 px-3 bg-[#181F29] border border-[#384658] text-[11px] font-mono text-[#4589FF] flex items-center hover:bg-[#222B38]"
                >
                  Custody Chain →
                </Link>
              </div>
              {confirmDeleteId === selectedCase.id ? (
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      deleteThreat(selectedCase.id);
                      setConfirmDeleteId(null);
                      setSelectedId(null);
                      toast.success('Case deleted.');
                    }}
                    className="h-8 px-3 bg-[#DA1E28] text-white text-[11px] font-mono uppercase font-bold"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="h-8 px-3 bg-[#181F29] border border-[#384658] text-[11px] font-mono text-[#D0D8E2]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(selectedCase.id)}
                  className="h-8 px-3 bg-[#DA1E28]/10 border border-[#DA1E28]/40 text-[#FA4D56] text-[11px] font-mono uppercase hover:bg-[#DA1E28]/20"
                >
                  Delete
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* New Case Modal */}
      {showNewModal && (
        <div
          className="fixed inset-0 z-[120] bg-black/75 flex items-center justify-center p-4 no-print"
          onClick={() => setShowNewModal(false)}
        >
          <form
            onSubmit={(e) => void handleCreateCase(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#0E131A] border border-[#384658] flex flex-col"
          >
            <div className="px-5 py-3 bg-[#181F29] border-b border-[#26303D] flex justify-between items-center">
              <h2 className="text-xs font-mono font-semibold uppercase tracking-[0.08em] text-white">
                Create New Offense / Case File
              </h2>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="text-xs font-mono text-[#7E8B9B] hover:text-white"
              >
                ESC
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="soc-label block mb-1">Case Title / Vector *</label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g., UPI Credential Harvesting Campaign"
                  className="w-full h-9 bg-[#0B0F14] border border-[#26303D] px-3 text-xs text-white focus:outline-none focus:border-[#0F62FE]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="soc-label block mb-1">Artifact Type</label>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value as ArtifactType)}
                    className="w-full h-9 bg-[#0B0F14] border border-[#26303D] px-2.5 text-xs font-mono text-white"
                  >
                    {ARTIFACT_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="soc-label block mb-1">Severity</label>
                  <select
                    value={newSeverity}
                    onChange={(e) => setNewSeverity(e.target.value as ThreatClassification)}
                    className="w-full h-9 bg-[#0B0F14] border border-[#26303D] px-2.5 text-xs font-mono text-white"
                  >
                    {SEVERITIES.map((s) => (
                      <option key={s} value={s}>{s.toUpperCase()}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="soc-label block mb-1">Owner / Badge ID</label>
                <input
                  type="text"
                  value={newAssignee}
                  onChange={(e) => setNewAssignee(e.target.value)}
                  placeholder="Optional (defaults to Unassigned)"
                  className="w-full h-9 bg-[#0B0F14] border border-[#26303D] px-3 text-xs font-mono text-white"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="soc-label">Incident Date, Time &amp; Timezone</label>
                  <button
                    type="button"
                    onClick={() => setUseCustomIncidentTime((v) => !v)}
                    className={`px-2 py-0.5 text-[9px] font-mono uppercase border ${
                      useCustomIncidentTime
                        ? 'bg-[#0F62FE]/20 border-[#0F62FE] text-[#4589FF]'
                        : 'bg-[#12171F] border-[#384658] text-[#9AA6B5]'
                    }`}
                  >
                    {useCustomIncidentTime ? 'Custom Selected' : 'Now (Click to Pick)'}
                  </button>
                </div>
                {useCustomIncidentTime && (
                  <div className="p-2.5 bg-[#12171F] border border-[#26303D]">
                    <DateTimeTimezonePicker
                      value={incidentTimeVal}
                      onChange={setIncidentTimeVal}
                      hour12={clockSettings.hour12}
                      dateFormat={clockSettings.dateFormat}
                      compact
                    />
                  </div>
                )}
              </div>
              <div>
                <label className="soc-label block mb-1">Evidence Payload (Auto SHA-256 + IOC Extract)</label>
                <textarea
                  rows={4}
                  value={newDetails}
                  onChange={(e) => setNewDetails(e.target.value)}
                  placeholder="Paste URLs, IPs, domains, hashes, or incident summary..."
                  className="w-full bg-[#070A0E] border border-[#26303D] p-3 text-xs font-mono text-white resize-none"
                />
              </div>
            </div>
            <div className="px-5 py-3 bg-[#12171F] border-t border-[#26303D] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="h-8 px-4 bg-[#181F29] border border-[#384658] text-[11px] font-mono text-[#D0D8E2]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-8 px-4 bg-[#0F62FE] text-white text-[11px] font-mono font-semibold uppercase"
              >
                Create Record
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default function CasesPage() {
  return (
    <Suspense fallback={<div className="font-mono text-xs text-[#7E8B9B] p-6">LOADING QUEUE...</div>}>
      <CasesContent />
    </Suspense>
  );
}
