"use client";

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  getEffectiveNow,
  type DateFormatPattern,
} from '../lib/datetime';
import { useThreats } from '../hooks/useThreats';
import { DateTimeTimezonePicker } from './DateTimeTimezonePicker';

const DATE_FORMATS: { value: DateFormatPattern; example: string }[] = [
  { value: 'YYYY-MM-DD', example: '2026-12-27' },
  { value: 'DD/MM/YYYY', example: '27/12/2026' },
  { value: 'MM/DD/YYYY', example: '12/27/2026' },
  { value: 'DD MMM YYYY', example: '27 Dec 2026' },
];

type Props = {
  open: boolean;
  onClose: () => void;
};

export function DateTimeTimezoneModal({ open, onClose }: Props) {
  const { clockSettings, setClockSettings, resetClockSettings } = useThreats();

  const [draftTimezone, setDraftTimezone] = useState(clockSettings.timezone);
  const [draftIso, setDraftIso] = useState(() =>
    getEffectiveNow(clockSettings).toISOString(),
  );
  const [draftTimeMode, setDraftTimeMode] = useState<'live' | 'custom'>(
    clockSettings.timeMode,
  );
  const [draftFreeze, setDraftFreeze] = useState(clockSettings.freezeTime);
  const [draftHour12, setDraftHour12] = useState(clockSettings.hour12);
  const [draftDateFormat, setDraftDateFormat] = useState<DateFormatPattern>(
    clockSettings.dateFormat,
  );

  useEffect(() => {
    if (!open) return;
    setDraftTimezone(clockSettings.timezone);
    setDraftIso(getEffectiveNow(clockSettings).toISOString());
    setDraftTimeMode(clockSettings.timeMode);
    setDraftFreeze(clockSettings.freezeTime);
    setDraftHour12(clockSettings.hour12);
    setDraftDateFormat(clockSettings.dateFormat);
  }, [open, clockSettings]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleApply = () => {
    if (draftTimeMode === 'custom') {
      setClockSettings({
        timezone: draftTimezone,
        hour12: draftHour12,
        dateFormat: draftDateFormat,
        timeMode: 'custom',
        customBaseIso: draftIso,
        customAnchorMs: Date.now(),
        freezeTime: draftFreeze,
      });
      toast.success(
        draftFreeze
          ? 'Applied frozen reference clock and timezone.'
          : 'Applied custom ticking clock and timezone.',
      );
    } else {
      setClockSettings({
        timezone: draftTimezone,
        hour12: draftHour12,
        dateFormat: draftDateFormat,
        timeMode: 'live',
        customBaseIso: null,
        customAnchorMs: null,
        freezeTime: false,
      });
      toast.success('Updated live clock and timezone preferences.');
    }
    onClose();
  };

  const handleReset = () => {
    resetClockSettings();
    toast.success('Reset to automatic device timezone.');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[150] ui-overlay flex items-end md:items-center justify-center p-0 md:p-4 no-print"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] ui-modal flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
              Date, time &amp; timezone
            </h2>
            <p className="text-[12px] text-[var(--text-muted)] mt-0.5">
              Choose your display timezone, format, or set a custom reference clock
            </p>
          </div>
          <button
            type="button"
            aria-label="Close date and time settings"
            onClick={onClose}
            className="ui-close-btn"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          <div className="grid grid-cols-2 p-1 rounded-[var(--radius-active)] bg-[var(--bg-input)] border border-[var(--border-main)] gap-1">
            <button
              type="button"
              onClick={() => {
                setDraftTimeMode('live');
                setDraftIso(new Date().toISOString());
              }}
              className={`h-8 rounded-[calc(var(--radius-active)-2px)] text-[12px] font-medium transition-colors ${
                draftTimeMode === 'live'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              Automatic live clock
            </button>
            <button
              type="button"
              onClick={() => setDraftTimeMode('custom')}
              className={`h-8 rounded-[calc(var(--radius-active)-2px)] text-[12px] font-medium transition-colors ${
                draftTimeMode === 'custom'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              Custom date &amp; time
            </button>
          </div>

          {draftTimeMode === 'custom' && (
            <div className="p-3 rounded-[var(--radius-active)] bg-[var(--warning-soft)] border border-[var(--warning-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-[12px]">
              <span className="text-[var(--warning-text)]">
                Changes the display and 24h/7d dashboard window. Stored custody hashes remain in UTC.
              </span>
              <button
                type="button"
                onClick={() => setDraftFreeze((f) => !f)}
                className={`ui-btn-secondary h-7 px-2.5 text-[11px] shrink-0 ${
                  draftFreeze ? 'border-[var(--warning)] text-[var(--warning-text)]' : ''
                }`}
              >
                {draftFreeze ? 'Frozen' : 'Ticking live'}
              </button>
            </div>
          )}

          <DateTimeTimezonePicker
            value={{ iso: draftIso, timezone: draftTimezone }}
            onChange={(next) => {
              setDraftTimezone(next.timezone);
              if (next.iso !== draftIso) {
                setDraftIso(next.iso);
                if (draftTimeMode === 'live') {
                  const diffMs = Math.abs(new Date(next.iso).getTime() - Date.now());
                  if (diffMs > 5000) setDraftTimeMode('custom');
                }
              }
            }}
            hour12={draftHour12}
            dateFormat={draftDateFormat}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[var(--border-subtle)]">
            <div>
              <div className="ui-label mb-2">Time format</div>
              <div className="grid grid-cols-2 p-1 rounded-[var(--radius-active)] bg-[var(--bg-input)] border border-[var(--border-main)] gap-1">
                <button
                  type="button"
                  onClick={() => setDraftHour12(false)}
                  className={`h-7 rounded-[calc(var(--radius-active)-2px)] text-[12px] font-medium ${
                    !draftHour12
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  24-hour (14:30)
                </button>
                <button
                  type="button"
                  onClick={() => setDraftHour12(true)}
                  className={`h-7 rounded-[calc(var(--radius-active)-2px)] text-[12px] font-medium ${
                    draftHour12
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  12-hour (2:30 PM)
                </button>
              </div>
            </div>

            <div>
              <div className="ui-label mb-2">Date format</div>
              <select
                aria-label="Date format"
                value={draftDateFormat}
                onChange={(e) => setDraftDateFormat(e.target.value as DateFormatPattern)}
                className="ui-select w-full"
              >
                {DATE_FORMATS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.value} ({f.example})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 bg-[var(--bg-sidebar)] border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button type="button" onClick={handleReset} className="ui-btn-ghost">
            Reset to auto
          </button>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="ui-btn-secondary">
              Cancel
            </button>
            <button type="button" onClick={handleApply} className="ui-btn-primary">
              Apply changes
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
