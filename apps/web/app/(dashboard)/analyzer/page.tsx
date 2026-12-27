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
      toast.success(`Loaded ${file.name} (SHA-256 computed).`);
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
    toast.info(`Saved local heuristic analysis as ${created.id}`);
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
          'Guest Mode: executed deterministic local IOC & MITRE ATT&CK rules (zero external transmission). Sign in for NVIDIA Llama 3.1 70B inference.',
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
            `${data?.error ?? 'Cloud AI unavailable.'} Executed deterministic local analysis fallback.`,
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
      toast.success(`Analysis complete — logged as ${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unexpected analysis error.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="space-y-4 pb-8">
      {/* Header Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2 pb-3 border-b border-[#26303D]">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-white">
            Artifact Analyzer (ATI Engine)
          </h1>
          <p className="text-[11px] font-mono text-[#7E8B9B] mt-0.5">
            PIPELINE: SHA-256 DIGEST → IOC EXTRACTION → MITRE ATT&amp;CK →{' '}
            {isSignedIn ? 'NVIDIA LLAMA 3.1 70B' : 'LOCAL HEURISTIC RULESET'}
          </p>
        </div>
        {!isSignedIn && (
          <Link
            href="/sign-in"
            className="h-7 px-3 border border-[#F1C21B]/50 bg-[#F1C21B]/10 text-[#F1C21B] text-[10px] font-mono uppercase tracking-wider flex items-center self-start md:self-auto"
          >
            Guest Mode · Sign In for Cloud AI →
          </Link>
        )}
      </div>

      {/* Split-Pane Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Input Console */}
        <section className="soc-panel flex flex-col">
          <div className="h-9 px-4 border-b border-[#26303D] bg-[#181F29] flex items-center justify-between">
            <h2 className="text-[11px] font-mono font-semibold uppercase tracking-[0.08em] text-[#E6EBF1]">
              1. Telemetry / Artifact Submission
            </h2>
            <span className="text-[10px] font-mono text-[#7E8B9B] tabular">
              {content.length.toLocaleString()} / {MAX_TEXT_BYTES.toLocaleString()} B
            </span>
          </div>

          <div className="p-4 space-y-3 flex-1 flex flex-col">
            {/* Artifact Type Segmented Selector */}
            <div className="flex flex-wrap border border-[#26303D] bg-[#0B0F14]">
              {ARTIFACT_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setArtifactType(type)}
                  className={`px-2.5 py-1.5 text-[11px] font-mono border-r border-b border-[#1C2430] transition-colors ${
                    artifactType === type
                      ? 'bg-[#0F62FE] text-white font-semibold'
                      : 'text-[#9AA6B5] hover:bg-[#181F29] hover:text-white'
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
                placeholder={`> Paste raw ${artifactType.toLowerCase()}, headers, SQL, URL, or log lines...`}
                className="w-full h-72 bg-[#070A0E] border border-[#26303D] p-3 pb-10 text-[#E6EBF1] focus:outline-none focus:border-[#0F62FE] font-mono text-xs leading-relaxed resize-none placeholder:text-[#4E5B6B]"
              />
              <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-7 px-2.5 bg-[#181F29] hover:bg-[#222B38] border border-[#384658] text-[10px] font-mono uppercase tracking-wider text-[#D0D8E2] flex items-center gap-1.5"
                >
                  Attach &amp; Hash File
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
                    className="h-7 px-2.5 text-[10px] font-mono uppercase text-[#7E8B9B] hover:text-white"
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
              <div className="p-2.5 bg-[#0B0F14] border border-[#26303D] border-l-2 border-l-[#08BDBA] text-[11px] font-mono space-y-1">
                <div className="flex justify-between text-[#D0D8E2]">
                  <span className="truncate">{fileMeta.name}</span>
                  <span className="text-[#7E8B9B] tabular shrink-0 ml-2">
                    {fileMeta.sizeBytes.toLocaleString()} B
                  </span>
                </div>
                <p className="text-[10px] text-[#08BDBA] break-all">
                  SHA256: {fileMeta.sha256}
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleAnalyze()}
              disabled={isAnalyzing || !content.trim()}
              className="h-9 w-full bg-[#0F62FE] hover:bg-[#0353E9] disabled:opacity-40 text-white text-xs font-mono font-semibold uppercase tracking-[0.08em] rounded-[2px] flex items-center justify-center gap-2 transition-colors"
            >
              {isAnalyzing ? 'EXECUTING DIAGNOSTICS...' : 'EXECUTE ANALYSIS'}
            </button>

            {error && (
              <div className="p-2.5 bg-[#DA1E28]/10 border border-[#DA1E28]/40 text-[#FA4D56] text-xs font-mono">
                ERROR: {error}
              </div>
            )}
          </div>
        </section>

        {/* Verdict Output Console */}
        <section className="soc-panel flex flex-col">
          <div className="h-9 px-4 border-b border-[#26303D] bg-[#181F29] flex items-center justify-between">
            <h2 className="text-[11px] font-mono font-semibold uppercase tracking-[0.08em] text-[#E6EBF1]">
              2. Intelligence Assessment
            </h2>
            {report && (
              <span
                className={`px-1.5 py-0.5 text-[9px] font-mono font-semibold uppercase border ${
                  report.analysisSource === 'nvidia-nim'
                    ? 'bg-[#0F62FE]/15 text-[#4589FF] border-[#0F62FE]/50'
                    : 'bg-[#F1C21B]/10 text-[#F1C21B] border-[#F1C21B]/40'
                }`}
              >
                {report.analysisSource === 'nvidia-nim' ? 'NVIDIA NIM' : 'LOCAL HEURISTIC'}
              </span>
            )}
          </div>

          <div className="p-4 flex-1 flex flex-col gap-4">
            {notice && (
              <div className="p-2.5 bg-[#F1C21B]/10 border border-[#F1C21B]/30 text-[#F1C21B] text-[11px] font-mono">
                {notice}
              </div>
            )}

            {!report && !isAnalyzing && (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-16 text-[#5C6A7B] font-mono text-xs gap-2">
                <p>AWAITING ARTIFACT SUBMISSION</p>
                <p className="text-[10px]">
                  Supported: URLs, emails, PCAP text, Sysmon logs, SQL, PowerShell, binary headers.
                </p>
              </div>
            )}

            {isAnalyzing && (
              <div className="flex-1 flex flex-col items-center justify-center py-16 font-mono text-xs text-[#08BDBA] gap-2">
                <span className="animate-pulse">&gt; computing SHA-256 &amp; extracting indicators...</span>
              </div>
            )}

            {report && !isAnalyzing && (
              <div className="space-y-4">
                {/* Verdict Banner */}
                <div
                  className={`p-3.5 bg-[#0B0F14] border border-[#26303D] border-l-4 flex items-center justify-between gap-4 ${
                    report.classification === 'Malicious'
                      ? 'border-l-[#DA1E28]'
                      : report.classification === 'Suspicious'
                      ? 'border-l-[#FF832B]'
                      : 'border-l-[#24A148]'
                  }`}
                >
                  <div>
                    <div className="soc-label mb-1">Verdict / Threat Type</div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`px-2 py-0.5 text-[10px] font-mono font-bold uppercase border ${
                          report.classification === 'Malicious'
                            ? 'bg-[#DA1E28]/15 text-[#FA4D56] border-[#DA1E28]/50'
                            : report.classification === 'Suspicious'
                            ? 'bg-[#FF832B]/15 text-[#FF9D57] border-[#FF832B]/50'
                            : 'bg-[#24A148]/15 text-[#42BE65] border-[#24A148]/50'
                        }`}
                      >
                        {report.classification}
                      </span>
                      <span className="text-sm font-semibold text-white">
                        {report.threatType}
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="soc-label">Score</div>
                    <div className="text-2xl font-mono font-bold text-white tabular">
                      {report.confidenceScore}
                      <span className="text-xs text-[#7E8B9B]">/100</span>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="soc-label mb-1.5">Technical Assessment</div>
                  <p className="p-3 bg-[#0B0F14] border border-[#26303D] text-xs text-[#D0D8E2] leading-relaxed">
                    {report.analysis}
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="soc-label">
                      Extracted Indicators ({report.indicators.length})
                    </div>
                    {report.indicators.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const text = report.indicators.map(defangIOC).join('\n');
                          void navigator.clipboard.writeText(text);
                          toast.success('Copied defanged IOCs (safe to share).');
                        }}
                        className="text-[10px] font-mono text-[#08BDBA] hover:underline uppercase"
                      >
                        Copy Defanged
                      </button>
                    )}
                  </div>
                  {report.indicators.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {report.indicators.map((ioc, i) => (
                        <div
                          key={`${ioc}-${i}`}
                          title={defangIOC(ioc)}
                          className="px-2.5 py-1 bg-[#0B0F14] border border-[#1C2430] font-mono text-[11px] text-[#08BDBA] break-all"
                        >
                          {defangIOC(ioc)}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs font-mono text-[#5C6A7B]">No IOCs matched.</p>
                  )}
                </div>

                {report.mitreTechniques && report.mitreTechniques.length > 0 && (
                  <div>
                    <div className="soc-label mb-1.5">MITRE ATT&amp;CK Mapping</div>
                    <div className="border border-[#26303D] divide-y divide-[#1C2430] bg-[#0B0F14]">
                      {report.mitreTechniques.map((m) => (
                        <div
                          key={m.techniqueId}
                          className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                        >
                          <span className="text-[#E6EBF1]">
                            <span className="font-mono font-semibold text-[#4589FF]">
                              {m.techniqueId}
                            </span>{' '}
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

                <div>
                  <div className="soc-label mb-1.5">Recommended Response</div>
                  <div className="p-3 bg-[#0F62FE]/10 border border-[#0F62FE]/30 text-xs text-[#C7DCFF] leading-relaxed">
                    {report.recommendation}
                  </div>
                </div>

                <div className="p-2.5 bg-[#0B0F14] border border-[#26303D] flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="soc-label">SHA-256 Evidence Digest</div>
                    <p className="font-mono text-[10px] text-[#42BE65] break-all mt-0.5">
                      {report.sha256}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(report.sha256);
                      toast.success('SHA-256 copied.');
                    }}
                    className="h-7 px-2.5 border border-[#384658] bg-[#181F29] text-[10px] font-mono text-[#D0D8E2] hover:text-white shrink-0"
                  >
                    COPY
                  </button>
                </div>

                {savedCaseId && (
                  <div className="flex items-center justify-between pt-2 border-t border-[#26303D] text-xs font-mono">
                    <span className="text-[#7E8B9B]">
                      LOGGED AS <span className="text-white">{savedCaseId}</span>
                    </span>
                    <Link
                      href={`/cases?id=${encodeURIComponent(savedCaseId)}`}
                      className="text-[#4589FF] hover:text-white uppercase"
                    >
                      Open Case Inspector →
                    </Link>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
