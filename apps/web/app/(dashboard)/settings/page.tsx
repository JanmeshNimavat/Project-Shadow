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
        toast.error('Invalid backup file format.');
        return;
      }
      const added = importThreats(parsed.data.threats, 'merge');
      toast.success(`Imported ${added} new case(s).`);
    } catch {
      toast.error('Failed to parse backup JSON file.');
    }
  };

  return (
    <div className="max-w-4xl space-y-6 pb-8">
      <div>
        <h1 className="ui-page-title">Configuration</h1>
        <p className="ui-page-subtitle">
          Manage analysis behavior, appearance, timezone, backups, and local data.
        </p>
      </div>

      {/* Analysis preferences */}
      <section className="ui-card overflow-hidden">
        <div className="ui-card-header">
          <h2 className="ui-card-title">Analysis &amp; display preferences</h2>
        </div>

        <div className="divide-y divide-[var(--border-subtle)]">
          <div className="p-5 flex items-center justify-between gap-4">
            <div>
              <p className="text-[13px] font-medium text-[var(--text-primary)]">
                Fall back to local rules automatically
              </p>
              <p className="text-[12px] text-[var(--text-muted)] mt-0.5">
                Run local IOC and MITRE ATT&amp;CK checks when signed out or if cloud AI is unavailable.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-label="Fall back to local rules automatically"
              aria-checked={preferences.autoLocalFallback}
              onClick={() => {
                updatePreferences({ autoLocalFallback: !preferences.autoLocalFallback });
                toast.success('Updated fallback preference.');
              }}
              className="ui-switch"
            >
              <span className="ui-switch-thumb" />
            </button>
          </div>

          <div className="p-5 flex items-center justify-between gap-4">
            <div>
              <p className="text-[13px] font-medium text-[var(--text-primary)]">
                Hide sample cases on Command Overview
              </p>
              <p className="text-[12px] text-[var(--text-muted)] mt-0.5">
                Exclude simulated entries tagged <span className="font-mono">SIM</span> from KPI cards and charts.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-label="Hide sample cases on Command Overview"
              aria-checked={preferences.hideSimulated}
              onClick={() => {
                updatePreferences({ hideSimulated: !preferences.hideSimulated });
                toast.success('Updated sample filter.');
              }}
              className="ui-switch"
            >
              <span className="ui-switch-thumb" />
            </button>
          </div>

          <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-[13px] font-medium text-[var(--text-primary)]">
                Default case owner
              </p>
              <p className="text-[12px] text-[var(--text-muted)] mt-0.5">
                Automatically assigned to newly created or analyzed cases.
              </p>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={assigneeInput}
                onChange={(e) => setAssigneeInput(e.target.value)}
                placeholder="Analyst name or ID"
                className="ui-input"
              />
              <button
                type="button"
                onClick={() => {
                  updatePreferences({ defaultAssignee: assigneeInput.trim() || 'Unassigned' });
                  toast.success('Default owner updated.');
                }}
                className="ui-btn-primary"
              >
                Save
              </button>
            </div>
          </div>

          <div className="p-5 space-y-3">
            <div>
              <p className="text-[13px] font-medium text-[var(--text-primary)]">
                SLA response targets (hours)
              </p>
              <p className="text-[12px] text-[var(--text-muted)] mt-0.5">
                Used to flag at-risk and overdue cases in Case Docket.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(
                [
                  { key: 'maliciousHours', label: 'Malicious' },
                  { key: 'suspiciousHours', label: 'Suspicious' },
                  { key: 'benignHours', label: 'Benign' },
                ] as const
              ).map((item) => (
                <label key={item.key} className="space-y-1">
                  <span className="ui-label block">{item.label}</span>
                  <input
                    type="number"
                    min={1}
                    max={720}
                    value={preferences.sla?.[item.key] ?? 24}
                    onChange={(e) => {
                      const val = Math.min(720, Math.max(1, Math.round(Number(e.target.value) || 1)));
                      updatePreferences({
                        sla: {
                          maliciousHours: preferences.sla?.maliciousHours ?? 4,
                          suspiciousHours: preferences.sla?.suspiciousHours ?? 24,
                          benignHours: preferences.sla?.benignHours ?? 72,
                          [item.key]: val,
                        },
                      });
                    }}
                    className="ui-input w-full tabular"
                  />
                </label>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Appearance */}
      <section className="ui-card overflow-hidden">
        <div className="ui-card-header">
          <h2 className="ui-card-title">Appearance &amp; scale</h2>
          <span className="ui-badge ui-badge-neutral tabular">{appearance.zoom}%</span>
        </div>
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[14px] font-semibold text-[var(--text-primary)]">
              {THEME_PRESETS.find((t) => t.id === appearance.theme)?.name ?? 'Obsidian Blue'}
            </p>
            <p className="text-[12px] text-[var(--text-muted)]">
              {FONT_PRESETS.find((f) => f.id === appearance.font)?.name ?? 'System Sans'} ·{' '}
              {appearance.radius} corners · {appearance.density} density
              {appearance.highContrast ? ' · high contrast' : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={openAppearance}
            className="ui-btn-secondary shrink-0"
          >
            Customize appearance
          </button>
        </div>
      </section>

      {/* Date, Time & Timezone */}
      <section className="ui-card overflow-hidden">
        <div className="ui-card-header">
          <h2 className="ui-card-title">Date, time &amp; timezone</h2>
          <span
            className={
              mounted && clockSettings.timeMode === 'custom'
                ? 'ui-badge ui-badge-warning'
                : 'ui-badge ui-badge-success'
            }
          >
            {mounted ? (clockSettings.timeMode === 'custom' ? 'Custom clock' : 'Live') : 'Syncing'}
          </span>
        </div>
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[14px] font-mono font-medium text-[var(--text-primary)] tabular">
              {mounted && now
                ? `${formatDateTime(now, clockSettings)} (${getUtcOffsetLabel(now, resolvedZone)})`
                : 'Loading clock...'}
            </p>
            <p className="text-[12px] text-[var(--text-muted)]">
              {resolvedZone} · {clockSettings.dateFormat} · {clockSettings.hour12 ? '12-hour' : '24-hour'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setClockModalOpen(true)}
            className="ui-btn-secondary shrink-0"
          >
            Configure clock
          </button>
        </div>
      </section>

      <DateTimeTimezoneModal open={clockModalOpen} onClose={() => setClockModalOpen(false)} />

      {/* Backups */}
      <section className="ui-card overflow-hidden">
        <div className="ui-card-header">
          <h2 className="ui-card-title">Backup &amp; portability</h2>
          <span className="text-[12px] text-[var(--text-muted)] tabular">
            {threats.length} case{threats.length === 1 ? '' : 's'} stored locally
          </span>
        </div>
        <div className="p-5 space-y-4">
          <p className="text-[13px] text-[var(--text-secondary)]">
            Cases are stored locally in your browser. Export JSON snapshots to back up or move data between devices.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                exportThreatsJson(threats);
                toast.success('Exported JSON backup.');
              }}
              className="ui-btn-secondary"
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
              className="ui-btn-secondary"
            >
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="ui-btn-primary"
            >
              Import JSON backup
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

      {/* Danger Zone */}
      <section className="ui-card border-[var(--danger-border)] overflow-hidden">
        <div className="ui-card-header bg-[var(--danger-soft)]">
          <h2 className="ui-card-title text-[var(--danger-text)]">Danger zone</h2>
        </div>
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-[13px] font-medium text-[var(--text-primary)]">
              Delete all local cases
            </p>
            <p className="text-[12px] text-[var(--text-muted)] mt-0.5">
              Permanently clears all cases, notes, and custody chains stored in this browser.
            </p>
          </div>
          {confirmPurge ? (
            <div className="flex gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  clearThreats();
                  setConfirmPurge(false);
                  toast.success('Cleared local workspace.');
                }}
                className="ui-btn-danger"
              >
                Confirm delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmPurge(false)}
                className="ui-btn-secondary"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmPurge(true)}
              className="ui-btn-danger shrink-0"
            >
              Clear local data
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
