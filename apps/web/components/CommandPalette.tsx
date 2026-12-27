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
      // Navigation
      { id: 'nav-home', group: 'Navigate', label: 'Command Overview', hint: '/', run: () => router.push('/') },
      { id: 'nav-analyzer', group: 'Navigate', label: 'Artifact Analyzer (ATI Engine)', hint: '/analyzer', run: () => router.push('/analyzer') },
      { id: 'nav-cases', group: 'Navigate', label: 'Incident & Offense Queue', hint: '/cases', run: () => router.push('/cases') },
      { id: 'nav-evidence', group: 'Navigate', label: 'Evidence Vault & Chain of Custody', hint: '/evidence', run: () => router.push('/evidence') },
      { id: 'nav-intel', group: 'Navigate', label: 'Threat Advisories (Live RSS)', hint: '/intelligence', run: () => router.push('/intelligence') },
      { id: 'nav-plugins', group: 'Navigate', label: 'Plugins & Extensions Hub', hint: '/plugins', run: () => router.push('/plugins') },
      { id: 'nav-docs', group: 'Navigate', label: 'Technical Manual', hint: '/docs', run: () => router.push('/docs') },
      { id: 'nav-settings', group: 'Navigate', label: 'System Configuration', hint: '/settings', run: () => router.push('/settings') },

      // Controls & Display
      { id: 'ui-appearance', group: 'Display & Controls', label: 'Open Appearance & Font Studio', run: openAppearance },
      { id: 'ui-clock', group: 'Display & Controls', label: 'Configure Date, Time & Timezone', run: openClockSettings },
      {
        id: 'ui-zoom-in',
        group: 'Display & Controls',
        label: `Zoom In (${clampZoom(appearance.zoom + 10)}%)`,
        hint: 'Ctrl + =',
        run: () => setAppearance({ zoom: clampZoom(appearance.zoom + 10) }),
      },
      {
        id: 'ui-zoom-out',
        group: 'Display & Controls',
        label: `Zoom Out (${clampZoom(appearance.zoom - 10)}%)`,
        hint: 'Ctrl + -',
        run: () => setAppearance({ zoom: clampZoom(appearance.zoom - 10) }),
      },
      {
        id: 'ui-zoom-reset',
        group: 'Display & Controls',
        label: 'Reset Zoom to 100%',
        hint: 'Ctrl + 0',
        run: () => setAppearance({ zoom: 100 }),
      },
      {
        id: 'ui-sidebar',
        group: 'Display & Controls',
        label: appearance.sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar to Rail',
        run: () => setAppearance({ sidebarCollapsed: !appearance.sidebarCollapsed }),
      },
      { id: 'ui-fullscreen', group: 'Display & Controls', label: 'Toggle Fullscreen Mode', run: toggleFullscreen },

      // Themes
      ...THEME_PRESETS.map((t) => ({
        id: `theme-${t.id}`,
        group: 'Switch Theme',
        label: `Theme: ${t.name}`,
        hint: t.description,
        run: () => {
          setAppearance({ theme: t.id, customAccent: null });
          toast.success(`Theme switched to ${t.name}.`);
        },
      })),

      // Actions
      {
        id: 'act-csv',
        group: 'Actions',
        label: 'Export Cases as CSV',
        run: () => {
          if (threats.length === 0) toast.error('No cases to export.');
          else exportThreatsCsv(threats);
        },
      },
      {
        id: 'act-json',
        group: 'Actions',
        label: 'Export JSON Workspace Backup',
        run: () => exportThreatsJson(threats),
      },
      { id: 'act-print', group: 'Actions', label: 'Print / Save PDF Report', run: printDashboardReport },
      {
        id: 'act-sim',
        group: 'Actions',
        label: 'Run Attack Simulation (3 Events)',
        run: () => {
          void simulateAttack();
          toast.success('Ingested 3 simulated incidents.');
        },
      },

      // Recent cases quick jump
      ...threats.slice(0, 10).map((c) => ({
        id: `case-${c.id}`,
        group: 'Cases',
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
      className="fixed inset-0 z-[160] bg-black/70 flex items-start justify-center pt-[10vh] px-4 no-print"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-[#0E131A] border border-[#384658] shadow-2xl overflow-hidden flex flex-col max-h-[75vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 px-3.5 border-b border-[#26303D] bg-[#181F29]">
          <span className="text-xs font-mono text-[#4589FF]">&gt;</span>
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
            placeholder="Type a command, theme, page, or Case ID..."
            className="flex-1 h-11 bg-transparent text-xs md:text-sm font-mono text-white focus:outline-none placeholder:text-[#6A788A]"
          />
          <button
            type="button"
            onClick={onClose}
            className="text-[10px] font-mono text-[#7E8B9B] px-1.5 py-0.5 border border-[#384658]"
          >
            ESC
          </button>
        </div>

        <div className="overflow-y-auto divide-y divide-[#1C2430]">
          {filtered.length === 0 ? (
            <div className="p-6 text-center text-xs font-mono text-[#7E8B9B]">
              No matching commands.
            </div>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => execute(item)}
                className={`w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors ${
                  idx === activeIndex ? 'bg-[#0F62FE]/20' : 'hover:bg-[#181F29]'
                }`}
              >
                <div className="min-w-0">
                  <span className="text-[9px] font-mono uppercase tracking-[0.08em] text-[#7E8B9B] block">
                    {item.group}
                  </span>
                  <span className="text-xs font-medium text-white truncate block">
                    {item.label}
                  </span>
                </div>
                {item.hint && (
                  <span className="text-[10px] font-mono text-[#7E8B9B] shrink-0">
                    {item.hint}
                  </span>
                )}
              </button>
            ))
          )}
        </div>

        <div className="px-3.5 py-2 bg-[#12171F] border-t border-[#26303D] flex items-center justify-between text-[10px] font-mono text-[#7E8B9B]">
          <span>↑↓ Navigate · Enter Execute</span>
          <span>Ctrl/Cmd + K</span>
        </div>
      </div>
    </div>
  );
}
