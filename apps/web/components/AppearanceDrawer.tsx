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
      className="fixed inset-0 z-[140] bg-black/60 flex justify-end no-print"
      onClick={onClose}
    >
      <aside
        aria-label="Appearance and Accessibility Studio"
        className="w-full max-w-md bg-[#0E131A] border-l border-[#384658] h-full flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 bg-[#181F29] border-b border-[#26303D] flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-xs font-mono font-semibold uppercase tracking-[0.08em] text-white">
              Appearance &amp; Display Studio
            </h2>
            <p className="text-[10px] font-mono text-[#7E8B9B] mt-0.5">
              Live theme, typography, density, zoom &amp; accessibility
            </p>
          </div>
          <button
            type="button"
            aria-label="Close appearance drawer"
            onClick={onClose}
            className="h-7 px-2 border border-[#384658] bg-[#12171F] text-xs font-mono text-[#A8B3C2] hover:text-white"
          >
            ESC
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-5 flex-1">
          {/* 1. Zoom & Scaling */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="soc-label">Zoom / UI Scale</span>
              <span className="text-xs font-mono font-semibold text-white tabular">
                {appearance.zoom}%
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => setAppearance({ zoom: clampZoom(appearance.zoom - 5) })}
                className="w-9 h-8 bg-[#12171F] hover:bg-[#181F29] border border-[#26303D] text-sm font-mono text-white"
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
                className="flex-1 accent-[#0F62FE] cursor-pointer"
              />
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => setAppearance({ zoom: clampZoom(appearance.zoom + 5) })}
                className="w-9 h-8 bg-[#12171F] hover:bg-[#181F29] border border-[#26303D] text-sm font-mono text-white"
              >
                +
              </button>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {[85, 100, 115, 125, 140].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setAppearance({ zoom: pct })}
                  className={`h-7 text-[10px] font-mono border tabular ${
                    appearance.zoom === pct
                      ? 'bg-[#0F62FE] border-[#0F62FE] text-white font-semibold'
                      : 'bg-[#0B0F14] border-[#26303D] text-[#A8B3C2] hover:bg-[#181F29]'
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>
            <p className="text-[10px] font-mono text-[#6A788A]">
              Shortcuts: Ctrl/Cmd + (+ / − / 0)
            </p>
          </section>

          {/* 2. Color Theme Presets */}
          <section className="space-y-2 border-t border-[#26303D] pt-4">
            <span className="soc-label block">Color Theme</span>
            <div className="grid grid-cols-2 gap-2">
              {THEME_PRESETS.map((preset) => {
                const active = appearance.theme === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setAppearance({ theme: preset.id, customAccent: null })}
                    className={`p-2.5 border text-left transition-colors ${
                      active
                        ? 'bg-[#181F29] border-[#0F62FE]'
                        : 'bg-[#0B0F14] border-[#26303D] hover:bg-[#12171F]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-1">
                        {preset.swatches.map((hex) => (
                          <span
                            key={hex}
                            className="w-3.5 h-3.5 border border-black/30"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                      {active && (
                        <span className="text-[9px] font-mono text-[#4589FF] font-bold">
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-semibold text-white">{preset.name}</div>
                    <div className="text-[10px] text-[#7E8B9B] leading-tight mt-0.5">
                      {preset.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. Custom Accent Color */}
          <section className="space-y-2 border-t border-[#26303D] pt-4">
            <div className="flex items-center justify-between">
              <span className="soc-label">Accent Highlight</span>
              {appearance.customAccent && (
                <button
                  type="button"
                  onClick={() => setAppearance({ customAccent: null })}
                  className="text-[10px] font-mono text-[#4589FF] hover:underline"
                >
                  Use Theme Default
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {ACCENT_SWATCHES.map((sw) => {
                const active = appearance.customAccent?.toLowerCase() === sw.hex.toLowerCase();
                return (
                  <button
                    key={sw.hex}
                    type="button"
                    title={sw.name}
                    aria-label={`Accent ${sw.name}`}
                    onClick={() => setAppearance({ customAccent: sw.hex })}
                    className={`w-7 h-7 border-2 transition-transform ${
                      active ? 'border-white scale-110' : 'border-transparent hover:scale-105'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  />
                );
              })}
              <label
                className="h-7 px-2 bg-[#0B0F14] border border-[#26303D] flex items-center gap-1.5 text-[10px] font-mono text-[#D0D8E2] cursor-pointer"
                title="Pick any custom hex color"
              >
                <input
                  type="color"
                  aria-label="Custom accent hex color"
                  value={appearance.customAccent ?? '#0F62FE'}
                  onChange={(e) => setAppearance({ customAccent: e.target.value })}
                  className="w-4 h-4 bg-transparent border-0 p-0 cursor-pointer"
                />
                <span>{appearance.customAccent ?? 'Custom'}</span>
              </label>
            </div>
          </section>

          {/* 4. Font Family */}
          <section className="space-y-2 border-t border-[#26303D] pt-4">
            <span className="soc-label block">Typography / Font Family</span>
            <div className="space-y-1.5">
              {FONT_PRESETS.map((f) => {
                const active = appearance.font === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setAppearance({ font: f.id })}
                    className={`w-full px-3 py-2 border flex items-center justify-between text-left ${
                      active
                        ? 'bg-[#181F29] border-[#0F62FE]'
                        : 'bg-[#0B0F14] border-[#26303D] hover:bg-[#12171F]'
                    }`}
                    style={{ fontFamily: f.stack }}
                  >
                    <div>
                      <div className="text-xs font-semibold text-white">{f.name}</div>
                      <div className="text-[10px] text-[#7E8B9B]">{f.sample}</div>
                    </div>
                    <span className="text-xs text-[#D0D8E2]">Aa Bb 09</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 5. Style, Radius, Density & Surface */}
          <section className="space-y-3 border-t border-[#26303D] pt-4">
            <div>
              <span className="soc-label block mb-1.5">Corner Style</span>
              <div className="grid grid-cols-4 gap-1">
                {RADIUS_PRESETS.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setAppearance({ radius: r.id })}
                    className={`h-8 text-[10px] font-mono border ${
                      appearance.radius === r.id
                        ? 'bg-[#0F62FE] border-[#0F62FE] text-white font-semibold'
                        : 'bg-[#0B0F14] border-[#26303D] text-[#A8B3C2] hover:bg-[#181F29]'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="soc-label block mb-1.5">Information Density</span>
              <div className="grid grid-cols-3 gap-1">
                {DENSITY_PRESETS.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setAppearance({ density: d.id })}
                    className={`py-2 px-1 text-center border ${
                      appearance.density === d.id
                        ? 'bg-[#0F62FE] border-[#0F62FE] text-white font-semibold'
                        : 'bg-[#0B0F14] border-[#26303D] text-[#A8B3C2] hover:bg-[#181F29]'
                    }`}
                  >
                    <div className="text-[10px] font-mono uppercase">{d.label}</div>
                    <div className="text-[9px] opacity-80">{d.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="soc-label block mb-1.5">Workspace Background</span>
              <div className="grid grid-cols-3 gap-1">
                {BG_PATTERN_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setAppearance({ bgPattern: p.id })}
                    className={`h-8 text-[10px] font-mono border ${
                      appearance.bgPattern === p.id
                        ? 'bg-[#0F62FE] border-[#0F62FE] text-white font-semibold'
                        : 'bg-[#0B0F14] border-[#26303D] text-[#A8B3C2] hover:bg-[#181F29]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* 6. Layout & Accessibility Toggles */}
          <section className="space-y-2 border-t border-[#26303D] pt-4">
            <span className="soc-label block">Layout &amp; Accessibility</span>
            {[
              {
                label: 'Compact Sidebar Rail (Icons)',
                checked: appearance.sidebarCollapsed,
                onToggle: () =>
                  setAppearance({ sidebarCollapsed: !appearance.sidebarCollapsed }),
              },
              {
                label: 'High-Contrast Borders & Focus',
                checked: appearance.highContrast,
                onToggle: () =>
                  setAppearance({ highContrast: !appearance.highContrast }),
              },
              {
                label: 'Reduced Motion',
                checked: appearance.reducedMotion,
                onToggle: () =>
                  setAppearance({ reducedMotion: !appearance.reducedMotion }),
              },
              {
                label: 'Fullscreen Mode (SOC Wall)',
                checked: isFullscreen,
                onToggle: toggleFullscreen,
              },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                role="switch"
                aria-checked={item.checked}
                onClick={item.onToggle}
                className="w-full px-3 py-2 bg-[#0B0F14] border border-[#26303D] hover:bg-[#12171F] flex items-center justify-between text-xs"
              >
                <span className="text-[#D0D8E2]">{item.label}</span>
                <span
                  className={`px-2 py-0.5 text-[10px] font-mono uppercase border ${
                    item.checked
                      ? 'bg-[#24A148]/20 border-[#24A148]/60 text-[#42BE65] font-semibold'
                      : 'bg-[#12171F] border-[#384658] text-[#7E8B9B]'
                  }`}
                >
                  {item.checked ? 'ON' : 'OFF'}
                </span>
              </button>
            ))}
          </section>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 bg-[#12171F] border-t border-[#26303D] flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => {
              resetAppearance();
              toast.success('Reset appearance to default Obsidian Blue.');
            }}
            className="h-8 px-3 bg-[#181F29] hover:bg-[#222B38] border border-[#384658] text-[11px] font-mono uppercase text-[#D0D8E2]"
          >
            Reset Defaults
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-4 bg-[#0F62FE] text-white text-[11px] font-mono font-semibold uppercase"
          >
            Done
          </button>
        </div>
      </aside>
    </div>
  );
}
