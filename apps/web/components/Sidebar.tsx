"use client";

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@clerk/nextjs';
import { useThreats } from '../hooks/useThreats';

type NavItem = {
  name: string;
  href: string;
  code: string;
  icon: string;
  badgeKey?: 'openCases';
};

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: 'Operations',
    items: [
      {
        name: 'Command Overview',
        href: '/',
        code: 'OVW',
        icon: 'M3 3h7v7H3V3zm11 0h7v7h-7V3zM3 14h7v7H3v-7zm11 0h7v7h-7v-7z',
      },
      {
        name: 'Incident Queue',
        href: '/cases',
        code: 'INC',
        badgeKey: 'openCases',
        icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4',
      },
    ],
  },
  {
    label: 'Investigation',
    items: [
      {
        name: 'Artifact Analyzer',
        href: '/analyzer',
        code: 'ATI',
        icon: 'M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z',
      },
      {
        name: 'Evidence Vault',
        href: '/evidence',
        code: 'COC',
        icon: 'M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z',
      },
      {
        name: 'Threat Advisories',
        href: '/intelligence',
        code: 'CTI',
        icon: 'M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
      },
      {
        name: 'Plugins & Tools',
        href: '/plugins',
        code: 'PLG',
        icon: 'M11 4a2 2 0 114 0v1a1 1 0 001 1h3a1 1 0 011 1v3a1 1 0 01-1 1h-1a2 2 0 100 4h1a1 1 0 011 1v3a1 1 0 01-1 1h-3a1 1 0 01-1-1v-1a2 2 0 10-4 0v1a1 1 0 01-1 1H7a1 1 0 01-1-1v-3a1 1 0 00-1-1H4a2 2 0 110-4h1a1 1 0 001-1V7a1 1 0 011-1h3a1 1 0 001-1V4z',
      },
    ],
  },
  {
    label: 'System',
    items: [
      {
        name: 'Technical Manual',
        href: '/docs',
        code: 'DOC',
        icon: 'M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253',
      },
      {
        name: 'Configuration',
        href: '/settings',
        code: 'CFG',
        icon: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z',
      },
    ],
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const { isSignedIn } = useAuth();
  const threats = useThreats((s) => s.threats);
  const collapsed = useThreats((s) => s.appearance.sidebarCollapsed);
  const setAppearance = useThreats((s) => s.setAppearance);

  const openCases = threats.filter(
    (t) => t.status === 'Open' || t.status === 'Investigating',
  ).length;

  return (
    <aside
      className={`${
        collapsed ? 'w-[58px]' : 'w-[228px]'
      } bg-[#0E131A] border-r border-[#26303D] flex flex-col h-full shrink-0 transition-[width] duration-150 no-print`}
    >
      {/* Brand header */}
      <div className={`h-12 border-b border-[#26303D] flex items-center shrink-0 ${collapsed ? 'justify-center px-2' : 'justify-between px-4'}`}>
        <Link href="/" className="flex items-center gap-2.5 min-w-0" title="AEGIS">
          <div className="w-6 h-6 bg-[#0F62FE] flex items-center justify-center shrink-0">
            <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 3l7 3v5c0 5-3.5 9-7 10-3.5-1-7-5-7-10V6l7-3z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M9 12l2 2 4-4" />
            </svg>
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="text-[13px] font-bold tracking-[0.14em] text-white leading-none">
                AEGIS
              </div>
              <div className="text-[9px] font-mono tracking-[0.1em] text-[#7E8B9B] mt-0.5 truncate">
                SOC · THREAT INTEL
              </div>
            </div>
          )}
        </Link>

        {!collapsed && (
          <button
            type="button"
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
            onClick={() => setAppearance({ sidebarCollapsed: true })}
            className="text-xs font-mono text-[#7E8B9B] hover:text-white px-1"
          >
            «
          </button>
        )}
      </div>

      {/* Navigation sections */}
      <nav className="flex-1 py-3 overflow-y-auto space-y-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            {!collapsed && (
              <div className="px-4 mb-1.5 text-[10px] font-mono font-semibold tracking-[0.1em] uppercase text-[#5C6A7B]">
                {group.label}
              </div>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={item.name}
                    className={`relative flex items-center ${
                      collapsed ? 'justify-center px-2 py-2.5' : 'justify-between px-4 py-2'
                    } text-[12px] font-medium transition-colors ${
                      isActive
                        ? 'bg-[#181F29] text-white'
                        : 'text-[#9AA6B5] hover:text-white hover:bg-[#141B24]'
                    }`}
                  >
                    {isActive && (
                      <span className="absolute left-0 top-0 bottom-0 w-[3px] bg-[#0F62FE]" />
                    )}
                    <span className="flex items-center gap-2.5 min-w-0">
                      <svg
                        className={`w-4 h-4 shrink-0 ${
                          isActive ? 'text-[#4589FF]' : 'text-[#6A788A]'
                        }`}
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d={item.icon} />
                        {item.href === '/settings' && (
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        )}
                      </svg>
                      {!collapsed && <span className="truncate">{item.name}</span>}
                    </span>
                    {!collapsed &&
                      (item.badgeKey === 'openCases' && openCases > 0 ? (
                        <span className="px-1.5 py-0.5 text-[10px] font-mono tabular font-semibold bg-[#DA1E28]/20 text-[#FA4D56] border border-[#DA1E28]/40">
                          {openCases}
                        </span>
                      ) : (
                        <span className="text-[9px] font-mono text-[#4E5B6B]">
                          {item.code}
                        </span>
                      ))}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Node status footer */}
      <div className="p-2.5 border-t border-[#26303D] bg-[#0B0F14] text-[10px] font-mono">
        {collapsed ? (
          <button
            type="button"
            aria-label="Expand sidebar"
            title="Expand sidebar"
            onClick={() => setAppearance({ sidebarCollapsed: false })}
            className="w-full h-7 flex items-center justify-center text-[#7E8B9B] hover:text-white border border-[#26303D] bg-[#12171F]"
          >
            »
          </button>
        ) : (
          <div className="space-y-1.5 px-0.5">
            <div className="flex items-center justify-between">
              <span className="text-[#7E8B9B]">AUTH STATE</span>
              <span className={isSignedIn ? 'text-[#24A148]' : 'text-[#F1C21B]'}>
                {isSignedIn ? 'VERIFIED' : 'GUEST'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#7E8B9B]">STORAGE</span>
              <span className="text-[#A8B3C2]">LOCAL-FIRST</span>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
