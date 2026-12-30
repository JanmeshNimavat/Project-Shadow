"use client";

import { useMemo, useState } from 'react';
import {
  QUICK_TIMEZONES,
  formatDateFromParts,
  formatTimeFromParts,
  getBrowserTimeZone,
  getDaysInMonth,
  getFirstWeekdayOfMonth,
  getSupportedTimeZones,
  getTzShortLabel,
  getUtcOffsetLabel,
  getWallParts,
  resolveTimeZone,
  zonedWallTimeToIso,
  type DateFormatPattern,
  type WallParts,
} from '../lib/datetime';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

const YEARS = Array.from({ length: 130 }, (_, i) => 1970 + i);
const HOURS_24 = Array.from({ length: 24 }, (_, i) => i);
const HOURS_12 = Array.from({ length: 12 }, (_, i) => i + 1);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);

export type DateTimeSelectionValue = {
  iso: string;
  timezone: string; // 'auto' or IANA zone
};

type PickerProps = {
  value: DateTimeSelectionValue;
  onChange: (next: DateTimeSelectionValue) => void;
  hour12?: boolean;
  dateFormat?: DateFormatPattern;
  compact?: boolean;
};

/**
 * Mobile-friendly Date, Time & IANA Timezone picker.
 * Works identically across Android, iOS, tablet, and desktop (portrait & landscape).
 */
