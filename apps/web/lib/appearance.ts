export type ThemeId =
  | 'obsidian-blue'
  | 'abyssal-teal'
  | 'daylight-slate'
  | 'amber-command'
  | 'emerald-matrix'
  | 'slate-crimson';

export type FontPresetId =
  | 'enterprise-sans'
  | 'geometric'
  | 'editorial'
  | 'terminal-mono'
  | 'readable';

export type RadiusPresetId = 'sharp' | 'tactical' | 'balanced' | 'soft';
export type DensityPresetId = 'compact' | 'standard' | 'comfortable';
export type BgPatternId = 'clean' | 'grid' | 'scanlines';

export type AppearanceSettings = {
  theme: ThemeId;
  /** Optional custom hex accent override (e.g. '#0F62FE'), null uses theme default. */
  customAccent: string | null;
  font: FontPresetId;
  radius: RadiusPresetId;
  density: DensityPresetId;
  bgPattern: BgPatternId;
  /** Percentage zoom 75..150 (step 5). */
  zoom: number;
  highContrast: boolean;
  reducedMotion: boolean;
  sidebarCollapsed: boolean;
};

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  theme: 'obsidian-blue',
  customAccent: null,
  font: 'enterprise-sans',
  radius: 'balanced',
  density: 'standard',
  bgPattern: 'clean',
  zoom: 100,
  highContrast: false,
  reducedMotion: false,
  sidebarCollapsed: false,
};

export const LEGACY_THEME_MAP: Record<string, ThemeId> = {
  'qradar-dark': 'obsidian-blue',
  'splunk-midnight': 'abyssal-teal',
  'carbon-light': 'daylight-slate',
};

export const LEGACY_FONT_MAP: Record<string, FontPresetId> = {
  'ibm-sans': 'enterprise-sans',
};

export const THEME_PRESETS: {
  id: ThemeId;
  name: string;
  description: string;
  isLight: boolean;
  swatches: [string, string, string];
}[] = [
  {
    id: 'obsidian-blue',
    name: 'Obsidian Blue',
    description: 'Deep graphite with calm cobalt blue',
    isLight: false,
    swatches: ['#0C0E12', '#13161C', '#3B82F6'],
  },
  {
    id: 'abyssal-teal',
    name: 'Abyssal Teal',
    description: 'Midnight slate with muted teal',
    isLight: false,
    swatches: ['#0B1015', '#121A22', '#14B8A6'],
  },
  {
    id: 'daylight-slate',
    name: 'Daylight Slate',
    description: 'Clean light canvas for bright rooms',
    isLight: true,
    swatches: ['#F5F6F8', '#FFFFFF', '#2563EB'],
  },
  {
    id: 'amber-command',
    name: 'Amber Console',
    description: 'Warm charcoal with subtle amber',
    isLight: false,
    swatches: ['#0C0B09', '#15130F', '#D97706'],
  },
  {
    id: 'emerald-matrix',
    name: 'Signal Emerald',
    description: 'Dark forest slate with emerald',
    isLight: false,
    swatches: ['#090E0B', '#101713', '#10B981'],
  },
  {
    id: 'slate-crimson',
    name: 'Crimson Obsidian',
    description: 'Warm charcoal with muted crimson',
    isLight: false,
    swatches: ['#0E0A0C', '#161013', '#E5484D'],
  },
];

export const ACCENT_SWATCHES = [
  { name: 'Cobalt Blue', hex: '#0F62FE' },
  { name: 'Precision Teal', hex: '#00A4B4' },
  { name: 'Emerald', hex: '#10B981' },
  { name: 'Amber', hex: '#F59E0B' },
  { name: 'Crimson', hex: '#E5484D' },
  { name: 'Indigo', hex: '#6366F1' },
  { name: 'Rose', hex: '#EC4899' },
  { name: 'Cyan', hex: '#06B6D4' },
] as const;

