"use client";

import { useEffect } from 'react';
import { toast } from 'sonner';
import {
  ACCENT_SWATCHES,
  BG_PATTERN_PRESETS,
  DENSITY_PRESETS,
  FONT_PRESETS,
  RADIUS_PRESETS,
  THEME_PRESETS,
  clampZoom,
} from '../lib/appearance';
import { useThreats } from '../hooks/useThreats';
import { useUIOverlay } from './AppearanceProvider';

type Props = {
  open: boolean;
  onClose: () => void;
};

export function AppearanceDrawer({ open, onClose }: Props) {
  const appearance = useThreats((s) => s.appearance);
  const setAppearance = useThreats((s) => s.setAppearance);
  const resetAppearance = useThreats((s) => s.resetAppearance);
  const { toggleFullscreen, isFullscreen } = useUIOverlay();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[140] ui-overlay flex justify-end no-print"
      onClick={onClose}
    >
      <aside
        aria-label="Appearance Studio"
        className="w-full max-w-md bg-[var(--bg-panel)] border-l border-[var(--border-main)] h-full flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
              Appearance
            </h2>
            <p className="text-[12px] text-[var(--text-muted)] mt-0.5">
              Theme, typography, density, scale, and accessibility
            </p>
          </div>
          <button
            type="button"
            aria-label="Close appearance drawer"
            onClick={onClose}
            className="ui-close-btn"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-6 flex-1">
          {/* Zoom & Scaling */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="ui-label">Interface scale</span>
              <span className="text-[12px] font-mono font-medium text-[var(--text-primary)] tabular">
                {appearance.zoom}%
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => setAppearance({ zoom: clampZoom(appearance.zoom - 5) })}
                className="ui-btn-secondary w-9 h-8 p-0"
              >
                −
              </button>
              <input
                type="range"
                aria-label="Zoom percentage"
                min={75}
                max={150}
                step={5}
                value={appearance.zoom}
                onChange={(e) => setAppearance({ zoom: clampZoom(Number(e.target.value)) })}
                className="flex-1 accent-[var(--accent)] cursor-pointer"
              />
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => setAppearance({ zoom: clampZoom(appearance.zoom + 5) })}
                className="ui-btn-secondary w-9 h-8 p-0"
              >
                +
              </button>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {[85, 100, 115, 125, 140].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setAppearance({ zoom: pct })}
                  className={`h-7 text-[11px] font-medium tabular rounded-[var(--radius-active)] border transition-colors ${
                    appearance.zoom === pct
                      ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]'
                      : 'bg-[var(--bg-input)] border-[var(--border-main)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              Shortcuts: Ctrl / Cmd with +, −, or 0
            </p>
          </section>

          {/* Theme Presets */}
          <section className="space-y-2.5 border-t border-[var(--border-subtle)] pt-5">
            <span className="ui-label block">Color theme</span>
            <div className="grid grid-cols-2 gap-2.5">
              {THEME_PRESETS.map((preset) => {
                const active = appearance.theme === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setAppearance({ theme: preset.id, customAccent: null })}
                    className={`p-3 rounded-[var(--radius-active)] border text-left transition-all ${
                      active
                        ? 'bg-[var(--bg-elevated)] border-[var(--accent)] ring-1 ring-[var(--accent)]/40'
                        : 'bg-[var(--bg-input)] border-[var(--border-main)] hover:bg-[var(--bg-elevated)]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-1">
                        {preset.swatches.map((hex) => (
                          <span
                            key={hex}
                            className="w-3.5 h-3.5 rounded-full border border-black/20"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                      {active && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
                      )}
                    </div>
                    <div className="text-[12px] font-semibold text-[var(--text-primary)]">
                      {preset.name}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] leading-snug mt-0.5">
                      {preset.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Accent Highlight */}
          <section className="space-y-2.5 border-t border-[var(--border-subtle)] pt-5">
            <div className="flex items-center justify-between">
              <span className="ui-label">Accent color</span>
              {appearance.customAccent && (
                <button
                  type="button"
                  onClick={() => setAppearance({ customAccent: null })}
                  className="text-[11px] font-medium text-[var(--accent-text)] hover:underline"
                >
                  Reset to theme
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {ACCENT_SWATCHES.map((sw) => {
                const active = appearance.customAccent?.toLowerCase() === sw.hex.toLowerCase();
                return (
                  <button
                    key={sw.hex}
                    type="button"
                    title={sw.name}
                    aria-label={`Accent ${sw.name}`}
                    onClick={() => setAppearance({ customAccent: sw.hex })}
                    className={`w-6 h-6 rounded-full transition-transform ${
                      active
                        ? 'ring-2 ring-offset-2 ring-offset-[var(--bg-panel)] ring-[var(--text-primary)] scale-110'
                        : 'hover:scale-110'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  />
                );
              })}
              <label
                className="h-7 px-2.5 rounded-full bg-[var(--bg-input)] border border-[var(--border-main)] flex items-center gap-1.5 text-[11px] font-mono text-[var(--text-secondary)] cursor-pointer"
                title="Pick any custom hex color"
              >
                <input
                  type="color"
                  aria-label="Custom accent hex color"
                  value={appearance.customAccent ?? '#3B82F6'}
                  onChange={(e) => setAppearance({ customAccent: e.target.value })}
                  className="w-3.5 h-3.5 bg-transparent border-0 p-0 cursor-pointer rounded-full"
                />
                <span>{appearance.customAccent ?? 'Custom'}</span>
              </label>
            </div>
          </section>

          {/* Font Family */}
          <section className="space-y-2.5 border-t border-[var(--border-subtle)] pt-5">
            <span className="ui-label block">Font family</span>
            <div className="space-y-1.5">
              {FONT_PRESETS.map((f) => {
                const active = appearance.font === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setAppearance({ font: f.id })}
                    className={`w-full px-3.5 py-2.5 rounded-[var(--radius-active)] border flex items-center justify-between text-left transition-colors ${
                      active
                        ? 'bg-[var(--bg-elevated)] border-[var(--accent)]'
                        : 'bg-[var(--bg-input)] border-[var(--border-main)] hover:bg-[var(--bg-elevated)]'
                    }`}
                    style={{ fontFamily: f.stack }}
                  >
                    <div>
                      <div className="text-[13px] font-medium text-[var(--text-primary)]">
                        {f.name}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">{f.sample}</div>
                    </div>
                    <span className="text-[13px] text-[var(--text-secondary)]">Aa Bb 09</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Style, Density & Pattern */}
          <section className="space-y-4 border-t border-[var(--border-subtle)] pt-5">
            <div>
              <span className="ui-label block mb-2">Corner radius</span>
              <div className="grid grid-cols-4 gap-1.5">
                {RADIUS_PRESETS.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setAppearance({ radius: r.id })}
                    className={`h-8 text-[12px] font-medium rounded-[var(--radius-active)] border transition-colors ${
                      appearance.radius === r.id
                        ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]'
                        : 'bg-[var(--bg-input)] border-[var(--border-main)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="ui-label block mb-2">Table density</span>
              <div className="grid grid-cols-3 gap-1.5">
                {DENSITY_PRESETS.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setAppearance({ density: d.id })}
                    className={`py-2 px-1.5 rounded-[var(--radius-active)] border text-center transition-colors ${
                      appearance.density === d.id
                        ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]'
                        : 'bg-[var(--bg-input)] border-[var(--border-main)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
                    }`}
                  >
                    <div className="text-[12px] font-medium">{d.label}</div>
                    <div className="text-[10px] opacity-75">{d.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="ui-label block mb-2">Canvas surface</span>
              <div className="grid grid-cols-3 gap-1.5">
                {BG_PATTERN_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setAppearance({ bgPattern: p.id })}
                    className={`h-8 text-[12px] font-medium rounded-[var(--radius-active)] border transition-colors ${
                      appearance.bgPattern === p.id
                        ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]'
                        : 'bg-[var(--bg-input)] border-[var(--border-main)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Layout & Accessibility */}
          <section className="space-y-2 border-t border-[var(--border-subtle)] pt-5">
            <span className="ui-label block mb-2">Layout &amp; accessibility</span>
            {[
              {
                label: 'Collapse sidebar to icons',
                checked: appearance.sidebarCollapsed,
                onToggle: () =>
                  setAppearance({ sidebarCollapsed: !appearance.sidebarCollapsed }),
              },
              {
                label: 'High-contrast borders & focus rings',
                checked: appearance.highContrast,
                onToggle: () =>
                  setAppearance({ highContrast: !appearance.highContrast }),
              },
              {
                label: 'Reduce animations & motion',
                checked: appearance.reducedMotion,
                onToggle: () =>
                  setAppearance({ reducedMotion: !appearance.reducedMotion }),
              },
              {
                label: 'Fullscreen mode',
                checked: isFullscreen,
                onToggle: toggleFullscreen,
              },
            ].map((item) => (
              <div
                key={item.label}
                className="px-3.5 py-2.5 rounded-[var(--radius-active)] bg-[var(--bg-input)] border border-[var(--border-subtle)] flex items-center justify-between gap-3"
              >
                <span className="text-[13px] text-[var(--text-body)]">{item.label}</span>
                <button
                  type="button"
                  role="switch"
                  aria-label={item.label}
                  aria-checked={item.checked}
                  onClick={item.onToggle}
                  className="ui-switch"
                >
                  <span className="ui-switch-thumb" />
                </button>
              </div>
            ))}
          </section>
        </div>

        <div className="px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-sidebar)] flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => {
              resetAppearance();
              toast.success('Appearance reset to defaults.');
            }}
            className="ui-btn-ghost"
          >
            Reset defaults
          </button>
          <button type="button" onClick={onClose} className="ui-btn-primary">
            Done
          </button>
        </div>
      </aside>
    </div>
  );
}
