"use client";

import { useState } from 'react';
import { useAuth } from '@clerk/nextjs';
import { formatDateTime, getTzShortLabel } from '../lib/datetime';
import { useClock } from '../hooks/useClock';
import { useThreats } from '../hooks/useThreats';
import { DateTimeTimezoneModal } from './DateTimeTimezoneModal';

export function SystemBanner() {
  const { isSignedIn } = useAuth();
  const threats = useThreats((s) => s.threats);
  const { mounted, now, clockSettings, resolvedZone } = useClock();
  const [pickerOpen, setPickerOpen] = useState(false);

  const criticalOpen = mounted
    ? threats.filter((t) => t.classification === 'Malicious' && t.status !== 'Closed').length
    : 0;

  const isCustom = mounted && clockSettings.timeMode === 'custom';
  const displayClock =
    mounted && now
      ? `${formatDateTime(now, clockSettings)} ${getTzShortLabel(now, resolvedZone)}`
      : 'SYNC CLOCK...';

  return (
    <>
      <div className="h-7 bg-[#070A0E] border-b border-[#26303D] px-3 md:px-4 flex items-center justify-between gap-2 text-[10px] font-mono tracking-[0.06em] text-[#7E8B9B] shrink-0 no-print">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-[#D0D8E2] font-semibold truncate">
            AEGIS COMMAND // LOCAL WORKSPACE
          </span>
          <span className="hidden sm:inline text-[#384658]">|</span>
          <span className="hidden sm:inline shrink-0">
            ENGINE:{' '}
            <span className={isSignedIn ? 'text-[#24A148]' : 'text-[#F1C21B]'}>
              {isSignedIn ? 'NIM + HEURISTIC' : 'HEURISTIC ONLY'}
            </span>
          </span>
          {criticalOpen > 0 && (
            <>
              <span className="hidden md:inline text-[#384658]">|</span>
              <span className="hidden md:inline text-[#FA4D56] font-semibold tabular shrink-0">
                CRITICAL OPEN: {criticalOpen}
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          title="Change Date, Time, Format or Timezone"
          className="h-5 px-2 bg-[#12171F] hover:bg-[#181F29] border border-[#26303D] hover:border-[#0F62FE] flex items-center gap-1.5 shrink-0 tabular transition-colors"
        >
          {isCustom && (
            <span className="px-1 bg-[#F1C21B]/20 text-[#F1C21B] text-[8px] font-bold">
              {clockSettings.freezeTime ? 'FROZEN' : 'CUSTOM'}
            </span>
          )}
          <span className="text-[#E6EBF1] truncate max-w-[200px] sm:max-w-none">
            {displayClock}
          </span>
          <span className="text-[#4589FF] text-[9px]">▾</span>
        </button>
      </div>

      <DateTimeTimezoneModal open={pickerOpen} onClose={() => setPickerOpen(false)} />
    </>
  );
}
