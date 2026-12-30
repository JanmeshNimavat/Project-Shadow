"use client";

import { useMemo, useRef, useState } from 'react';
import { useAuth, useUser } from '@clerk/nextjs';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  computeSha256Hex,
  verifyCustodyChain,
  type CustodyAction,
} from '@repo/shared';
import { useThreats } from '../../../hooks/useThreats';
import { formatDateTime, getTzShortLabel } from '../../../lib/datetime';

const CUSTODY_ACTIONS: CustodyAction[] = [
  'Transferred',
  'Note Added',
  'Verified',
  'Exported',
  'Captured',
];

export default function EvidencePage() {
  const { isSignedIn } = useAuth();
  const { user } = useUser();
  const actorName =
    user?.fullName ||
    user?.username ||
    user?.primaryEmailAddress?.emailAddress ||
    (isSignedIn ? 'Signed-in Analyst' : 'Guest Analyst');
  const { threats, clockSettings, addThreat, addEvidenceToCase, appendCustodyLog } = useThreats();
  const [selectedCaseId, setSelectedCaseId] = useState<string>(threats[0]?.id ?? '');
  const [uploadTargetCaseId, setUploadTargetCaseId] = useState<string>('');
  const [verifyResults, setVerifyResults] = useState<
    Record<string, { valid: boolean; message: string }>
  >({});
  const [custodyAction, setCustodyAction] = useState<CustodyAction>('Verified');
  const [custodyNote, setCustodyNote] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const allArtifacts = useMemo(() => {
    return threats.flatMap((t) =>
      (t.evidence ?? []).map((ev) => ({
        ...ev,
        threatType: t.threatType,
      })),
    );
  }, [threats]);

  const activeCase = useMemo(
    () => threats.find((t) => t.id === selectedCaseId) ?? threats[0] ?? null,
    [threats, selectedCaseId],
  );

  const handleUploadFile = async (file: File) => {
    try {
      const buffer = await file.arrayBuffer();
      const sha256 = await computeSha256Hex(buffer);
      const isText =
        file.type.startsWith('text/') ||
        /\.(txt|log|csv|json|xml|sql|ps1|sh|py|js|ts|eml)$/i.test(file.name);
      let contentPreview = `[Binary evidence file: ${file.name}, ${file.size} bytes, SHA-256: ${sha256}]`;
      if (isText) {
        const sliced = buffer.slice(0, 50_000);
        contentPreview = new TextDecoder('utf-8', { fatal: false }).decode(sliced);
        if (buffer.byteLength > 50_000) {
          contentPreview =
            contentPreview.slice(0, 49_860) +
            `\n\n[Truncated at 50000 bytes; SHA-256 covers the full ${file.size} byte file.]`;
        }
      }

      const targetId = uploadTargetCaseId || activeCase?.id;
      if (targetId && threats.some((t) => t.id === targetId)) {
        await addEvidenceToCase(targetId, {
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          sizeBytes: file.size,
          sha256,
          source: 'manual-upload',
          contentPreview,
        }, actorName);
        setSelectedCaseId(targetId);
        toast.success(`Hashed and attached ${file.name} to ${targetId}.`);
      } else {
        const created = await addThreat({
          type: 'Suspicious File',
          classification: 'Suspicious',
          confidenceScore: 50,
          threatType: `Evidence upload: ${file.name}`,
          analysis: 'Uploaded directly to Evidence Locker. Run Artifact Analyzer for classification.',
          indicators: [`sha256:${sha256}`],
          recommendation: 'Verify provenance and analyze text or log content if further triage is needed.',
          rawArtifact: contentPreview,
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          sizeBytes: file.size,
          sha256,
          analysisSource: 'manual-entry',
          actor: actorName,
        });
        setSelectedCaseId(created.id);
        toast.success(`Created ${created.id} with verified SHA-256 digest.`);
      }
    } catch {
      toast.error('Failed to hash or record uploaded file.');
    }
  };

  const handleVerifyChain = async (caseId: string) => {
    const target = threats.find((t) => t.id === caseId);
    if (!target) return;
    if ((target.custodyChain ?? []).length === 0) {
      setVerifyResults((prev) => ({
        ...prev,
        [caseId]: {
          valid: false,
          message: 'No custody events recorded yet — integrity cannot be verified.',
        },
      }));
      toast.warning(`No custody events recorded for ${caseId}.`);
      return;
    }
    const chainCheck = await verifyCustodyChain(target.custodyChain ?? []);

    if (!chainCheck.valid) {
      setVerifyResults((prev) => ({
        ...prev,
        [caseId]: {
          valid: false,
          message: chainCheck.reason ?? 'Custody chain verification failed.',
        },
      }));
      toast.error(`Integrity alert on ${caseId}: ${chainCheck.reason}`);
      return;
    }

    let contentNote = '';
    if (
      target.rawArtifact &&
      target.sha256 &&
      !target.rawArtifact.includes('[Truncated at ')
    ) {
      const isBinaryPreview =
        target.rawArtifact.startsWith('[Binary evidence file:') ||
        target.rawArtifact.startsWith('Binary File Metadata:');
      if (isBinaryPreview) {
        contentNote = ' (binary bytes stored externally; metadata digest preserved)';
      } else {
        const recomputed = await computeSha256Hex(target.rawArtifact);
        if (recomputed !== target.sha256.toLowerCase()) {
          setVerifyResults((prev) => ({
            ...prev,
            [caseId]: {
              valid: false,
              message: 'Stored artifact digest does not match recorded SHA-256.',
            },
          }));
          toast.error(`Hash mismatch on ${caseId}.`);
          return;
        }
        contentNote = ' and content digest matched';
      }
    } else if (target.rawArtifact?.includes('[Truncated at ')) {
      contentNote = ' (truncated preview; full-file SHA-256 recorded at upload)';
    }

    setVerifyResults((prev) => ({
      ...prev,
      [caseId]: {
        valid: true,
        message: `Verified: ${(target.custodyChain ?? []).length} chained event(s) intact${contentNote}.`,
      },
    }));
    toast.success(`Custody chain intact for ${caseId}.`);
  };

  const handleAppendEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCase) return;
    const note = custodyNote.trim() || `Manual action: ${custodyAction}`;
    await appendCustodyLog(activeCase.id, custodyAction, note, actorName);
    setCustodyNote('');
    toast.success(`Logged "${custodyAction}" event.`);
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="ui-page-title">Evidence Locker</h1>
          <p className="ui-page-subtitle tabular">
            {allArtifacts.length} hashed artifact{allArtifacts.length === 1 ? '' : 's'} with linked SHA-256 chain of custody logs.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 no-print">
          {threats.length > 0 && (
            <select
              aria-label="Target case for artifact upload"
              value={uploadTargetCaseId}
              onChange={(e) => setUploadTargetCaseId(e.target.value)}
              className="ui-select"
            >
              <option value="">Attach to active case</option>
              {threats.map((t) => (
                <option key={t.id} value={t.id}>{t.id}</option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="ui-btn-primary"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
            </svg>
            Upload evidence
          </button>
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleUploadFile(file);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Custody Timeline */}
        <section className="lg:col-span-4 ui-card flex flex-col">
          <div className="ui-card-header">
            <h2 className="ui-card-title">Custody log</h2>
            {activeCase && (
              <div className="flex gap-1.5 no-print">
                <button
                  type="button"
                  onClick={() => {
                    const cert = {
                      certificateType: 'AEGIS_CUSTODY_CERTIFICATE_V1',
                      generatedAt: new Date().toISOString(),
                      caseId: activeCase.id,
                      threatType: activeCase.threatType,
                      artifactSha256: activeCase.sha256 ?? null,
                      verificationResult: verifyResults[activeCase.id] ?? null,
                      evidenceCount: (activeCase.evidence ?? []).length,
                      custodyChain: activeCase.custodyChain ?? [],
                    };
                    const blob = new Blob([JSON.stringify(cert, null, 2)], {
                      type: 'application/json',
                    });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${activeCase.id.toLowerCase()}_custody_cert.json`;
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                    void appendCustodyLog(activeCase.id, 'Exported', 'Exported Custody Certificate JSON.', actorName);
                    toast.success('Exported custody certificate.');
                  }}
                  className="ui-btn-secondary h-7 px-2.5 text-[11px]"
                >
                  Certificate
                </button>
                <button
                  type="button"
                  onClick={() => void handleVerifyChain(activeCase.id)}
                  className="ui-btn-primary h-7 px-2.5 text-[11px]"
                >
                  Verify
                </button>
              </div>
            )}
          </div>

          <div className="p-5 space-y-4 flex-1">
            {!activeCase ? (
              <p className="text-[12px] text-[var(--text-muted)] py-8 text-center">
                No custody chains yet. Upload a file or analyze an artifact.
              </p>
            ) : (
              <>
                <select
                  aria-label="Select case timeline"
                  value={activeCase.id}
                  onChange={(e) => setSelectedCaseId(e.target.value)}
                  className="ui-select w-full"
                >
                  {threats.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.id} — {t.threatType}
                    </option>
                  ))}
                </select>

                {verifyResults[activeCase.id] && (
                  <div
                    className={`p-3 rounded-[var(--radius-active)] border text-[12px] ${
                      verifyResults[activeCase.id]!.valid
                        ? 'bg-[var(--success-soft)] border-[var(--success-border)] text-[var(--success-text)]'
                        : 'bg-[var(--danger-soft)] border-[var(--danger-border)] text-[var(--danger-text)]'
                    }`}
                  >
                    {verifyResults[activeCase.id]!.message}
                  </div>
                )}

                <div className="space-y-4 max-h-80 overflow-y-auto pr-1">
                  {(activeCase.custodyChain ?? []).length === 0 ? (
                    <p className="text-[12px] text-[var(--text-muted)]">
                      No chained events recorded for this legacy record.
                    </p>
                  ) : (
                    activeCase.custodyChain.map((event, idx) => (
                      <div key={event.id} className="relative pl-5">
                        <span className="absolute left-0 top-1.5 w-2 h-2 rounded-full bg-[var(--accent)]" />
                        {idx < activeCase.custodyChain.length - 1 && (
                          <span className="absolute left-[3px] top-4 bottom-[-14px] w-px bg-[var(--border-main)]" />
                        )}
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-[var(--text-primary)]">
                            {event.action}
                          </span>
                          <span className="text-[var(--text-muted)] font-mono tabular">
                            {formatDateTime(event.timestamp, clockSettings)}{' '}
                            {getTzShortLabel(new Date(event.timestamp), clockSettings.timezone)}
                          </span>
                        </div>
                        <p className="text-[12px] text-[var(--text-body)] mt-0.5 leading-snug">
                          {event.note || event.action}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)] mt-1">
                          {event.actor} ·{' '}
                          <span className="font-mono text-[var(--accent-secondary)]">
                            {event.eventHash.slice(0, 14)}…
                          </span>
                        </p>
                      </div>
                    ))
                  )}
                </div>

                <form
                  onSubmit={(e) => void handleAppendEvent(e)}
                  className="space-y-2.5 pt-4 border-t border-[var(--border-subtle)] no-print"
                >
                  <div className="flex gap-2">
                    <select
                      value={custodyAction}
                      onChange={(e) => setCustodyAction(e.target.value as CustodyAction)}
                      className="ui-select"
                    >
                      {CUSTODY_ACTIONS.map((a) => (
                        <option key={a} value={a}>{a}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={custodyNote}
                      onChange={(e) => setCustodyNote(e.target.value)}
                      placeholder="Log note..."
                      className="ui-input flex-1 min-w-0"
                    />
                  </div>
                  <button type="submit" className="ui-btn-secondary w-full">
                    Add custody event
                  </button>
                </form>
              </>
            )}
          </div>
        </section>

        {/* Artifact Inventory */}
        <section className="lg:col-span-8 ui-card overflow-hidden flex flex-col">
          <div className="ui-card-header">
            <h2 className="ui-card-title">Stored artifacts ({allArtifacts.length})</h2>
            <span className="hidden sm:inline text-[11px] text-[var(--text-muted)]">
              Local browser storage — back with PostgreSQL for legal retention
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="ui-table">
              <thead>
                <tr>
                  <th>Artifact / Case</th>
                  <th>File</th>
                  <th>SHA-256 digest</th>
                  <th className="text-right">Status</th>
                </tr>
              </thead>
              <tbody>
                {allArtifacts.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-14 text-center">
                      <p className="text-[13px] font-medium text-[var(--text-primary)]">
                        Evidence locker is empty
                      </p>
                      <p className="text-[12px] text-[var(--text-muted)] mt-1">
                        Upload a file or run an analysis to generate verified SHA-256 records.
                      </p>
                    </td>
                  </tr>
                ) : (
                  allArtifacts.map((ev) => {
                    const result = verifyResults[ev.caseId];
                    return (
                      <tr
                        key={ev.id}
                        onClick={() => setSelectedCaseId(ev.caseId)}
                        className={`cursor-pointer ${
                          activeCase?.id === ev.caseId ? 'bg-[var(--accent-soft)]' : ''
                        }`}
                      >
                        <td className="whitespace-nowrap font-mono text-[12px]">
                          <div className="text-[var(--text-primary)] font-medium">{ev.id}</div>
                          <Link
                            href={`/cases?id=${encodeURIComponent(ev.caseId)}`}
                            onClick={(e) => e.stopPropagation()}
                            className="text-[11px] text-[var(--accent-text)] hover:underline"
                          >
                            {ev.caseId}
                          </Link>
                        </td>
                        <td>
                          <div className="text-[var(--text-primary)] truncate max-w-[190px]">
                            {ev.fileName}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)] tabular">
                            {ev.mimeType} · {ev.sizeBytes.toLocaleString()} B
                          </div>
                        </td>
                        <td className="font-mono text-[11px] text-[var(--accent-secondary)]">
                          <div className="flex items-center gap-2 max-w-[260px]">
                            <span className="truncate">{ev.sha256}</span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void navigator.clipboard.writeText(ev.sha256);
                                toast.success('Copied SHA-256 digest.');
                              }}
                              className="ui-btn-ghost h-6 px-2 text-[11px] shrink-0"
                            >
                              Copy
                            </button>
                          </div>
                        </td>
                        <td className="whitespace-nowrap text-right">
                          <span
                            className={
                              result && !result.valid
                                ? 'ui-badge ui-badge-danger'
                                : 'ui-badge ui-badge-success'
                            }
                          >
                            {result ? (result.valid ? 'Verified' : 'Tampered') : 'Hashed'}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
