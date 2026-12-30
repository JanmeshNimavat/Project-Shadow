import {
  ArtifactType,
  AnalyzeResponse,
  CustodyAction,
  CustodyEvent,
  LlmAnalysisPayloadSchema,
  MitreTechnique,
  ThreatClassification,
  ThreatRecord,
} from './schemas';

export const GENESIS_HASH = '0'.repeat(64);

function isValidIpv4(candidate: string): boolean {
  const parts = candidate.split('.');
  if (parts.length !== 4) return false;
  return parts.every((part) => {
    if (!/^\d{1,3}$/.test(part)) return false;
    const n = Number(part);
    return n >= 0 && n <= 255;
  });
}

function uniqueCapped(items: string[], max = 30): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of items) {
    const cleaned = raw.trim().replace(/[),.;:'"]+$/, '');
    if (!cleaned || cleaned.toLowerCase() === 'none') continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(cleaned);
      if (result.length >= max) break;
    }
  }
  return result;
}

/**
 * Deterministic IOC extractor covering IPs, URLs, domains, emails,
 * hashes (MD5/SHA-1/SHA-256), CVEs, Event IDs, and suspicious ports.
 */
export function extractIOCs(text: string): string[] {
  if (!text) return [];
  const found: string[] = [];

  // SHA-256, SHA-1, MD5 (longest first to prevent substring noise)
  const sha256 = text.match(/\b[a-fA-F0-9]{64}\b/g) ?? [];
  const sha1 = text.match(/\b[a-fA-F0-9]{40}\b/g) ?? [];
  const md5 = text.match(/\b[a-fA-F0-9]{32}\b/g) ?? [];
  found.push(...sha256.map((h) => `sha256:${h.toLowerCase()}`));
  found.push(...sha1.map((h) => `sha1:${h.toLowerCase()}`));
  found.push(...md5.map((h) => `md5:${h.toLowerCase()}`));

  // CVEs
  const cves = text.match(/\bCVE-\d{4}-\d{4,7}\b/gi) ?? [];
  found.push(...cves.map((c) => c.toUpperCase()));

  // URLs
  const urls = text.match(/\bhttps?:\/\/[^\s"'<>]+/gi) ?? [];
  found.push(...urls);

  // Emails
  const emails = text.match(/\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g) ?? [];
  found.push(...emails);

  // IPv4 addresses (excluding simple version numbers like 1.2.3.4? Keep valid IPv4)
  const ipv4s = text.match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g) ?? [];
  found.push(...ipv4s.filter(isValidIpv4));

  // Domains (avoid matching filenames like lsass.exe or invoice.pdf)
  const domainTlds =
    /\b(?:[a-zA-Z0-9-]+\.)+(?:com|net|org|io|gov|edu|ru|cn|xyz|top|tk|info|biz|onion|zip|cc|me|co|uk|de|fr|in)\b/gi;
  const domains = text.match(domainTlds) ?? [];
  found.push(...domains);

  // Windows Event IDs
  const eventIds = text.match(/\bEventID[:=\s]+\d{1,5}\b/gi) ?? [];
  found.push(...eventIds.map((e) => e.replace(/\s+/g, ' ')));

  // Suspicious port references
  const ports = text.match(/\b(?:445|3389|4444|5555|6667|1337|22|23|1433|3306|5432)\/(?:tcp|udp)\b/gi) ?? [];
  found.push(...ports.map((p) => p.toLowerCase()));

  // Notable executables / LOLBins
  const binaries =
    text.match(/\b(?:lsass\.exe|cmd\.exe|powershell\.exe|mimikatz\.exe|psexec\.exe|rundll32\.exe|regsvr32\.exe|certutil\.exe|wscript\.exe|cscript\.exe|mshta\.exe|svchost_update\.exe|nmap|sqlmap|cobaltstrike)\b/gi) ?? [];
  found.push(...binaries.map((b) => b.toLowerCase()));

  return uniqueCapped(found, 25);
}

interface HeuristicRule {
  id: string;
  threatType: string;
  classification: ThreatClassification;
  score: number;
  pattern: RegExp;
  mitre: MitreTechnique;
  summary: string;
  recommendation: string;
}

const HEURISTIC_RULES: HeuristicRule[] = [
  {
    id: 'credential-dumping',
    threatType: 'Credential Dumping',
    classification: 'Malicious',
    score: 94,
    pattern: /(mimikatz|sekurlsa|lsass\.exe|procdump.*lsass|comsvcs\.dll.*minidump|ntds\.dit|eventid[:=\s]+10\b.*lsass)/i,
    mitre: { tactic: 'Credential Access', techniqueId: 'T1003.001', techniqueName: 'LSASS Memory' },
    summary: 'Detected indicators consistent with OS credential dumping targeting LSASS or NTDS secrets.',
    recommendation: 'Isolate the endpoint immediately, revoke/rotate privileged credentials and Kerberos TGTs, and capture volatile memory for forensic preservation.',
  },
  {
    id: 'ransomware-smb',
    threatType: 'Ransomware / Lateral Movement',
    classification: 'Malicious',
    score: 92,
    pattern: /(wannacry|lockbit|ryuk|vssadmin\s+delete\s+shadows|wbadmin\s+delete|bcdedit.*recoveryenabled\s+no|\.encrypted\b|smb.*445|445\/tcp.*spread|ransomware)/i,
    mitre: { tactic: 'Impact', techniqueId: 'T1486', techniqueName: 'Data Encrypted for Impact' },
    summary: 'Detected ransomware activity or SMB lateral-movement signatures (shadow-copy deletion or mass SMB propagation).',
    recommendation: 'Quarantine affected hosts, block TCP/445 east-west traffic between subnets, verify offline backups, and engage incident response leadership.',
  },
  {
    id: 'sql-injection',
    threatType: 'SQL Injection',
    classification: 'Malicious',
    score: 89,
    pattern: /(\bunion\s+all?\s+select\b|\bor\s+1\s*=\s*1\b|'\s*or\s*'1'\s*=\s*'1|\bwaitfor\s+delay\b|\bsleep\(\d+\)|\bdrop\s+table\b|\binformation_schema\b|xp_cmdshell|sqlmap)/i,
    mitre: { tactic: 'Initial Access', techniqueId: 'T1190', techniqueName: 'Exploit Public-Facing Application' },
    summary: 'Input contains classic SQL injection payloads attempting authentication bypass, schema enumeration, or time-based extraction.',
    recommendation: 'Block the offending source IP at the WAF/edge, audit database logs for unauthorized reads, and replace dynamic SQL with parameterized queries.',
  },
  {
    id: 'encoded-powershell',
    threatType: 'Suspicious Script Execution',
    classification: 'Malicious',
    score: 87,
    pattern: /(powershell.*(?:-enc|-encodedcommand|-e\s+[a-z0-9+/=]{20,})|invoke-expression|\biex\s*\(|frombase64string|downloadstring|certutil.*-urlcache|mshta\s+http)/i,
    mitre: { tactic: 'Execution', techniqueId: 'T1059.001', techniqueName: 'PowerShell' },
    summary: 'Observed obfuscated or living-off-the-land script execution commonly used to fetch and execute remote payloads.',
    recommendation: 'Decode the command in an isolated sandbox, collect PowerShell Script Block logs (Event ID 4104), and block any contacted C2 domains.',
  },
  {
    id: 'command-injection',
    threatType: 'Command Injection / Reverse Shell',
    classification: 'Malicious',
    score: 91,
    pattern: /(\/bin\/(?:ba)?sh\s+-i|nc\s+-e\s+\/bin|python.*pty\.spawn|\bcurl\s+[^|]+\|\s*(?:ba)?sh|\bwget\s+[^|]+\|\s*(?:ba)?sh|;\s*(?:cat\s+\/etc\/passwd|whoami|id\b))/i,
    mitre: { tactic: 'Execution', techniqueId: 'T1059', techniqueName: 'Command and Scripting Interpreter' },
    summary: 'Detected shell command injection or reverse-shell invocation patterns.',
    recommendation: 'Terminate suspicious processes, inspect web/app server child processes, rotate exposed secrets, and sanitize shell invocations.',
  },
  {
    id: 'xss',
    threatType: 'Cross-Site Scripting (XSS)',
    classification: 'Suspicious',
    score: 76,
    pattern: /(<script\b|javascript:|onerror\s*=|onload\s*=|document\.cookie)/i,
    mitre: { tactic: 'Initial Access', techniqueId: 'T1059.007', techniqueName: 'JavaScript' },
    summary: 'Detected injected client-side script patterns capable of session theft or DOM manipulation.',
    recommendation: 'Apply context-aware output encoding, enforce a strict Content-Security-Policy (CSP), and review affected endpoints for stored payloads.',
  },
  {
    id: 'phishing',
    threatType: 'Phishing / Social Engineering',
    classification: 'Suspicious',
    score: 78,
    pattern: /(verify\s+your\s+account|urgent.*password|suspended.*account|wire\s+transfer|invoice.*\.pdf\.exe|secure-login|login-verify|bit\.ly|tinyurl\.com|credential\s+harvest|spf=fail|dmarc=fail)/i,
    mitre: { tactic: 'Initial Access', techniqueId: 'T1566', techniqueName: 'Phishing' },
    summary: 'Artifact displays phishing cues (urgency lures, lookalike login links, email authentication failures, or double-extension attachments).',
    recommendation: 'Purge matching messages from mailboxes, block sender domains/URLs, enforce MFA resets for any user who clicked, and check sign-in logs.',
  },
  {
    id: 'path-traversal',
    threatType: 'Path Traversal / File Disclosure',
    classification: 'Suspicious',
    score: 79,
    pattern: /(\.\.\/\.\.\/|\.\.\\\.\.\\|%2e%2e%2f|\/etc\/shadow|\/windows\/system32\/config\/sam)/i,
    mitre: { tactic: 'Discovery', techniqueId: 'T1083', techniqueName: 'File and Directory Discovery' },
    summary: 'Detected directory traversal sequences attempting to read sensitive local system files.',
    recommendation: 'Canonicalize and restrict file paths to an allowlisted root directory, and audit web logs for HTTP 200 responses on sensitive paths.',
  },
  {
    id: 'brute-force',
    threatType: 'Brute Force / Failed Logins',
    classification: 'Suspicious',
    score: 72,
    pattern: /(failed\s+password|failed\s+login|invalid\s+user|eventid[:=\s]+4625|authentication\s+failure|multiple\s+failed\s+attempts)/i,
    mitre: { tactic: 'Credential Access', techniqueId: 'T1110', techniqueName: 'Brute Force' },
    summary: 'Detected repeated authentication failure patterns suggestive of password spraying or brute-force attempts.',
    recommendation: 'Rate-limit authentication endpoints, temporarily block offending IPs, enable account lockout/MFA, and check for subsequent successful logins.',
  },
  {
    id: 'c2-onion-exfil',
    threatType: 'Suspicious C2 / Exfiltration',
    classification: 'Suspicious',
    score: 80,
    pattern: /(\.onion\b|beacon|exfiltrat|4444\/tcp|data\s+dump|pastie|pastebin\.com|ngrok\.io|telegram\.org\/bot)/i,
    mitre: { tactic: 'Exfiltration', techniqueId: 'T1041', techniqueName: 'Exfiltration Over C2 Channel' },
    summary: 'Found references to anonymous relay infrastructure, staging services, or potential command-and-control beaconing.',
    recommendation: 'Monitor outbound DNS/TLS volume from the host, block unauthorized tunneling services, and preserve PCAP/firewall logs.',
  },
];

export function mergeIndicators(primary: string[], extracted: string[]): string[] {
  return uniqueCapped([...primary, ...extracted], 30);
}

/**
 * Deterministic, offline-safe heuristic analyzer used when cloud LLM analysis
 * is unavailable (guest mode, missing API key, or upstream outage).
 */
export function analyzeArtifactLocally(
  artifactType: ArtifactType,
  content: string,
  sha256: string,
): AnalyzeResponse {
  const iocs = extractIOCs(content);
  const matched = HEURISTIC_RULES.filter((rule) => rule.pattern.test(content));

  if (matched.length === 0) {
    const hasNetworkIocs = iocs.length >= 2;
    return {
      classification: hasNetworkIocs ? 'Suspicious' : 'Benign',
      confidenceScore: hasNetworkIocs ? 55 : 42,
      threatType: hasNetworkIocs ? 'Unclassified Indicators Present' : 'No Known Pattern Matched',
      analysis: hasNetworkIocs
        ? `Local heuristic scan of this ${artifactType} found no high-confidence exploit signatures, but extracted ${iocs.length} indicator(s) worth manual verification. Sign in with NVIDIA AI enabled for deeper contextual reasoning.`
        : `Local heuristic scan of this ${artifactType} matched no known attack signatures. This does not guarantee safety for novel or obfuscated threats — sign in to run full LLM analysis.`,
      indicators: iocs,
      mitreTechniques: [],
      recommendation: hasNetworkIocs
        ? 'Verify extracted IPs, domains, and hashes against threat intelligence feeds (e.g., VirusTotal, AbuseIPDB, URLhaus) and review host telemetry.'
        : 'No immediate containment needed from heuristic rules alone. Escalate for LLM or manual Tier-2 review if this artifact came from an untrusted source.',
      analysisSource: 'deterministic-local',
      model: 'aegis-heuristic-v1',
      sha256,
    };
  }

  matched.sort((a, b) => b.score - a.score);
  const top = matched[0]!;
  const hasMalicious = matched.some((m) => m.classification === 'Malicious');
  const bonus = Math.min((matched.length - 1) * 3, 6);
  const confidenceScore = Math.min(top.score + bonus, 99);

  const uniqueMitre = Array.from(
    new Map(matched.map((m) => [m.mitre.techniqueId, m.mitre])).values(),
  ).slice(0, 6);

  const details = matched.map((m) => `${m.threatType} (${m.mitre.techniqueId}): ${m.summary}`).join(' ');

  return {
    classification: hasMalicious ? 'Malicious' : 'Suspicious',
    confidenceScore,
    threatType: top.threatType,
    analysis: `[Deterministic Local Analysis] Matched ${matched.length} heuristic rule(s) in ${artifactType}. ${details}`,
    indicators: iocs,
    mitreTechniques: uniqueMitre,
    recommendation: top.recommendation,
    analysisSource: 'deterministic-local',
    model: 'aegis-heuristic-v1',
    sha256,
  };
}

/**
 * Safely parses LLM output that may include markdown code fences or extra text.
 */
export function safeParseLlmJson(raw: string): unknown {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      return JSON.parse(fenced[1].trim());
    }
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error('Model response did not contain valid JSON.');
  }
}

