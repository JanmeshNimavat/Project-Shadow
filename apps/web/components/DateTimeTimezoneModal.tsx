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
          ? 'Applied custom frozen reference clock & timezone.'
          : 'Applied custom ticking clock & timezone.',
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
      toast.success('Updated live clock & timezone preferences.');
    }
    onClose();
  };

  const handleReset = () => {
    resetClockSettings();
    toast.success('Reset clock to Automatic Device Timezone (Live).');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[150] bg-black/75 flex items-end md:items-center justify-center p-0 md:p-4 no-print"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] bg-[#0E131A] border border-[#384658] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 bg-[#181F29] border-b border-[#26303D] flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-xs font-mono font-semibold uppercase tracking-[0.08em] text-white">
              Date, Time &amp; Timezone Settings
            </h2>
            <p className="text-[10px] font-mono text-[#7E8B9B] mt-0.5">
              Customize display timezone, 12h/24h format, date style, or set a reference clock
            </p>
          </div>
          <button
            type="button"
            aria-label="Close date and time settings"
            onClick={onClose}
            className="h-7 px-2 border border-[#384658] bg-[#12171F] text-xs font-mono text-[#A8B3C2] hover:text-white"
          >
            ESC
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-4 flex-1">
          {/* Clock Source toggle */}
          <div className="grid grid-cols-2 border border-[#26303D] bg-[#0B0F14]">
            <button
              type="button"
              onClick={() => {
                setDraftTimeMode('live');
                setDraftIso(new Date().toISOString());
              }}
              className={`h-9 px-3 text-[11px] font-mono uppercase tracking-[0.06em] ${
                draftTimeMode === 'live'
                  ? 'bg-[#24A148]/20 text-[#42BE65] border-b-2 border-b-[#24A148] font-semibold'
                  : 'text-[#9AA6B5] hover:bg-[#181F29]'
              }`}
            >
              ● Automatic Live Clock
            </button>
            <button
              type="button"
              onClick={() => setDraftTimeMode('custom')}
              className={`h-9 px-3 text-[11px] font-mono uppercase tracking-[0.06em] border-l border-[#26303D] ${
                draftTimeMode === 'custom'
                  ? 'bg-[#F1C21B]/15 text-[#F1C21B] border-b-2 border-b-[#F1C21B] font-semibold'
                  : 'text-[#9AA6B5] hover:bg-[#181F29]'
              }`}
            >
              Custom Date / Time
            </button>
          </div>

          {draftTimeMode === 'custom' && (
            <div className="p-2.5 bg-[#F1C21B]/10 border border-[#F1C21B]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] font-mono">
              <span className="text-[#F1C21B]">
                Custom clock changes display &amp; dashboard 24h/7D window (stored SHA-256 custody hashes remain intact in UTC).
              </span>
              <button
                type="button"
                onClick={() => setDraftFreeze((f) => !f)}
                className={`h-7 px-2.5 border text-[10px] uppercase shrink-0 ${
                  draftFreeze
                    ? 'bg-[#F1C21B] text-black border-[#F1C21B] font-bold'
                    : 'bg-[#0B0F14] text-[#D0D8E2] border-[#384658]'
                }`}
              >
                {draftFreeze ? 'Frozen' : 'Ticking Live'}
              </button>
            </div>
          )}

          {/* Mobile-style Calendar, Time & Timezone Picker */}
          <DateTimeTimezonePicker
            value={{ iso: draftIso, timezone: draftTimezone }}
            onChange={(next) => {
              setDraftTimezone(next.timezone);
              if (next.iso !== draftIso) {
                setDraftIso(next.iso);
                if (draftTimeMode === 'live') {
                  // Only auto-switch to custom if user actually changed date/time (not just zone)
                  const diffMs = Math.abs(new Date(next.iso).getTime() - Date.now());
                  if (diffMs > 5000) setDraftTimeMode('custom');
                }
              }
            }}
            hour12={draftHour12}
            dateFormat={draftDateFormat}
          />

          {/* Display Format Options */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#26303D]">
            <div>
              <div className="soc-label mb-1.5">Time Format</div>
              <div className="grid grid-cols-2 border border-[#26303D]">
                <button
                  type="button"
                  onClick={() => setDraftHour12(false)}
                  className={`h-8 text-[11px] font-mono ${
                    !draftHour12
                      ? 'bg-[#0F62FE] text-white font-semibold'
                      : 'bg-[#0B0F14] text-[#9AA6B5] hover:bg-[#181F29]'
                  }`}
                >
                  24-Hour (14:30)
                </button>
                <button
                  type="button"
                  onClick={() => setDraftHour12(true)}
                  className={`h-8 text-[11px] font-mono border-l border-[#26303D] ${
                    draftHour12
                      ? 'bg-[#0F62FE] text-white font-semibold'
                      : 'bg-[#0B0F14] text-[#9AA6B5] hover:bg-[#181F29]'
                  }`}
                >
                  12-Hour (2:30 PM)
                </button>
              </div>
            </div>

            <div>
              <div className="soc-label mb-1.5">Date Format</div>
              <select
                aria-label="Date format"
                value={draftDateFormat}
                onChange={(e) => setDraftDateFormat(e.target.value as DateFormatPattern)}
                className="w-full h-8 bg-[#0B0F14] border border-[#26303D] px-2.5 text-xs font-mono text-white"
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

        {/* Footer */}
        <div className="px-4 py-3 bg-[#12171F] border-t border-[#26303D] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={handleReset}
            className="h-8 px-3 bg-[#181F29] hover:bg-[#222B38] border border-[#384658] text-[11px] font-mono uppercase text-[#D0D8E2]"
          >
            Reset to Auto
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-4 bg-[#181F29] border border-[#384658] text-[11px] font-mono uppercase text-[#D0D8E2]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="h-8 px-4 bg-[#0F62FE] hover:bg-[#0353E9] text-white text-[11px] font-mono font-semibold uppercase"
            >
              Apply Settings
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
