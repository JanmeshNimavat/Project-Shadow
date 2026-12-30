"use client";

import { useState, useRef, useEffect } from 'react';
import { UserButton, useAuth } from '@clerk/nextjs';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { useThreats } from '../hooks/useThreats';
import { useClock } from '../hooks/useClock';
import {
  formatTimeFromParts,
  getTzShortLabel,
  getWallParts,
} from '../lib/datetime';
import { exportThreatsCsv, exportThreatsJson, printDashboardReport } from '../lib/export';
import { useUIOverlay } from './AppearanceProvider';

const ROUTE_TITLES: Record<string, { section: string; label: string }> = {
  '/': { section: 'Operations', label: 'Command Overview' },
  '/cases': { section: 'Operations', label: 'Case Docket' },
  '/analyzer': { section: 'Investigation', label: 'Artifact Analyzer' },
  '/evidence': { section: 'Investigation', label: 'Evidence Locker' },
  '/intelligence': { section: 'Investigation', label: 'Intel Briefings' },
  '/graph': { section: 'Investigation', label: 'Link Graph' },
  '/plugins': { section: 'Investigation', label: 'Plugins & Tools' },
  '/docs': { section: 'System', label: 'Field Guide' },
  '/settings': { section: 'System', label: 'Configuration' },
};

