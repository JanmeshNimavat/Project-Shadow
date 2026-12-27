"use client";

import { useEffect, useState } from 'react';
import { getEffectiveNow, resolveTimeZone } from '../lib/datetime';
import { useThreats } from '../hooks/useThreats';

/**
 * Returns the live (or custom/frozen) reference Date respecting the user's
 * selected ClockSettings, hydrated safely on the client to prevent SSR mismatches.
 */
export function useClock() {
  const clockSettings = useThreats((s) => s.clockSettings);
  const [mounted, setMounted] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    setMounted(true);
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const _ = tick;
  const now = mounted ? getEffectiveNow(clockSettings) : null;
  const resolvedZone = mounted ? resolveTimeZone(clockSettings.timezone) : 'UTC';

  return {
    mounted,
    now,
    clockSettings,
    resolvedZone,
  };
}
