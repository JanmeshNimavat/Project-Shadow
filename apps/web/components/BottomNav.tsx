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
    icon: 'M3 3h7v7H3V3zm11 0h7v7h-7V3zM3 14h7v7H3v-7zm11 0h7v7h-7v-7z',
  },
  {
    name: 'Analyzer',
    href: '/analyzer',
    icon: 'M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z',
  },
  {
    name: 'Queue',
    href: '/cases',
    icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4',
  },
  {
    name: 'Vault',
    href: '/evidence',
    icon: 'M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z',
  },
];

const MORE_ITEMS = [
  { name: 'Threat Advisories', code: 'CTI', href: '/intelligence' },
  { name: 'Plugins & Extensions', code: 'PLG', href: '/plugins' },
  { name: 'Technical Manual', code: 'DOC', href: '/docs' },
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
          className="md:hidden fixed inset-0 z-[105] bg-black/75 flex items-end no-print"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="w-full bg-[#0E131A] border-t border-[#384658] p-4 pb-16 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#26303D] pb-2">
              <span className="text-[10px] font-mono uppercase tracking-[0.1em] font-semibold text-[#A8B3C2]">
                Navigation &amp; Tools
              </span>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMoreOpen(false)}
                className="text-xs font-mono text-[#7E8B9B] hover:text-white px-2 py-0.5 border border-[#26303D]"
              >
                ESC
              </button>
            </div>

            <form onSubmit={handleMobileSearch} className="flex gap-2">
              <input
                type="text"
                value={mobileSearch}
                onChange={(e) => setMobileSearch(e.target.value)}
                placeholder="Query Case ID, IOC, CVE..."
                className="flex-1 h-9 bg-[#0B0F14] border border-[#26303D] rounded-[2px] px-3 text-xs font-mono text-white focus:outline-none focus:border-[#0F62FE]"
              />
              <button
                type="submit"
                className="h-9 px-4 bg-[#0F62FE] text-white text-xs font-semibold uppercase tracking-wider rounded-[2px]"
              >
                Query
              </button>
            </form>

            <div className="border border-[#26303D] divide-y divide-[#26303D]">
              {MORE_ITEMS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMoreOpen(false)}
                  className={`flex items-center justify-between px-3.5 py-3 text-xs font-medium ${
                    pathname === item.href
                      ? 'bg-[#181F29] text-white border-l-2 border-l-[#0F62FE]'
                      : 'bg-[#12171F] text-[#C2CCD8]'
                  }`}
                >
                  <span>{item.name}</span>
                  <span className="text-[10px] font-mono text-[#6A788A]">{item.code}</span>
                </Link>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  openAppearance();
                }}
                className="h-9 bg-[#12171F] border border-[#26303D] text-[10px] font-mono uppercase text-[#4589FF]"
              >
                Theme/Zoom
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  openClockSettings();
                }}
                className="h-9 bg-[#12171F] border border-[#26303D] text-[10px] font-mono uppercase text-[#08BDBA]"
              >
                Date/Time
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  openCommandPalette();
                }}
                className="h-9 bg-[#12171F] border border-[#26303D] text-[10px] font-mono uppercase text-[#D0D8E2]"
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
                className="h-9 bg-[#12171F] border border-[#26303D] text-[11px] font-mono uppercase text-[#D0D8E2] rounded-[2px]"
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
                className="h-9 bg-[#12171F] border border-[#26303D] text-[11px] font-mono uppercase text-[#D0D8E2] rounded-[2px]"
              >
                Export JSON
              </button>
            </div>
          </div>
        </div>
      )}

      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 w-full h-14 bg-[#0E131A] border-t border-[#26303D] z-[110] grid grid-cols-5 no-print"
      >
        {PRIMARY_ITEMS.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.name}
              href={item.href}
              className={`relative flex flex-col items-center justify-center gap-1 transition-colors ${
                isActive ? 'text-white bg-[#181F29]' : 'text-[#7E8B9B] hover:text-white'
              }`}
            >
              {isActive && (
                <span className="absolute top-0 left-0 right-0 h-[2px] bg-[#0F62FE]" />
              )}
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d={item.icon} />
              </svg>
              <span className="text-[9px] font-mono uppercase tracking-wider">{item.name}</span>
            </Link>
          );
        })}

        <button
          type="button"
          onClick={() => setMoreOpen((open) => !open)}
          className={`relative flex flex-col items-center justify-center gap-1 transition-colors ${
            moreOpen || isMoreActive ? 'text-white bg-[#181F29]' : 'text-[#7E8B9B] hover:text-white'
          }`}
        >
          {(moreOpen || isMoreActive) && (
            <span className="absolute top-0 left-0 right-0 h-[2px] bg-[#0F62FE]" />
          )}
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
          <span className="text-[9px] font-mono uppercase tracking-wider">More</span>
        </button>
      </nav>
    </>
  );
}
