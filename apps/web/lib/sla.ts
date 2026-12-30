import type { CaseStatus, ThreatClassification } from '@repo/shared';

export type SlaConfig = {
  maliciousHours: number;
  suspiciousHours: number;
  benignHours: number;
};

export const DEFAULT_SLA_CONFIG: SlaConfig = {
  maliciousHours: 4,
  suspiciousHours: 24,
  benignHours: 72,
};

export type SlaState = {
  state: 'met' | 'on-track' | 'at-risk' | 'breached';
  label: string;
  targetHours: number;
  elapsedHours: number;
  remainingHours: number;
};

export function getCaseSlaStatus(
  classification: ThreatClassification,
  status: CaseStatus,
  timestampIso: string,
  nowMs = Date.now(),
  config: SlaConfig = DEFAULT_SLA_CONFIG,
): SlaState {
  const targetHours =
    classification === 'Malicious'
      ? config.maliciousHours
      : classification === 'Suspicious'
      ? config.suspiciousHours
      : config.benignHours;

  const createdMs = new Date(timestampIso).getTime();
  const elapsedHours = Number.isNaN(createdMs)
    ? 0
    : Math.max(0, (nowMs - createdMs) / 3_600_000);
  const remainingHours = targetHours - elapsedHours;

  if (status === 'Contained' || status === 'Closed') {
    return {
      state: 'met',
      label: status === 'Closed' ? 'Closed' : 'Contained',
      targetHours,
      elapsedHours,
      remainingHours,
    };
  }

  if (remainingHours < 0) {
    const overdue = Math.abs(remainingHours);
    return {
      state: 'breached',
      label: overdue < 1 ? `${Math.round(overdue * 60)}m overdue` : `${Math.round(overdue)}h overdue`,
      targetHours,
      elapsedHours,
      remainingHours,
    };
  }

  const ratio = remainingHours / targetHours;
  if (ratio <= 0.25) {
    return {
      state: 'at-risk',
      label: remainingHours < 1 ? `${Math.max(1, Math.round(remainingHours * 60))}m left` : `${remainingHours.toFixed(1)}h left`,
      targetHours,
      elapsedHours,
      remainingHours,
    };
  }

  return {
    state: 'on-track',
    label: remainingHours < 1 ? `${Math.round(remainingHours * 60)}m left` : `${Math.round(remainingHours)}h left`,
    targetHours,
    elapsedHours,
    remainingHours,
  };
}