export function Topnav() {
  const { userId } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const threats = useThreats((s) => s.threats);
  const appearance = useThreats((s) => s.appearance);
  const setAppearance = useThreats((s) => s.setAppearance);
  const { mounted, now, clockSettings, resolvedZone } = useClock();
  const { openAppearance, openClockSettings, openCommandPalette } = useUIOverlay();

  const [showNotifications, setShowNotifications] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const alertsRef = useRef<HTMLDivElement>(null);
  const exportRef = useRef<HTMLDivElement>(null);

  const routeInfo = ROUTE_TITLES[pathname] ?? { section: 'Workspace', label: 'Console' };

  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (alertsRef.current && !alertsRef.current.contains(target)) {
        setShowNotifications(false);
      }
      if (exportRef.current && !exportRef.current.contains(target)) {
        setShowExportMenu(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === 'Escape') {
        setShowNotifications(false);
        setShowExportMenu(false);
      }
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const unresolvedAlerts = threats
    .filter(
      (t) =>
        (t.classification === 'Malicious' || t.classification === 'Suspicious') &&
        t.status !== 'Closed',
    )
    .slice(0, 6);

  const handleSearch = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      const q = searchValue.trim();
      setSearchValue('');
      router.push(q ? `/cases?q=${encodeURIComponent(q)}` : '/cases');
    }
  };

  const isCustomClock = mounted && clockSettings.timeMode === 'custom';
  const shortClock =
    mounted && now
      ? `${formatTimeFromParts(getWallParts(now, resolvedZone), clockSettings.hour12, false)} ${getTzShortLabel(now, resolvedZone)}`
      : '';

  return (
    <header className="h-14 flex items-center justify-between px-4 md:px-7 ui-topbar-surface backdrop-blur-sm border-b border-[var(--border-subtle)] z-40 relative shrink-0 no-print gap-3">
      {/* Left: Mobile Brand or Breadcrumb + Search */}
      <div className="flex items-center gap-4 min-w-0 flex-1">
        <Link href="/" className="md:hidden flex items-center gap-2 shrink-0">
          <div className="w-7 h-7 rounded-[var(--radius-active)] bg-[var(--accent)] flex items-center justify-center">
            <svg className="w-4 h-4 text-[var(--accent-fg)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.1} d="M12 3l7 3v5c0 5-3.5 9-7 10-3.5-1-7-5-7-10V6l7-3z" />
            </svg>
          </div>
          <span className="text-[14px] font-semibold tracking-tight text-[var(--text-primary)]">
            Aegis
          </span>
        </Link>

        <div className="hidden lg:flex items-center gap-1.5 text-[13px] shrink-0">
          <span className="text-[var(--text-muted)]">{routeInfo.section}</span>
          <span className="text-[var(--text-faint)]">/</span>
          <span className="text-[var(--text-primary)] font-medium">{routeInfo.label}</span>
        </div>

        <div className="relative w-full max-w-xs hidden sm:block lg:ml-2">
          <svg
            className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            ref={searchRef}
            type="text"
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            onKeyDown={handleSearch}
            placeholder="Search cases, IOCs, or hashes..."
            className="w-full h-8 bg-[var(--bg-input)] border border-[var(--border-main)] rounded-[var(--radius-active)] text-[12px] text-[var(--text-primary)] pl-8 pr-14 focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] placeholder:text-[var(--text-muted)] transition"
          />
          <button
            type="button"
            onClick={openCommandPalette}
            title="Open Command Palette (Ctrl+K)"
            className="hidden md:inline-flex items-center absolute right-1.5 top-1/2 -translate-y-1/2 h-5 px-1.5 text-[10px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] border border-[var(--border-main)] rounded-[4px] bg-[var(--bg-elevated)]"
          >
            Ctrl K
          </button>
        </div>
      </div>

      {/* Right controls: calm, restrained set */}
      <div className="flex items-center gap-1.5 shrink-0">
        {appearance.zoom !== 100 && (
          <button
            type="button"
            title="Reset zoom to 100% (Ctrl+0)"
            onClick={() => setAppearance({ zoom: 100 })}
            className="hidden xl:inline-flex h-8 px-2 items-center text-[11px] font-mono tabular text-[var(--accent-text)] bg-[var(--accent-soft)] rounded-[var(--radius-active)] hover:opacity-85 transition"
          >
            {appearance.zoom}%
          </button>
        )}

        {/* Date/Time & Timezone Pill */}
        {mounted && shortClock && (
          <button
            type="button"
            onClick={openClockSettings}
            title="Change date, time, format, or timezone"
            className="hidden md:inline-flex h-8 px-2.5 items-center gap-1.5 rounded-[var(--radius-active)] text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors tabular font-mono"
          >
            {isCustomClock && (
              <span
                className="w-1.5 h-1.5 rounded-full bg-[var(--warning)]"
                title={clockSettings.freezeTime ? 'Frozen custom clock' : 'Custom clock'}
              />
            )}
            <span>{shortClock}</span>
          </button>
        )}

        {/* Appearance Studio */}
        <button
          type="button"
          onClick={openAppearance}
          title="Appearance, theme, fonts & zoom"
          aria-label="Open Appearance Studio"
          className="h-8 w-8 flex items-center justify-center rounded-[var(--radius-active)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" />
          </svg>
        </button>

        {/* Alerts */}
        <div className="relative" ref={alertsRef}>
          <button
            type="button"
            aria-label="Open alerts"
            onClick={() => {
              setShowNotifications((v) => !v);
              setShowExportMenu(false);
            }}
            className="relative h-8 w-8 flex items-center justify-center rounded-[var(--radius-active)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
            </svg>
            {unresolvedAlerts.length > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[var(--danger)] ring-2 ring-[var(--bg-sidebar)]" />
            )}
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-2 w-[310px] md:w-80 ui-modal overflow-hidden z-50">
              <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
                <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                  Active alerts
                </span>
                <span className="ui-badge ui-badge-neutral tabular">
                  {unresolvedAlerts.length}
                </span>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-subtle)]">
                {unresolvedAlerts.length === 0 ? (
                  <div className="px-4 py-8 text-center text-[12px] text-[var(--text-muted)]">
                    No open malicious or suspicious alerts.
                  </div>
                ) : (
                  unresolvedAlerts.map((alert) => (
                    <button
                      type="button"
                      key={alert.id}
                      onClick={() => {
                        setShowNotifications(false);
                        router.push(`/cases?id=${encodeURIComponent(alert.id)}`);
                      }}
                      className="w-full text-left px-4 py-3 hover:bg-[var(--bg-elevated)] transition-colors flex items-start gap-2.5"
                    >
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 mt-1.5 ${
                          alert.classification === 'Malicious'
                            ? 'bg-[var(--danger)]'
                            : 'bg-[var(--warning)]'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] text-[var(--text-primary)] font-medium truncate">
                          {alert.threatType}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)] mt-0.5 font-mono">
                          {alert.id} · {alert.status}
                        </p>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Export Menu */}
        <div className="relative hidden md:block" ref={exportRef}>
          <button
            type="button"
            onClick={() => {
              setShowExportMenu((v) => !v);
              setShowNotifications(false);
            }}
            className="h-8 px-2.5 rounded-[var(--radius-active)] text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] flex items-center gap-1 transition-colors"
          >
            Export
            <svg className="w-3.5 h-3.5 opacity-70" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          {showExportMenu && (
            <div className="absolute right-0 mt-2 w-48 ui-modal p-1.5 z-50">
              <button
                type="button"
                onClick={() => {
                  setShowExportMenu(false);
                  if (threats.length === 0) {
                    toast.error('No cases to export.');
                    return;
                  }
                  exportThreatsCsv(threats);
                  toast.success(`Exported ${threats.length} case(s) to CSV.`);
                }}
                className="w-full text-left px-3 py-2 rounded-[var(--radius-active)] text-[12px] text-[var(--text-body)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                Export CSV ledger
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowExportMenu(false);
                  exportThreatsJson(threats);
                  toast.success('Exported JSON backup.');
                }}
                className="w-full text-left px-3 py-2 rounded-[var(--radius-active)] text-[12px] text-[var(--text-body)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                Export JSON backup
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowExportMenu(false);
                  printDashboardReport();
                }}
                className="w-full text-left px-3 py-2 rounded-[var(--radius-active)] text-[12px] text-[var(--text-body)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                Print / Save PDF
              </button>
            </div>
          )}
        </div>

        {/* Auth */}
        <div className="pl-2 ml-1 border-l border-[var(--border-subtle)] flex items-center">
          {userId ? (
            <UserButton />
          ) : (
            <Link href="/sign-in" className="ui-btn-primary h-8 px-3 text-[12px]">
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
