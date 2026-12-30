"use client";

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { useThreats } from '../hooks/useThreats';
import { exportThreatsCsv, exportThreatsJson } from '../lib/export';
import { useUIOverlay } from './AppearanceProvider';

const PRIMARY_ITEMS = [
  {
    name: 'Overview',
    href: '/',
    icon: 'M4 5a1 1 0 011-1h4a1 1 0 011 1v5a1 1 0 01-1 1H5a1 1 0 01-1-1V5zm10 0a1 1 0 011-1h4a1 1 0 011 1v2a1 1 0 01-1 1h-4a1 1 0 01-1-1V5zM4 15a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1v-4zm10-3a1 1 0 011-1h4a1 1 0 011 1v7a1 1 0 01-1 1h-4a1 1 0 01-1-1v-7z',
  },
  {
    name: 'Analyzer',
    href: '/analyzer',
    icon: 'M21 21l-4.35-4.35M11 19a8 8 0 100-16 8 8 0 000 16z',
  },
  {
    name: 'Docket',
    href: '/cases',
    icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4',
  },
  {
    name: 'Locker',
    href: '/evidence',
    icon: 'M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z',
  },
];

const MORE_ITEMS = [
  { name: 'Intel Briefings', code: 'BRF', href: '/intelligence' },
  { name: 'Link Graph', code: 'LKG', href: '/graph' },
  { name: 'Plugins & Tools', code: 'PLG', href: '/plugins' },
  { name: 'Field Guide', code: 'FGD', href: '/docs' },
  { name: 'Configuration', code: 'CFG', href: '/settings' },
];

export function BottomNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { threats } = useThreats();
  const { openAppearance, openClockSettings, openCommandPalette } = useUIOverlay();
  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileSearch, setMobileSearch] = useState('');

  const isMoreActive = MORE_ITEMS.some((item) => item.href === pathname);

  const handleMobileSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = mobileSearch.trim();
    setMoreOpen(false);
    setMobileSearch('');
    router.push(q ? `/cases?q=${encodeURIComponent(q)}` : '/cases');
  };

  return (
    <>
      {moreOpen && (
        <div
          className="md:hidden fixed inset-0 z-[105] ui-overlay flex items-end no-print"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="w-full bg-[var(--bg-panel)] border-t border-[var(--border-strong)] rounded-t-2xl p-4 pb-20 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                More
              </span>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMoreOpen(false)}
                className="ui-close-btn"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleMobileSearch} className="flex gap-2">
              <input
                type="text"
                value={mobileSearch}
                onChange={(e) => setMobileSearch(e.target.value)}
                placeholder="Search cases, IOCs, CVEs..."
                className="ui-input flex-1"
              />
              <button type="submit" className="ui-btn-primary">
                Search
              </button>
            </form>

            <div className="rounded-[var(--radius-active)] border border-[var(--border-main)] overflow-hidden divide-y divide-[var(--border-subtle)]">
              {MORE_ITEMS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMoreOpen(false)}
                  className={`flex items-center justify-between px-3.5 py-3 text-[13px] font-medium ${
                    pathname === item.href
                      ? 'bg-[var(--bg-elevated)] text-[var(--accent-text)]'
                      : 'bg-[var(--bg-panel)] text-[var(--text-body)]'
                  }`}
                >
                  <span>{item.name}</span>
                  <span className="text-[10px] font-mono text-[var(--text-faint)]">
                    {item.code}
                  </span>
                </Link>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  openAppearance();
                }}
                className="ui-btn-secondary h-9 text-[12px] px-2"
              >
                Theme
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  openClockSettings();
                }}
                className="ui-btn-secondary h-9 text-[12px] px-2"
              >
                Date &amp; time
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  openCommandPalette();
                }}
                className="ui-btn-secondary h-9 text-[12px] px-2"
              >
                Commands
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  if (threats.length === 0) {
                    toast.error('No cases to export.');
                    return;
                  }
                  exportThreatsCsv(threats);
                  setMoreOpen(false);
                  toast.success('Exported CSV report.');
                }}
                className="ui-btn-secondary h-9 text-[12px]"
              >
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  exportThreatsJson(threats);
                  setMoreOpen(false);
                  toast.success('Exported JSON backup.');
                }}
                className="ui-btn-secondary h-9 text-[12px]"
              >
                Export JSON
              </button>
            </div>
          </div>
        </div>
      )}

      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 w-full h-16 ui-topbar-surface backdrop-blur-md border-t border-[var(--border-main)] z-[110] grid grid-cols-5 no-print"
      >
        {PRIMARY_ITEMS.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.name}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-1 transition-colors ${
                isActive
                  ? 'text-[var(--accent-text)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d={item.icon} />
              </svg>
              <span className="text-[10px] font-medium">{item.name}</span>
            </Link>
          );
        })}

        <button
          type="button"
          onClick={() => setMoreOpen((open) => !open)}
          className={`flex flex-col items-center justify-center gap-1 transition-colors ${
            moreOpen || isMoreActive
              ? 'text-[var(--accent-text)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
          <span className="text-[10px] font-medium">More</span>
        </button>
      </nav>
    </>
  );
}
