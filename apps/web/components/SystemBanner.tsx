"use client";

import { useEffect, useState } from 'react';
import { useAuth } from '@clerk/nextjs';
import { useThreats } from '../hooks/useThreats';

export function SystemBanner() {
  const { isSignedIn } = useAuth();
  const { threats } = useThreats();
  const [utcTime, setUtcTime] = useState<string>('');

  useEffect(() => {
    const update = () => {
      const iso = new Date().toISOString();
      setUtcTime(`${iso.slice(0, 10)} ${iso.slice(11, 19)} UTC`);
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, []);

  const criticalOpen = threats.filter(
    (t) => t.classification === 'Malicious' && t.status !== 'Closed',
  ).length;

  return (
    <div className="h-6 bg-[#070A0E] border-b border-[#26303D] px-3 md:px-4 flex items-center justify-between text-[10px] font-mono tracking-[0.08em] text-[#7E8B9B] shrink-0 no-print">
      <div className="flex items-center gap-3 min-w-0">
        <span className="text-[#D0D8E2] font-semibold truncate">
          AEGIS COMMAND // LOCAL WORKSPACE
        </span>
        <span className="hidden sm:inline text-[#384658]">|</span>
        <span className="hidden sm:inline">
          ENGINE:{' '}
          <span className={isSignedIn ? 'text-[#24A148]' : 'text-[#F1C21B]'}>
            {isSignedIn ? 'NIM + HEURISTIC' : 'HEURISTIC ONLY'}
          </span>
        </span>
        {criticalOpen > 0 && (
          <>
            <span className="hidden md:inline text-[#384658]">|</span>
            <span className="hidden md:inline text-[#FA4D56] font-semibold tabular">
              CRITICAL OPEN: {criticalOpen}
            </span>
          </>
        )}
      </div>
      <div className="flex items-center gap-3 shrink-0 tabular">
        <span className="text-[#A8B3C2]">{utcTime || 'UTC SYNC...'}</span>
      </div>
    </div>
  );
}
