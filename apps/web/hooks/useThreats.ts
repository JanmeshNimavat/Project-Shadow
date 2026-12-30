"use client";

import { create } from 'zustand';
import { persist, createJSONStorage, type StateStorage } from 'zustand/middleware';
import { toast } from 'sonner';
import {
  GENESIS_HASH,
  computeSha256Hex,
  createCaseId,
  createCustodyEvent,
  type AnalysisSource,
  type CaseNote,
  type CaseStatus,
  type CustodyAction,
  type CustodyEvent,
  type EvidenceArtifact,
  type MitreTechnique,
  type ThreatClassification,
  type ThreatRecord,
} from '@repo/shared';
import {
  DEFAULT_CLOCK_SETTINGS,
  type ClockSettings,
} from '../lib/datetime';
import {
  DEFAULT_APPEARANCE,
  LEGACY_FONT_MAP,
  LEGACY_THEME_MAP,
  clampZoom,
  type AppearanceSettings,
} from '../lib/appearance';
import {
  DEFAULT_SLA_CONFIG,
  type SlaConfig,
} from '../lib/sla';
import {
  DEFAULT_ENABLED_PLUGIN_IDS,
  type PluginDefinition,
} from '../lib/plugins';

export type {
  AnalysisSource,
  AppearanceSettings,
  CaseNote,
  CaseStatus,
  ClockSettings,
  CustodyAction,
  CustodyEvent,
  EvidenceArtifact,
  MitreTechnique,
  PluginDefinition,
  ThreatClassification,
  ThreatRecord,
};

export type AppPreferences = {
  autoLocalFallback: boolean;
  hideSimulated: boolean;
  defaultAssignee: string;
  sla: SlaConfig;
};

export type AddThreatInput = {
  type: string;
  classification: ThreatClassification;
  confidenceScore: number;
  threatType: string;
  analysis: string;
  indicators: string[];
  mitreTechniques?: MitreTechnique[];
  recommendation: string;
  status?: CaseStatus;
  assignee?: string;
  analysisSource?: AnalysisSource;
  rawArtifact?: string;
  sha256?: string;
  actor?: string;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  /** Optional historical occurrence timestamp (ISO UTC string). Defaults to current time. */
  timestamp?: string;
};

interface ThreatState {
  threats: ThreatRecord[];
  preferences: AppPreferences;
  clockSettings: ClockSettings;
  appearance: AppearanceSettings;
  enabledPluginIds: string[];
  customPlugins: PluginDefinition[];
  addThreat: (input: AddThreatInput) => Promise<ThreatRecord>;
  updateCaseStatus: (caseId: string, status: CaseStatus, actor?: string) => Promise<void>;
  assignCase: (caseId: string, assignee: string, actor?: string) => Promise<void>;
  addCaseNote: (caseId: string, text: string, author?: string) => Promise<void>;
  deleteThreat: (caseId: string) => void;
  addEvidenceToCase: (
    caseId: string,
    artifact: Omit<EvidenceArtifact, 'id' | 'caseId' | 'capturedAt' | 'integrityStatus'>,
    actor?: string,
  ) => Promise<EvidenceArtifact | null>;
  appendCustodyLog: (
    caseId: string,
    action: CustodyAction,
    note: string,
    actor?: string,
  ) => Promise<void>;
  importThreats: (records: ThreatRecord[], mode: 'merge' | 'replace') => number;
  updatePreferences: (patch: Partial<AppPreferences>) => void;
  setClockSettings: (patch: Partial<ClockSettings>) => void;
  resetClockSettings: () => void;
  setAppearance: (patch: Partial<AppearanceSettings>) => void;
  resetAppearance: () => void;
  togglePlugin: (pluginId: string) => void;
  addCustomPlugin: (plugin: PluginDefinition) => void;
  removeCustomPlugin: (pluginId: string) => void;
  importCustomPlugins: (plugins: PluginDefinition[]) => number;
  clearThreats: () => void;
  simulateAttack: () => Promise<void>;
}

const DEFAULT_PREFERENCES: AppPreferences = {
  autoLocalFallback: true,
  hideSimulated: false,
  defaultAssignee: 'Unassigned',
  sla: DEFAULT_SLA_CONFIG,
};

function defaultStatusForClassification(c: ThreatClassification): CaseStatus {
  if (c === 'Malicious') return 'Investigating';
  if (c === 'Suspicious') return 'Open';
  return 'Closed';
}

