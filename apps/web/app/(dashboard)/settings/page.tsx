"use client";

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ThreatBackupSchema } from '@repo/shared';
import { useThreats } from '../../../hooks/useThreats';
import { useClock } from '../../../hooks/useClock';
import { THEME_PRESETS, FONT_PRESETS } from '../../../lib/appearance';
import { formatDateTime, getUtcOffsetLabel } from '../../../lib/datetime';
import { exportThreatsCsv, exportThreatsJson } from '../../../lib/export';
import { DateTimeTimezoneModal } from '../../../components/DateTimeTimezoneModal';
import { useUIOverlay } from '../../../components/AppearanceProvider';

export default function SettingsPage() {
  const { threats, preferences, appearance, updatePreferences, importThreats, clearThreats } = useThreats();
  const { mounted, now, clockSettings, resolvedZone } = useClock();
  const { openAppearance } = useUIOverlay();
  const [confirmPurge, setConfirmPurge] = useState(false);
  const [clockModalOpen, setClockModalOpen] = useState(false);
  const [assigneeInput, setAssigneeInput] = useState(preferences.defaultAssignee);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setAssigneeInput(preferences.defaultAssignee);
  }, [preferences.defaultAssignee]);

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const raw = JSON.parse(text);
      const parsed = ThreatBackupSchema.safeParse(raw);
      if (!parsed.success) {
        toast.error('Invalid backup file format (Zod schema check failed).');
        return;
      }
      const added = importThreats(parsed.data.threats, 'merge');
      toast.success(`Imported ${added} new case(s) from backup.`);
    } catch {
      toast.error('Failed to parse backup JSON file.');
    }
  };

  return (
    <div className="max-w-4xl space-y-4 pb-8">
      <div className="pb-3 border-b border-[#26303D]">
        <h1 className="text-lg font-semibold tracking-tight text-white">
          System Configuration
        </h1>
        <p className="text-[11px] font-mono text-[#7E8B9B] mt-0.5">
          WORKSPACE PREFERENCES · BACKUP PORTABILITY · RETENTION CONTROLS
        </p>
      </div>

      {/* Analysis preferences */}
      <section className="soc-panel overflow-hidden">
        <div className="h-9 px-4 border-b border-[#26303D] bg-[#181F29] flex items-center">
          <h2 className="text-[11px] font-mono font-semibold uppercase tracking-[0.08em] text-[#E6EBF1]">
            Analysis &amp; Display Policies
          </h2>
        </div>

        <div className="divide-y divide-[#1C2430]">
          <div className="p-4 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-white">
                Auto-Fallback to Local Heuristic Engine
              </p>
              <p className="text-[11px] text-[#7E8B9B] mt-0.5">
                Execute deterministic IOC &amp; MITRE ATT&amp;CK rules locally when signed out or if NVIDIA NIM is unavailable.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={preferences.autoLocalFallback}
              onClick={() => {
                updatePreferences({ autoLocalFallback: !preferences.autoLocalFallback });
                toast.success('Updated fallback policy.');
              }}
              className={`h-7 px-3 font-mono text-[10px] uppercase font-semibold border shrink-0 transition-colors ${
                preferences.autoLocalFallback
                  ? 'bg-[#24A148]/15 border-[#24A148]/60 text-[#42BE65]'
                  : 'bg-[#0B0F14] border-[#384658] text-[#7E8B9B]'
              }`}
            >
              {preferences.autoLocalFallback ? 'ENABLED' : 'DISABLED'}
            </button>
          </div>

          <div className="p-4 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-white">
                Exclude Simulated Incidents from Overview
              </p>
              <p className="text-[11px] text-[#7E8B9B] mt-0.5">
                Filter out events tagged <span className="font-mono text-[#D0D8E2]">SIM</span> from Command Overview KPIs and charts.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={preferences.hideSimulated}
              onClick={() => {
                updatePreferences({ hideSimulated: !preferences.hideSimulated });
                toast.success('Updated simulation filter.');
              }}
              className={`h-7 px-3 font-mono text-[10px] uppercase font-semibold border shrink-0 transition-colors ${
                preferences.hideSimulated
                  ? 'bg-[#0F62FE]/20 border-[#0F62FE] text-[#4589FF]'
                  : 'bg-[#0B0F14] border-[#384658] text-[#7E8B9B]'
              }`}
            >
              {preferences.hideSimulated ? 'LIVE ONLY' : 'SHOW ALL'}
            </button>
          </div>

          <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-white">Default Offense Owner</p>
              <p className="text-[11px] text-[#7E8B9B] mt-0.5">
                Assigned automatically to newly ingested cases.
              </p>
            </div>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={assigneeInput}
                onChange={(e) => setAssigneeInput(e.target.value)}
                placeholder="Analyst / Badge ID"
                className="h-8 bg-[#0B0F14] border border-[#26303D] px-3 text-xs font-mono text-white"
              />
              <button
                type="button"
                onClick={() => {
                  updatePreferences({ defaultAssignee: assigneeInput.trim() || 'Unassigned' });
                  toast.success('Default owner updated.');
                }}
                className="h-8 px-3 bg-[#0F62FE] hover:bg-[#0353E9] text-white text-[10px] font-mono uppercase font-semibold"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Appearance, Theme, Font & Zoom */}
      <section className="soc-panel overflow-hidden">
        <div className="h-9 px-4 border-b border-[#26303D] bg-[#181F29] flex items-center justify-between">
          <h2 className="text-[11px] font-mono font-semibold uppercase tracking-[0.08em] text-[#E6EBF1]">
            Appearance, Typography &amp; Zoom
          </h2>
          <span className="text-[10px] font-mono text-[#08BDBA] tabular">
            {appearance.zoom}% SCALE
          </span>
        </div>
        <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-white">
              {THEME_PRESETS.find((t) => t.id === appearance.theme)?.name ?? 'Obsidian Blue'}
            </p>
            <p className="text-[11px] font-mono text-[#7E8B9B]">
              FONT: {FONT_PRESETS.find((f) => f.id === appearance.font)?.name ?? 'Enterprise Sans'} ·
              RADIUS: {appearance.radius.toUpperCase()} · DENSITY: {appearance.density.toUpperCase()}
              {appearance.highContrast ? ' · HIGH CONTRAST' : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={openAppearance}
            className="h-8 px-3.5 bg-[#0F62FE] hover:bg-[#0353E9] text-white text-[11px] font-mono uppercase font-semibold shrink-0"
          >
            Open Appearance Studio
          </button>
        </div>
      </section>

      {/* Date, Time & Timezone */}
      <section className="soc-panel overflow-hidden">
        <div className="h-9 px-4 border-b border-[#26303D] bg-[#181F29] flex items-center justify-between">
          <h2 className="text-[11px] font-mono font-semibold uppercase tracking-[0.08em] text-[#E6EBF1]">
            Date, Time &amp; Timezone
          </h2>
          <span className="text-[10px] font-mono text-[#08BDBA]">
            {mounted ? (clockSettings.timeMode === 'custom' ? 'CUSTOM CLOCK' : 'AUTO LIVE') : 'SYNC...'}
          </span>
        </div>
        <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-sm font-mono font-semibold text-white tabular">
              {mounted && now
                ? `${formatDateTime(now, clockSettings)} (${getUtcOffsetLabel(now, resolvedZone)})`
                : 'Loading clock...'}
            </p>
            <p className="text-[11px] font-mono text-[#7E8B9B]">
              ZONE: {resolvedZone} · FORMAT: {clockSettings.dateFormat} ·{' '}
              {clockSettings.hour12 ? '12-HOUR' : '24-HOUR'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setClockModalOpen(true)}
            className="h-8 px-3.5 bg-[#0F62FE] hover:bg-[#0353E9] text-white text-[11px] font-mono uppercase font-semibold rounded-[2px] shrink-0"
          >
            Configure Date &amp; Time
          </button>
        </div>
      </section>

      <DateTimeTimezoneModal open={clockModalOpen} onClose={() => setClockModalOpen(false)} />

      {/* Backup & Portability */}
      <section className="soc-panel overflow-hidden">
        <div className="h-9 px-4 border-b border-[#26303D] bg-[#181F29] flex items-center justify-between">
          <h2 className="text-[11px] font-mono font-semibold uppercase tracking-[0.08em] text-[#E6EBF1]">
            Backup &amp; Portability
          </h2>
          <span className="text-[10px] font-mono text-[#7E8B9B] tabular">
            {threats.length} RECORD(S) IN LOCALSTORE
          </span>
        </div>
        <div className="p-4 space-y-3">
          <p className="text-xs text-[#9AA6B5]">
            Records persist locally in browser storage. Export JSON snapshots to migrate between workstations or recover deleted queues.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                exportThreatsJson(threats);
                toast.success('Exported JSON snapshot.');
              }}
              className="h-8 px-3.5 bg-[#181F29] hover:bg-[#222B38] border border-[#384658] text-[11px] font-mono uppercase text-white"
            >
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => {
                if (threats.length === 0) {
                  toast.error('No records to export.');
                  return;
                }
                exportThreatsCsv(threats);
                toast.success('Exported CSV ledger.');
              }}
              className="h-8 px-3.5 bg-[#181F29] hover:bg-[#222B38] border border-[#384658] text-[11px] font-mono uppercase text-white"
            >
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-8 px-3.5 bg-[#0F62FE]/15 hover:bg-[#0F62FE]/25 border border-[#0F62FE]/50 text-[11px] font-mono uppercase text-[#4589FF]"
            >
              Import JSON Backup
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleImportJson(file);
                e.target.value = '';
              }}
            />
          </div>
        </div>
      </section>

      {/* Purge Zone */}
      <section className="soc-panel border-[#DA1E28]/40 overflow-hidden">
        <div className="h-9 px-4 border-b border-[#DA1E28]/30 bg-[#DA1E28]/10 flex items-center">
          <h2 className="text-[11px] font-mono font-semibold uppercase tracking-[0.08em] text-[#FA4D56]">
            Data Retention / Purge Zone
          </h2>
        </div>
        <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-white">Purge Local Case Store</p>
            <p className="text-[11px] text-[#7E8B9B] mt-0.5">
              Permanently wipes all locally stored cases, analyst notes, and custody hash chains from this terminal.
            </p>
          </div>
          {confirmPurge ? (
            <div className="flex gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  clearThreats();
                  setConfirmPurge(false);
                  toast.success('Local store purged.');
                }}
                className="h-8 px-3 bg-[#DA1E28] text-white text-[11px] font-mono uppercase font-bold"
              >
                Confirm Purge
              </button>
              <button
                type="button"
                onClick={() => setConfirmPurge(false)}
                className="h-8 px-3 bg-[#181F29] border border-[#384658] text-[11px] font-mono uppercase text-[#D0D8E2]"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmPurge(true)}
              className="h-8 px-3.5 bg-[#DA1E28]/10 hover:bg-[#DA1E28] border border-[#DA1E28]/50 text-[#FA4D56] hover:text-white text-[11px] font-mono uppercase font-semibold shrink-0 transition-colors"
            >
              Initiate Purge
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