export function validateLlmAnalysis(
  raw: unknown,
  content: string,
  sha256: string,
  model: string,
  providerLabel: 'nvidia-nim' | 'groq' | 'openrouter' | 'gemini' | 'custom-openai' = 'nvidia-nim',
): AnalyzeResponse {
  const parsed = LlmAnalysisPayloadSchema.parse(raw);
  const deterministicIocs = extractIOCs(content);
  return {
    ...parsed,
    indicators: mergeIndicators(parsed.indicators, deterministicIocs),
    analysisSource: providerLabel,
    model,
    sha256,
  };
}

/**
 * Computes a real lowercase hex SHA-256 digest via Web Crypto API.
 * Works natively in modern browsers and Node.js >= 20.
 */
export async function computeSha256Hex(
  input: string | ArrayBuffer | Uint8Array,
): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto SubtleCrypto API is unavailable in this environment.');
  }
  let view: Uint8Array;
  if (typeof input === 'string') {
    view = new TextEncoder().encode(input);
  } else if (input instanceof ArrayBuffer) {
    view = new Uint8Array(input);
  } else {
    view = new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  }
  const digest = await subtle.digest('SHA-256', new Uint8Array(view));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function createCaseId(date = new Date()): string {
  const year = date.getFullYear();
  const suffix =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().slice(0, 8).toUpperCase()
      : Math.floor(Math.random() * 0xffffffff)
          .toString(16)
          .padStart(8, '0')
          .toUpperCase();
  return `AEG-${year}-${suffix}`;
}

