import { z } from 'zod';

export type PluginCategory =
  | 'Enrichment'
  | 'Detection'
  | 'Forensics'
  | 'Workspace'
  | 'Custom';

export type PluginPermission =
  | 'LOCAL_ONLY'
  | 'NETWORK_READ'
  | 'PROMPT_EXTENSION';

export type PluginKind = 'builtin' | 'webhook' | 'prompt';

export type PluginDefinition = {
  id: string;
  name: string;
  slashCommand: string; // e.g. '/cve'
  version: string;
  author: string;
  category: PluginCategory;
  kind: PluginKind;
  permission: PluginPermission;
  description: string;
  exampleInput: string;
  /** Only for custom webhook plugins */
  endpointUrl?: string;
  httpMethod?: 'GET' | 'POST';
  /** Only for custom prompt plugins */
  systemInstruction?: string;
};

export const CustomPluginSchema = z.object({
  id: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[a-z0-9-]+$/, 'Use lowercase letters, numbers, and hyphens only.'),
  name: z.string().trim().min(2).max(60),
  slashCommand: z
    .string()
    .trim()
    .regex(/^\/[a-z0-9-]+$/, 'Command must start with "/" (lowercase letters/numbers).')
    .max(24),
  version: z.string().trim().default('1.0.0'),
  author: z.string().trim().max(60).default('Analyst'),
  category: z.enum(['Enrichment', 'Detection', 'Forensics', 'Workspace', 'Custom']).default('Custom'),
  kind: z.enum(['webhook', 'prompt']),
  description: z.string().trim().min(4).max(240),
  exampleInput: z.string().trim().max(240).default('sample input'),
  endpointUrl: z
    .string()
    .trim()
    .url()
    .refine((u) => u.startsWith('https://'), 'Webhook plugins must use HTTPS.')
    .optional(),
  httpMethod: z.enum(['GET', 'POST']).optional(),
  systemInstruction: z.string().trim().max(1200).optional(),
});

export type CustomPluginInput = z.infer<typeof CustomPluginSchema>;

export const BUILTIN_PLUGINS: PluginDefinition[] = [
  {
    id: 'ioc-extractor',
    name: 'IOC Extractor & Defanger',
    slashCommand: '/ioc',
    version: '1.0.0',
    author: 'Aegis Core',
    category: 'Detection',
    kind: 'builtin',
    permission: 'LOCAL_ONLY',
    description:
      'Extracts IPv4, URLs, domains, emails, MD5/SHA-1/SHA-256 hashes, CVEs, Event IDs, ports, and LOLBins with safe defanged copies.',
    exampleInput: 'Blocked https://evil-login.zip from 192.168.1.55 (CVE-2024-3094)',
  },
  {
    id: 'url-inspector',
    name: 'Static URL & Phishing Inspector',
    slashCommand: '/url',
    version: '1.0.0',
    author: 'Aegis Core',
    category: 'Detection',
    kind: 'builtin',
    permission: 'LOCAL_ONLY',
    description:
      'Inspects URLs safely without visiting them — flags punycode homoglyphs, "@" tricks, IP-literal hosts, risky TLDs, shorteners, and lure terms.',
    exampleInput: 'http://secure-login-verify.zip/account/password.exe',
  },
  {
    id: 'mitre-mapper',
    name: 'ATT&CK Technique Mapper',
    slashCommand: '/mitre',
    version: '1.0.0',
    author: 'Aegis Core',
    category: 'Detection',
    kind: 'builtin',
    permission: 'LOCAL_ONLY',
    description:
      'Runs deterministic heuristic detection on logs, SQL queries, or commands and maps hits to tactic & technique IDs with remediation steps.',
    exampleInput: 'powershell.exe -EncodedCommand SQBFAFgA ... lsass.exe',
  },
  {
    id: 'hash-verifier',
    name: 'Evidence Hash & Custody Verifier',
    slashCommand: '/hash',
    version: '1.0.0',
    author: 'Aegis Core',
    category: 'Forensics',
    kind: 'builtin',
    permission: 'LOCAL_ONLY',
    description:
      'Computes real SHA-256 digests for text inputs or verifies the intactness of any Case ID custody hash chain.',
    exampleInput: 'verify AEG-2026-XXXXXXXX (or paste any text to hash)',
  },
  {
    id: 'case-query',
    name: 'Case Queue Query Tool',
    slashCommand: '/cases',
    version: '1.0.0',
    author: 'Aegis Core',
    category: 'Workspace',
    kind: 'builtin',
    permission: 'LOCAL_ONLY',
    description:
      'Queries your local Case Queue for stats, critical/open cases, or keyword/IOC matches directly from Copilot.',
    exampleInput: 'critical',
  },
  {
    id: 'cve-lookup',
    name: 'Live CVE Vulnerability Lookup',
    slashCommand: '/cve',
    version: '1.0.0',
    author: 'Aegis Core',
    category: 'Enrichment',
    kind: 'builtin',
    permission: 'NETWORK_READ',
    description:
      'Fetches live public CVE details (CVSS score, summary, affected products) from the CIRCL CVE database with zero API key required.',
    exampleInput: 'CVE-2024-3094',
  },
  {
    id: 'rdap-lookup',
    name: 'Live Domain / IP RDAP Lookup',
    slashCommand: '/rdap',
    version: '1.0.0',
    author: 'Aegis Core',
    category: 'Enrichment',
    kind: 'builtin',
    permission: 'NETWORK_READ',
    description:
      'Queries public RDAP registration records (registrar, creation date, network owner, status) for any domain or public IPv4 address.',
    exampleInput: 'example.com',
  },
  {
    id: 'eml-analyzer',
    name: 'Email Header (.eml) Forensics',
    slashCommand: '/eml',
    version: '1.0.0',
    author: 'Aegis Core',
    category: 'Forensics',
    kind: 'builtin',
    permission: 'LOCAL_ONLY',
    description:
      'Parses raw RFC 5322 email headers offline — checks From/Reply-To/Return-Path mismatches, SPF/DKIM/DMARC results, relay IPs, and defanged URLs.',
    exampleInput:
      'From: billing@example-secure.com\nReply-To: claim@other-domain.xyz\nSubject: Urgent Invoice Overdue\nAuthentication-Results: spf=fail dkim=fail dmarc=fail',
  },
  {
    id: 'advisory-correlator',
    name: 'Live Security Advisory Search',
    slashCommand: '/advisories',
    version: '1.0.0',
    author: 'Aegis Core',
    category: 'Enrichment',
    kind: 'builtin',
    permission: 'NETWORK_READ',
    description:
      'Searches live CISA & BleepingComputer feeds for vulnerabilities, malware campaigns, or matching case indicators.',
    exampleInput: 'ransomware',
  },
];

export const DEFAULT_ENABLED_PLUGIN_IDS: string[] = BUILTIN_PLUGINS.map((p) => p.id);

export const PLUGIN_MANIFEST_SCHEMA = z.object({
  version: z.number().int().min(1),
  plugins: z.array(CustomPluginSchema).max(50),
});
