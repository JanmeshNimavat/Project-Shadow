export default function DocsPage() {
  return (
    <div className="max-w-4xl space-y-4 pb-8">
      <div className="pb-3 border-b border-[#26303D]">
        <h1 className="text-lg font-semibold tracking-tight text-white">
          Technical Operations Manual
        </h1>
        <p className="text-[11px] font-mono text-[#7E8B9B] mt-0.5">
          AEGIS ARCHITECTURE · ANALYSIS PIPELINE · CUSTODY INTEGRITY · PRIVACY
        </p>
      </div>

      <section className="soc-panel overflow-hidden">
        <div className="h-9 px-4 border-b border-[#26303D] bg-[#181F29] flex items-center">
          <h2 className="text-[11px] font-mono font-semibold uppercase tracking-[0.08em] text-[#E6EBF1]">
            01 // Dual-Mode Threat Analysis Pipeline
          </h2>
        </div>
        <div className="p-4 space-y-3 text-xs text-[#C2CCD8] leading-relaxed">
          <p>
            The <strong className="text-white">ATI Engine</strong> combines deterministic static analysis with optional cloud LLM inference:
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3 bg-[#0B0F14] border border-[#26303D] border-l-2 border-l-[#0F62FE]">
              <div className="font-mono text-[10px] text-[#4589FF] uppercase font-semibold mb-1">
                Cloud AI · NVIDIA NIM (Llama 3.1 70B)
              </div>
              <p className="text-[11px] text-[#A8B3C2]">
                Requires Clerk authentication and server-side <code className="font-mono text-[#08BDBA]">NVIDIA_API_KEY</code>. Untrusted payloads are sandboxed in <code className="font-mono">&lt;UNTRUSTED_ARTIFACT&gt;</code> tags, rate-limited, and Zod-validated.
              </p>
            </div>
            <div className="p-3 bg-[#0B0F14] border border-[#26303D] border-l-2 border-l-[#F1C21B]">
              <div className="font-mono text-[10px] text-[#F1C21B] uppercase font-semibold mb-1">
                Local Heuristic Engine (Offline-Safe)
              </div>
              <p className="text-[11px] text-[#A8B3C2]">
                Executes strictly in-browser for guests or when cloud AI is offline. Extracts IPv4, URLs, domains, emails, MD5/SHA-1/SHA-256, CVEs, Event IDs, and LOLBins, then maps matches to MITRE ATT&amp;CK IDs.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="soc-panel overflow-hidden">
        <div className="h-9 px-4 border-b border-[#26303D] bg-[#181F29] flex items-center">
          <h2 className="text-[11px] font-mono font-semibold uppercase tracking-[0.08em] text-[#E6EBF1]">
            02 // Severity Classification Matrix
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#26303D] text-xs">
          <div className="p-4 border-l-2 border-l-[#DA1E28] md:border-l-0">
            <span className="inline-block px-1.5 py-0.5 text-[10px] font-mono uppercase font-semibold bg-[#DA1E28]/15 text-[#FA4D56] border border-[#DA1E28]/50 mb-2">
              Malicious / Critical
            </span>
            <p className="text-[11px] text-[#A8B3C2]">
              High-confidence exploit, ransomware, credential dumping, or active compromise indicators requiring immediate isolation and credential rotation.
            </p>
          </div>
          <div className="p-4">
            <span className="inline-block px-1.5 py-0.5 text-[10px] font-mono uppercase font-semibold bg-[#FF832B]/15 text-[#FF9D57] border border-[#FF832B]/50 mb-2">
              Suspicious / High
            </span>
            <p className="text-[11px] text-[#A8B3C2]">
              Anomalous behavior or unverified indicators requiring Tier-2 analyst triage and threat-feed correlation.
            </p>
          </div>
          <div className="p-4">
            <span className="inline-block px-1.5 py-0.5 text-[10px] font-mono uppercase font-semibold bg-[#24A148]/15 text-[#42BE65] border border-[#24A148]/50 mb-2">
              Benign / Low
            </span>
            <p className="text-[11px] text-[#A8B3C2]">
              No malicious signatures matched. Escalate manually when artifacts originate from untrusted channels.
            </p>
          </div>
        </div>
      </section>

      <section className="soc-panel overflow-hidden">
        <div className="h-9 px-4 border-b border-[#26303D] bg-[#181F29] flex items-center">
          <h2 className="text-[11px] font-mono font-semibold uppercase tracking-[0.08em] text-[#E6EBF1]">
            03 // Evidence Hashing, Exports &amp; Data Residency
          </h2>
        </div>
        <div className="p-4 space-y-3 text-xs text-[#C2CCD8] leading-relaxed">
          <ul className="space-y-2 text-[11px] text-[#A8B3C2] list-disc pl-5">
            <li>
              <strong className="text-white">SHA-256 Chain of Custody:</strong> All artifacts and custody transitions (Captured, Analyzed, Status Changed, Transferred, Note Added, Exported, Verified) are chained via Web Crypto SHA-256. Click <em>Verify Chain</em> in Evidence Vault to detect altered or missing events.
            </li>
            <li>
              <strong className="text-white">Formula-Safe Exports:</strong> CSV exports escape RFC 4180 quotes and neutralize spreadsheet formula prefixes (<code className="font-mono text-[#08BDBA]">= + - @</code>). Print / Save PDF uses a clean light-mode print stylesheet.
            </li>
            <li>
              <strong className="text-white">Threat Advisories:</strong> Public RSS feeds from CISA and BleepingComputer are fetched server-side from an explicit allowlist (<code className="font-mono text-[#08BDBA]">/api/intel</code>) and matched against workspace IOCs.
            </li>
          </ul>
          <div className="p-3 bg-[#F1C21B]/10 border border-[#F1C21B]/30 text-[11px] text-[#F1C21B] font-mono">
            PRIVACY &amp; STORAGE NOTE: Cases persist in browser localStorage (local-first prototype). For multi-analyst collaboration and court-admissible immutable logging, back Aegis with PostgreSQL + server-side audit storage. Cloud AI mode transmits submitted artifacts to your configured OpenAI-compatible provider (NVIDIA NIM by default, or Groq / OpenRouter / Gemini via AI_BASE_URL &amp; AI_API_KEY).
          </div>
        </div>
      </section>

      <section className="soc-panel overflow-hidden">
        <div className="h-9 px-4 border-b border-[#26303D] bg-[#181F29] flex items-center">
          <h2 className="text-[11px] font-mono font-semibold uppercase tracking-[0.08em] text-[#E6EBF1]">
            04 // Plugins, Copilot Slash Commands &amp; Workspace Controls
          </h2>
        </div>
        <div className="p-4 space-y-2 text-[11px] text-[#A8B3C2]">
          <p>
            Open <strong className="text-white">Plugins &amp; Extensions (/plugins)</strong> to enable/disable built-in tools, test them in a sandbox, or register custom HTTPS webhook actions and prompt playbooks. Invoke any enabled plugin inside <strong className="text-white">ATI Copilot</strong> by typing <code className="font-mono text-[#08BDBA]">/</code>:
          </p>
          <p className="font-mono text-[#D0D8E2]">
            /ioc · /url · /mitre · /hash · /cases · /cve · /rdap · /advisories
          </p>
          <p>
            Use <code className="font-mono text-[#08BDBA]">Ctrl+K</code> for the global Command Palette, click the top-bar clock for the mobile-style Date/Time/Timezone picker, and click <strong className="text-white">UI</strong> for themes (6 presets + custom hex accent + light mode), fonts, density, corner radius, zoom (<code className="font-mono">75%–150%</code>), high contrast, and fullscreen mode.
          </p>
        </div>
      </section>
    </div>
  );
}
