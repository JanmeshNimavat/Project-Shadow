export type DateFormatPattern =
  | 'YYYY-MM-DD'
  | 'DD/MM/YYYY'
  | 'MM/DD/YYYY'
  | 'DD MMM YYYY';

export type ClockSettings = {
  /** 'auto' resolves to browser/OS timezone; otherwise an IANA timezone ID (e.g. 'Asia/Kolkata', 'UTC'). */
  timezone: string;
  /** True = 12-hour AM/PM clock; false = 24-hour clock. */
  hour12: boolean;
  dateFormat: DateFormatPattern;
  /** 'live' = real-time system clock; 'custom' = user-selected reference date/time. */
  timeMode: 'live' | 'custom';
  /** Selected instant (ISO UTC string) when timeMode === 'custom'. */
  customBaseIso: string | null;
  /** Date.now() snapshot captured when customBaseIso was set (used when freezeTime === false). */
  customAnchorMs: number | null;
  /** When true in custom mode, clock stays frozen at customBaseIso instead of ticking forward. */
  freezeTime: boolean;
};

export const DEFAULT_CLOCK_SETTINGS: ClockSettings = {
  timezone: 'auto',
  hour12: false,
  dateFormat: 'YYYY-MM-DD',
  timeMode: 'live',
  customBaseIso: null,
  customAnchorMs: null,
  freezeTime: false,
};

export const QUICK_TIMEZONES = [
  { label: 'UTC', value: 'UTC' },
  { label: 'IST', value: 'Asia/Kolkata' },
  { label: 'GMT', value: 'Europe/London' },
  { label: 'CET', value: 'Europe/Berlin' },
  { label: 'EST/EDT', value: 'America/New_York' },
  { label: 'CST/CDT', value: 'America/Chicago' },
  { label: 'PST/PDT', value: 'America/Los_Angeles' },
  { label: 'GST', value: 'Asia/Dubai' },
  { label: 'SGT', value: 'Asia/Singapore' },
  { label: 'JST', value: 'Asia/Tokyo' },
  { label: 'AEST', value: 'Australia/Sydney' },
] as const;

const FALLBACK_TIMEZONES = [
  'UTC',
  'Pacific/Honolulu',
  'America/Anchorage',
  'America/Los_Angeles',
  'America/Denver',
  'America/Chicago',
  'America/New_York',
  'America/Toronto',
  'America/Sao_Paulo',
  'Atlantic/Azores',
  'Europe/London',
  'Europe/Dublin',
  'Europe/Lisbon',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Amsterdam',
  'Europe/Madrid',
  'Europe/Rome',
  'Europe/Zurich',
  'Europe/Warsaw',
  'Europe/Athens',
  'Europe/Moscow',
  'Africa/Cairo',
  'Africa/Johannesburg',
  'Africa/Lagos',
  'Africa/Nairobi',
  'Asia/Jerusalem',
  'Asia/Riyadh',
  'Asia/Dubai',
  'Asia/Karachi',
  'Asia/Kolkata',
  'Asia/Colombo',
  'Asia/Kathmandu',
  'Asia/Dhaka',
  'Asia/Bangkok',
  'Asia/Jakarta',
  'Asia/Singapore',
  'Asia/Hong_Kong',
  'Asia/Shanghai',
  'Asia/Seoul',
  'Asia/Tokyo',
  'Australia/Perth',
  'Australia/Adelaide',
  'Australia/Sydney',
  'Pacific/Auckland',
];

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function getBrowserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function isValidTimeZone(tz: string): boolean {
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function resolveTimeZone(tz: string | undefined): string {
  if (!tz || tz === 'auto') return getBrowserTimeZone();
  return isValidTimeZone(tz) ? tz : 'UTC';
}

export function getSupportedTimeZones(): string[] {
  try {
    const intl = Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] };
    if (typeof intl.supportedValuesOf === 'function') {
      const list = intl.supportedValuesOf('timeZone');
      if (list.length > 0) {
        return list.includes('UTC') ? list : ['UTC', ...list];
      }
    }
  } catch {
    // ignore and use fallback
  }
  return FALLBACK_TIMEZONES;
}

export function getEffectiveNow(settings: ClockSettings, realNowMs = Date.now()): Date {
  if (settings.timeMode === 'custom' && settings.customBaseIso) {
    const baseMs = new Date(settings.customBaseIso).getTime();
    if (!Number.isNaN(baseMs)) {
      if (settings.freezeTime || settings.customAnchorMs === null) {
        return new Date(baseMs);
      }
      return new Date(baseMs + (realNowMs - settings.customAnchorMs));
    }
  }
  return new Date(realNowMs);
}

export type WallParts = {
  year: number;
  month: number; // 1-12
  day: number;   // 1-31
  hour: number;  // 0-23
  minute: number;
  second: number;
};

export function getWallParts(date: Date, timeZone: string): WallParts {
  const safeTz = resolveTimeZone(timeZone);
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = dtf.formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? '0');
  const rawHour = get('hour');
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: rawHour === 24 ? 0 : rawHour,
    minute: get('minute'),
    second: get('second'),
  };
}