export const FONT_PRESETS: {
  id: FontPresetId;
  name: string;
  sample: string;
  stack: string;
}[] = [
  {
    id: 'enterprise-sans',
    name: 'System Sans',
    sample: 'Clean native UI typeface',
    stack: '-apple-system, BlinkMacSystemFont, "Segoe UI", "Inter", system-ui, "Helvetica Neue", Arial, sans-serif',
  },
  {
    id: 'geometric',
    name: 'Modern Clean',
    sample: 'Inter / Aptos / Arial',
    stack: '"Inter", "Aptos", "Helvetica Neue", Arial, system-ui, sans-serif',
  },
  {
    id: 'editorial',
    name: 'Briefing Serif',
    sample: 'Georgia / Cambria',
    stack: 'Georgia, "Cambria", "Times New Roman", serif',
  },
  {
    id: 'terminal-mono',
    name: 'Console Mono',
    sample: 'Cascadia / Consolas',
    stack: '"Cascadia Mono", "Consolas", ui-monospace, SFMono-Regular, monospace',
  },
  {
    id: 'readable',
    name: 'High Legibility',
    sample: 'Verdana / Tahoma',
    stack: 'Verdana, "Tahoma", "Segoe UI", sans-serif',
  },
];

export const RADIUS_PRESETS: { id: RadiusPresetId; label: string; px: string }[] = [
  { id: 'sharp', label: 'Sharp', px: '0px' },
  { id: 'tactical', label: 'Subtle', px: '4px' },
  { id: 'balanced', label: 'Balanced', px: '8px' },
  { id: 'soft', label: 'Rounded', px: '12px' },
];

export const DENSITY_PRESETS: { id: DensityPresetId; label: string; desc: string }[] = [
  { id: 'compact', label: 'Compact', desc: 'More rows on screen' },
  { id: 'standard', label: 'Standard', desc: 'Balanced spacing' },
  { id: 'comfortable', label: 'Comfortable', desc: 'Extra breathing room' },
];

export const BG_PATTERN_PRESETS: { id: BgPatternId; label: string }[] = [
  { id: 'clean', label: 'Solid' },
  { id: 'grid', label: 'Dot Grid' },
  { id: 'scanlines', label: 'Subtle Lines' },
];

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 100;
  return Math.min(150, Math.max(75, Math.round(zoom / 5) * 5));
}

export function isValidHexColor(hex: string | null | undefined): hex is string {
  return typeof hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(hex);
}

/**
 * Picks crisp readable foreground text (#FFFFFF or #0B0F14) for any accent hex.
 */
export function getContrastForeground(hex: string): string {
  if (!isValidHexColor(hex)) return '#FFFFFF';
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.58 ? '#0B0F14' : '#FFFFFF';
}

export function applyAppearanceToDocument(settings: AppearanceSettings): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const safeTheme =
    LEGACY_THEME_MAP[settings.theme] ??
    (THEME_PRESETS.some((t) => t.id === settings.theme) ? settings.theme : 'obsidian-blue');
  const safeFont =
    LEGACY_FONT_MAP[settings.font] ??
    (FONT_PRESETS.some((f) => f.id === settings.font) ? settings.font : 'enterprise-sans');

  root.setAttribute('data-theme', safeTheme);
  root.setAttribute('data-radius', settings.radius);
  root.setAttribute('data-density', settings.density);
  root.setAttribute('data-pattern', settings.bgPattern);
  root.setAttribute('data-contrast', settings.highContrast ? 'high' : 'normal');
  root.setAttribute('data-motion', settings.reducedMotion ? 'reduced' : 'normal');

  const isLight = THEME_PRESETS.find((t) => t.id === safeTheme)?.isLight ?? false;
  root.classList.toggle('dark', !isLight);
  root.style.colorScheme = isLight ? 'light' : 'dark';

  const fontPreset = FONT_PRESETS.find((f) => f.id === safeFont) ?? FONT_PRESETS[0]!;
  root.style.setProperty('--font-active', fontPreset.stack);

  const radiusPreset = RADIUS_PRESETS.find((r) => r.id === settings.radius) ?? RADIUS_PRESETS[2]!;
  root.style.setProperty('--radius-active', radiusPreset.px);

  const clampedZoom = clampZoom(settings.zoom);
  root.style.setProperty('--ui-zoom', String(clampedZoom / 100));
  root.style.fontSize = `${(16 * clampedZoom) / 100}px`;

  if (isValidHexColor(settings.customAccent)) {
    root.style.setProperty('--accent', settings.customAccent);
    root.style.setProperty('--accent-hover', settings.customAccent);
    root.style.setProperty('--accent-fg', getContrastForeground(settings.customAccent));
    root.style.setProperty('--accent-soft', `${settings.customAccent}24`);
    root.style.setProperty('--accent-text', settings.customAccent);
  } else {
    root.style.removeProperty('--accent');
    root.style.removeProperty('--accent-hover');
    root.style.removeProperty('--accent-fg');
    root.style.removeProperty('--accent-soft');
    root.style.removeProperty('--accent-text');
  }
}
