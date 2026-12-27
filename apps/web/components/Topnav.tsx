"use client";

import { useState, useRef, useEffect } from 'react';
import { UserButton, useAuth } from '@clerk/nextjs';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { useThreats } from '../hooks/useThreats';
import { exportThreatsCsv, exportThreatsJson, printDashboardReport } from '../lib/export';
import { useUIOverlay } from './AppearanceProvider';

const ROUTE_TITLES: Record<string, { section: string; label: string }> = {
  '/': { section: 'OPERATIONS', label: 'COMMAND OVERVIEW' },
  '/cases': { section: 'OPERATIONS', label: 'INCIDENT QUEUE' },
  '/analyzer': { section: 'INVESTIGATION', label: 'ARTIFACT ANALYZER' },
  '/evidence': { section: 'INVESTIGATION', label: 'EVIDENCE VAULT' },
  '/intelligence': { section: 'INVESTIGATION', label: 'THREAT ADVISORIES' },
  '/plugins': { section: 'INVESTIGATION', label: 'PLUGINS & EXTENSIONS' },
  '/docs': { section: 'SYSTEM', label: 'TECHNICAL MANUAL' },
  '/settings': { section: 'SYSTEM', label: 'CONFIGURATION' },
};

export function Topnav() {
  const { userId } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const threats = useThreats((s) => s.threats);
  const appearance = useThreats((s) => s.appearance);
  const setAppearance = useThreats((s) => s.setAppearance);
  const { openAppearance, openCommandPalette, toggleFullscreen, isFullscreen } = useUIOverlay();

  const [showNotifications, setShowNotifications] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  const routeInfo = ROUTE_TITLES[pathname] ?? { section: 'WORKSPACE', label: 'CONSOLE' };

  useEffect(() => {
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
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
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

  return (
    <header className="h-12 flex items-center justify-between px-3 md:px-5 bg-[#0E131A] border-b border-[#26303D] z-40 relative shrink-0 no-print gap-2">
      {/* Left: Mobile Brand or Desktop Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <Link href="/" className="md:hidden flex items-center gap-2 shrink-0">
          <div className="w-6 h-6 bg-[#0F62FE] flex items-center justify-center">
            <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 3l7 3v5c0 5-3.5 9-7 10-3.5-1-7-5-7-10V6l7-3z" />
            </svg>
          </div>
          <span className="text-xs font-bold tracking-[0.14em] text-white">AEGIS</span>
        </Link>

        <div className="hidden lg:flex items-center gap-2 text-[11px] font-mono tracking-[0.06em] shrink-0">
          <span className="text-[#5C6A7B]">{routeInfo.section}</span>
          <span className="text-[#384658]">/</span>
          <span className="text-[#E6EBF1] font-semibold">{routeInfo.label}</span>
        </div>

        {/* Global Search Input */}
        <div className="relative w-full max-w-xs hidden sm:block lg:ml-3">
          <svg className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6A788A]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            ref={searchRef}
            type="text"
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            onKeyDown={handleSearch}
            placeholder="Query Case ID, IOC, hash..."
            className="w-full h-8 bg-[#0B0F14] border border-[#26303D] text-xs font-mono text-[#E6EBF1] pl-8 pr-7 focus:outline-none focus:border-[#0F62FE] placeholder:text-[#5C6A7B]"
          />
          <kbd className="hidden md:inline-flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2 h-4 px-1 text-[9px] font-mono text-[#6A788A] border border-[#26303D] bg-[#12171F]">
            /
          </kbd>
        </div>
      </div>

      {/* Right controls */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Command Palette Trigger */}
        <button
          type="button"
          onClick={openCommandPalette}
          title="Open Command Palette (Ctrl+K)"
          className="hidden sm:flex h-8 px-2.5 items-center gap-1.5 border border-[#26303D] bg-[#12171F] hover:bg-[#181F29] text-[10px] font-mono text-[#A8B3C2] hover:text-white transition-colors"
        >
          <span>CMD</span>
          <kbd className="px-1 py-0.2 border border-[#384658] text-[9px] text-[#7E8B9B]">
            Ctrl+K
          </kbd>
        </button>

        {/* Compact Zoom Control (XL+ desktop) */}
        <div className="hidden xl:flex items-center border border-[#26303D] bg-[#12171F] h-8">
          <button
            type="button"
            aria-label="Zoom out"
            title="Zoom out (Ctrl+-)"
            onClick={() => setAppearance({ zoom: appearance.zoom - 5 })}
            className="w-7 h-full text-xs font-mono text-[#A8B3C2] hover:bg-[#181F29] hover:text-white"
          >
            −
          </button>
          <button
            type="button"
            title="Reset zoom to 100% (Ctrl+0)"
            onClick={() => setAppearance({ zoom: 100 })}
            className="px-1.5 h-full text-[10px] font-mono text-[#E6EBF1] tabular border-x border-[#26303D] hover:bg-[#181F29]"
          >
            {appearance.zoom}%
          </button>
          <button
            type="button"
            aria-label="Zoom in"
            title="Zoom in (Ctrl+=)"
            onClick={() => setAppearance({ zoom: appearance.zoom + 5 })}
            className="w-7 h-full text-xs font-mono text-[#A8B3C2] hover:bg-[#181F29] hover:text-white"
          >
            +
          </button>
        </div>

        {/* Appearance / Theme Studio Button */}
        <button
          type="button"
          onClick={openAppearance}
          title="Theme, Font, Style & Zoom"
          aria-label="Open Appearance Studio"
          className="h-8 px-2.5 flex items-center gap-1.5 border border-[#26303D] bg-[#12171F] hover:bg-[#181F29] text-[#A8B3C2] hover:text-white transition-colors"
        >
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" />
          </svg>
          <span className="hidden md:inline text-[10px] font-mono uppercase">UI</span>
        </button>

        {/* Fullscreen toggle (desktop) */}
        <button
          type="button"
          onClick={toggleFullscreen}
          title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen SOC Wall Mode'}
          aria-label="Toggle fullscreen"
          className="hidden lg:flex h-8 w-8 items-center justify-center border border-[#26303D] bg-[#12171F] hover:bg-[#181F29] text-[#A8B3C2] hover:text-white transition-colors"
        >
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={isFullscreen ? "M9 9V4H4m0 5l5-5m6 5V4h5m0 5l-5-5M9 15v5H4m0-5l5 5m6-5v5h5m0-5l-5 5" : "M4 8V4h4M4 4l5 5m11-1V4h-4m4 0l-5 5M4 16v4h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4"} />
          </svg>
        </button>

        {/* Alert queue bell */}
        <div className="relative">
          <button
            type="button"
            aria-label="Open alert queue"
            onClick={() => {
              setShowNotifications((v) => !v);
              setShowExportMenu(false);
            }}
            className="h-8 px-2.5 flex items-center gap-1.5 border border-[#26303D] bg-[#12171F] hover:bg-[#181F29] text-[#A8B3C2] hover:text-white transition-colors"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
            </svg>
            <span className={`text-[10px] font-mono tabular font-semibold ${unresolvedAlerts.length > 0 ? 'text-[#FA4D56]' : 'text-[#7E8B9B]'}`}>
              {unresolvedAlerts.length}
            </span>
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-1.5 w-[300px] md:w-80 bg-[#12171F] border border-[#384658] shadow-2xl z-50">
              <div className="px-3 py-2 border-b border-[#26303D] bg-[#181F29] flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase tracking-[0.08em] font-semibold text-[#E6EBF1]">
                  Active Offense Alerts
                </span>
                <span className="text-[10px] font-mono text-[#7E8B9B] tabular">
                  {unresolvedAlerts.length} OPEN
                </span>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-[#1C2430]">
                {unresolvedAlerts.length === 0 ? (
                  <div className="px-3 py-6 text-center text-xs text-[#7E8B9B]">
                    Zero unresolved Malicious/Suspicious alerts.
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
                      className="w-full text-left px-3 py-2.5 hover:bg-[#181F29] transition-colors flex items-start gap-2.5"
                    >
                      <span
                        className={`w-1.5 h-8 shrink-0 mt-0.5 ${
                          alert.classification === 'Malicious'
                            ? 'bg-[#DA1E28]'
                            : 'bg-[#FF832B]'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-[#F4F6F8] font-medium truncate">
                          {alert.threatType}
                        </p>
                        <p className="text-[10px] font-mono text-[#7E8B9B] mt-0.5">
                          {alert.id} · {alert.classification.toUpperCase()} · {alert.status.toUpperCase()}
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
        <div className="relative hidden md:block">
          <button
            type="button"
            onClick={() => {
              setShowExportMenu((v) => !v);
              setShowNotifications(false);
            }}
            className="h-8 px-2.5 border border-[#26303D] bg-[#12171F] hover:bg-[#181F29] text-[#E6EBF1] text-[10px] font-mono uppercase tracking-[0.06em] flex items-center gap-1 transition-colors"
          >
            Export
            <svg className="w-3 h-3 text-[#7E8B9B]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          {showExportMenu && (
            <div className="absolute right-0 mt-1.5 w-48 bg-[#12171F] border border-[#384658] shadow-2xl py-1 z-50 text-xs">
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
                className="w-full text-left px-3 py-2 text-[#D0D8E2] hover:bg-[#181F29] font-mono text-[11px]"
              >
                CSV Incident Ledger
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowExportMenu(false);
                  exportThreatsJson(threats);
                  toast.success('Exported JSON backup.');
                }}
                className="w-full text-left px-3 py-2 text-[#D0D8E2] hover:bg-[#181F29] font-mono text-[11px]"
              >
                JSON Workspace Backup
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowExportMenu(false);
                  printDashboardReport();
                }}
                className="w-full text-left px-3 py-2 text-[#D0D8E2] hover:bg-[#181F29] font-mono text-[11px]"
              >
                Print / Save PDF
              </button>
            </div>
          )}
        </div>

        {/* Auth control */}
        <div className="pl-2 ml-0.5 border-l border-[#26303D] flex items-center">
          {userId ? (
            <UserButton />
          ) : (
            <Link
              href="/sign-in"
              className="h-8 px-3 bg-[#0F62FE] hover:bg-[#0353E9] text-white text-[11px] font-semibold uppercase tracking-[0.06em] flex items-center transition-colors"
            >
              Sign In
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
