"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { toast } from 'sonner';
import { Toaster } from 'sonner';
import {
  THEME_PRESETS,
  applyAppearanceToDocument,
  clampZoom,
} from '../lib/appearance';
import { useThreats } from '../hooks/useThreats';
import { AppearanceDrawer } from './AppearanceDrawer';
import { CommandPalette } from './CommandPalette';
import { DateTimeTimezoneModal } from './DateTimeTimezoneModal';

type UIOverlayContextValue = {
  openAppearance: () => void;
  openCommandPalette: () => void;
  openClockSettings: () => void;
  toggleFullscreen: () => void;
  isFullscreen: boolean;
};

const UIOverlayContext = createContext<UIOverlayContextValue>({
  openAppearance: () => {},
  openCommandPalette: () => {},
  openClockSettings: () => {},
  toggleFullscreen: () => {},
  isFullscreen: false,
});

export function useUIOverlay() {
  return useContext(UIOverlayContext);
}

export function AppearanceProvider({ children }: { children: React.ReactNode }) {
  const appearance = useThreats((s) => s.appearance);
  const setAppearance = useThreats((s) => s.setAppearance);
  const isLightTheme =
    THEME_PRESETS.find((t) => t.id === appearance.theme)?.isLight ?? false;

  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [clockOpen, setClockOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Sync persisted appearance settings onto <html>
  useEffect(() => {
    applyAppearanceToDocument(appearance);
  }, [appearance]);

  // Track fullscreen state
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (typeof document === 'undefined') return;
    if (!document.fullscreenElement) {
      document.documentElement
        .requestFullscreen?.()
        .catch(() => toast.error('Fullscreen is unavailable in this browser.'));
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  // Global keyboard shortcuts: Ctrl/Cmd+K (palette), Ctrl/Cmd+=/-/0 (zoom)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((open) => !open);
        setAppearanceOpen(false);
        return;
      }
      if (mod && !e.shiftKey && !e.altKey) {
        if (e.key === '=' || e.key === '+') {
          e.preventDefault();
          const next = clampZoom(useThreats.getState().appearance.zoom + 5);
          setAppearance({ zoom: next });
          toast.info(`Zoom: ${next}%`);
        } else if (e.key === '-') {
          e.preventDefault();
          const next = clampZoom(useThreats.getState().appearance.zoom - 5);
          setAppearance({ zoom: next });
          toast.info(`Zoom: ${next}%`);
        } else if (e.key === '0') {
          e.preventDefault();
          setAppearance({ zoom: 100 });
          toast.info('Zoom reset to 100%');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setAppearance]);

  const value = useMemo<UIOverlayContextValue>(
    () => ({
      openAppearance: () => {
        setPaletteOpen(false);
        setClockOpen(false);
        setAppearanceOpen(true);
      },
      openCommandPalette: () => {
        setAppearanceOpen(false);
        setClockOpen(false);
        setPaletteOpen(true);
      },
      openClockSettings: () => {
        setPaletteOpen(false);
        setAppearanceOpen(false);
        setClockOpen(true);
      },
      toggleFullscreen,
      isFullscreen,
    }),
    [toggleFullscreen, isFullscreen],
  );

  return (
    <UIOverlayContext.Provider value={value}>
      {children}
      <AppearanceDrawer
        open={appearanceOpen}
        onClose={() => setAppearanceOpen(false)}
      />
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
      />
      <DateTimeTimezoneModal
        open={clockOpen}
        onClose={() => setClockOpen(false)}
      />
      <Toaster
        theme={isLightTheme ? 'light' : 'dark'}
        position="bottom-right"
        toastOptions={{
          style: {
            background: 'var(--bg-panel)',
            border: '1px solid var(--border-strong)',
            borderRadius: 'var(--radius-active)',
            color: 'var(--text-primary)',
            fontSize: '13px',
            boxShadow: 'var(--shadow-overlay)',
          },
        }}
      />
    </UIOverlayContext.Provider>
  );
}