export function DateTimeTimezonePicker({
  value,
  onChange,
  hour12 = false,
  dateFormat = 'YYYY-MM-DD',
  compact = false,
}: PickerProps) {
  const safeDate = useMemo(() => {
    const d = new Date(value.iso);
    return Number.isNaN(d.getTime()) ? new Date() : d;
  }, [value.iso]);

  const effectiveTz = resolveTimeZone(value.timezone);
  const parts = useMemo(
    () => getWallParts(safeDate, effectiveTz),
    [safeDate, effectiveTz],
  );

  const [viewYear, setViewYear] = useState(parts.year);
  const [viewMonth, setViewMonth] = useState(parts.month); // 1-12
  const [tzQuery, setTzQuery] = useState('');
  const [activeSubTab, setActiveSubTab] = useState<'datetime' | 'timezone'>('datetime');

  const allZones = useMemo(() => getSupportedTimeZones(), []);
  const deviceTz = useMemo(() => getBrowserTimeZone(), []);

  const filteredZones = useMemo(() => {
    const q = tzQuery.trim().toLowerCase();
    const list = q
      ? allZones.filter((tz) => {
          const offset = getUtcOffsetLabel(safeDate, tz).toLowerCase();
          return tz.toLowerCase().includes(q) || offset.includes(q);
        })
      : allZones;
    return list.slice(0, 60);
  }, [allZones, tzQuery, safeDate]);

  const commitParts = (next: Partial<WallParts>, tz = value.timezone) => {
    const targetTz = resolveTimeZone(tz);
    const merged: WallParts = { ...parts, ...next };
    const maxDay = getDaysInMonth(merged.year, merged.month);
    if (merged.day > maxDay) merged.day = maxDay;
    if (merged.day < 1) merged.day = 1;
    const iso = zonedWallTimeToIso(
      merged.year,
      merged.month,
      merged.day,
      merged.hour,
      merged.minute,
      merged.second,
      targetTz,
    );
    onChange({ iso, timezone: tz });
  };

  const handleSelectZone = (tz: string) => {
    // Keep the exact same instant; only change the active display/editing timezone.
    const resolvedNext = resolveTimeZone(tz);
    const nextParts = getWallParts(safeDate, resolvedNext);
    setViewYear(nextParts.year);
    setViewMonth(nextParts.month);
    onChange({ iso: safeDate.toISOString(), timezone: tz });
  };

  const handlePrevMonth = () => {
    if (viewMonth === 1) {
      setViewMonth(12);
      setViewYear((y) => Math.max(1970, y - 1));
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 12) {
      setViewMonth(1);
      setViewYear((y) => Math.min(2099, y + 1));
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSetNow = () => {
    const now = new Date();
    const nowParts = getWallParts(now, effectiveTz);
    setViewYear(nowParts.year);
    setViewMonth(nowParts.month);
    onChange({ iso: now.toISOString(), timezone: value.timezone });
  };

  const daysInMonth = getDaysInMonth(viewYear, viewMonth);
  const firstWeekday = getFirstWeekdayOfMonth(viewYear, viewMonth);
  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  // 12-hour helpers
  const isPm = parts.hour >= 12;
  const displayHour12 = parts.hour % 12 || 12;

  const setHour12 = (h12: number, pm: boolean) => {
    const h24 = pm ? (h12 === 12 ? 12 : h12 + 12) : h12 === 12 ? 0 : h12;
    commitParts({ hour: h24 });
  };

  return (
    <div className="space-y-3">
      {/* Live Dual Preview (Selected TZ + UTC equivalent) */}
      <div className="p-3.5 rounded-[var(--radius-active)] bg-[var(--bg-input)] border border-[var(--border-main)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div className="text-[11px] font-medium text-[var(--text-muted)]">
            Selected ({getTzShortLabel(safeDate, effectiveTz)} · {getUtcOffsetLabel(safeDate, effectiveTz)})
          </div>
          <div className="text-[14px] font-semibold font-mono text-[var(--text-primary)] tabular mt-0.5">
            {formatDateFromParts(parts, dateFormat)}{' '}
            {formatTimeFromParts(parts, hour12, true)}
          </div>
        </div>
        <div className="sm:text-right">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">
            UTC equivalent
          </div>
          <div className="text-[12px] font-mono text-[var(--accent-secondary)] tabular mt-0.5">
            {safeDate.toISOString().replace('T', ' ').slice(0, 19)} UTC
          </div>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="grid grid-cols-2 p-1 rounded-[var(--radius-active)] bg-[var(--bg-input)] border border-[var(--border-main)] gap-1">
        <button
          type="button"
          onClick={() => setActiveSubTab('datetime')}
          className={`h-8 rounded-[calc(var(--radius-active)-2px)] text-[12px] font-medium transition-colors ${
            activeSubTab === 'datetime'
              ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          Date &amp; time
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('timezone')}
          className={`h-8 rounded-[calc(var(--radius-active)-2px)] text-[12px] font-medium transition-colors ${
            activeSubTab === 'timezone'
              ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          Timezone ({getUtcOffsetLabel(safeDate, effectiveTz)})
        </button>
      </div>

      {activeSubTab === 'datetime' ? (
        <div className={compact ? 'space-y-3' : 'grid grid-cols-1 md:grid-cols-12 gap-3'}>
          {/* Calendar Grid */}
          <div
            className={`${
              compact ? '' : 'md:col-span-7'
            } bg-[#0B0F14] border border-[#26303D] p-2.5`}
          >
            <div className="flex items-center justify-between gap-1.5 mb-2">
              <button
                type="button"
                aria-label="Previous month"
                onClick={handlePrevMonth}
                className="w-8 h-8 flex items-center justify-center bg-[#12171F] border border-[#26303D] text-[#D0D8E2] hover:bg-[#181F29] text-sm"
              >
                ‹
              </button>
              <div className="flex items-center gap-1.5 flex-1 justify-center">
                <select
                  aria-label="Select month"
                  value={viewMonth}
                  onChange={(e) => setViewMonth(Number(e.target.value))}
                  className="h-8 bg-[#12171F] border border-[#26303D] px-2 text-xs font-mono text-white"
                >
                  {MONTH_NAMES.map((m, idx) => (
                    <option key={m} value={idx + 1}>
                      {m}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Select year"
                  value={viewYear}
                  onChange={(e) => setViewYear(Number(e.target.value))}
                  className="h-8 bg-[#12171F] border border-[#26303D] px-2 text-xs font-mono text-white tabular"
                >
                  {YEARS.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                aria-label="Next month"
                onClick={handleNextMonth}
                className="w-8 h-8 flex items-center justify-center bg-[#12171F] border border-[#26303D] text-[#D0D8E2] hover:bg-[#181F29] text-sm"
              >
                ›
              </button>
            </div>

            <div className="grid grid-cols-7 gap-0.5 text-center mb-1">
              {WEEKDAYS.map((wd) => (
                <div
                  key={wd}
                  className="text-[9px] font-mono font-semibold text-[#6A788A] py-1"
                >
                  {wd}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-0.5">
              {cells.map((day, idx) => {
                if (day === null) return <div key={`empty-${idx}`} className="h-8" />;
                const isSelected =
                  day === parts.day &&
                  viewMonth === parts.month &&
                  viewYear === parts.year;
                const nowParts = getWallParts(new Date(), effectiveTz);
                const isToday =
                  day === nowParts.day &&
                  viewMonth === nowParts.month &&
                  viewYear === nowParts.year;

                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() =>
                      commitParts({ year: viewYear, month: viewMonth, day })
                    }
                    className={`h-8 text-xs font-mono tabular transition-colors border ${
                      isSelected
                        ? 'bg-[#0F62FE] border-[#0F62FE] text-white font-bold'
                        : isToday
                        ? 'bg-[#181F29] border-[#08BDBA] text-[#08BDBA] font-semibold'
                        : 'bg-[#12171F] border-transparent text-[#D0D8E2] hover:bg-[#181F29] hover:border-[#384658]'
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>

            <div className="mt-2 pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleSetNow}
                className="ui-btn-secondary h-7 px-2.5 text-[11px]"
              >
                Jump to now
              </button>
              <span className="text-[11px] font-mono text-[var(--text-muted)] tabular">
                {formatDateFromParts(parts, dateFormat)}
              </span>
            </div>
          </div>

          {/* Mobile-style Time Wheels / Steppers */}
          <div
            className={`${
              compact ? '' : 'md:col-span-5'
            } rounded-[var(--radius-active)] bg-[var(--bg-input)] border border-[var(--border-main)] p-3 flex flex-col justify-between gap-3`}
          >
            <div>
              <div className="ui-label mb-2">Time (HH : MM : SS)</div>
              <div className={`grid gap-1.5 ${hour12 ? 'grid-cols-4' : 'grid-cols-3'}`}>
                {/* Hour */}
                <div className="flex flex-col items-center gap-1">
                  <span className="text-[9px] font-mono text-[#6A788A]">HR</span>
                  <button
                    type="button"
                    aria-label="Increment hour"
                    onClick={() => commitParts({ hour: (parts.hour + 1) % 24 })}
                    className="w-full h-7 bg-[#12171F] border border-[#26303D] hover:bg-[#181F29] text-white text-xs"
                  >
                    +
                  </button>
                  <select
                    aria-label="Hour"
                    value={hour12 ? displayHour12 : parts.hour}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (hour12) setHour12(val, isPm);
                      else commitParts({ hour: val });
                    }}
                    className="w-full h-10 bg-[#181F29] border border-[#384658] text-center font-mono text-base font-bold text-white tabular focus:outline-none focus:border-[#0F62FE]"
                  >
                    {(hour12 ? HOURS_12 : HOURS_24).map((h) => (
                      <option key={h} value={h}>
                        {String(h).padStart(2, '0')}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    aria-label="Decrement hour"
                    onClick={() => commitParts({ hour: (parts.hour + 23) % 24 })}
                    className="w-full h-7 bg-[#12171F] border border-[#26303D] hover:bg-[#181F29] text-white text-xs"
                  >
                    −
                  </button>
                </div>

                {/* Minute */}
                <div className="flex flex-col items-center gap-1">
                  <span className="text-[9px] font-mono text-[#6A788A]">MIN</span>
                  <button
                    type="button"
                    aria-label="Increment minute"
                    onClick={() => commitParts({ minute: (parts.minute + 1) % 60 })}
                    className="w-full h-7 bg-[#12171F] border border-[#26303D] hover:bg-[#181F29] text-white text-xs"
                  >
                    +
                  </button>
                  <select
                    aria-label="Minute"
                    value={parts.minute}
                    onChange={(e) => commitParts({ minute: Number(e.target.value) })}
                    className="w-full h-10 bg-[#181F29] border border-[#384658] text-center font-mono text-base font-bold text-white tabular focus:outline-none focus:border-[#0F62FE]"
                  >
                    {MINUTES.map((m) => (
                      <option key={m} value={m}>
                        {String(m).padStart(2, '0')}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    aria-label="Decrement minute"
                    onClick={() => commitParts({ minute: (parts.minute + 59) % 60 })}
                    className="w-full h-7 bg-[#12171F] border border-[#26303D] hover:bg-[#181F29] text-white text-xs"
                  >
                    −
                  </button>
                </div>

                {/* Second */}
                <div className="flex flex-col items-center gap-1">
                  <span className="text-[9px] font-mono text-[#6A788A]">SEC</span>
                  <button
                    type="button"
                    aria-label="Increment second"
                    onClick={() => commitParts({ second: (parts.second + 1) % 60 })}
                    className="w-full h-7 bg-[#12171F] border border-[#26303D] hover:bg-[#181F29] text-white text-xs"
                  >
                    +
                  </button>
                  <select
                    aria-label="Second"
                    value={parts.second}
                    onChange={(e) => commitParts({ second: Number(e.target.value) })}
                    className="w-full h-10 bg-[#181F29] border border-[#384658] text-center font-mono text-base font-bold text-white tabular focus:outline-none focus:border-[#0F62FE]"
                  >
                    {MINUTES.map((s) => (
                      <option key={s} value={s}>
                        {String(s).padStart(2, '0')}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    aria-label="Decrement second"
                    onClick={() => commitParts({ second: (parts.second + 59) % 60 })}
                    className="w-full h-7 bg-[#12171F] border border-[#26303D] hover:bg-[#181F29] text-white text-xs"
                  >
                    −
                  </button>
                </div>

                {/* AM / PM toggle */}
                {hour12 && (
                  <div className="flex flex-col items-center gap-1">
                    <span className="text-[9px] font-mono text-[#6A788A]">MER</span>
                    <button
                      type="button"
                      onClick={() => setHour12(displayHour12, false)}
                      className={`w-full flex-1 border text-[11px] font-mono font-semibold ${
                        !isPm
                          ? 'bg-[#0F62FE] border-[#0F62FE] text-white'
                          : 'bg-[#12171F] border-[#26303D] text-[#9AA6B5]'
                      }`}
                    >
                      AM
                    </button>
                    <button
                      type="button"
                      onClick={() => setHour12(displayHour12, true)}
                      className={`w-full flex-1 border text-[11px] font-mono font-semibold ${
                        isPm
                          ? 'bg-[#0F62FE] border-[#0F62FE] text-white'
                          : 'bg-[#12171F] border-[#26303D] text-[#9AA6B5]'
                      }`}
                    >
                      PM
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Quick time presets */}
            <div>
              <div className="soc-label mb-1.5">Quick Presets</div>
              <div className="grid grid-cols-3 gap-1">
                {[
                  { label: '00:00', h: 0, m: 0 },
                  { label: '06:00', h: 6, m: 0 },
                  { label: '09:00', h: 9, m: 0 },
                  { label: '12:00', h: 12, m: 0 },
                  { label: '18:00', h: 18, m: 0 },
                  { label: '23:59', h: 23, m: 59 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => commitParts({ hour: preset.h, minute: preset.m, second: 0 })}
                    className="h-7 bg-[#12171F] hover:bg-[#181F29] border border-[#26303D] text-[10px] font-mono text-[#D0D8E2] tabular"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Searchable Global IANA Timezone Selector */
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => handleSelectZone('auto')}
            className={`w-full px-3 py-2 border flex items-center justify-between text-xs font-mono ${
              value.timezone === 'auto'
                ? 'bg-[#0F62FE]/15 border-[#0F62FE] text-white'
                : 'bg-[#0B0F14] border-[#26303D] text-[#D0D8E2] hover:bg-[#181F29]'
            }`}
          >
            <span>USE DEVICE TIMEZONE (AUTO)</span>
            <span className="text-[11px] text-[#08BDBA]">
              {deviceTz} ({getUtcOffsetLabel(safeDate, deviceTz)})
            </span>
          </button>

          {/* Quick Region Chips */}
          <div className="flex flex-wrap gap-1">
            {QUICK_TIMEZONES.map((qz) => {
              const active = value.timezone === qz.value;
              return (
                <button
                  key={qz.value}
                  type="button"
                  onClick={() => handleSelectZone(qz.value)}
                  className={`px-2 py-1 text-[10px] font-mono border transition-colors ${
                    active
                      ? 'bg-[#0F62FE] border-[#0F62FE] text-white font-semibold'
                      : 'bg-[#0B0F14] border-[#26303D] text-[#A8B3C2] hover:bg-[#181F29] hover:text-white'
                  }`}
                >
                  {qz.label}
                </button>
              );
            })}
          </div>

          <input
            type="text"
            value={tzQuery}
            onChange={(e) => setTzQuery(e.target.value)}
            placeholder="Search any city, region, or offset (e.g. Kolkata, London, UTC+05:30)..."
            className="w-full h-9 bg-[#070A0E] border border-[#26303D] px-3 text-xs font-mono text-white focus:outline-none focus:border-[#0F62FE]"
          />

          <div className="max-h-56 overflow-y-auto border border-[#26303D] bg-[#0B0F14] divide-y divide-[#1C2430]">
            {filteredZones.length === 0 ? (
              <div className="p-4 text-center text-xs font-mono text-[#7E8B9B]">
                No matching timezone found.
              </div>
            ) : (
              filteredZones.map((tz) => {
                const isSelected = value.timezone === tz;
                const tzParts = getWallParts(safeDate, tz);
                return (
                  <button
                    key={tz}
                    type="button"
                    onClick={() => handleSelectZone(tz)}
                    className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-xs font-mono transition-colors ${
                      isSelected
                        ? 'bg-[#0F62FE]/20 text-white'
                        : 'text-[#C2CCD8] hover:bg-[#181F29]'
                    }`}
                  >
                    <span className="truncate">{tz.replace(/_/g, ' ')}</span>
                    <span className="flex items-center gap-2 shrink-0 tabular">
                      <span className="text-[10px] text-[#7E8B9B]">
                        {formatTimeFromParts(tzParts, hour12, false)}
                      </span>
                      <span className="text-[10px] text-[#08BDBA] w-[72px] text-right">
                        {getUtcOffsetLabel(safeDate, tz)}
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
