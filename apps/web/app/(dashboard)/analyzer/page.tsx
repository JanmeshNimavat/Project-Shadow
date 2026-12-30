"use client";

import { useState, useRef } from 'react';
import Link from 'next/link';
import { useAuth, useUser } from '@clerk/nextjs';
import { toast } from 'sonner';
import {
  analyzeArtifactLocally,
  computeSha256Hex,
  defangIOC,
  type AnalyzeResponse,
  type ArtifactType,
} from '@repo/shared';
import { useThreats } from '../../../hooks/useThreats';
import { BatchTriagePanel } from '../../../components/BatchTriagePanel';

const ARTIFACT_TYPES: ArtifactType[] = [
  'Web Link / Email',
  'Network Traffic',
  'System Logs',
  'Suspicious File',
  'Database Query',
  'Other / Raw Text',
];

const MAX_TEXT_BYTES = 50_000;

export default function AnalyzerPage() {
  const { isSignedIn } = useAuth();
  const { user } = useUser();
  const actorName =
    user?.fullName ||
    user?.username ||
    user?.primaryEmailAddress?.emailAddress ||
    (isSignedIn ? 'Signed-in Analyst' : 'Guest Analyst');
  const { addThreat, preferences } = useThreats();
  const [artifactType, setArtifactType] = useState<ArtifactType>('Web Link / Email');
  const [mode, setMode] = useState<'single' | 'batch'>('single');
  const [content, setContent] = useState('');
  const [fileMeta, setFileMeta] = useState<{
    name: string;
    mimeType: string;
    sizeBytes: number;
    sha256: string;
  } | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [report, setReport] = useState<AnalyzeResponse | null>(null);
  const [savedCaseId, setSavedCaseId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelected = async (file: File) => {
    try {
      const buffer = await file.arrayBuffer();
      const sha256 = await computeSha256Hex(buffer);
      const isTextLike =
        file.type.startsWith('text/') ||
        /\.(txt|log|csv|json|xml|sql|ps1|sh|py|js|ts|eml|yml|yaml|conf|ini|cfg)$/i.test(
          file.name,
        );

      let preview = '';
      if (isTextLike) {
        const sliced = buffer.slice(0, MAX_TEXT_BYTES);
        preview = new TextDecoder('utf-8', { fatal: false }).decode(sliced);
        if (buffer.byteLength > MAX_TEXT_BYTES) {
          preview =
            preview.slice(0, MAX_TEXT_BYTES - 140) +
            `\n\n[Truncated at ${MAX_TEXT_BYTES} bytes; SHA-256 above covers the full ${file.size} byte file.]`;
        }
      } else {
        const headerBytes = Array.from(new Uint8Array(buffer.slice(0, 32)))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join(' ');
        preview = [
          `Binary File Metadata:`,
          `Name: ${file.name}`,
          `MIME: ${file.type || 'application/octet-stream'}`,
          `Size: ${file.size} bytes`,
          `SHA-256: ${sha256}`,
          `Magic Header (first 32 bytes hex): ${headerBytes}`,
        ].join('\n');
      }

      setFileMeta({
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        sha256,
      });
      setContent(preview.slice(0, MAX_TEXT_BYTES));
      setArtifactType('Suspicious File');
      toast.success(`Loaded ${file.name} and computed SHA-256 digest.`);
    } catch {
      toast.error('Failed to read or hash attached file.');
    }
  };

  const runLocalFallback = async (trimmed: string, sha256: string, reason: string) => {
    const localResult = analyzeArtifactLocally(artifactType, trimmed, sha256);
    setReport(localResult);
    setNotice(reason);
    const created = await addThreat({
      type: artifactType,
      ...localResult,
      rawArtifact: trimmed,
      fileName: fileMeta?.name,
      mimeType: fileMeta?.mimeType,
      sizeBytes: fileMeta?.sizeBytes,
      actor: actorName,
    });
    setSavedCaseId(created.id);
    toast.info(`Saved local analysis as ${created.id}`);
  };

  const handleAnalyze = async () => {
    const trimmed = content.trim();
    if (!trimmed) return;

    setIsAnalyzing(true);
    setError('');
    setNotice('');
    setReport(null);
    setSavedCaseId(null);

    try {
      const sha256 = fileMeta?.sha256 ?? (await computeSha256Hex(trimmed));

      if (!isSignedIn && preferences.autoLocalFallback) {
        await runLocalFallback(
          trimmed,
          sha256,
          'Guest mode: analyzed locally with deterministic IOC and MITRE rules (no data sent externally). Sign in to enable cloud AI.',
        );
        return;
      }

      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          artifactType,
          content: trimmed,
          fileName: fileMeta?.name,
          clientSha256: sha256,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        const shouldFallback =
          preferences.autoLocalFallback &&
          (res.status === 401 || res.status === 503 || res.status === 502 || res.status === 504);

        if (shouldFallback) {
          await runLocalFallback(
            trimmed,
            sha256,
            `${data?.error ?? 'Cloud AI unavailable.'} Ran local analysis fallback instead.`,
          );
          return;
        }
        throw new Error(data?.error ?? 'Failed to analyze threat.');
      }

      const result = data as AnalyzeResponse;
      setReport(result);
      const created = await addThreat({
        type: artifactType,
        ...result,
        rawArtifact: trimmed,
        fileName: fileMeta?.name,
        mimeType: fileMeta?.mimeType,
        sizeBytes: fileMeta?.sizeBytes,
        actor: actorName,
      });
      setSavedCaseId(created.id);
      toast.success(`Analysis saved as ${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unexpected analysis error.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="ui-page-title">Artifact Analyzer</h1>
          <p className="ui-page-subtitle">
            Inspect URLs, emails, logs, or files with SHA-256 hashing, IOC extraction, and MITRE mapping.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 rounded-[var(--radius-active)] bg-[var(--bg-input)] border border-[var(--border-main)] gap-1">
            <button
              type="button"
              onClick={() => setMode('single')}
              className={`h-7 px-3 rounded-[calc(var(--radius-active)-2px)] text-[12px] font-medium transition-colors ${
                mode === 'single'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              Single artifact
            </button>
            <button
              type="button"
              onClick={() => setMode('batch')}
              className={`h-7 px-3 rounded-[calc(var(--radius-active)-2px)] text-[12px] font-medium transition-colors ${
                mode === 'batch'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              Batch triage
            </button>
          </div>
          {!isSignedIn && (
            <Link href="/sign-in" className="ui-badge ui-badge-warning py-1 px-3">
              Guest mode · Sign in for cloud AI →
            </Link>
          )}
        </div>
      </div>

      {mode === 'batch' ? (
        <BatchTriagePanel actorName={actorName} artifactType={artifactType} />
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Input */}
        <section className="ui-card flex flex-col">
          <div className="ui-card-header">
            <h2 className="ui-card-title">Input artifact</h2>
            <span className="text-[11px] font-mono text-[var(--text-muted)] tabular">
              {content.length.toLocaleString()} / {MAX_TEXT_BYTES.toLocaleString()} bytes
            </span>
          </div>

          <div className="p-5 space-y-4 flex-1 flex flex-col">
            <div className="flex flex-wrap gap-1.5">
              {ARTIFACT_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setArtifactType(type)}
                  className={`px-3 py-1.5 rounded-full text-[12px] font-medium border transition-colors ${
                    artifactType === type
                      ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]'
                      : 'bg-[var(--bg-input)] border-[var(--border-main)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>

            <div className="relative flex-1">
              <textarea
                value={content}
                maxLength={MAX_TEXT_BYTES}
                onChange={(e) => {
                  setContent(e.target.value);
                  if (fileMeta) setFileMeta(null);
                }}
                placeholder={`Paste ${artifactType.toLowerCase()}, email headers, SQL, URLs, or log entries...`}
                className="ui-textarea w-full h-72 pb-12 font-mono text-[12px] leading-relaxed resize-none"
              />
              <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="ui-btn-secondary h-7 px-2.5 text-[11px]"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                  </svg>
                  Attach &amp; hash file
                </button>
                {content && (
                  <button
                    type="button"
                    onClick={() => {
                      setContent('');
                      setFileMeta(null);
                      setReport(null);
                      setNotice('');
                      setError('');
                      setSavedCaseId(null);
                    }}
                    className="ui-btn-ghost h-7 px-2.5 text-[11px]"
                  >
                    Clear
                  </button>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleFileSelected(file);
                    e.target.value = '';
                  }}
                />
              </div>
            </div>

            {fileMeta && (
              <div className="p-3 rounded-[var(--radius-active)] bg-[var(--bg-input)] border border-[var(--border-main)] text-[12px] space-y-1">
                <div className="flex justify-between gap-2 text-[var(--text-primary)] font-medium">
                  <span className="truncate">{fileMeta.name}</span>
                  <span className="text-[var(--text-muted)] font-mono tabular shrink-0">
                    {fileMeta.sizeBytes.toLocaleString()} B
                  </span>
                </div>
                <p className="text-[11px] font-mono text-[var(--accent-secondary)] break-all">
                  SHA-256: {fileMeta.sha256}
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleAnalyze()}
              disabled={isAnalyzing || !content.trim()}
              className="ui-btn-primary w-full h-10"
            >
              {isAnalyzing ? 'Analyzing artifact...' : 'Analyze artifact'}
            </button>

            {error && (
              <div className="p-3 rounded-[var(--radius-active)] bg-[var(--danger-soft)] border border-[var(--danger-border)] text-[var(--danger-text)] text-[12px]">
                {error}
              </div>
            )}
          </div>
        </section>

        {/* Results */}
        <section className="ui-card flex flex-col">
          <div className="ui-card-header">
            <h2 className="ui-card-title">Assessment report</h2>
            {report && (
              <span
                className={
                  report.analysisSource !== 'deterministic-local'
                    ? 'ui-badge ui-badge-info'
                    : 'ui-badge ui-badge-warning'
                }
              >
                {report.analysisSource !== 'deterministic-local'
                  ? `Cloud AI (${report.analysisSource})`
                  : 'Local rules'}
              </span>
            )}
          </div>

          <div className="p-5 flex-1 flex flex-col gap-5">
            {notice && (
              <div className="p-3 rounded-[var(--radius-active)] bg-[var(--warning-soft)] border border-[var(--warning-border)] text-[var(--warning-text)] text-[12px] leading-relaxed">
                {notice}
              </div>
            )}

            {!report && !isAnalyzing && (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-16 gap-2">
                <div className="w-11 h-11 rounded-full bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--text-muted)] mb-1">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.6} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                  </svg>
                </div>
                <p className="text-[13px] font-medium text-[var(--text-primary)]">
                  Ready to inspect
                </p>
                <p className="text-[12px] text-[var(--text-muted)] max-w-xs">
                  Paste content or attach a file on the left to generate a verdict, IOC list, and MITRE mapping.
                </p>
              </div>
            )}

            {isAnalyzing && (
              <div className="flex-1 flex flex-col items-center justify-center py-16 gap-3 text-[13px] text-[var(--text-muted)]">
                <span className="w-6 h-6 rounded-full border-2 border-[var(--border-strong)] border-t-[var(--accent)] animate-spin" />
                <span>Hashing artifact and extracting indicators...</span>
              </div>
            )}

            {report && !isAnalyzing && (
              <div className="space-y-5">
                <div className="p-4 rounded-[var(--radius-active)] bg-[var(--bg-input)] border border-[var(--border-main)] flex items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <span
                      className={`ui-badge ${
                        report.classification === 'Malicious'
                          ? 'ui-badge-danger'
                          : report.classification === 'Suspicious'
                          ? 'ui-badge-warning'
                          : 'ui-badge-success'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          report.classification === 'Malicious'
                            ? 'bg-[var(--danger)]'
                            : report.classification === 'Suspicious'
                            ? 'bg-[var(--warning)]'
                            : 'bg-[var(--success)]'
                        }`}
                      />
                      {report.classification}
                    </span>
                    <div className="text-[15px] font-semibold text-[var(--text-primary)]">
                      {report.threatType}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[11px] text-[var(--text-muted)]">Confidence</div>
                    <div className="text-[24px] font-semibold text-[var(--text-primary)] tabular leading-tight">
                      {report.confidenceScore}
                      <span className="text-[13px] font-normal text-[var(--text-muted)]">%</span>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="ui-label mb-1.5">Summary</div>
                  <p className="text-[13px] text-[var(--text-body)] leading-relaxed">
                    {report.analysis}
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div className="ui-label">
                      Extracted indicators ({report.indicators.length})
                    </div>
                    {report.indicators.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(
                            report.indicators.map(defangIOC).join('\n'),
                          );
                          toast.success('Copied defanged indicators.');
                        }}
                        className="text-[12px] font-medium text-[var(--accent-text)] hover:underline"
                      >
                        Copy defanged
                      </button>
                    )}
                  </div>
                  {report.indicators.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {report.indicators.map((ioc, i) => (
                        <span
                          key={`${ioc}-${i}`}
                          title={defangIOC(ioc)}
                          className="px-2.5 py-1 rounded-[var(--radius-active)] bg-[var(--bg-input)] border border-[var(--border-subtle)] font-mono text-[11px] text-[var(--accent-secondary)] break-all"
                        >
                          {defangIOC(ioc)}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[12px] text-[var(--text-muted)]">
                      No indicators matched.
                    </p>
                  )}
                </div>

                {report.mitreTechniques && report.mitreTechniques.length > 0 && (
                  <div>
                    <div className="ui-label mb-2">MITRE ATT&amp;CK mapping</div>
                    <div className="rounded-[var(--radius-active)] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] bg-[var(--bg-input)]">
                      {report.mitreTechniques.map((m) => (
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

                <div>
                  <div className="ui-label mb-1.5">Recommended action</div>
                  <div className="p-3.5 rounded-[var(--radius-active)] bg-[var(--accent-soft)] text-[13px] text-[var(--text-primary)] leading-relaxed">
                    {report.recommendation}
                  </div>
                </div>

                <div className="p-3 rounded-[var(--radius-active)] bg-[var(--bg-input)] border border-[var(--border-subtle)] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] text-[var(--text-muted)]">SHA-256 digest</div>
                    <p className="font-mono text-[11px] text-[var(--success-text)] break-all mt-0.5">
                      {report.sha256}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(report.sha256);
                      toast.success('Copied SHA-256 digest.');
                    }}
                    className="ui-btn-secondary h-7 px-2.5 text-[11px] shrink-0"
                  >
                    Copy
                  </button>
                </div>

                {savedCaseId && (
                  <div className="flex items-center justify-between pt-3 border-t border-[var(--border-subtle)] text-[12px]">
                    <span className="text-[var(--text-muted)]">
                      Saved to docket as{' '}
                      <span className="font-mono text-[var(--text-primary)] font-medium">
                        {savedCaseId}
                      </span>
                    </span>
                    <Link
                      href={`/cases?id=${encodeURIComponent(savedCaseId)}`}
                      className="font-medium text-[var(--accent-text)] hover:underline"
                    >
                      Open case →
                    </Link>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
      )}
    </div>
  );
}
