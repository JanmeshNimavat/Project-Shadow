import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GENESIS_HASH,
  analyzeArtifactLocally,
  analyzeEmailHeaders,
  buildThreatsCsv,
  computeSha256Hex,
  createCaseId,
  createCustodyEvent,
  csvEscapeCell,
  defangIOC,
  extractIOCs,
  inspectUrlStatically,
  safeParseLlmJson,
  validateLlmAnalysis,
  verifyCustodyChain,
} from './forensics';
import { ThreatRecordSchema } from './schemas';

test('extractIOCs finds IPs, URLs, domains, hashes, CVEs, and EventIDs', () => {
  const sample = `
    Alert EventID: 4625 from 192.168.1.55 and 999.999.1.1 (invalid IP).
    URL: https://microsoft-secure-login.net/verify?a=1
    CVE-2024-3094 sha256 ${'a'.repeat(64)}
    Binary lsass.exe port 445/tcp email attacker@evil-domain.org
  `;
  const iocs = extractIOCs(sample);
  assert.ok(iocs.includes('192.168.1.55'));
  assert.ok(!iocs.includes('999.999.1.1'));
  assert.ok(iocs.includes('CVE-2024-3094'));
  assert.ok(iocs.includes(`sha256:${'a'.repeat(64)}`));
  assert.ok(iocs.includes('lsass.exe'));
  assert.ok(iocs.includes('445/tcp'));
  assert.ok(iocs.includes('attacker@evil-domain.org'));
  assert.ok(iocs.some((i) => i.startsWith('https://microsoft-secure-login.net')));
});

test('analyzeArtifactLocally classifies SQL injection and maps MITRE ATT&CK', async () => {
  const content = "SELECT * FROM users WHERE name = 'admin' UNION SELECT password FROM information_schema.tables --";
  const sha = await computeSha256Hex(content);
  const res = analyzeArtifactLocally('Database Query', content, sha);
  assert.equal(res.classification, 'Malicious');
  assert.equal(res.analysisSource, 'deterministic-local');
  assert.equal(res.sha256, sha);
  assert.ok(res.mitreTechniques.some((m) => m.techniqueId === 'T1190'));
});

test('safeParseLlmJson parses raw and fenced markdown JSON', () => {
  assert.deepEqual(safeParseLlmJson('{"ok": true}'), { ok: true });
  assert.deepEqual(safeParseLlmJson('Here is the output:\n```json\n{"score": 90}\n```'), { score: 90 });
  assert.throws(() => safeParseLlmJson('not json at all'));
});

test('custody hash chain verifies when intact and detects tampering', async () => {
  const e1 = await createCustodyEvent({
    actor: 'Analyst A',
    action: 'Captured',
    note: 'Initial capture',
    previousHash: GENESIS_HASH,
  });
  const e2 = await createCustodyEvent({
    actor: 'Analyst B',
    action: 'Verified',
    note: 'Hash checked',
    previousHash: e1.eventHash,
  });

  const ok = await verifyCustodyChain([e1, e2]);
  assert.equal(ok.valid, true);
  assert.equal(ok.brokenIndex, null);

  const tampered = [{ ...e1, note: 'Modified note!' }, e2];
  const bad = await verifyCustodyChain(tampered);
  assert.equal(bad.valid, false);
  assert.equal(bad.brokenIndex, 0);
});

test('csvEscapeCell neutralizes formula injection and escapes quotes', () => {
  assert.equal(csvEscapeCell('=CMD|"/C calc"!A0'), `"'=CMD|""/C calc""!A0"`);
  assert.equal(csvEscapeCell('+1+1'), `"'+1+1"`);
  assert.equal(csvEscapeCell('normal value'), '"normal value"');
});

test('buildThreatsCsv outputs valid multiline CSV without escaped template artifacts', async () => {
  const id = createCaseId();
  assert.match(id, /^AEG-\d{4}-[0-9A-F]{8}$/);
  const record = ThreatRecordSchema.parse({
    id,
    type: 'Database Query',
    classification: 'Malicious',
    confidenceScore: 91,
    threatType: 'SQL Injection',
    analysis: 'Detected UNION SELECT',
    indicators: ['10.0.0.5'],
    mitreTechniques: [{ tactic: 'Initial Access', techniqueId: 'T1190', techniqueName: 'Exploit Public-Facing Application' }],
    recommendation: 'Parameterize SQL',
    timestamp: '2026-12-27T07:00:00.000Z',
    status: 'Investigating',
    assignee: 'Analyst-1',
    analysisSource: 'deterministic-local',
    sha256: await computeSha256Hex('test'),
    notes: [],
    evidence: [],
    custodyChain: [],
  });
  const csv = buildThreatsCsv([record]);
  const lines = csv.split('\r\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[1]!.includes(id));
  assert.ok(!csv.includes('${'));
});

test('defangIOC neutralizes URLs, emails, and IPs', () => {
  assert.equal(defangIOC('https://evil.zip/login'), 'hxxps://evil[.]zip/login');
  assert.equal(defangIOC('http://192.168.1.55'), 'hxxp://192[.]168[.]1[.]55');
  assert.equal(defangIOC('phish@evil-domain.org'), 'phish[@]evil-domain[.]org');
});

test('inspectUrlStatically flags phishing lures without fetching network', () => {
  const suspicious = inspectUrlStatically('http://secure-login-verify.zip/account/password.exe');
  assert.equal(suspicious.valid, true);
  assert.equal(suspicious.verdict, 'Malicious');
  assert.ok(suspicious.riskScore >= 60);
  assert.ok(suspicious.defanged.startsWith('hxxp://'));

  const clean = inspectUrlStatically('https://example.com');
  assert.equal(clean.valid, true);
  assert.equal(clean.verdict, 'Benign');
  assert.equal(clean.riskScore, 0);

  const queryEmail = inspectUrlStatically('https://example.com/reset?email=alice@example.com');
  assert.equal(queryEmail.verdict, 'Benign');
});

test('analyzeEmailHeaders flags spoofing mismatch and SPF/DKIM/DMARC failures', () => {
  const eml = [
    'From: "billing@company.com" <attacker@evil-mailer.xyz>',
    'Reply-To: wire@other-domain.net',
    'Return-Path: <bounce@other-domain.net>',
    'Subject: Urgent Invoice Overdue',
    'Authentication-Results: mx.example.com; spf=fail; dkim=fail; dmarc=fail',
    'Received: from mail.evil-mailer.xyz (198.51.100.42) by mx.example.com',
    '',
    'Please pay immediately at https://evil-login.zip/pay',
  ].join('\r\n');
  const res = analyzeEmailHeaders(eml);
  assert.equal(res.verdict, 'Malicious');
  assert.equal(res.spf, 'fail');
  assert.equal(res.dkim, 'fail');
  assert.equal(res.dmarc, 'fail');
  assert.ok(res.relayIps.includes('198.51.100.42'));
  assert.ok(res.extractedUrls.some((u) => u.startsWith('hxxps://')));
  assert.ok(res.riskScore >= 60);
});

test('validateLlmAnalysis preserves custom providerLabel', async () => {
  const sha = await computeSha256Hex('sample');
  const out = validateLlmAnalysis(
    {
      classification: 'Suspicious',
      confidenceScore: 77,
      threatType: 'Test',
      analysis: 'Analysis text',
      indicators: [],
      mitreTechniques: [],
      recommendation: 'Monitor',
    },
    'sample',
    sha,
    'llama-3.3-70b-versatile',
    'groq',
  );
  assert.equal(out.analysisSource, 'groq');
  assert.equal(out.model, 'llama-3.3-70b-versatile');
});
