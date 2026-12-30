"use client";

import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  computeSha256Hex,
  defangIOC,
  verifyCustodyChain,
} from '@repo/shared';
import { useThreats } from '../../../../../hooks/useThreats';
import { formatDateTime, getTzShortLabel } from '../../../../../lib/datetime';

export default function CaseReportPage() {
  const params = useParams<{ id: string }>();
  const caseId = useMemo(() => {
    const raw = params?.id ?? '';
    try {
      return decodeURIComponent(raw);
    } catch {
      return '';
    }
  }, [params?.id]);
  const { threats, clockSettings } = useThreats();
  const [generatedAt] = useState(() => new Date());

  const record = useMemo(
    () => threats.find((t) => t.id.toLowerCase() === caseId.toLowerCase()) ?? null,
    [threats, caseId],
  );

  const [chainStatus, setChainStatus] = useState<{
    checked: boolean;
    valid: boolean;
    detail: string;
  }>({ checked: false, valid: false, detail: 'Verifying...' });

  useEffect(() => {
    if (!record) return;
    let cancelled = false;
    (async () => {
      if ((record.custodyChain ?? []).length === 0) {
        if (!cancelled) {
          setChainStatus({
            checked: true,
            valid: false,
            detail: 'No chained custody events recorded.',
          });
        }
        return;
      }
      const check = await verifyCustodyChain(record.custodyChain);
      if (!check.valid) {
        if (!cancelled) {
          setChainStatus({
            checked: true,
            valid: false,
            detail: check.reason ?? 'Chain integrity verification failed.',
          });
        }
        return;
      }
      let contentMsg = '';
      if (
        record.rawArtifact &&
        record.sha256 &&
        !record.rawArtifact.includes('[Truncated at ') &&
        !record.rawArtifact.startsWith('[Binary evidence file:') &&
        !record.rawArtifact.startsWith('Binary File Metadata:')
      ) {
        const digest = await computeSha256Hex(record.rawArtifact);
        if (digest !== record.sha256.toLowerCase()) {
          if (!cancelled) {
            setChainStatus({
              checked: true,
              valid: false,
              detail: 'Stored artifact content digest does not match recorded SHA-256.',
            });
          }
          return;
        }
        contentMsg = ' and primary artifact SHA-256 digest matched';
      }
      if (!cancelled) {
        setChainStatus({
          checked: true,
          valid: true,
          detail: `${record.custodyChain.length} hash-chained event(s) intact${contentMsg}.`,
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [record]);

  if (!record) {
    return (
      <div className="max-w-3xl mx-auto py-16 text-center space-y-4">
        <h1 className="ui-page-title">Case report not found</h1>
        <p className="ui-page-subtitle">
          Case <span className="font-mono">{caseId || '(unknown)'}</span> was not found in this local workspace.
        </p>
        <Link href="/cases" className="ui-btn-primary">
          Back to Case Docket
        </Link>
      </div>
    );
  }

  const tzShort = getTzShortLabel(generatedAt, clockSettings.timezone);

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-10">
      {/* Screen-only toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <Link
          href={`/cases?id=${encodeURIComponent(record.id)}`}
          className="ui-btn-secondary"
        >
          ← Back to Case Docket
        </Link>
        <button
          type="button"
          onClick={() => window.print()}
          className="ui-btn-primary"
        >
          Print / Save PDF
        </button>
      </div>

      {/* Printable Forensic Report Document */}
      <article className="ui-card p-6 md:p-10 space-y-8 print:border-0 print:p-0 print:shadow-none">
        {/* Letterhead (use div, not header, so global @media print header rule never hides it) */}
        <div className="pb-6 border-b border-[var(--border-main)] flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-text)]">
              Aegis Digital Forensics &amp; Case Report
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              {record.threatType}
            </h1>
            <p className="text-[13px] font-mono text-[var(--text-muted)]">
              Case ID: {record.id}
            </p>
          </div>
          <div className="sm:text-right space-y-1 text-[12px]">
            <div>
              <span className="text-[var(--text-muted)]">Classification: </span>
              <span className="font-semibold text-[var(--text-primary)]">
                {record.classification} ({record.confidenceScore}%)
              </span>
            </div>
            <div>
              <span className="text-[var(--text-muted)]">Status: </span>
              <span className="font-medium text-[var(--text-primary)]">{record.status}</span>
            </div>
            <div>
              <span className="text-[var(--text-muted)]">Generated: </span>
              <span className="font-mono tabular text-[var(--text-body)]">
                {formatDateTime(generatedAt, clockSettings)} {tzShort}
              </span>
            </div>
          </div>
        </div>

        {/* Executive Metadata Grid */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-[var(--radius-active)] bg-[var(--bg-input)] border border-[var(--border-subtle)] text-[12px]">
          <div>
            <div className="text-[var(--text-muted)] mb-0.5">Case Owner</div>
            <div className="font-medium text-[var(--text-primary)]">{record.assignee}</div>
          </div>
          <div>
            <div className="text-[var(--text-muted)] mb-0.5">Source Type</div>
            <div className="font-medium text-[var(--text-primary)]">{record.type}</div>
          </div>
          <div>
            <div className="text-[var(--text-muted)] mb-0.5">Analysis Engine</div>
            <div className="font-mono text-[var(--text-primary)]">{record.analysisSource}</div>
          </div>
          <div>
            <div className="text-[var(--text-muted)] mb-0.5">Recorded (Local)</div>
            <div className="font-mono tabular text-[var(--text-primary)]">
              {formatDateTime(record.timestamp, clockSettings)}
            </div>
          </div>
        </section>

        {/* Integrity Verification Stamp */}
        <section
          className={`p-4 rounded-[var(--radius-active)] border text-[13px] ${
            chainStatus.valid
              ? 'bg-[var(--success-soft)] border-[var(--success-border)] text-[var(--success-text)]'
              : 'bg-[var(--warning-soft)] border-[var(--warning-border)] text-[var(--warning-text)]'
          }`}
        >
          <div className="font-semibold">
            {chainStatus.checked
              ? chainStatus.valid
                ? 'Integrity Verified — Custody Chain Intact'
                : 'Integrity Warning — Verification Incomplete or Failed'
              : 'Verifying SHA-256 Chain of Custody...'}
          </div>
          <p className="text-[12px] mt-1 opacity-90">{chainStatus.detail}</p>
          {record.sha256 && (
            <p className="font-mono text-[11px] break-all mt-2">
              Primary Artifact SHA-256: {record.sha256}
            </p>
          )}
        </section>

        {/* Technical Assessment & Recommendation */}
        <section className="space-y-4">
          <div>
            <h2 className="text-[14px] font-semibold text-[var(--text-primary)] mb-1.5">
              1. Technical Assessment
            </h2>
            <p className="text-[13px] text-[var(--text-body)] leading-relaxed whitespace-pre-wrap">
              {record.analysis}
            </p>
          </div>
          <div>
            <h2 className="text-[14px] font-semibold text-[var(--text-primary)] mb-1.5">
              2. Recommended Containment &amp; Remediation
            </h2>
            <p className="text-[13px] text-[var(--text-body)] leading-relaxed whitespace-pre-wrap">
              {record.recommendation}
            </p>
          </div>
        </section>

        {/* Defanged IOCs */}
        <section>
          <h2 className="text-[14px] font-semibold text-[var(--text-primary)] mb-2">
            3. Indicators of Compromise (Defanged) ({record.indicators.length})
          </h2>
          {record.indicators.length === 0 ? (
            <p className="text-[12px] text-[var(--text-muted)]">No indicators recorded.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {record.indicators.map((ioc, i) => (
                <div
                  key={`${ioc}-${i}`}
                  className="px-3 py-1.5 rounded-[var(--radius-active)] bg-[var(--bg-input)] border border-[var(--border-subtle)] font-mono text-[11px] text-[var(--text-body)] break-all"
                >
                  {defangIOC(ioc)}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* MITRE ATT&CK Table */}
        <section>
          <h2 className="text-[14px] font-semibold text-[var(--text-primary)] mb-2">
            4. MITRE ATT&amp;CK Mapping ({(record.mitreTechniques ?? []).length})
          </h2>
          {(record.mitreTechniques ?? []).length === 0 ? (
            <p className="text-[12px] text-[var(--text-muted)]">No technique mappings recorded.</p>
          ) : (
            <table className="ui-table border border-[var(--border-subtle)] rounded-[var(--radius-active)] overflow-hidden">
              <thead>
                <tr>
                  <th>Technique ID</th>
                  <th>Technique Name</th>
                  <th>Tactic</th>
                </tr>
              </thead>
              <tbody>
                {record.mitreTechniques.map((m) => (
                  <tr key={m.techniqueId}>
                    <td className="font-mono font-medium">{m.techniqueId}</td>
                    <td>{m.techniqueName}</td>
                    <td>{m.tactic}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        {/* Evidence Inventory */}
        <section>
          <h2 className="text-[14px] font-semibold text-[var(--text-primary)] mb-2">
            5. Attached Evidence Artifacts ({(record.evidence ?? []).length})
          </h2>
          {(record.evidence ?? []).length === 0 ? (
            <p className="text-[12px] text-[var(--text-muted)]">No attached artifacts.</p>
          ) : (
            <table className="ui-table border border-[var(--border-subtle)] rounded-[var(--radius-active)] overflow-hidden">
              <thead>
                <tr>
                  <th>Artifact ID</th>
                  <th>Filename</th>
                  <th>Size</th>
                  <th>SHA-256</th>
                </tr>
              </thead>
              <tbody>
                {record.evidence.map((ev) => (
                  <tr key={ev.id}>
                    <td className="font-mono whitespace-nowrap">{ev.id}</td>
                    <td>{ev.fileName}</td>
                    <td className="font-mono tabular whitespace-nowrap">
                      {ev.sizeBytes.toLocaleString()} B
                    </td>
                    <td className="font-mono text-[10px] break-all">{ev.sha256}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        {/* Chain of Custody Ledger */}
        <section>
          <h2 className="text-[14px] font-semibold text-[var(--text-primary)] mb-2">
            6. Chain of Custody Ledger ({(record.custodyChain ?? []).length})
          </h2>
          {(record.custodyChain ?? []).length === 0 ? (
            <p className="text-[12px] text-[var(--text-muted)]">No custody events logged.</p>
          ) : (
            <table className="ui-table border border-[var(--border-subtle)] rounded-[var(--radius-active)] overflow-hidden">
              <thead>
                <tr>
                  <th>Timestamp (UTC)</th>
                  <th>Action</th>
                  <th>Actor</th>
                  <th>Summary / Event Hash</th>
                </tr>
              </thead>
              <tbody>
                {record.custodyChain.map((ev) => (
                  <tr key={ev.id}>
                    <td className="font-mono text-[11px] whitespace-nowrap tabular">
                      {ev.timestamp.replace('T', ' ').slice(0, 19)} UTC
                    </td>
                    <td className="whitespace-nowrap font-medium">{ev.action}</td>
                    <td className="whitespace-nowrap">{ev.actor}</td>
                    <td className="text-[12px]">
                      <div>{ev.note || ev.action}</div>
                      <div className="font-mono text-[10px] text-[var(--text-muted)] break-all mt-0.5">
                        Hash: {ev.eventHash}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        {/* Analyst Notes */}
        <section>
          <h2 className="text-[14px] font-semibold text-[var(--text-primary)] mb-2">
            7. Investigator Notes ({(record.notes ?? []).length})
          </h2>
          {(record.notes ?? []).length === 0 ? (
            <p className="text-[12px] text-[var(--text-muted)]">No analyst notes logged.</p>
          ) : (
            <div className="space-y-2">
              {record.notes.map((n) => (
                <div
                  key={n.id}
                  className="p-3 rounded-[var(--radius-active)] bg-[var(--bg-input)] border border-[var(--border-subtle)] text-[12px]"
                >
                  <div className="flex justify-between gap-2 text-[var(--text-muted)] mb-1">
                    <span className="font-medium text-[var(--text-primary)]">{n.author}</span>
                    <span className="font-mono tabular">
                      {formatDateTime(n.timestamp, clockSettings)} {tzShort}
                    </span>
                  </div>
                  <p className="text-[var(--text-body)] whitespace-pre-wrap">{n.text}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Examiner Signature Block */}
        <footer className="pt-8 border-t border-[var(--border-main)] grid grid-cols-1 sm:grid-cols-2 gap-8 text-[12px] text-[var(--text-muted)]">
          <div className="space-y-6">
            <div>Prepared By (Signature / Name / Badge ID)</div>
            <div className="border-b border-[var(--border-strong)] h-6" />
          </div>
          <div className="space-y-6">
            <div>Reviewed By (Supervisor Signature &amp; Date)</div>
            <div className="border-b border-[var(--border-strong)] h-6" />
          </div>
        </footer>
      </article>
    </div>
  );
}
