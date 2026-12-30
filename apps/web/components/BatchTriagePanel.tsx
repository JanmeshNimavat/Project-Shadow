"use client";

import { useRef, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  analyzeArtifactLocally,
  computeSha256Hex,
  type AnalyzeResponse,
  type ArtifactType,
} from '@repo/shared';
import { useThreats } from '../hooks/useThreats';

type BatchRow = {
  id: string;
  rawLine: string;
  result: AnalyzeResponse;
  selected: boolean;
};

type Props = {
  actorName: string;
  artifactType: ArtifactType;
};

export function BatchTriagePanel({ actorName, artifactType }: Props) {
  const { addThreat } = useThreats();
  const [rawText, setRawText] = useState('');
  const [rows, setRows] = useState<BatchRow[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importedCount, setImportedCount] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleLoadFile = async (file: File) => {
    if (file.size > 2_000_000) {
      toast.error('File too large for browser batch triage (max 2 MB).');
      return;
    }
    const text = (await file.text()).slice(0, 200_000);
    setRawText(text);
    toast.success(`Loaded ${file.name} (${text.split(/\r?\n/).filter((l) => l.trim()).length} lines).`);
  };

  const runBatch = async () => {
    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 100);
    if (lines.length === 0) {
      toast.error('Paste or upload at least one log or CSV line.');
      return;
    }

    setIsRunning(true);
    setImportedCount(null);
    try {
      const nextRows: BatchRow[] = [];
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i]!;
        const sha = await computeSha256Hex(line);
        const result = analyzeArtifactLocally(artifactType, line, sha);
        nextRows.push({
          id: `row-${i}`,
          rawLine: line,
          result,
          selected: result.classification !== 'Benign',
        });
      }
      setRows(nextRows);
      const flagged = nextRows.filter((r) => r.result.classification !== 'Benign').length;
      toast.success(`Triaged ${nextRows.length} entries (${flagged} flagged).`);
    } finally {
      setIsRunning(false);
    }
  };

  const handleImport = async () => {
    const chosen = rows.filter((r) => r.selected);
    if (chosen.length === 0) {
      toast.error('Select at least one row to import.');
      return;
    }
    setIsImporting(true);
    try {
      for (const item of chosen) {
        await addThreat({
          type: artifactType,
          ...item.result,
          analysisSource: 'batch-triage',
          rawArtifact: item.rawLine.slice(0, 50_000),
          actor: actorName,
        });
      }
      setImportedCount(chosen.length);
      toast.success(`Imported ${chosen.length} case(s) into Case Docket.`);
    } catch {
      toast.error('Failed to save batch records. Browser storage may be full — export a backup first.');
    } finally {
      setIsImporting(false);
    }
  };

  const selectedCount = rows.filter((r) => r.selected).length;

  return (
    <div className="space-y-5">
      <section className="ui-card">
        <div className="ui-card-header">
          <h2 className="ui-card-title">Batch CSV / Log Triage</h2>
          <span className="text-[11px] text-[var(--text-muted)]">
            Runs offline locally · Up to 100 lines per batch
          </span>
        </div>
        <div className="p-5 space-y-4">
          <textarea
            rows={7}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder={'Paste one log entry or CSV row per line...\ne.g.\nGET /login?id=1 union select * from users\nEventID: 10 SourceImage=svchost_update.exe TargetImage=lsass.exe\nGET /healthz 200 OK'}
            className="ui-textarea w-full font-mono text-[12px] leading-relaxed resize-y"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="ui-btn-secondary"
              >
                Upload .csv / .log
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,.log,.txt,.json,text/plain,text/csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleLoadFile(f);
                  e.target.value = '';
                }}
              />
              {rawText && (
                <button
                  type="button"
                  onClick={() => {
                    setRawText('');
                    setRows([]);
                    setImportedCount(null);
                  }}
                  className="ui-btn-ghost"
                >
                  Clear
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => void runBatch()}
              disabled={isRunning || !rawText.trim()}
              className="ui-btn-primary"
            >
              {isRunning ? 'Triaging...' : 'Run batch triage'}
            </button>
          </div>
        </div>
      </section>

      {rows.length > 0 && (
        <section className="ui-card overflow-hidden">
          <div className="ui-card-header flex-wrap">
            <h2 className="ui-card-title">
              Results ({rows.length} scanned · {selectedCount} selected)
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setRows((prev) =>
                    prev.map((r) => ({
                      ...r,
                      selected: r.result.classification !== 'Benign',
                    })),
                  )
                }
                className="ui-btn-ghost"
              >
                Flagged only
              </button>
              <button
                type="button"
                onClick={() => void handleImport()}
                disabled={isImporting || selectedCount === 0}
                className="ui-btn-primary h-8 text-[12px]"
              >
                {isImporting ? 'Importing...' : `Import ${selectedCount} to Docket`}
              </button>
            </div>
          </div>

          {importedCount !== null && (
            <div className="px-5 py-2.5 bg-[var(--success-soft)] border-b border-[var(--success-border)] text-[12px] text-[var(--success-text)] flex items-center justify-between">
              <span>Imported {importedCount} triaged record(s) into Case Docket.</span>
              <Link href="/cases" className="font-medium underline">
                Open Docket →
              </Link>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="ui-table">
              <thead>
                <tr>
                  <th className="w-10">Pick</th>
                  <th>Severity</th>
                  <th>Score</th>
                  <th>Matched Rule</th>
                  <th>Entry Preview</th>
                  <th>IOCs</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <input
                        type="checkbox"
                        checked={row.selected}
                        aria-label={`Select row ${row.id}`}
                        onChange={() =>
                          setRows((prev) =>
                            prev.map((r) =>
                              r.id === row.id ? { ...r, selected: !r.selected } : r,
                            ),
                          )
                        }
                        className="accent-[var(--accent)]"
                      />
                    </td>
                    <td>
                      <span
                        className={
                          row.result.classification === 'Malicious'
                            ? 'ui-badge ui-badge-danger'
                            : row.result.classification === 'Suspicious'
                            ? 'ui-badge ui-badge-warning'
                            : 'ui-badge ui-badge-success'
                        }
                      >
                        {row.result.classification}
                      </span>
                    </td>
                    <td className="font-mono tabular">{row.result.confidenceScore}%</td>
                    <td className="font-medium text-[var(--text-primary)] whitespace-nowrap">
                      {row.result.threatType}
                    </td>
                    <td className="font-mono text-[11px] max-w-[320px] truncate text-[var(--text-secondary)]">
                      {row.rawLine}
                    </td>
                    <td className="font-mono tabular text-[var(--accent-secondary)]">
                      {row.result.indicators.length}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