/**
 * Computes timezone offset in minutes ahead of UTC (e.g. +330 for Asia/Kolkata, -240 for EDT).
 */
export function getTimeZoneOffsetMinutes(date: Date, timeZone: string): number {
  const safeTz = resolveTimeZone(timeZone);
  if (safeTz === 'UTC' || safeTz === 'Etc/UTC') return 0;
  const wall = getWallParts(date, safeTz);
  const asUtc = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, wall.second);
  const roundedDateMs = Math.floor(date.getTime() / 1000) * 1000;
  return Math.round((asUtc - roundedDateMs) / 60_000);
}

export function getUtcOffsetLabel(date: Date, timeZone: string): string {
  const mins = getTimeZoneOffsetMinutes(date, timeZone);
  if (mins === 0) return 'UTC';
  const sign = mins > 0 ? '+' : '-';
  const abs = Math.abs(mins);
  const h = String(Math.floor(abs / 60)).padStart(2, '0');
  const m = String(abs % 60).padStart(2, '0');
  return `UTC${sign}${h}:${m}`;
}

export function getTzShortLabel(date: Date, timeZone: string): string {
  const safeTz = resolveTimeZone(timeZone);
  if (safeTz === 'UTC' || safeTz === 'Etc/UTC') return 'UTC';
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: safeTz,
      timeZoneName: 'short',
    }).formatToParts(date);
    const name = parts.find((p) => p.type === 'timeZoneName')?.value;
    if (name && !name.startsWith('GMT')) return name;
  } catch {
    // fallback below
  }
  return getUtcOffsetLabel(date, safeTz);
}

/**
 * Converts a wall-clock date/time in ANY IANA timezone into an exact UTC ISO string.
 * Handles half-hour/45-min offsets (IST, Nepal) and DST transitions via two-pass refinement.
 */
export function zonedWallTimeToIso(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  timeZone: string,
): string {
  const safeTz = resolveTimeZone(timeZone);
  const naiveUtcMs = Date.UTC(year, month - 1, day, hour, minute, second);
  const firstGuess = new Date(naiveUtcMs);
  const offset1 = getTimeZoneOffsetMinutes(firstGuess, safeTz);
  const refinedMs = naiveUtcMs - offset1 * 60_000;
  const offset2 = getTimeZoneOffsetMinutes(new Date(refinedMs), safeTz);
  const finalMs = naiveUtcMs - offset2 * 60_000;
  return new Date(finalMs).toISOString();
}

export function formatDateFromParts(parts: WallParts, pattern: DateFormatPattern): string {
  const y = String(parts.year).padStart(4, '0');
  const m = String(parts.month).padStart(2, '0');
  const d = String(parts.day).padStart(2, '0');
  switch (pattern) {
    case 'DD/MM/YYYY':
      return `${d}/${m}/${y}`;
    case 'MM/DD/YYYY':
      return `${m}/${d}/${y}`;
    case 'DD MMM YYYY':
      return `${d} ${MONTHS_SHORT[parts.month - 1] ?? 'Jan'} ${y}`;
    case 'YYYY-MM-DD':
    default:
      return `${y}-${m}-${d}`;
  }
}

export function formatTimeFromParts(
  parts: WallParts,
  hour12: boolean,
  includeSeconds = true,
): string {
  const min = String(parts.minute).padStart(2, '0');
  const sec = String(parts.second).padStart(2, '0');
  if (hour12) {
    const suffix = parts.hour >= 12 ? 'PM' : 'AM';
    const h12 = parts.hour % 12 || 12;
    const hStr = String(h12).padStart(2, '0');
    return includeSeconds ? `${hStr}:${min}:${sec} ${suffix}` : `${hStr}:${min} ${suffix}`;
  }
  const h24 = String(parts.hour).padStart(2, '0');
  return includeSeconds ? `${h24}:${min}:${sec}` : `${h24}:${min}`;
}

export function formatDateTime(
  input: string | Date,
  settings: ClockSettings,
  options?: { includeSeconds?: boolean; includeZone?: boolean },
): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return '—';
  const tz = resolveTimeZone(settings.timezone);
  const parts = getWallParts(date, tz);
  const dateStr = formatDateFromParts(parts, settings.dateFormat);
  const timeStr = formatTimeFromParts(parts, settings.hour12, options?.includeSeconds ?? true);
  if (options?.includeZone) {
    return `${dateStr} ${timeStr} ${getTzShortLabel(date, tz)}`;
  }
  return `${dateStr} ${timeStr}`;
}

export function formatDateOnly(input: string | Date, settings: ClockSettings): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return '—';
  const tz = resolveTimeZone(settings.timezone);
  const parts = getWallParts(date, tz);
  return formatDateFromParts(parts, settings.dateFormat);
}

/**
 * Returns YYYY-MM-DD in the chosen timezone for accurate local-day chart bucketing.
 */
export function formatDayKey(input: string | Date, timezone: string): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return '';
  const parts = getWallParts(date, resolveTimeZone(timezone));
  return `${String(parts.year).padStart(4, '0')}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
}

export function getDaysInMonth(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

export function getFirstWeekdayOfMonth(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12 - 1, 1)).getUTCDay();
}