function normalizeLegacyRecord(raw: Partial<ThreatRecord>): ThreatRecord {
  const id = raw.id && raw.id.length > 0 ? raw.id : createCaseId();
  const classification: ThreatClassification =
    raw.classification === 'Malicious' || raw.classification === 'Suspicious'
      ? raw.classification
      : 'Benign';
  const timestamp = raw.timestamp ?? new Date().toISOString();
  return {
    id,
    type: raw.type ?? 'Other / Raw Text',
    classification,
    confidenceScore: typeof raw.confidenceScore === 'number' ? raw.confidenceScore : 0,
    threatType: raw.threatType ?? 'Unclassified',
    analysis: raw.analysis ?? '',
    indicators: Array.isArray(raw.indicators) ? raw.indicators : [],
    mitreTechniques: Array.isArray(raw.mitreTechniques) ? raw.mitreTechniques : [],
    recommendation: raw.recommendation ?? '',
    timestamp,
    updatedAt: raw.updatedAt ?? timestamp,
    status: raw.status ?? defaultStatusForClassification(classification),
    assignee: raw.assignee ?? 'Unassigned',
    analysisSource: raw.analysisSource ?? 'deterministic-local',
    rawArtifact: raw.rawArtifact,
    sha256: raw.sha256,
    notes: Array.isArray(raw.notes) ? raw.notes : [],
    evidence: Array.isArray(raw.evidence) ? raw.evidence : [],
    custodyChain: Array.isArray(raw.custodyChain) ? raw.custodyChain : [],
  };
}

function makeEvidenceId(): string {
  const suffix =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().slice(0, 8).toUpperCase()
      : Math.random().toString(16).slice(2, 10).toUpperCase();
  return `EV-${new Date().getFullYear()}-${suffix}`;
}

async function buildInitialRecord(input: AddThreatInput): Promise<ThreatRecord> {
  const parsedCustom = input.timestamp ? new Date(input.timestamp) : null;
  const timestamp =
    parsedCustom && !Number.isNaN(parsedCustom.getTime())
      ? parsedCustom.toISOString()
      : new Date().toISOString();
  const id = createCaseId(new Date(timestamp));
  const actor = input.actor ?? 'SOC Analyst';
  const artifactBody = input.rawArtifact ?? input.analysis;
  const sha256 =
    input.sha256 && /^[a-f0-9]{64}$/i.test(input.sha256)
      ? input.sha256.toLowerCase()
      : await computeSha256Hex(artifactBody);

  const capturedEvent = await createCustodyEvent({
    actor,
    action: 'Captured',
    note: `Artifact ingested (${input.type}, SHA-256 ${sha256.slice(0, 12)}…)`,
    previousHash: GENESIS_HASH,
    timestamp,
  });
  const analyzedEvent = await createCustodyEvent({
    actor:
      input.analysisSource === 'simulation'
        ? 'Attack Simulator'
        : input.analysisSource === 'batch-triage'
        ? 'Aegis Batch Triage'
        : input.analysisSource &&
          input.analysisSource !== 'deterministic-local' &&
          input.analysisSource !== 'manual-entry'
        ? `Aegis ATI (${input.analysisSource})`
        : 'Aegis Local Engine',
    action: 'Analyzed',
    note: `Classified as ${input.classification} (${input.confidenceScore}%) — ${input.threatType}`,
    previousHash: capturedEvent.eventHash,
    timestamp,
  });

  const evidence: EvidenceArtifact[] = [
    {
      id: makeEvidenceId(),
      caseId: id,
      fileName: input.fileName ?? `${id.toLowerCase()}_artifact.txt`,
      mimeType: input.mimeType ?? 'text/plain',
      sizeBytes: input.sizeBytes ?? new TextEncoder().encode(artifactBody).byteLength,
      sha256,
      source: input.analysisSource ?? 'deterministic-local',
      capturedAt: timestamp,
      // Avoid duplicating 50 KB payloads in localStorage; primary content lives on record.rawArtifact.
      integrityStatus: 'Verified',
    },
  ];

  return {
    id,
    type: input.type,
    classification: input.classification,
    confidenceScore: input.confidenceScore,
    threatType: input.threatType,
    analysis: input.analysis,
    indicators: input.indicators,
    mitreTechniques: input.mitreTechniques ?? [],
    recommendation: input.recommendation,
    timestamp,
    updatedAt: timestamp,
    status: input.status ?? defaultStatusForClassification(input.classification),
    assignee: input.assignee ?? 'Unassigned',
    analysisSource: input.analysisSource ?? 'deterministic-local',
    rawArtifact: artifactBody.slice(0, 50000),
    sha256,
    notes: [],
    evidence,
    custodyChain: [capturedEvent, analyzedEvent],
  };
}

