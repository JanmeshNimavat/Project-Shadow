import {
  analyzeArtifactLocally,
  analyzeEmailHeaders,
  computeSha256Hex,
  defangIOC,
  extractIOCs,
  inspectUrlStatically,
  verifyCustodyChain,
  type ThreatRecord,
} from '@repo/shared';
import type { PluginDefinition } from './plugins';

export type PluginExecutionResult = {
  pluginId: string;
  pluginName: string;
  ok: boolean;
  output: string;
  permission: PluginDefinition['permission'];
};

export async function runPlugin(
  plugin: PluginDefinition,
  rawInput: string,
  threats: ThreatRecord[],
): Promise<PluginExecutionResult> {
  const input = rawInput.trim();
  if (!input) {
    return {
      pluginId: plugin.id,
      pluginName: plugin.name,
      ok: false,
      output: `Missing input. Example: ${plugin.slashCommand} ${plugin.exampleInput}`,
      permission: plugin.permission,
    };
  }

  // Built-in local plugins
  if (plugin.id === 'ioc-extractor') {
    const iocs = extractIOCs(input);
    if (iocs.length === 0) {
      return {
        pluginId: plugin.id,
        pluginName: plugin.name,
        ok: true,
        output: 'No IOCs detected in the provided text.',
        permission: plugin.permission,
      };
    }
    const lines = [
      `Extracted ${iocs.length} indicator(s) [SAFE DEFANGED]:`,
      ...iocs.map((ioc) => `• ${defangIOC(ioc)}`),
    ];
    return {
      pluginId: plugin.id,
      pluginName: plugin.name,
      ok: true,
      output: lines.join('\n'),
      permission: plugin.permission,
    };
  }

  if (plugin.id === 'url-inspector') {
    const res = inspectUrlStatically(input);
    const lines = [
      `Target (defanged): ${res.defanged}`,
      `Verdict: ${res.verdict.toUpperCase()} | Static Risk Score: ${res.riskScore}/100`,
      'Findings:',
      ...res.findings.map((f) => `• ${f}`),
    ];
    return {
      pluginId: plugin.id,
      pluginName: plugin.name,
      ok: res.valid,
      output: lines.join('\n'),
      permission: plugin.permission,
    };
  }

  if (plugin.id === 'mitre-mapper') {
    const sha = await computeSha256Hex(input);
    const res = analyzeArtifactLocally('Other / Raw Text', input, sha);
    const mitreText =
      res.mitreTechniques.length > 0
        ? res.mitreTechniques
            .map((m) => `• ${m.techniqueId} — ${m.techniqueName} (${m.tactic})`)
            .join('\n')
        : '• No heuristic ATT&CK technique matched.';
    return {
      pluginId: plugin.id,
      pluginName: plugin.name,
      ok: true,
      output: [
        `Classification: ${res.classification.toUpperCase()} (${res.confidenceScore}%) — ${res.threatType}`,
        'ATT&CK Techniques:',
        mitreText,
        `Action: ${res.recommendation}`,
      ].join('\n'),
      permission: plugin.permission,
    };
  }

  if (plugin.id === 'hash-verifier') {
    const caseMatch = input.match(/AEG-\d{4}-[A-F0-9]{8}/i);
    if (caseMatch) {
      const targetId = caseMatch[0].toUpperCase();
      const target = threats.find((t) => t.id.toUpperCase() === targetId);
      if (!target) {
        return {
          pluginId: plugin.id,
          pluginName: plugin.name,
          ok: false,
          output: `Case ${targetId} not found in local workspace.`,
          permission: plugin.permission,
        };
      }
      const check = await verifyCustodyChain(target.custodyChain ?? []);
      return {
        pluginId: plugin.id,
        pluginName: plugin.name,
        ok: check.valid,
        output: check.valid
          ? `VERIFIED: ${target.id} custody chain intact (${target.custodyChain.length} event(s)).\nArtifact SHA-256: ${target.sha256 ?? 'N/A'}`
          : `INTEGRITY ALERT on ${target.id}: ${check.reason}`,
        permission: plugin.permission,
      };
    }
    const sha = await computeSha256Hex(input);
    return {
      pluginId: plugin.id,
      pluginName: plugin.name,
      ok: true,
      output: `SHA-256 Digest:\n${sha}\nBytes (UTF-8): ${new TextEncoder().encode(input).byteLength}`,
      permission: plugin.permission,
    };
  }

  if (plugin.id === 'case-query') {
    const q = input.toLowerCase();
    if (q === 'stats' || q === 'summary' || q === 'all') {
      const mal = threats.filter((t) => t.classification === 'Malicious').length;
      const sus = threats.filter((t) => t.classification === 'Suspicious').length;
      const open = threats.filter((t) => t.status === 'Open' || t.status === 'Investigating').length;
      return {
        pluginId: plugin.id,
        pluginName: plugin.name,
        ok: true,
        output: `Total: ${threats.length} | Malicious: ${mal} | Suspicious: ${sus} | Open/Investigating: ${open}`,
        permission: plugin.permission,
      };
    }
    const matched = threats.filter((t) => {
      if (q === 'critical' || q === 'malicious') return t.classification === 'Malicious';
      if (q === 'suspicious') return t.classification === 'Suspicious';
      if (q === 'open') return t.status === 'Open' || t.status === 'Investigating';
      return (
        t.id.toLowerCase().includes(q) ||
        t.threatType.toLowerCase().includes(q) ||
        t.assignee.toLowerCase().includes(q) ||
        t.indicators.some((i) => i.toLowerCase().includes(q))
      );
    });
    if (matched.length === 0) {
      return {
        pluginId: plugin.id,
        pluginName: plugin.name,
        ok: true,
        output: `No cases matched "${input}".`,
        permission: plugin.permission,
      };
    }
    return {
      pluginId: plugin.id,
      pluginName: plugin.name,
      ok: true,
      output: [
        `Matched ${matched.length} case(s):`,
        ...matched
          .slice(0, 8)
          .map((c) => `• ${c.id} [${c.classification} / ${c.status}] ${c.threatType}`),
      ].join('\n'),
      permission: plugin.permission,
    };
  }

  if (plugin.id === 'eml-analyzer') {
    const res = analyzeEmailHeaders(input);
    const lines = [
      `Verdict: ${res.verdict.toUpperCase()} | Spoofing Risk Score: ${res.riskScore}/100`,
      `From: ${res.from ?? 'missing'}`,
      res.replyTo ? `Reply-To: ${res.replyTo}` : null,
      res.returnPath ? `Return-Path: ${res.returnPath}` : null,
      res.subject ? `Subject: ${res.subject}` : null,
      `Auth: SPF=${res.spf ?? 'none'} | DKIM=${res.dkim ?? 'none'} | DMARC=${res.dmarc ?? 'none'}`,
      res.relayIps.length > 0 ? `Relay IPs: ${res.relayIps.map(defangIOC).join(', ')}` : null,
      'Findings:',
      ...res.findings.map((f) => `• ${f}`),
      ...(res.extractedUrls.length > 0
        ? ['Body URLs (defanged):', ...res.extractedUrls.map((u) => `• ${u}`)]
        : []),
    ].filter(Boolean);
    return {
      pluginId: plugin.id,
      pluginName: plugin.name,
      ok: true,
      output: lines.join('\n'),
      permission: plugin.permission,
    };
  }

  // Built-in network feed search
  if (plugin.id === 'advisory-correlator') {
    try {
      const res = await fetch('/api/intel');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as {
        items?: { title: string; source: string; link: string; indicators: string[] }[];
      };
      const q = input.toLowerCase();
      const hits = (json.items ?? []).filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.indicators.some((i) => i.toLowerCase().includes(q)),
      );
      if (hits.length === 0) {
        return {
          pluginId: plugin.id,
          pluginName: plugin.name,
          ok: true,
          output: `No current CISA/BleepingComputer advisories matched "${input}".`,
          permission: plugin.permission,
        };
      }
      return {
        pluginId: plugin.id,
        pluginName: plugin.name,
        ok: true,
        output: [
          `Found ${hits.length} advisory match(es):`,
          ...hits.slice(0, 6).map((h) => `• [${h.source}] ${h.title}`),
        ].join('\n'),
        permission: plugin.permission,
      };
    } catch {
      return {
        pluginId: plugin.id,
        pluginName: plugin.name,
        ok: false,
        output: 'Unable to reach live advisory feeds right now.',
        permission: plugin.permission,
      };
    }
  }

  // Built-in server-side enrichment plugins (CVE / RDAP)
  if (plugin.id === 'cve-lookup' || plugin.id === 'rdap-lookup') {
    try {
      const res = await fetch('/api/plugins/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pluginId: plugin.id, input }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          pluginId: plugin.id,
          pluginName: plugin.name,
          ok: false,
          output: String(json?.error ?? `Plugin error (HTTP ${res.status})`),
          permission: plugin.permission,
        };
      }
      return {
        pluginId: plugin.id,
        pluginName: plugin.name,
        ok: true,
        output: String(json?.summary ?? 'No output returned.'),
        permission: plugin.permission,
      };
    } catch {
      return {
        pluginId: plugin.id,
        pluginName: plugin.name,
        ok: false,
        output: 'Network error contacting plugin execution endpoint.',
        permission: plugin.permission,
      };
    }
  }

  // Custom Webhook Plugin
  if (plugin.kind === 'webhook' && plugin.endpointUrl) {
    try {
      const res = await fetch('/api/plugins/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pluginId: `custom:${plugin.id}`,
          input,
          customWebhook: {
            endpointUrl: plugin.endpointUrl,
            httpMethod: plugin.httpMethod ?? 'POST',
          },
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          pluginId: plugin.id,
          pluginName: plugin.name,
          ok: false,
          output: String(json?.error ?? `Custom webhook failed (HTTP ${res.status}).`),
          permission: plugin.permission,
        };
      }
      return {
        pluginId: plugin.id,
        pluginName: plugin.name,
        ok: true,
        output: String(json?.summary ?? 'OK'),
        permission: plugin.permission,
      };
    } catch {
      return {
        pluginId: plugin.id,
        pluginName: plugin.name,
        ok: false,
        output: 'Failed to reach custom webhook plugin.',
        permission: plugin.permission,
      };
    }
  }

  // Custom Prompt Extension Plugin
  if (plugin.kind === 'prompt') {
    return {
      pluginId: plugin.id,
      pluginName: plugin.name,
      ok: true,
      output: `[Prompt Playbook "${plugin.name}" active for input]\nInstruction:\n${plugin.systemInstruction ?? plugin.description}\n\nTarget Input:\n${input}`,
      permission: plugin.permission,
    };
  }

  return {
    pluginId: plugin.id,
    pluginName: plugin.name,
    ok: false,
    output: 'Plugin is not executable.',
    permission: plugin.permission,
  };
}
