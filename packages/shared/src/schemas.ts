import { z } from 'zod';

export const UserSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  full_name: z.string(),
  badge_number: z.string().optional(),
  department: z.string().optional(),
  role: z.enum(['admin', 'investigator', 'analyst']),
  is_active: z.boolean(),
  created_at: z.string().datetime(),
});

export type User = z.infer<typeof UserSchema>;

export const ThreatClassificationSchema = z.enum([
  'Benign',
  'Suspicious',
  'Malicious',
]);
export type ThreatClassification = z.infer<typeof ThreatClassificationSchema>;

export const CaseStatusSchema = z.enum([
  'Open',
  'Investigating',
  'Contained',
  'Closed',
]);
export type CaseStatus = z.infer<typeof CaseStatusSchema>;

export const ArtifactTypeSchema = z.enum([
  'Web Link / Email',
  'Network Traffic',
  'System Logs',
  'Suspicious File',
  'Database Query',
  'Other / Raw Text',
]);
export type ArtifactType = z.infer<typeof ArtifactTypeSchema>;

export const AnalysisSourceSchema = z.enum([
  'nvidia-nim',
  'groq',
  'openrouter',
  'gemini',
  'custom-openai',
  'deterministic-local',
  'manual-entry',
  'simulation',
  'batch-triage',
]);
export type AnalysisSource = z.infer<typeof AnalysisSourceSchema>;

export const MitreTechniqueSchema = z.object({
  tactic: z.string().min(1).max(80),
  techniqueId: z.string().min(2).max(20),
  techniqueName: z.string().min(1).max(120),
});
export type MitreTechnique = z.infer<typeof MitreTechniqueSchema>;

export const CustodyActionSchema = z.enum([
  'Captured',
  'Analyzed',
  'Verified',
  'Transferred',
  'Exported',
  'Note Added',
  'Status Changed',
  'Archived',
]);
export type CustodyAction = z.infer<typeof CustodyActionSchema>;

export const CustodyEventSchema = z.object({
  id: z.string().min(1),
  timestamp: z.string(),
  actor: z.string().min(1).max(120),
  action: CustodyActionSchema,
  note: z.string().max(1000).default(''),
  previousHash: z.string().min(1),
  eventHash: z.string().min(1),
});
export type CustodyEvent = z.infer<typeof CustodyEventSchema>;

export const CaseNoteSchema = z.object({
  id: z.string().min(1),
  author: z.string().min(1).max(120),
  text: z.string().min(1).max(2000),
  timestamp: z.string(),
});
export type CaseNote = z.infer<typeof CaseNoteSchema>;

export const EvidenceArtifactSchema = z.object({
  id: z.string().min(1),
  caseId: z.string().min(1),
  fileName: z.string().min(1).max(255),
  mimeType: z.string().min(1).max(120),
  sizeBytes: z.number().int().nonnegative(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/i, 'Invalid SHA-256 digest'),
  source: z.string().min(1).max(120),
  capturedAt: z.string(),
  contentPreview: z.string().max(50000).optional(),
  integrityStatus: z.enum(['Verified', 'Unverified', 'Tampered']).default('Verified'),
});
export type EvidenceArtifact = z.infer<typeof EvidenceArtifactSchema>;

export const AnalyzeRequestSchema = z.object({
  artifactType: ArtifactTypeSchema.default('Other / Raw Text'),
  content: z
    .string()
    .trim()
    .min(1, 'Artifact content is required.')
    .max(50000, 'Artifact content exceeds the 50,000 character limit.'),
  fileName: z.string().max(255).optional(),
  clientSha256: z
    .string()
    .regex(/^[a-f0-9]{64}$/i)
    .optional(),
});
export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;

export const LlmAnalysisPayloadSchema = z.object({
  classification: ThreatClassificationSchema,
  confidenceScore: z.coerce.number().min(0).max(100).transform((v) => Math.round(v)),
  threatType: z.string().trim().min(1).max(120),
  analysis: z.string().trim().min(1).max(4000),
  indicators: z
    .array(z.string().trim().min(1).max(255))
    .max(40)
    .default([]),
  mitreTechniques: z.array(MitreTechniqueSchema).max(12).default([]),
  recommendation: z.string().trim().min(1).max(2000),
});

export const AnalyzeResponseSchema = LlmAnalysisPayloadSchema.extend({
  analysisSource: z.enum([
    'nvidia-nim',
    'groq',
    'openrouter',
    'gemini',
    'custom-openai',
    'deterministic-local',
  ]),
  model: z.string().optional(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/i),
});
export type AnalyzeResponse = z.infer<typeof AnalyzeResponseSchema>;

export const ThreatRecordSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  classification: ThreatClassificationSchema,
  confidenceScore: z.number().min(0).max(100),
  threatType: z.string().min(1),
  analysis: z.string(),
  indicators: z.array(z.string()),
  mitreTechniques: z.array(MitreTechniqueSchema).default([]),
  recommendation: z.string(),
  timestamp: z.string(),
  updatedAt: z.string().optional(),
  status: CaseStatusSchema.default('Open'),
  assignee: z.string().default('Unassigned'),
  analysisSource: AnalysisSourceSchema.default('deterministic-local'),
  rawArtifact: z.string().max(50000).optional(),
  sha256: z.string().optional(),
  notes: z.array(CaseNoteSchema).default([]),
  evidence: z.array(EvidenceArtifactSchema).default([]),
  custodyChain: z.array(CustodyEventSchema).default([]),
});
export type ThreatRecord = z.infer<typeof ThreatRecordSchema>;

export const ThreatBackupSchema = z.object({
  version: z.number().int().min(1),
  exportedAt: z.string(),
  app: z.string(),
  threats: z.array(ThreatRecordSchema).max(1000, 'Backup exceeds 1,000 record limit.'),
});
export type ThreatBackup = z.infer<typeof ThreatBackupSchema>;

export const ChatMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1).max(4000),
});

export const ChatCaseSummarySchema = z.object({
  id: z.string().max(64),
  threatType: z.string().max(120),
  classification: ThreatClassificationSchema,
  status: CaseStatusSchema,
  confidenceScore: z.number().min(0).max(100),
  indicators: z.array(z.string().max(160)).max(10),
  timestamp: z.string().max(64),
});

export const ChatRequestSchema = z.object({
  messages: z.array(ChatMessageSchema).min(1).max(20),
  caseContext: z.array(ChatCaseSummarySchema).max(25).default([]),
  pluginInstructions: z.array(z.string().trim().min(1).max(800)).max(5).default([]),
});
export type ChatRequest = z.infer<typeof ChatRequestSchema>;
