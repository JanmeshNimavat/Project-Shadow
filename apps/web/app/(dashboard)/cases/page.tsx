"use client";

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAuth, useUser } from '@clerk/nextjs';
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
import { getCaseSlaStatus } from '../../../lib/sla';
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
  const { isSignedIn } = useAuth();
  const { user } = useUser();
  const actorName =
    user?.fullName ||
    user?.username ||
    user?.primaryEmailAddress?.emailAddress ||
    (isSignedIn ? 'Signed-in Analyst' : 'Guest Analyst');
  const {
    threats,
    preferences,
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
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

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
      toast.error('Case title is required.');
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
      assignee: newAssignee.trim() || undefined,
      rawArtifact: newDetails.trim() || newTitle.trim(),
      analysisSource: 'manual-entry',
      timestamp: useCustomIncidentTime ? incidentTimeVal.iso : undefined,
      actor: actorName,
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
    await addCaseNote(selectedCase.id, noteInput, actorName);
    setNoteInput('');
    toast.success('Note added and hash-chained.');
  };

  const severityBadge = (c: ThreatClassification) => {
    if (c === 'Malicious') return 'ui-badge ui-badge-danger';
    if (c === 'Suspicious') return 'ui-badge ui-badge-warning';
    return 'ui-badge ui-badge-success';
  };

  const severityDot = (c: ThreatClassification) => {
    if (c === 'Malicious') return 'bg-[var(--danger)]';
    if (c === 'Suspicious') return 'bg-[var(--warning)]';
    return 'bg-[var(--success)]';
  };

  const statusBadge = (status: CaseStatus) => {
    if (status === 'Investigating') return 'ui-badge ui-badge-danger';
    if (status === 'Open') return 'ui-badge ui-badge-warning';
    if (status === 'Contained') return 'ui-badge ui-badge-info';
    return 'ui-badge ui-badge-neutral';
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="ui-page-title">Case Docket</h1>
          <p className="ui-page-subtitle tabular">
            Showing {filteredThreats.length} of {threats.length} case{threats.length === 1 ? '' : 's'}. Click any row to inspect or update.
          </p>
        </div>
        <div className="flex items-center gap-2 no-print">
          <button type="button" onClick={handleExportCsv} className="ui-btn-secondary">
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
            className="ui-btn-primary"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            New case
          </button>
        </div>
      </div>

      {/* Filters + Table */}
      <div className="ui-card overflow-hidden">
        <div className="p-4 border-b border-[var(--border-subtle)] flex flex-col md:flex-row gap-2.5 no-print">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by ID, summary, IOC, hash, or owner..."
            className="ui-input flex-1"
          />
          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'All' | CaseStatus)}
              className="ui-select"
            >
              <option value="All">All statuses</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <select
              aria-label="Filter by severity"
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value as 'All' | ThreatClassification)}
              className="ui-select"
            >
              <option value="All">All severities</option>
              {SEVERITIES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <select
              aria-label="Sort cases"
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as 'newest' | 'oldest' | 'score' | 'severity')
              }
              className="ui-select"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="severity">Highest severity</option>
              <option value="score">Highest score</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="ui-table">
            <thead>
              <tr>
                <th>Case ID</th>
                <th>Severity</th>
                <th>Score</th>
                <th>Summary</th>
                <th>IOCs</th>
                <th>Owner</th>
                <th>SLA</th>
                <th>Status</th>
                <th className="text-right no-print">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredThreats.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-14 text-center">
                    <p className="text-[13px] font-medium text-[var(--text-primary)]">
                      {threats.length === 0
                        ? 'No cases recorded yet'
                        : 'No cases match your filters'}
                    </p>
                    <p className="text-[12px] text-[var(--text-muted)] mt-1">
                      {threats.length === 0
                        ? 'Analyze an artifact or click "New case" to start tracking.'
                        : 'Try clearing your search text or changing the status filter.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredThreats.map((threat) => (
                  <tr
                    key={threat.id}
                    onClick={() => setSelectedId(threat.id)}
                    className={`cursor-pointer ${
                      selectedId === threat.id ? 'bg-[var(--accent-soft)]' : ''
                    }`}
                  >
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
                    <td className="whitespace-nowrap font-mono text-[12px] tabular text-[var(--text-secondary)]">
                      {threat.confidenceScore}%
                    </td>
                    <td className="max-w-[240px] truncate text-[var(--text-primary)] font-medium">
                      {threat.threatType}
                    </td>
                    <td className="whitespace-nowrap font-mono text-[12px] tabular text-[var(--accent-secondary)]">
                      {threat.indicators.length}
                    </td>
                    <td className="whitespace-nowrap text-[var(--text-secondary)]">
                      {threat.assignee}
                    </td>
                    <td className="whitespace-nowrap">
                      {(() => {
                        const sla = getCaseSlaStatus(
                          threat.classification,
                          threat.status,
                          threat.timestamp,
                          nowMs,
                          preferences.sla,
                        );
                        const cls =
                          sla.state === 'breached'
                            ? 'ui-badge ui-badge-danger'
                            : sla.state === 'at-risk'
                            ? 'ui-badge ui-badge-warning'
                            : sla.state === 'met'
                            ? 'ui-badge ui-badge-neutral'
                            : 'ui-badge ui-badge-success';
                        return <span className={cls}>{sla.label}</span>;
                      })()}
                    </td>
                    <td className="whitespace-nowrap">
                      <span className={statusBadge(threat.status)}>{threat.status}</span>
                    </td>
                    <td className="whitespace-nowrap text-right no-print">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedId(threat.id);
                        }}
                        className="text-[12px] font-medium text-[var(--accent-text)] hover:underline"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Inspector Slide-Over */}
      {selectedCase && (
        <div
          className="fixed inset-0 z-[120] ui-overlay flex justify-end no-print"
          onClick={() => setSelectedId(null)}
        >
          <div
            className="w-full max-w-2xl bg-[var(--bg-panel)] border-l border-[var(--border-main)] h-full overflow-y-auto flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] flex items-start justify-between gap-3 sticky top-0 z-10">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[12px] text-[var(--accent-text)] font-medium">
                    {selectedCase.id}
                  </span>
                  <span className={severityBadge(selectedCase.classification)}>
                    <span className={`w-1.5 h-1.5 rounded-full ${severityDot(selectedCase.classification)}`} />
                    {selectedCase.classification}
                  </span>
                </div>
                <h2 className="text-[17px] font-semibold text-[var(--text-primary)] mt-1.5 truncate">
                  {selectedCase.threatType}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close inspector"
                onClick={() => setSelectedId(null)}
                className="ui-close-btn"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="p-6 space-y-6 flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="ui-label block mb-1.5">Status</label>
                  <select
                    value={selectedCase.status}
                    onChange={(e) =>
                      void updateCaseStatus(selectedCase.id, e.target.value as CaseStatus, actorName)
                    }
                    className="ui-select w-full"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="ui-label block mb-1.5">Owner</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={assigneeDraft}
                      onChange={(e) => setAssigneeDraft(e.target.value)}
                      className="ui-input flex-1"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        void assignCase(selectedCase.id, assigneeDraft, actorName);
                        toast.success('Owner updated.');
                      }}
                      className="ui-btn-primary"
                    >
                      Save
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <div className="ui-label mb-1.5">Assessment</div>
                <p className="p-3.5 rounded-[var(--radius-active)] bg-[var(--bg-input)] border border-[var(--border-subtle)] text-[13px] text-[var(--text-body)] leading-relaxed">
                  {selectedCase.analysis}
                </p>
              </div>

              <div>
                <div className="ui-label mb-1.5">Recommended action</div>
                <p className="p-3.5 rounded-[var(--radius-active)] bg-[var(--accent-soft)] text-[13px] text-[var(--text-primary)] leading-relaxed">
                  {selectedCase.recommendation}
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="ui-label">Indicators ({selectedCase.indicators.length})</div>
                  {selectedCase.indicators.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(
                          selectedCase.indicators.map(defangIOC).join('\n'),
                        );
                        toast.success('Copied defanged IOCs.');
                      }}
                      className="text-[12px] font-medium text-[var(--accent-text)] hover:underline"
                    >
                      Copy defanged
                    </button>
                  )}
                </div>
                {selectedCase.indicators.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedCase.indicators.map((ioc, i) => (
                      <span
                        key={`${ioc}-${i}`}
                        className="px-2.5 py-1 rounded-[var(--radius-active)] bg-[var(--bg-input)] border border-[var(--border-subtle)] font-mono text-[11px] text-[var(--accent-secondary)] break-all"
                      >
                        {defangIOC(ioc)}
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="text-[12px] text-[var(--text-muted)]">None extracted.</span>
                )}
              </div>

              {selectedCase.mitreTechniques && selectedCase.mitreTechniques.length > 0 && (
                <div>
                  <div className="ui-label mb-2">MITRE ATT&amp;CK techniques</div>
                  <div className="rounded-[var(--radius-active)] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] bg-[var(--bg-input)]">
                    {selectedCase.mitreTechniques.map((m) => (
                      <div
                        key={m.techniqueId}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12px]"
                      >
                        <span className="text-[var(--text-primary)]">
                          <span className="font-mono font-medium text-[var(--accent-text)]">
                            {m.techniqueId}
                          </span>{' '}
                          {m.techniqueName}
                        </span>
                        <span className="text-[11px] text-[var(--text-muted)] shrink-0">
                          {m.tactic}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedCase.sha256 && (
                <div>
                  <div className="ui-label mb-1.5">Artifact SHA-256</div>
                  <p className="font-mono text-[11px] text-[var(--success-text)] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[var(--radius-active)] p-3 break-all">
                    {selectedCase.sha256}
                  </p>
                </div>
              )}

              <div className="border-t border-[var(--border-subtle)] pt-5 space-y-3">
                <div className="ui-label">Analyst notes ({selectedCase.notes.length})</div>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {selectedCase.notes.map((n) => (
                    <div
                      key={n.id}
                      className="p-3 rounded-[var(--radius-active)] bg-[var(--bg-input)] border border-[var(--border-subtle)] text-[13px]"
                    >
                      <div className="flex justify-between text-[11px] text-[var(--text-muted)] mb-1">
                        <span className="font-medium text-[var(--text-secondary)]">{n.author}</span>
                        <span className="font-mono">
                          {formatDateTime(n.timestamp, clockSettings)}{' '}
                          {getTzShortLabel(new Date(n.timestamp), clockSettings.timezone)}
                        </span>
                      </div>
                      <p className="text-[var(--text-body)]">{n.text}</p>
                    </div>
                  ))}
                  {selectedCase.notes.length === 0 && (
                    <p className="text-[12px] text-[var(--text-muted)]">No notes yet.</p>
                  )}
                </div>
                <form onSubmit={(e) => void handleAddNote(e)} className="flex gap-2">
                  <input
                    type="text"
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Add investigation note..."
                    className="ui-input flex-1"
                  />
                  <button type="submit" className="ui-btn-primary">
                    Add note
                  </button>
                </form>
              </div>
            </div>

            <div className="px-6 py-3.5 bg-[var(--bg-sidebar)] border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 sticky bottom-0">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    exportThreatsJson([selectedCase], `${selectedCase.id.toLowerCase()}.json`);
                    void appendCustodyLog(selectedCase.id, 'Exported', 'Exported case record JSON.', actorName);
                    toast.success(`Exported ${selectedCase.id}.json`);
                  }}
                  className="ui-btn-secondary h-8 text-[12px]"
                >
                  Export JSON
                </button>
                <Link
                  href={`/cases/${encodeURIComponent(selectedCase.id)}/report`}
                  className="ui-btn-secondary h-8 text-[12px]"
                >
                  Printable report
                </Link>
                <Link href="/evidence" className="ui-btn-secondary h-8 text-[12px] text-[var(--accent-text)]">
                  Custody chain →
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
                    className="ui-btn-danger h-8 text-[12px]"
                  >
                    Confirm delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="ui-btn-secondary h-8 text-[12px]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(selectedCase.id)}
                  className="ui-btn-danger h-8 text-[12px]"
                >
                  Delete case
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* New Case Modal */}
      {showNewModal && (
        <div
          className="fixed inset-0 z-[120] ui-overlay flex items-center justify-center p-4 no-print"
          onClick={() => setShowNewModal(false)}
        >
          <form
            onSubmit={(e) => void handleCreateCase(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto ui-modal flex flex-col"
          >
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex justify-between items-center">
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                New case file
              </h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowNewModal(false)}
                className="ui-close-btn"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="ui-label block mb-1.5">Title</label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g., Credential harvesting campaign"
                  className="ui-input w-full"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="ui-label block mb-1.5">Source type</label>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value as ArtifactType)}
                    className="ui-select w-full"
                  >
                    {ARTIFACT_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="ui-label block mb-1.5">Severity</label>
                  <select
                    value={newSeverity}
                    onChange={(e) => setNewSeverity(e.target.value as ThreatClassification)}
                    className="ui-select w-full"
                  >
                    {SEVERITIES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="ui-label block mb-1.5">Owner</label>
                <input
                  type="text"
                  value={newAssignee}
                  onChange={(e) => setNewAssignee(e.target.value)}
                  placeholder="Analyst name or ID (optional)"
                  className="ui-input w-full"
                />
              </div>
              <div>
                <label className="ui-label block mb-1.5">Details &amp; indicators</label>
                <textarea
                  rows={4}
                  value={newDetails}
                  onChange={(e) => setNewDetails(e.target.value)}
                  placeholder="Paste context, IPs, domains, hashes, or URLs. IOCs are extracted automatically."
                  className="ui-textarea w-full resize-none"
                />
              </div>
              <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="ui-label">Incident timestamp</span>
                  <button
                    type="button"
                    onClick={() => setUseCustomIncidentTime((v) => !v)}
                    className={`ui-btn-secondary h-7 px-2.5 text-[11px] ${
                      useCustomIncidentTime ? 'border-[var(--accent)] text-[var(--accent-text)]' : ''
                    }`}
                  >
                    {useCustomIncidentTime ? 'Using custom time' : 'Current time'}
                  </button>
                </div>
                {useCustomIncidentTime && (
                  <DateTimeTimezonePicker
                    value={incidentTimeVal}
                    onChange={setIncidentTimeVal}
                    hour12={clockSettings.hour12}
                    dateFormat={clockSettings.dateFormat}
                    compact
                  />
                )}
              </div>
            </div>
            <div className="px-5 py-3.5 bg-[var(--bg-sidebar)] border-t border-[var(--border-subtle)] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="ui-btn-secondary"
              >
                Cancel
              </button>
              <button type="submit" className="ui-btn-primary">
                Create case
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
    <Suspense
      fallback={
        <div className="py-12 text-center text-[13px] text-[var(--text-muted)]">
          Loading case docket...
        </div>
      }
    >
      <CasesContent />
    </Suspense>
  );
}
