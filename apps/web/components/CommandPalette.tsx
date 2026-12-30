"use client";

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { THEME_PRESETS, clampZoom } from '../lib/appearance';
import { exportThreatsCsv, exportThreatsJson, printDashboardReport } from '../lib/export';
import { useThreats } from '../hooks/useThreats';
import { useUIOverlay } from './AppearanceProvider';

type CommandItem = {
  id: string;
  group: string;
  label: string;
  hint?: string;
  run: () => void;
};

type Props = {
  open: boolean;
  onClose: () => void;
};

export function CommandPalette({ open, onClose }: Props) {
  const router = useRouter();
  const threats = useThreats((s) => s.threats);
  const appearance = useThreats((s) => s.appearance);
  const setAppearance = useThreats((s) => s.setAppearance);
  const simulateAttack = useThreats((s) => s.simulateAttack);
  const { openAppearance, openClockSettings, toggleFullscreen } = useUIOverlay();

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    setTimeout(() => inputRef.current?.focus(), 20);
  }, [open]);

  const commands = useMemo<CommandItem[]>(() => {
    const items: CommandItem[] = [
      { id: 'nav-home', group: 'Navigate', label: 'Command Overview', hint: '/', run: () => router.push('/') },
      { id: 'nav-analyzer', group: 'Navigate', label: 'Artifact Analyzer', hint: '/analyzer', run: () => router.push('/analyzer') },
      { id: 'nav-cases', group: 'Navigate', label: 'Case Docket', hint: '/cases', run: () => router.push('/cases') },
      { id: 'nav-evidence', group: 'Navigate', label: 'Evidence Locker', hint: '/evidence', run: () => router.push('/evidence') },
      { id: 'nav-intel', group: 'Navigate', label: 'Intel Briefings', hint: '/intelligence', run: () => router.push('/intelligence') },
      { id: 'nav-graph', group: 'Navigate', label: 'Link Graph (Shared IOCs)', hint: '/graph', run: () => router.push('/graph') },
      { id: 'nav-plugins', group: 'Navigate', label: 'Plugins & Tools', hint: '/plugins', run: () => router.push('/plugins') },
      { id: 'nav-docs', group: 'Navigate', label: 'Field Guide', hint: '/docs', run: () => router.push('/docs') },
      { id: 'nav-settings', group: 'Navigate', label: 'Configuration', hint: '/settings', run: () => router.push('/settings') },

      { id: 'ui-appearance', group: 'Display', label: 'Open Appearance Studio', run: openAppearance },
      { id: 'ui-clock', group: 'Display', label: 'Date, time & timezone settings', run: openClockSettings },
      {
        id: 'ui-zoom-in',
        group: 'Display',
        label: `Zoom in (${clampZoom(appearance.zoom + 10)}%)`,
        hint: 'Ctrl + =',
        run: () => setAppearance({ zoom: clampZoom(appearance.zoom + 10) }),
      },
      {
        id: 'ui-zoom-out',
        group: 'Display',
        label: `Zoom out (${clampZoom(appearance.zoom - 10)}%)`,
        hint: 'Ctrl + -',
        run: () => setAppearance({ zoom: clampZoom(appearance.zoom - 10) }),
      },
      {
        id: 'ui-zoom-reset',
        group: 'Display',
        label: 'Reset zoom to 100%',
        hint: 'Ctrl + 0',
        run: () => setAppearance({ zoom: 100 }),
      },
      {
        id: 'ui-sidebar',
        group: 'Display',
        label: appearance.sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar',
        run: () => setAppearance({ sidebarCollapsed: !appearance.sidebarCollapsed }),
      },
      { id: 'ui-fullscreen', group: 'Display', label: 'Toggle fullscreen', run: toggleFullscreen },

      ...THEME_PRESETS.map((t) => ({
        id: `theme-${t.id}`,
        group: 'Themes',
        label: `Switch theme: ${t.name}`,
        hint: t.description,
        run: () => {
          setAppearance({ theme: t.id, customAccent: null });
          toast.success(`Theme switched to ${t.name}.`);
        },
      })),

      {
        id: 'act-csv',
        group: 'Actions',
        label: 'Export cases as CSV',
        run: () => {
          if (threats.length === 0) toast.error('No cases to export.');
          else exportThreatsCsv(threats);
        },
      },
      {
        id: 'act-json',
        group: 'Actions',
        label: 'Export JSON backup',
        run: () => exportThreatsJson(threats),
      },
      { id: 'act-print', group: 'Actions', label: 'Print or save PDF report', run: printDashboardReport },
      {
        id: 'act-sim',
        group: 'Actions',
        label: 'Load 3 sample cases',
        run: () => {
          void simulateAttack();
          toast.success('Added 3 sample cases tagged SIM.');
        },
      },

      ...threats.slice(0, 10).map((c) => ({
        id: `case-${c.id}`,
        group: 'Recent cases',
        label: `${c.id} — ${c.threatType}`,
        hint: `${c.classification} · ${c.status}`,
        run: () => router.push(`/cases?id=${encodeURIComponent(c.id)}`),
      })),
    ];
    return items;
  }, [
    router,
    openAppearance,
    openClockSettings,
    toggleFullscreen,
    appearance.zoom,
    appearance.sidebarCollapsed,
    setAppearance,
    threats,
    simulateAttack,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands.slice(0, 18);
    return commands.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.group.toLowerCase().includes(q) ||
        (c.hint ?? '').toLowerCase().includes(q),
    );
  }, [commands, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const execute = (item: CommandItem) => {
    onClose();
    item.run();
  };

  return (
    <div
      className="fixed inset-0 z-[160] ui-overlay flex items-start justify-center pt-[12vh] px-4 no-print"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg ui-modal overflow-hidden flex flex-col max-h-[70vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-4 border-b border-[var(--border-subtle)]">
          <svg
            className="w-4 h-4 text-[var(--text-muted)] shrink-0"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((i) => Math.min(filtered.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && filtered[activeIndex]) {
                e.preventDefault();
                execute(filtered[activeIndex]!);
              }
            }}
            placeholder="Jump to a page, action, theme, or case..."
            className="flex-1 h-12 bg-transparent text-[14px] text-[var(--text-primary)] focus:outline-none placeholder:text-[var(--text-muted)]"
          />
          <button
            type="button"
            aria-label="Close command palette"
            onClick={onClose}
            className="ui-close-btn"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="p-1.5 overflow-y-auto space-y-0.5">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-[13px] text-[var(--text-muted)]">
              No matching commands.
            </div>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => execute(item)}
                className={`w-full px-3 py-2.5 rounded-[var(--radius-active)] flex items-center justify-between gap-3 text-left transition-colors ${
                  idx === activeIndex
                    ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                    : 'hover:bg-[var(--bg-elevated)] text-[var(--text-body)]'
                }`}
              >
                <div className="min-w-0">
                  <span className="text-[13px] font-medium truncate block">
                    {item.label}
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)] block">
                    {item.group}
                  </span>
                </div>
                {item.hint && (
                  <span className="text-[11px] font-mono text-[var(--text-muted)] shrink-0">
                    {item.hint}
                  </span>
                )}
              </button>
            ))
          )}
        </div>

        <div className="px-4 py-2.5 bg-[var(--bg-sidebar)] border-t border-[var(--border-subtle)] flex items-center justify-between text-[11px] text-[var(--text-muted)]">
          <span>Use arrow keys and Enter to run</span>
          <span className="font-mono">Ctrl / Cmd + K</span>
        </div>
      </div>
    </div>
  );
}
