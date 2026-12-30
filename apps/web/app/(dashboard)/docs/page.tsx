export default function DocsPage() {
  return (
    <div className="max-w-4xl space-y-6 pb-8">
      <div>
        <h1 className="ui-page-title">Field Guide</h1>
        <p className="ui-page-subtitle">
          How Aegis analyzes artifacts, verifies evidence integrity, and handles your data.
        </p>
      </div>

      <section className="ui-card overflow-hidden">
        <div className="ui-card-header">
          <h2 className="ui-card-title">1. Analysis pipeline</h2>
        </div>
        <div className="p-5 space-y-4 text-[13px] text-[var(--text-body)] leading-relaxed">
          <p>
            The <strong className="text-[var(--text-primary)]">Artifact Analyzer</strong> combines local deterministic rules with optional cloud AI inference:
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="p-4 rounded-[var(--radius-active)] bg-[var(--bg-input)] border border-[var(--border-subtle)]">
              <div className="text-[12px] font-semibold text-[var(--accent-text)] mb-1">
                Cloud AI (OpenAI-compatible)
              </div>
              <p className="text-[12px] text-[var(--text-secondary)] leading-relaxed">
                Uses Clerk sign-in and a server-side key (NVIDIA NIM by default, or any compatible endpoint via{' '}
                <code className="font-mono text-[var(--accent-secondary)]">AI_BASE_URL</code> and{' '}
                <code className="font-mono text-[var(--accent-secondary)]">AI_API_KEY</code>). Untrusted payloads are isolated, rate-limited, and schema-validated.
              </p>
            </div>
            <div className="p-4 rounded-[var(--radius-active)] bg-[var(--bg-input)] border border-[var(--border-subtle)]">
              <div className="text-[12px] font-semibold text-[var(--warning-text)] mb-1">
                Local rules (offline-safe)
              </div>
              <p className="text-[12px] text-[var(--text-secondary)] leading-relaxed">
                Runs completely inside your browser when signed out or offline. Extracts IPv4 addresses, URLs, domains, emails, hashes, CVEs, Event IDs, and LOLBins, then maps matches to MITRE ATT&amp;CK IDs.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="ui-card overflow-hidden">
        <div className="ui-card-header">
          <h2 className="ui-card-title">2. Severity ratings</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[var(--border-subtle)]">
          <div className="p-5 space-y-2">
            <span className="ui-badge ui-badge-danger">Malicious</span>
            <p className="text-[12px] text-[var(--text-secondary)] leading-relaxed">
              High-confidence exploit, ransomware, credential dumping, or active compromise requiring immediate isolation and credential rotation.
            </p>
          </div>
          <div className="p-5 space-y-2">
            <span className="ui-badge ui-badge-warning">Suspicious</span>
            <p className="text-[12px] text-[var(--text-secondary)] leading-relaxed">
              Unusual activity or unverified indicators that need analyst review and correlation with live briefings.
            </p>
          </div>
          <div className="p-5 space-y-2">
            <span className="ui-badge ui-badge-success">Benign</span>
            <p className="text-[12px] text-[var(--text-secondary)] leading-relaxed">
              No malicious signatures matched. Escalate manually if the artifact comes from an untrusted source.
            </p>
          </div>
        </div>
      </section>

      <section className="ui-card overflow-hidden">
        <div className="ui-card-header">
          <h2 className="ui-card-title">3. Evidence integrity, exports &amp; storage</h2>
        </div>
        <div className="p-5 space-y-4 text-[13px] text-[var(--text-body)] leading-relaxed">
          <ul className="space-y-2.5 text-[13px] text-[var(--text-secondary)] list-disc pl-5">
            <li>
              <strong className="text-[var(--text-primary)]">SHA-256 Chain of Custody:</strong> Every uploaded artifact and custody event is linked via Web Crypto SHA-256. Click <em>Verify</em> in Evidence Locker to detect altered or missing entries.
            </li>
            <li>
              <strong className="text-[var(--text-primary)]">Safe CSV &amp; PDF exports:</strong> CSV exports escape RFC 4180 quotes and neutralize spreadsheet formula prefixes (<code className="font-mono text-[var(--accent-secondary)]">= + - @</code>). Print / Save PDF uses a clean light print layout.
            </li>
            <li>
              <strong className="text-[var(--text-primary)]">Intel Briefings:</strong> Public RSS feeds from CISA and BleepingComputer are fetched server-side from an allowlist (<code className="font-mono text-[var(--accent-secondary)]">/api/intel</code>) and matched against workspace IOCs.
            </li>
          </ul>
          <div className="p-3.5 rounded-[var(--radius-active)] bg-[var(--warning-soft)] border border-[var(--warning-border)] text-[12px] text-[var(--warning-text)] leading-relaxed">
            <strong>Privacy &amp; storage note:</strong> Cases are stored locally in your browser (local-first). For shared team workflows and legally admissible audit logging, connect Aegis to PostgreSQL with server-side storage. Cloud AI mode sends submitted artifacts to your configured AI provider.
          </div>
        </div>
      </section>

      <section className="ui-card overflow-hidden">
        <div className="ui-card-header">
          <h2 className="ui-card-title">4. Plugins &amp; keyboard shortcuts</h2>
        </div>
        <div className="p-5 space-y-3 text-[13px] text-[var(--text-secondary)] leading-relaxed">
          <p>
            Open <strong className="text-[var(--text-primary)]">Plugins &amp; Tools</strong> (<code className="font-mono text-[var(--accent-secondary)]">/plugins</code>) to enable built-in tools, test them in a sandbox, or register custom prompt playbooks and HTTPS webhooks. Run any enabled tool in Copilot by typing <code className="font-mono text-[var(--accent-secondary)]">/</code>:
          </p>
          <p className="font-mono text-[12px] text-[var(--text-primary)] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[var(--radius-active)] px-3.5 py-2.5">
            /ioc · /url · /eml · /mitre · /hash · /cases · /cve · /rdap · /advisories
          </p>
          <p>
            Use <strong className="text-[var(--text-primary)]">Batch triage</strong> inside Artifact Analyzer to screen up to 100 CSV/log lines offline at once, open <strong className="text-[var(--text-primary)]">Link Graph</strong> (<code className="font-mono text-[var(--accent-secondary)]">/graph</code>) to inspect shared IOCs and MITRE techniques across cases, and click <strong className="text-[var(--text-primary)]">Printable report</strong> inside any case for a court-ready verification report.
          </p>
          <p>
            Press <code className="font-mono text-[var(--accent-secondary)]">Ctrl+K</code> (or <code className="font-mono text-[var(--accent-secondary)]">⌘K</code>) for the Command Palette, click the top-bar clock for the date, time &amp; timezone picker, and open the palette icon for themes (6 presets + custom accent + light mode), fonts, density, corner radius, scale (75%–150%), and fullscreen mode.
          </p>
        </div>
      </section>
    </div>
  );
}