export async function createCustodyEvent(params: {
  actor: string;
  action: CustodyAction;
  note?: string;
  previousHash: string;
  timestamp?: string;
  id?: string;
}): Promise<CustodyEvent> {
  const timestamp = params.timestamp ?? new Date().toISOString();
  const id =
    params.id ??
    `CE-${
      typeof globalThis.crypto?.randomUUID === 'function'
        ? globalThis.crypto.randomUUID().slice(0, 8).toUpperCase()
        : Math.random().toString(36).slice(2, 10).toUpperCase()
    }`;
  const note = (params.note ?? '').slice(0, 1000);
  const canonical = JSON.stringify({
    id,
    timestamp,
    actor: params.actor,
    action: params.action,
    note,
    previousHash: params.previousHash,
  });
  const eventHash = await computeSha256Hex(canonical);
  return {
    id,
    timestamp,
    actor: params.actor,
    action: params.action,
    note,
    previousHash: params.previousHash,
    eventHash,
  };
}

export async function verifyCustodyChain(
  chain: CustodyEvent[],
): Promise<{ valid: boolean; brokenIndex: number | null; reason?: string }> {
  let expectedPrev = GENESIS_HASH;
  for (let i = 0; i < chain.length; i++) {
    const event = chain[i]!;
    if (event.previousHash !== expectedPrev) {
      return {
        valid: false,
        brokenIndex: i,
        reason: `Event ${event.id} previousHash mismatch (chain link broken).`,
      };
    }
    const canonical = JSON.stringify({
      id: event.id,
      timestamp: event.timestamp,
      actor: event.actor,
      action: event.action,
      note: event.note,
      previousHash: event.previousHash,
    });
    const recomputed = await computeSha256Hex(canonical);
    if (recomputed !== event.eventHash) {
      return {
        valid: false,
        brokenIndex: i,
        reason: `Event ${event.id} hash mismatch (record may have been altered).`,
      };
    }
    expectedPrev = event.eventHash;
  }
  return { valid: true, brokenIndex: null };
}

