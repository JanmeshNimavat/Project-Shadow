export type ThemeId =
  | 'qradar-dark'
  | 'splunk-midnight'
  | 'carbon-light'
  | 'amber-command'
  | 'emerald-matrix'
  | 'slate-crimson';

export type FontPresetId =
  | 'ibm-sans'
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
  theme: 'qradar-dark',
  customAccent: null,
  font: 'ibm-sans',
  radius: 'tactical',
  density: 'standard',
  bgPattern: 'clean',
  zoom: 100,
  highContrast: false,
  reducedMotion: false,
  sidebarCollapsed: false,
};

export const THEME_PRESETS: {
  id: ThemeId;
  name: string;
  description: string;
  isLight: boolean;
  swatches: [string, string, string];
}[] = [
  {
    id: 'qradar-dark',
    name: 'QRadar Dark',
    description: 'IBM Carbon slate + operational blue',
    isLight: false,
    swatches: ['#0B0F14', '#12171F', '#0F62FE'],
  },
  {
    id: 'splunk-midnight',
    name: 'Splunk Midnight',
    description: 'Deep navy + Cisco/Splunk teal',
    isLight: false,
    swatches: ['#0B1117', '#131C26', '#00A4B4'],
  },
  {
    id: 'carbon-light',
    name: 'Carbon Daylight',
    description: 'High-clarity light mode for offices',
    isLight: true,
    swatches: ['#F2F4F7', '#FFFFFF', '#0F62FE'],
  },
  {
    id: 'amber-command',
    name: 'NORAD Amber',
    description: 'Bloomberg / command-bunker amber',
    isLight: false,
    swatches: ['#0B0907', '#16120D', '#F59E0B'],
  },
  {
    id: 'emerald-matrix',
    name: 'SIGINT Emerald',
    description: 'Tactical dark green signals palette',
    isLight: false,
    swatches: ['#060C09', '#0E1712', '#10B981'],
  },
  {
    id: 'slate-crimson',
    name: 'X-Force Crimson',
    description: 'Red-team charcoal + crimson flare',
    isLight: false,
    swatches: ['#0E090B', '#181014', '#E5484D'],
  },
];

export const ACCENT_SWATCHES = [
  { name: 'IBM Blue', hex: '#0F62FE' },
  { name: 'Splunk Teal', hex: '#00A4B4' },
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
    id: 'ibm-sans',
    name: 'Enterprise Sans',
    sample: 'IBM Plex / Segoe UI',
    stack: '"IBM Plex Sans", "Segoe UI", system-ui, -apple-system, sans-serif',
  },
  {
    id: 'geometric',
    name: 'Modern Clean',
    sample: 'Inter / Aptos / System',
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
    stack: '"IBM Plex Mono", "Cascadia Mono", ui-monospace, SFMono-Regular, Consolas, monospace',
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
  { id: 'tactical', label: 'Tactical', px: '2px' },
  { id: 'balanced', label: 'Balanced', px: '6px' },
  { id: 'soft', label: 'Soft', px: '12px' },
];

export const DENSITY_PRESETS: { id: DensityPresetId; label: string; desc: string }[] = [
  { id: 'compact', label: 'Compact', desc: 'Max data density' },
  { id: 'standard', label: 'Standard', desc: 'Balanced SOC layout' },
  { id: 'comfortable', label: 'Comfortable', desc: 'Extra spacing / touch' },
];

export const BG_PATTERN_PRESETS: { id: BgPatternId; label: string }[] = [
  { id: 'clean', label: 'Clean Flat' },
  { id: 'grid', label: 'Tactical Grid' },
  { id: 'scanlines', label: 'Scanlines' },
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
  root.setAttribute('data-theme', settings.theme);
  root.setAttribute('data-radius', settings.radius);
  root.setAttribute('data-density', settings.density);
  root.setAttribute('data-pattern', settings.bgPattern);
  root.setAttribute('data-contrast', settings.highContrast ? 'high' : 'normal');
  root.setAttribute('data-motion', settings.reducedMotion ? 'reduced' : 'normal');

  const isLight = THEME_PRESETS.find((t) => t.id === settings.theme)?.isLight ?? false;
  root.classList.toggle('dark', !isLight);
  root.style.colorScheme = isLight ? 'light' : 'dark';

  const fontPreset = FONT_PRESETS.find((f) => f.id === settings.font) ?? FONT_PRESETS[0]!;
  root.style.setProperty('--font-active', fontPreset.stack);

  const radiusPreset = RADIUS_PRESETS.find((r) => r.id === settings.radius) ?? RADIUS_PRESETS[1]!;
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
