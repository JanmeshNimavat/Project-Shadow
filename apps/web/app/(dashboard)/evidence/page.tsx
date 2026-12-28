"use client";

import { useMemo, useRef, useState } from 'react';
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
  'Verified',
  'Transferred',
  'Exported',
  'Archived',
];

export default function EvidencePage() {
  const { threats, clockSettings, addThreat, addEvidenceToCase, appendCustodyLog } = useThreats();
  const [selectedCaseId, setSelectedCaseId] = useState<string>('');
  const [verifyResults, setVerifyResults] = useState<
    Record<string, { valid: boolean; message: string }>
  >({});
  const [uploadTargetCaseId, setUploadTargetCaseId] = useState<string>('');
  const [custodyAction, setCustodyAction] = useState<CustodyAction>('Verified');
  const [custodyNote, setCustodyNote] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const allArtifacts = useMemo(
    () =>
      threats.flatMap((t) =>
        (t.evidence ?? []).map((ev) => ({
          ...ev,
          threatType: t.threatType,
          classification: t.classification,
        })),
      ),
    [threats],
  );

  const activeCase = useMemo(() => {
    if (selectedCaseId) {
      return threats.find((t) => t.id === selectedCaseId) ?? threats[0] ?? null;
    }
    return threats[0] ?? null;
  }, [threats, selectedCaseId]);

  const handleUploadFile = async (file: File) => {
    try {
      const buffer = await file.arrayBuffer();
      const sha256 = await computeSha256Hex(buffer);
      const isTextLike =
        file.type.startsWith('text/') ||
        /\.(txt|log|csv|json|xml|sql|ps1|sh|py|js|ts|eml|yml|yaml)$/i.test(file.name);
      let contentPreview: string;
      if (isTextLike) {
        contentPreview = new TextDecoder('utf-8', { fatal: false }).decode(
          buffer.slice(0, 50_000),
        );
        if (buffer.byteLength > 50_000) {
          contentPreview = contentPreview.slice(0, 49_850) + `\n\n[Truncated at 50000 bytes; SHA-256 covers the full ${file.size} byte file.]`;
        }
      } else {
        contentPreview = `[Binary evidence file: ${file.name} (${file.size} bytes, MIME ${file.type || 'application/octet-stream'})]`;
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
        });
        setSelectedCaseId(targetId);
        toast.success(`Hashed & attached ${file.name} to ${targetId}.`);
      } else {
        const created = await addThreat({
          type: 'Suspicious File',
          classification: 'Suspicious',
          confidenceScore: 50,
          threatType: `Evidence Upload: ${file.name}`,
          analysis: 'Uploaded directly to Evidence Locker. Run ATI Engine for classification.',
          indicators: [`sha256:${sha256}`],
          recommendation: 'Verify provenance and submit text/logs to ATI Engine if further triage is required.',
          rawArtifact: contentPreview,
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          sizeBytes: file.size,
          sha256,
          analysisSource: 'manual-entry',
        });
        setSelectedCaseId(created.id);
        toast.success(`Created ${created.id} with verified SHA-256 digest.`);
      }
    } catch {
      toast.error('Failed to hash or record uploaded artifact.');
    }
  };

  const handleVerifyChain = async (caseId: string) => {
    const target = threats.find((t) => t.id === caseId);
    if (!target) return;
    const chainCheck = await verifyCustodyChain(target.custodyChain ?? []);

    if (!chainCheck.valid) {
      setVerifyResults((prev) => ({
        ...prev,
        [caseId]: {
          valid: false,
          message: chainCheck.reason ?? 'Custody chain verification failed.',
        },
      }));
      toast.error(`INTEGRITY ALERT on ${caseId}: ${chainCheck.reason}`);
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
        contentNote = ' (binary bytes stored externally; digest metadata preserved)';
      } else {
        const recomputed = await computeSha256Hex(target.rawArtifact);
        if (recomputed !== target.sha256.toLowerCase()) {
          setVerifyResults((prev) => ({
            ...prev,
            [caseId]: {
              valid: false,
              message: 'Stored artifact content digest does not match recorded SHA-256.',
            },
          }));
          toast.error(`Hash mismatch on ${caseId}.`);
          return;
        }
        contentNote = ' + full content digest matched';
      }
    } else if (target.rawArtifact?.includes('[Truncated at ')) {
      contentNote = ' (truncated preview; full-file SHA-256 recorded at ingest)';
    }

    setVerifyResults((prev) => ({
      ...prev,
      [caseId]: {
        valid: true,
        message: `VERIFIED: ${(target.custodyChain ?? []).length} hash-chained event(s) intact${contentNote}.`,
      },
    }));
    toast.success(`Custody chain intact for ${caseId}.`);
  };

  const handleAppendEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCase) return;
    const note = custodyNote.trim() || `Manual custody action: ${custodyAction}`;
    await appendCustodyLog(activeCase.id, custodyAction, note);
    setCustodyNote('');
    toast.success(`Appended "${custodyAction}" event.`);
  };

  return (
    <div className="space-y-4 pb-8">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-3 border-b border-[#26303D]">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-white">
            Evidence Locker &amp; Chain of Custody
          </h1>
          <p className="text-[11px] font-mono text-[#7E8B9B] mt-0.5 tabular">
            ALGORITHM: WEB CRYPTO SHA-256 · LINKED EVENT LEDGER · ARTIFACTS: {allArtifacts.length}
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 no-print">
          {threats.length > 0 && (
            <select
              aria-label="Target case for artifact upload"
              value={uploadTargetCaseId}
              onChange={(e) => setUploadTargetCaseId(e.target.value)}
              className="h-8 bg-[#0B0F14] border border-[#26303D] rounded-[2px] px-2.5 text-[11px] font-mono text-[#D0D8E2]"
            >
              <option value="">TARGET: ACTIVE CASE</option>
              {threats.map((t) => (
                <option key={t.id} value={t.id}>{t.id}</option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-8 px-3.5 bg-[#0F62FE] hover:bg-[#0353E9] text-white text-[11px] font-mono font-semibold uppercase tracking-[0.06em] rounded-[2px]"
          >
            + Hash &amp; Ingest File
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Custody Ledger */}
        <section className="lg:col-span-4 soc-panel flex flex-col">
          <div className="h-9 px-4 border-b border-[#26303D] bg-[#181F29] flex items-center justify-between">
            <h2 className="text-[11px] font-mono font-semibold uppercase tracking-[0.08em] text-[#E6EBF1]">
              Custody Hash Ledger
            </h2>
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
                    void appendCustodyLog(activeCase.id, 'Exported', 'Exported Custody Certificate JSON.');
                    toast.success('Exported Custody Certificate JSON.');
                  }}
                  className="h-6 px-2 bg-[#12171F] hover:bg-[#181F29] border border-[#384658] text-[#D0D8E2] text-[10px] font-mono uppercase"
                >
                  Export Cert
                </button>
                <button
                  type="button"
                  onClick={() => void handleVerifyChain(activeCase.id)}
                  className="h-6 px-2 bg-[#24A148]/15 hover:bg-[#24A148]/25 border border-[#24A148]/50 text-[#42BE65] text-[10px] font-mono uppercase"
                >
                  Verify Chain
                </button>
              </div>
            )}
          </div>

          <div className="p-4 space-y-3 flex-1">
            {!activeCase ? (
              <p className="font-mono text-xs text-[#7E8B9B] py-8 text-center">
                NO ACTIVE CHAINS RECORDED
              </p>
            ) : (
              <>
                <select
                  aria-label="Select case timeline"
                  value={activeCase.id}
                  onChange={(e) => setSelectedCaseId(e.target.value)}
                  className="w-full h-8 bg-[#0B0F14] border border-[#26303D] px-2.5 text-[11px] font-mono text-white"
                >
                  {threats.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.id} — {t.threatType}
                    </option>
                  ))}
                </select>

                {verifyResults[activeCase.id] && (
                  <div
                    className={`p-2.5 border text-[11px] font-mono ${
                      verifyResults[activeCase.id]!.valid
                        ? 'bg-[#24A148]/10 border-[#24A148]/40 text-[#42BE65]'
                        : 'bg-[#DA1E28]/10 border-[#DA1E28]/40 text-[#FA4D56]'
                    }`}
                  >
                    {verifyResults[activeCase.id]!.message}
                  </div>
                )}

                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {(activeCase.custodyChain ?? []).length === 0 ? (
                    <p className="text-[11px] font-mono text-[#5C6A7B]">
                      Legacy record — no chained events recorded prior to v2.
                    </p>
                  ) : (
                    activeCase.custodyChain.map((event) => (
                      <div
                        key={event.id}
                        className="p-2.5 bg-[#0B0F14] border border-[#1C2430] border-l-2 border-l-[#0F62FE] space-y-1"
                      >
                        <div className="flex justify-between text-[10px] font-mono">
                          <span className="text-[#4589FF] font-semibold uppercase">{event.action}</span>
                          <span className="text-[#6A788A] tabular">
                            {formatDateTime(event.timestamp, clockSettings)}{' '}
                            {getTzShortLabel(new Date(event.timestamp), clockSettings.timezone)}
                          </span>
                        </div>
                        <p className="text-xs text-[#E6EBF1]">{event.note || event.action}</p>
                        <div className="text-[9px] font-mono text-[#6A788A] space-y-0.5 pt-1 border-t border-[#1C2430]">
                          <p>ACTOR: {event.actor}</p>
                          <p className="truncate text-[#08BDBA]">HASH: {event.eventHash}</p>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <form onSubmit={(e) => void handleAppendEvent(e)} className="space-y-2 pt-3 border-t border-[#26303D] no-print">
                  <div className="flex gap-1.5">
                    <select
                      value={custodyAction}
                      onChange={(e) => setCustodyAction(e.target.value as CustodyAction)}
                      className="h-8 bg-[#0B0F14] border border-[#26303D] px-2 text-[11px] font-mono text-white"
                    >
                      {CUSTODY_ACTIONS.map((a) => (
                        <option key={a} value={a}>{a.toUpperCase()}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={custodyNote}
                      onChange={(e) => setCustodyNote(e.target.value)}
                      placeholder="Log note..."
                      className="flex-1 h-8 bg-[#0B0F14] border border-[#26303D] px-2.5 text-xs font-mono text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    className="h-8 w-full bg-[#181F29] hover:bg-[#222B38] border border-[#384658] text-[10px] font-mono uppercase tracking-wider text-white"
                  >
                    Append Chained Event
                  </button>
                </form>
              </>
            )}
          </div>
        </section>

        {/* Evidence Inventory Table */}
        <section className="lg:col-span-8 soc-panel overflow-hidden flex flex-col">
          <div className="h-9 px-4 border-b border-[#26303D] bg-[#181F29] flex items-center justify-between">
            <h2 className="text-[11px] font-mono font-semibold uppercase tracking-[0.08em] text-[#E6EBF1]">
              Evidence Inventory ({allArtifacts.length})
            </h2>
            <span className="hidden sm:inline text-[10px] font-mono text-[#7E8B9B]">
              CLIENT STORAGE · MIGRATE TO POSTGRES FOR LEGAL ADMISSIBILITY
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#0E131A] border-b border-[#26303D] text-[10px] font-mono uppercase tracking-[0.08em] text-[#7E8B9B]">
                  <th className="px-3 py-2 font-semibold">Artifact / Case</th>
                  <th className="px-3 py-2 font-semibold">Filename / Size</th>
                  <th className="px-3 py-2 font-semibold">SHA-256 Digest</th>
                  <th className="px-3 py-2 font-semibold text-right">Integrity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1C2430] text-xs">
                {allArtifacts.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-12 text-center font-mono text-xs text-[#7E8B9B]">
                      VAULT EMPTY — INGEST A FILE OR ANALYZE AN ARTIFACT
                    </td>
                  </tr>
                ) : (
                  allArtifacts.map((ev) => {
                    const result = verifyResults[ev.caseId];
                    return (
                      <tr
                        key={ev.id}
                        onClick={() => setSelectedCaseId(ev.caseId)}
                        className={`hover:bg-[#181F29] transition-colors cursor-pointer ${
                          activeCase?.id === ev.caseId ? 'bg-[#0F62FE]/10' : ''
                        }`}
                      >
                        <td className="px-3 py-2.5 whitespace-nowrap font-mono">
                          <div className="text-white font-medium">{ev.id}</div>
                          <Link
                            href={`/cases?id=${encodeURIComponent(ev.caseId)}`}
                            onClick={(e) => e.stopPropagation()}
                            className="text-[10px] text-[#4589FF] hover:underline"
                          >
                            {ev.caseId}
                          </Link>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="text-[#D0D8E2] truncate max-w-[180px]">{ev.fileName}</div>
                          <div className="text-[10px] font-mono text-[#7E8B9B] tabular">
                            {ev.mimeType} · {ev.sizeBytes.toLocaleString()} B
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[10px] text-[#08BDBA]">
                          <div className="flex items-center gap-2 max-w-[260px]">
                            <span className="truncate">{ev.sha256}</span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void navigator.clipboard.writeText(ev.sha256);
                                toast.success('Copied SHA-256.');
                              }}
                              className="px-1.5 py-0.5 border border-[#384658] bg-[#181F29] text-[9px] text-[#D0D8E2] hover:text-white shrink-0"
                            >
                              COPY
                            </button>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap text-right">
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-mono uppercase border rounded-[2px] ${
                              result && !result.valid
                                ? 'border-[#DA1E28]/50 text-[#FA4D56] bg-[#DA1E28]/15'
                                : 'border-[#24A148]/50 text-[#42BE65] bg-[#24A148]/15'
                            }`}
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