/**
 * Escapes a CSV cell per RFC 4180 and neutralizes spreadsheet formula injection.
 */
export function csvEscapeCell(value: unknown): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function buildThreatsCsv(threats: ThreatRecord[]): string {
  const headers = [
    'Case ID',
    'Artifact Type',
    'Threat Type',
    'Classification',
    'Status',
    'Assignee',
    'Confidence Score',
    'Analysis Source',
    'SHA-256',
    'Indicators',
    'MITRE ATT&CK',
    'Timestamp (UTC)',
  ];
  const rows = threats.map((t) =>
    [
      t.id,
      t.type,
      t.threatType,
      t.classification,
      t.status,
      t.assignee,
      t.confidenceScore,
      t.analysisSource,
      t.sha256 ?? '',
      t.indicators.join('; '),
      (t.mitreTechniques ?? []).map((m) => `${m.techniqueId} (${m.techniqueName})`).join('; '),
      t.timestamp,
    ]
      .map(csvEscapeCell)
      .join(','),
  );
  return [headers.map(csvEscapeCell).join(','), ...rows].join('\r\n');
}

/**
 * Defangs URLs, emails, domains, and IPv4 addresses so analysts can safely
 * paste IOCs into tickets, chat, or email without creating clickable links.
 */
export function defangIOC(ioc: string): string {
  return ioc
    .replace(/^https:\/\//i, 'hxxps://')
    .replace(/^http:\/\//i, 'hxxp://')
    .replace(/\./g, '[.]')
    .replace(/@/g, '[@]');
}

export type StaticUrlInspection = {
  input: string;
  defanged: string;
  valid: boolean;
  riskScore: number;
  verdict: ThreatClassification;
  findings: string[];
  hostname?: string;
  scheme?: string;
};

const HIGH_RISK_TLDS = new Set([
  'zip', 'mov', 'xyz', 'top', 'tk', 'ml', 'ga', 'cf', 'gq', 'buzz', 'click', 'rest', 'onion', 'su', 'ru',
]);
const URL_SHORTENERS = new Set([
  'bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'ow.ly', 'is.gd', 'cutt.ly', 'rb.gy', 'shorturl.at',
]);
const LURE_KEYWORDS = [
  'login', 'verify', 'secure', 'update', 'account', 'password', 'signin', 'wallet', 'bank', 'upi', 'invoice', 'payroll', 'suspend', 'urgent', 'unlock', 'mfa', 'otp',
];

/**
 * Pure static URL & phishing risk analyzer — never fetches or visits the URL.
 */
export function inspectUrlStatically(rawInput: string): StaticUrlInspection {
  const input = rawInput.trim();
  const defanged = defangIOC(input);
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
  } catch {
    return {
      input,
      defanged,
      valid: false,
      riskScore: 0,
      verdict: 'Benign',
      findings: ['Input is not a valid URL syntax.'],
    };
  }

  let score = 0;
  const findings: string[] = [];
  const host = url.hostname.toLowerCase();
  const tld = host.split('.').pop() ?? '';

  if (url.protocol === 'http:') {
    score += 18;
    findings.push('Unencrypted HTTP scheme (no TLS).');
  }
  if (url.username || url.password) {
    score += 30;
    findings.push('Embedded credentials / "@" authority trick detected (common phishing obfuscation).');
  }
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) {
    score += 28;
    findings.push('Host uses a raw IPv4 address instead of a domain name.');
  }
  if (host.includes('xn--')) {
    score += 30;
    findings.push('Punycode / IDN homograph prefix ("xn--") detected in domain.');
  }
  if (HIGH_RISK_TLDS.has(tld)) {
    score += 22;
    findings.push(`High-abuse or anonymous TLD detected (.${tld}).`);
  }
  if (URL_SHORTENERS.has(host)) {
    score += 20;
    findings.push('URL shortener hides the final destination.');
  }
  const labels = host.split('.');
  if (labels.length >= 4) {
    score += 15;
    findings.push(`Deep subdomain nesting (${labels.length} levels) may mask the true registrable domain.`);
  }
  if (host.includes('-') && labels.slice(0, -1).join('.').split('-').length >= 3) {
    score += 12;
    findings.push('Multiple hyphens in hostname (common lookalike pattern).');
  }
  const lowerFull = `${host}${url.pathname}${url.search}`.toLowerCase();
  const matchedLures = LURE_KEYWORDS.filter((kw) => lowerFull.includes(kw));
  if (matchedLures.length > 0) {
    score += Math.min(28, matchedLures.length * 10);
    findings.push(`Credential/urgency lure keyword(s): ${matchedLures.join(', ')}.`);
  }
  if (/\.(?:exe|scr|bat|cmd|ps1|vbs|js|msi|hta|iso|zip)(?:$|\?)/i.test(url.pathname)) {
    score += 25;
    findings.push('Path appears to deliver an executable, script, or archive payload.');
  }
  if (url.href.length > 140) {
    score += 8;
    findings.push(`Unusually long URL (${url.href.length} characters).`);
  }

  const riskScore = Math.min(99, score);
  const verdict: ThreatClassification =
    riskScore >= 60 ? 'Malicious' : riskScore >= 25 ? 'Suspicious' : 'Benign';

  if (findings.length === 0) {
    findings.push('No static phishing/obfuscation heuristics triggered. (Static inspection only — does not guarantee site safety.)');
  }

  return {
    input,
    defanged,
    valid: true,
    riskScore,
    verdict,
    findings,
    hostname: host,
    scheme: url.protocol.replace(':', ''),
  };
}

