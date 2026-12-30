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
        icon: 'M4 5a1 1 0 011-1h4a1 1 0 011 1v5a1 1 0 01-1 1H5a1 1 0 01-1-1V5zm10 0a1 1 0 011-1h4a1 1 0 011 1v2a1 1 0 01-1 1h-4a1 1 0 01-1-1V5zM4 15a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1v-4zm10-3a1 1 0 011-1h4a1 1 0 011 1v7a1 1 0 01-1 1h-4a1 1 0 01-1-1v-7z',
      },
      {
        name: 'Case Docket',
        href: '/cases',
        code: 'DKT',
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
        icon: 'M21 21l-4.35-4.35M11 19a8 8 0 100-16 8 8 0 000 16z',
      },
      {
        name: 'Evidence Locker',
        href: '/evidence',
        code: 'EVL',
        icon: 'M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z',
      },
      {
        name: 'Intel Briefings',
        href: '/intelligence',
        code: 'BRF',
        icon: 'M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z',
      },
      {
        name: 'Link Graph',
        href: '/graph',
        code: 'LKG',
        icon: 'M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1',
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
        name: 'Field Guide',
        href: '/docs',
        code: 'FGD',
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
        collapsed ? 'w-[68px]' : 'w-[244px]'
      } bg-[var(--bg-sidebar)] border-r border-[var(--border-main)] flex flex-col h-full shrink-0 transition-[width] duration-150 no-print`}
    >
      {/* Brand header */}
      <div
        className={`h-14 border-b border-[var(--border-subtle)] flex items-center shrink-0 ${
          collapsed ? 'justify-center px-2' : 'justify-between px-4'
        }`}
      >
        <Link href="/" className="flex items-center gap-2.5 min-w-0" title="Aegis">
          <div className="w-7 h-7 rounded-[var(--radius-active)] bg-[var(--accent)] flex items-center justify-center shrink-0 shadow-sm">
            <svg
              className="w-4 h-4 text-[var(--accent-fg)]"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2.1}
                d="M12 3l7 3v5c0 5-3.5 9-7 10-3.5-1-7-5-7-10V6l7-3z"
              />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2.1}
                d="M9 12l2 2 4-4"
              />
            </svg>
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="text-[14px] font-semibold tracking-[-0.015em] text-[var(--text-primary)] leading-tight">
                Aegis
              </div>
              <div className="text-[11px] text-[var(--text-muted)] leading-tight truncate">
                Security Workspace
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
            className="w-7 h-7 flex items-center justify-center rounded-[var(--radius-active)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M11 19l-7-7 7-7m8 14l-7-7 7-7" />
            </svg>
          </button>
        )}
      </div>

      {/* Navigation sections */}
      <nav className="flex-1 py-4 px-2.5 overflow-y-auto space-y-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            {!collapsed && (
              <div className="px-2.5 mb-1.5 text-[11px] font-medium text-[var(--text-muted)]">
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
                    className={`flex items-center rounded-[var(--radius-active)] ${
                      collapsed
                        ? 'justify-center h-9 w-full'
                        : 'justify-between h-9 px-2.5'
                    } text-[13px] font-medium transition-colors ${
                      isActive
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-[inset_0_0_0_1px_var(--border-main)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <svg
                        className={`w-4 h-4 shrink-0 ${
                          isActive
                            ? 'text-[var(--accent-text)]'
                            : 'text-[var(--text-muted)]'
                        }`}
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={1.7}
                          d={item.icon}
                        />
                        {item.href === '/settings' && (
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={1.7}
                            d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                          />
                        )}
                      </svg>
                      {!collapsed && <span className="truncate">{item.name}</span>}
                    </span>
                    {!collapsed &&
                      (item.badgeKey === 'openCases' && openCases > 0 ? (
                        <span className="px-1.5 py-0.5 text-[10px] font-medium tabular rounded-full bg-[var(--danger-soft)] text-[var(--danger-text)]">
                          {openCases}
                        </span>
                      ) : (
                        <span
                          className={`text-[10px] font-mono tracking-wide ${
                            isActive
                              ? 'text-[var(--text-secondary)]'
                              : 'text-[var(--text-faint)]'
                          }`}
                        >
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

      {/* Subtle status footer */}
      <div className="p-3 border-t border-[var(--border-subtle)] shrink-0">
        {collapsed ? (
          <button
            type="button"
            aria-label="Expand sidebar"
            title="Expand sidebar"
            onClick={() => setAppearance({ sidebarCollapsed: false })}
            className="w-full h-8 flex items-center justify-center rounded-[var(--radius-active)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M13 5l7 7-7 7M5 5l7 7-7 7" />
            </svg>
          </button>
        ) : (
          <div className="px-2.5 py-2 rounded-[var(--radius-active)] bg-[var(--bg-panel)] border border-[var(--border-subtle)] space-y-1">
            <div className="flex items-center gap-2 text-[12px] font-medium text-[var(--text-body)]">
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  isSignedIn ? 'bg-[var(--success)]' : 'bg-[var(--warning)]'
                }`}
              />
              <span className="truncate">
                {isSignedIn ? 'Cloud AI connected' : 'Local rules active'}
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-muted)] pl-3.5">
              {isSignedIn ? 'Saved locally in browser' : 'Sign in for cloud AI'}
            </p>
          </div>
        )}
      </div>
    </aside>
  );
}