const safeLocalStorage: StateStorage = {
  getItem: (name) => {
    try {
      return typeof window !== 'undefined' ? window.localStorage.getItem(name) : null;
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    try {
      if (typeof window !== 'undefined') window.localStorage.setItem(name, value);
    } catch {
      toast.error('Browser storage quota exceeded — export a JSON backup and delete old cases.');
    }
  },
  removeItem: (name) => {
    try {
      if (typeof window !== 'undefined') window.localStorage.removeItem(name);
    } catch {
      // ignore
    }
  },
};

export const useThreats = create<ThreatState>()(
  persist(
    (set, get) => ({
      threats: [],
      preferences: DEFAULT_PREFERENCES,
      clockSettings: DEFAULT_CLOCK_SETTINGS,
      appearance: DEFAULT_APPEARANCE,
      enabledPluginIds: DEFAULT_ENABLED_PLUGIN_IDS,
      customPlugins: [],

      addThreat: async (input) => {
        const defaultAssignee = get().preferences.defaultAssignee;
        const record = await buildInitialRecord({
          ...input,
          assignee: input.assignee ?? defaultAssignee,
        });
        set((state) => ({ threats: [record, ...state.threats] }));
        return record;
      },

      updateCaseStatus: async (caseId, status, actor = 'SOC Analyst') => {
        const target = get().threats.find((t) => t.id === caseId);
        if (!target || target.status === status) return;
        const prevHash =
          target.custodyChain[target.custodyChain.length - 1]?.eventHash ?? GENESIS_HASH;
        const event = await createCustodyEvent({
          actor,
          action: 'Status Changed',
          note: `Case status changed from ${target.status} to ${status}.`,
          previousHash: prevHash,
        });
        const now = new Date().toISOString();
        set((state) => ({
          threats: state.threats.map((t) =>
            t.id === caseId
              ? {
                  ...t,
                  status,
                  updatedAt: now,
                  custodyChain: [...t.custodyChain, event],
                }
              : t,
          ),
        }));
      },

      assignCase: async (caseId, assignee, actor = 'SOC Analyst') => {
        const target = get().threats.find((t) => t.id === caseId);
        if (!target) return;
        const clean = assignee.trim() || 'Unassigned';
        const prevHash =
          target.custodyChain[target.custodyChain.length - 1]?.eventHash ?? GENESIS_HASH;
        const event = await createCustodyEvent({
          actor,
          action: 'Transferred',
          note: `Case assigned to ${clean}.`,
          previousHash: prevHash,
        });
        const now = new Date().toISOString();
        set((state) => ({
          threats: state.threats.map((t) =>
            t.id === caseId
              ? {
                  ...t,
                  assignee: clean,
                  updatedAt: now,
                  custodyChain: [...t.custodyChain, event],
                }
              : t,
          ),
        }));
      },

      addCaseNote: async (caseId, text, author = 'SOC Analyst') => {
        const clean = text.trim();
        if (!clean) return;
        const target = get().threats.find((t) => t.id === caseId);
        if (!target) return;
        const now = new Date().toISOString();
        const note: CaseNote = {
          id: `NOTE-${Math.random().toString(36).slice(2, 10).toUpperCase()}`,
          author,
          text: clean.slice(0, 2000),
          timestamp: now,
        };
        const prevHash =
          target.custodyChain[target.custodyChain.length - 1]?.eventHash ?? GENESIS_HASH;
        const event = await createCustodyEvent({
          actor: author,
          action: 'Note Added',
          note: clean.slice(0, 140),
          previousHash: prevHash,
          timestamp: now,
        });
        set((state) => ({
          threats: state.threats.map((t) =>
            t.id === caseId
              ? {
                  ...t,
                  notes: [...t.notes, note],
                  updatedAt: now,
                  custodyChain: [...t.custodyChain, event],
                }
              : t,
          ),
        }));
      },

      deleteThreat: (caseId) =>
        set((state) => ({
          threats: state.threats.filter((t) => t.id !== caseId),
        })),

      addEvidenceToCase: async (caseId, artifact, actor = 'SOC Analyst') => {
        const target = get().threats.find((t) => t.id === caseId);
        if (!target) return null;
        const now = new Date().toISOString();
        const newArtifact: EvidenceArtifact = {
          ...artifact,
          id: makeEvidenceId(),
          caseId,
          capturedAt: now,
          integrityStatus: 'Verified',
        };
        const prevHash =
          target.custodyChain[target.custodyChain.length - 1]?.eventHash ?? GENESIS_HASH;
        const event = await createCustodyEvent({
          actor,
          action: 'Captured',
          note: `Evidence ${newArtifact.id} (${newArtifact.fileName}, SHA-256 ${newArtifact.sha256.slice(0, 12)}…) added.`,
          previousHash: prevHash,
          timestamp: now,
        });
        set((state) => ({
          threats: state.threats.map((t) =>
            t.id === caseId
              ? {
                  ...t,
                  evidence: [newArtifact, ...t.evidence],
                  updatedAt: now,
                  custodyChain: [...t.custodyChain, event],
                }
              : t,
          ),
        }));
        return newArtifact;
      },

      appendCustodyLog: async (caseId, action, note, actor = 'SOC Analyst') => {
        const target = get().threats.find((t) => t.id === caseId);
        if (!target) return;
        const prevHash =
          target.custodyChain[target.custodyChain.length - 1]?.eventHash ?? GENESIS_HASH;
        const event = await createCustodyEvent({
          actor,
          action,
          note,
          previousHash: prevHash,
        });
        const now = new Date().toISOString();
        set((state) => ({
          threats: state.threats.map((t) =>
            t.id === caseId
              ? {
                  ...t,
                  updatedAt: now,
                  custodyChain: [...t.custodyChain, event],
                }
              : t,
          ),
        }));
      },

      importThreats: (records, mode) => {
        const normalized = records.map(normalizeLegacyRecord);
        if (mode === 'replace') {
          set({ threats: normalized });
          return normalized.length;
        }
        const existingIds = new Set(get().threats.map((t) => t.id));
        const fresh = normalized.filter((r) => !existingIds.has(r.id));
        set((state) => ({ threats: [...fresh, ...state.threats] }));
        return fresh.length;
      },

      updatePreferences: (patch) =>
        set((state) => ({
          preferences: { ...state.preferences, ...patch },
        })),

      setClockSettings: (patch) =>
        set((state) => ({
          clockSettings: { ...state.clockSettings, ...patch },
        })),

      resetClockSettings: () =>
        set({ clockSettings: DEFAULT_CLOCK_SETTINGS }),

      setAppearance: (patch) =>
        set((state) => {
          const nextZoom =
            patch.zoom !== undefined ? clampZoom(patch.zoom) : state.appearance.zoom;
          return {
            appearance: { ...state.appearance, ...patch, zoom: nextZoom },
          };
        }),

      resetAppearance: () => set({ appearance: DEFAULT_APPEARANCE }),

      togglePlugin: (pluginId) =>
        set((state) => {
          const exists = state.enabledPluginIds.includes(pluginId);
          return {
            enabledPluginIds: exists
              ? state.enabledPluginIds.filter((id) => id !== pluginId)
              : [...state.enabledPluginIds, pluginId],
          };
        }),

      addCustomPlugin: (plugin) =>
        set((state) => ({
          customPlugins: [
            plugin,
            ...state.customPlugins.filter((p) => p.id !== plugin.id),
          ],
          enabledPluginIds: state.enabledPluginIds.includes(plugin.id)
            ? state.enabledPluginIds
            : [...state.enabledPluginIds, plugin.id],
        })),

      removeCustomPlugin: (pluginId) =>
        set((state) => ({
          customPlugins: state.customPlugins.filter((p) => p.id !== pluginId),
          enabledPluginIds: state.enabledPluginIds.filter((id) => id !== pluginId),
        })),

      importCustomPlugins: (plugins) => {
        const existingIds = new Set(get().customPlugins.map((p) => p.id));
        const fresh = plugins.filter((p) => !existingIds.has(p.id));
        set((state) => ({
          customPlugins: [...fresh, ...state.customPlugins],
          enabledPluginIds: Array.from(
            new Set([...state.enabledPluginIds, ...fresh.map((p) => p.id)]),
          ),
        }));
        return fresh.length;
      },

      clearThreats: () => set({ threats: [] }),

      simulateAttack: async () => {
        const samples: AddThreatInput[] = [
          {
            type: 'Network Traffic',
            classification: 'Malicious',
            confidenceScore: 98,
            threatType: 'Ransomware Lateral Movement',
            analysis:
              '[SIMULATION] Detected anomalous SMB traffic patterns consistent with ransomware lateral movement attempting to spread across adjacent subnets via port 445/tcp.',
            indicators: ['445/tcp', '192.168.1.55', '192.168.1.0/24'],
            mitreTechniques: [
              { tactic: 'Lateral Movement', techniqueId: 'T1021.002', techniqueName: 'SMB/Windows Admin Shares' },
              { tactic: 'Impact', techniqueId: 'T1486', techniqueName: 'Data Encrypted for Impact' },
            ],
            recommendation:
              'Isolate host 192.168.1.55 from the network and restrict east-west TCP/445 traffic on internal firewalls.',
            rawArtifact:
              'SIM_LOG SRC=192.168.1.55 DST=192.168.1.0/24 PROTO=TCP DPORT=445 ACTION=SCAN COUNT=412 NOTES=wannacry-smb-pattern',
            analysisSource: 'simulation',
          },
          {
            type: 'System Logs',
            classification: 'Suspicious',
            confidenceScore: 88,
            threatType: 'Privilege Escalation',
            analysis:
              '[SIMULATION] Process injection indicator targeting lsass.exe from an unrecognized executable (svchost_update.exe), Sysmon EventID: 10.',
            indicators: ['lsass.exe', 'svchost_update.exe', 'EventID: 10'],
            mitreTechniques: [
              { tactic: 'Credential Access', techniqueId: 'T1003.001', techniqueName: 'LSASS Memory' },
            ],
            recommendation:
              'Run a full EDR memory scan on the affected endpoint and rotate credentials for the compromised session.',
            rawArtifact:
              'SIM_SYSMON EventID: 10 SourceImage=C:\\Temp\\svchost_update.exe TargetImage=C:\\Windows\\System32\\lsass.exe GrantedAccess=0x1010',
            analysisSource: 'simulation',
          },
          {
            type: 'Web Link / Email',
            classification: 'Malicious',
            confidenceScore: 96,
            threatType: 'Spear Phishing',
            analysis:
              '[SIMULATION] Credential-harvesting lure originating from a lookalike domain (microsoft-secure-login.net) with a suspicious invoice attachment.',
            indicators: ['microsoft-secure-login.net', 'https://microsoft-secure-login.net/verify'],
            mitreTechniques: [
              { tactic: 'Initial Access', techniqueId: 'T1566', techniqueName: 'Phishing' },
            ],
            recommendation:
              'Purge matching emails from inboxes, block the sender domain, and enforce MFA reset for affected recipients.',
            rawArtifact:
              'SIM_EMAIL FROM=security@microsoft-secure-login.net SUBJECT="Urgent password verify" URL=https://microsoft-secure-login.net/verify',
            analysisSource: 'simulation',
          },
        ];

        const created = await Promise.all(samples.map((s) => buildInitialRecord(s)));
        set((state) => ({ threats: [...created, ...state.threats] }));
      },
    }),
    {
      name: 'aegis_threats',
      version: 7,
      storage: createJSONStorage(() => safeLocalStorage),
      migrate: (persisted: unknown, version: number) => {
        if (!persisted || typeof persisted !== 'object') {
          return {
            threats: [],
            preferences: DEFAULT_PREFERENCES,
            clockSettings: DEFAULT_CLOCK_SETTINGS,
            appearance: DEFAULT_APPEARANCE,
            enabledPluginIds: DEFAULT_ENABLED_PLUGIN_IDS,
            customPlugins: [],
          };
        }
        const state = persisted as Partial<ThreatState>;
        const threats = Array.isArray(state.threats)
          ? state.threats.map((item) => normalizeLegacyRecord(item))
          : [];
        const rawAp = state.appearance;
        const mappedTheme =
          rawAp?.theme && LEGACY_THEME_MAP[rawAp.theme]
            ? LEGACY_THEME_MAP[rawAp.theme]!
            : rawAp?.theme ?? DEFAULT_APPEARANCE.theme;
        const mappedFont =
          rawAp?.font && LEGACY_FONT_MAP[rawAp.font]
            ? LEGACY_FONT_MAP[rawAp.font]!
            : rawAp?.font ?? DEFAULT_APPEARANCE.font;
        const upgradedRadius =
          version < 7 && (!rawAp?.radius || rawAp.radius === 'tactical')
            ? 'balanced'
            : rawAp?.radius ?? DEFAULT_APPEARANCE.radius;
        return {
          threats,
          preferences: {
            ...DEFAULT_PREFERENCES,
            ...(state.preferences ?? {}),
            sla: { ...DEFAULT_SLA_CONFIG, ...(state.preferences?.sla ?? {}) },
          },
          clockSettings: { ...DEFAULT_CLOCK_SETTINGS, ...(state.clockSettings ?? {}) },
          appearance: {
            ...DEFAULT_APPEARANCE,
            ...(rawAp ?? {}),
            theme: mappedTheme,
            font: mappedFont,
            radius: upgradedRadius,
          },
          enabledPluginIds: Array.isArray(state.enabledPluginIds)
            ? state.enabledPluginIds
            : DEFAULT_ENABLED_PLUGIN_IDS,
          customPlugins: Array.isArray(state.customPlugins)
            ? state.customPlugins
            : [],
        };
      },
    },
  ),
);