export type EmailHeaderAnalysis = {
  from: string | null;
  replyTo: string | null;
  returnPath: string | null;
  subject: string | null;
  messageId: string | null;
  spf: string | null;
  dkim: string | null;
  dmarc: string | null;
  receivedHops: string[];
  relayIps: string[];
  extractedUrls: string[];
  riskScore: number;
  verdict: ThreatClassification;
  findings: string[];
};

function extractEmailDomain(headerValue: string | null): string | null {
  if (!headerValue) return null;
  const m = headerValue.match(/@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
  return m?.[1]?.toLowerCase() ?? null;
}

/**
 * Parses raw RFC 5322 / .eml headers locally (zero network fetches).
 * Unfolds multi-line headers, flags From/Reply-To/Return-Path mismatches,
 * checks SPF/DKIM/DMARC authentication results, and extracts relay IPs & URLs.
 */
export function analyzeEmailHeaders(rawEml: string): EmailHeaderAnalysis {
  // Cap input length for deterministic performance against oversized header dumps.
  const bounded = rawEml.slice(0, 100_000);
  // Split headers from body if blank line exists; unfold folded header lines.
  const splitIdx = bounded.search(/\r?\n\r?\n/);
  const headerPart = splitIdx === -1 ? bounded : bounded.slice(0, splitIdx);
  const bodyPart = splitIdx === -1 ? '' : bounded.slice(splitIdx);
  const unfolded = headerPart.replace(/\r?\n[ \t]+/g, ' ');
  const lines = unfolded.split(/\r?\n/);

  const headers = new Map<string, string[]>();
  for (const line of lines) {
    const colon = line.indexOf(':');
    if (colon <= 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const val = line.slice(colon + 1).trim();
    const existing = headers.get(key) ?? [];
    existing.push(val);
    headers.set(key, existing);
  }

  const first = (k: string) => headers.get(k)?.[0] ?? null;
  const from = first('from');
  const replyTo = first('reply-to');
  const returnPath = first('return-path');
  const subject = first('subject');
  const messageId = first('message-id');
  const authResults = [
    ...(headers.get('authentication-results') ?? []),
    ...(headers.get('arc-authentication-results') ?? []),
    ...(headers.get('received-spf') ?? []),
  ].join(' ; ');

  const spfMatch =
    authResults.match(/\bspf\s*=\s*(pass|fail|softfail|neutral|none|temperror|permerror)\b/i) ??
    first('received-spf')?.match(/^(pass|fail|softfail|neutral|none)\b/i);
  const dkimMatch = authResults.match(
    /\bdkim\s*=\s*(pass|fail|neutral|none|temperror|permerror)\b/i,
  );
  const dmarcMatch = authResults.match(
    /\bdmarc\s*=\s*(pass|fail|bestguesspass|none|temperror|permerror)\b/i,
  );

  const spf = spfMatch?.[1]?.toLowerCase() ?? null;
  const dkim = dkimMatch?.[1]?.toLowerCase() ?? null;
  const dmarc = dmarcMatch?.[1]?.toLowerCase() ?? null;

  const receivedHops = (headers.get('received') ?? []).slice(0, 12);
  const relayIps = uniqueCapped(
    receivedHops
      .flatMap((h) => h.match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g) ?? [])
      .filter(isValidIpv4),
    12,
  );

  const extractedUrls = uniqueCapped(
    (bodyPart.match(/\bhttps?:\/\/[^\s"'<>]+/gi) ?? []).map(defangIOC),
    12,
  );

  let score = 0;
  const findings: string[] = [];

  const fromDom = extractEmailDomain(from);
  const replyDom = extractEmailDomain(replyTo);
  const returnDom = extractEmailDomain(returnPath);

  if (fromDom && replyDom && fromDom !== replyDom) {
    score += 30;
    findings.push(`From domain (${fromDom}) does not match Reply-To domain (${replyDom}).`);
  }
  if (fromDom && returnDom && fromDom !== returnDom) {
    score += 18;
    findings.push(`From domain (${fromDom}) does not match Return-Path domain (${returnDom}).`);
  }
  if (spf === 'fail' || spf === 'softfail') {
    score += spf === 'fail' ? 28 : 16;
    findings.push(`SPF check reported "${spf}".`);
  }
  if (dkim === 'fail') {
    score += 24;
    findings.push('DKIM signature verification failed.');
  }
  if (dmarc === 'fail') {
    score += 28;
    findings.push('DMARC policy check failed.');
  }
  if (!from) {
    score += 15;
    findings.push('Missing From header.');
  }
  if ((headers.get('from') ?? []).length > 1) {
    score += 25;
    findings.push('Multiple From headers detected (RFC 5322 spoofing anomaly).');
  }
  if (!messageId) {
    score += 10;
    findings.push('Missing Message-ID header.');
  }
  if (subject && /\b(urgent|suspend|verify|password|invoice|wire|otp|blocked|overdue)\b/i.test(subject)) {
    score += 14;
    findings.push('Subject contains common phishing/urgency language.');
  }
  if (from && /<[^>]+@[^>]+>/.test(from)) {
    const display = from.split('<')[0]?.trim().toLowerCase() ?? '';
    if (display.includes('@') && fromDom && !display.includes(fromDom)) {
      score += 25;
      findings.push('Display name contains a different email address/domain than the real sender.');
    }
  }
  if (extractedUrls.length > 0) {
    score += Math.min(12, extractedUrls.length * 4);
    findings.push(`Found ${extractedUrls.length} URL(s) in message body (shown defanged).`);
  }

  const riskScore = Math.min(99, score);
  const verdict: ThreatClassification =
    riskScore >= 60 ? 'Malicious' : riskScore >= 25 ? 'Suspicious' : 'Benign';

  if (findings.length === 0) {
    findings.push('No spoofing or authentication anomalies detected in supplied headers.');
  }

  return {
    from,
    replyTo,
    returnPath,
    subject,
    messageId,
    spf,
    dkim,
    dmarc,
    receivedHops,
    relayIps,
    extractedUrls,
    riskScore,
    verdict,
    findings,
  };
}

