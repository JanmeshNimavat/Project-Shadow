import { lookup } from 'node:dns/promises';
import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { z } from 'zod';
import { checkRateLimit } from '../../../../lib/rateLimit';
import {
  isPrivateOrReservedIpv4,
  isPrivateOrReservedIpv6,
  isSafePublicHttpsUrl,
  isValidCveId,
  isValidDomainName,
  isValidPublicIpv4,
} from '../../../../lib/ssrf';

const ExecutePluginSchema = z.object({
  pluginId: z.string().min(1).max(60),
  input: z.string().trim().min(1).max(4000),
  /** Only required when pluginId starts with 'custom:' */
  customWebhook: z
    .object({
      endpointUrl: z.string().url(),
      httpMethod: z.enum(['GET', 'POST']).default('POST'),
    })
    .optional(),
});

function truncateJson(value: unknown, maxChars = 4000): string {
  const str = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  return str.length > maxChars ? `${str.slice(0, maxChars)}\n... [truncated]` : str;
}

export async function POST(request: Request) {
  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  const rate = checkRateLimit(`plugin:${clientIp}`, 20, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Rate limit exceeded. Retry in ${rate.retryAfterSec}s.` },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfterSec) } },
    );
  }

  const contentLength = Number(request.headers.get('content-length') ?? '0');
  if (Number.isFinite(contentLength) && contentLength > 16_384) {
    return NextResponse.json({ error: 'Request payload too large (max 16 KB).' }, { status: 413 });
  }

  let body: unknown;
  try {
    const rawText = await request.text();
    if (new TextEncoder().encode(rawText).byteLength > 16_384) {
      return NextResponse.json({ error: 'Request payload too large (max 16 KB).' }, { status: 413 });
    }
    body = JSON.parse(rawText);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = ExecutePluginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid plugin request.' },
      { status: 400 },
    );
  }

  const { pluginId, input, customWebhook } = parsed.data;

  // 1. Built-in: Live CVE Lookup (public CIRCL API, strict CVE ID validation)
  if (pluginId === 'cve-lookup') {
    const match = input.match(/CVE-\d{4}-\d{4,7}/i);
    const cveId = (match?.[0] ?? input.trim()).toUpperCase();
    if (!isValidCveId(cveId)) {
      return NextResponse.json(
        { error: 'Provide a valid CVE ID (e.g., CVE-2024-3094).' },
        { status: 400 },
      );
    }

    try {
      const res = await fetch(`https://cve.circl.lu/api/cve/${encodeURIComponent(cveId)}`, {
        signal: AbortSignal.timeout(8000),
        redirect: 'error',
        headers: { 'User-Agent': 'Aegis-Plugin-CVE/1.0' },
        cache: 'no-store',
      });
      if (!res.ok) {
        return NextResponse.json(
          { error: `CVE lookup returned HTTP ${res.status} for ${cveId}.` },
          { status: 502 },
        );
      }
      const data = await res.json();
      if (!data || (typeof data === 'object' && Object.keys(data).length === 0)) {
        return NextResponse.json({
          pluginId,
          ok: true,
          summary: `No public record found for ${cveId}.`,
          data: { cveId, found: false },
        });
      }

      // Support both CVE JSON 5.x (containers.cna) and legacy 4.x formats
      const cna = data?.containers?.cna;
      const summary =
        cna?.descriptions?.[0]?.value ??
        data?.summary ??
        'No summary provided.';
      const cvssMetric =
        cna?.metrics?.[0]?.cvssV3_1 ??
        cna?.metrics?.[0]?.cvssV3_0 ??
        null;
      const score = cvssMetric?.baseScore ?? data?.cvss ?? null;
      const severity = cvssMetric?.baseSeverity ?? (score !== null ? (score >= 9 ? 'CRITICAL' : score >= 7 ? 'HIGH' : score >= 4 ? 'MEDIUM' : 'LOW') : 'UNKNOWN');
      const published = data?.cveMetadata?.datePublished ?? data?.Published ?? null;
      const affected = Array.isArray(cna?.affected)
        ? cna.affected
            .slice(0, 6)
            .map((a: { vendor?: string; product?: string }) =>
              [a.vendor, a.product].filter(Boolean).join(' '),
            )
            .filter(Boolean)
        : [];

      const textLines = [
        `${cveId} | Severity: ${severity}${score !== null ? ` (CVSS ${score})` : ''}`,
        published ? `Published: ${String(published).slice(0, 10)}` : null,
        `Summary: ${String(summary).slice(0, 600)}`,
        affected.length > 0 ? `Affected: ${affected.join(', ')}` : null,
      ].filter(Boolean);

      return NextResponse.json({
        pluginId,
        ok: true,
        summary: textLines.join('\n'),
        data: { cveId, score, severity, published, affected },
      });
    } catch {
      return NextResponse.json(
        { error: `Unable to reach public CVE database for ${cveId}.` },
        { status: 502 },
      );
    }
  }

  // 2. Built-in: Live RDAP Domain / Public IP Lookup
  if (pluginId === 'rdap-lookup') {
    const cleaned = input.trim().replace(/^https?:\/\//i, '').split('/')[0] ?? '';
    const isIp = isValidPublicIpv4(cleaned);
    const isDomain = isValidDomainName(cleaned);
    if (!isIp && !isDomain) {
      return NextResponse.json(
        { error: 'Provide a valid domain name (e.g., example.com) or public IPv4 address (private IPs blocked).' },
        { status: 400 },
      );
    }

    const rdapUrl = isIp
      ? `https://rdap.org/ip/${encodeURIComponent(cleaned)}`
      : `https://rdap.org/domain/${encodeURIComponent(cleaned)}`;

    try {
      const res = await fetch(rdapUrl, {
        signal: AbortSignal.timeout(8000),
        headers: { 'User-Agent': 'Aegis-Plugin-RDAP/1.0', Accept: 'application/rdap+json, application/json' },
        cache: 'no-store',
      });
      if (!res.ok) {
        return NextResponse.json(
          { error: `RDAP returned HTTP ${res.status} for ${cleaned}.` },
          { status: 502 },
        );
      }
      const data = await res.json();
      const events = Array.isArray(data?.events) ? data.events : [];
      const regEvent = events.find((e: { eventAction?: string }) => e.eventAction === 'registration');
      const expEvent = events.find((e: { eventAction?: string }) => e.eventAction === 'expiration');
      const statusList = Array.isArray(data?.status) ? data.status.slice(0, 6) : [];
      const name = data?.ldhName ?? data?.name ?? data?.handle ?? cleaned;
      const country = data?.country ?? null;
      const lines = [
        `RDAP Target: ${cleaned} (${isIp ? 'IPv4' : 'Domain'})`,
        `Record: ${name}`,
        country ? `Country: ${country}` : null,
        regEvent?.eventDate ? `Registered: ${String(regEvent.eventDate).slice(0, 10)}` : null,
        expEvent?.eventDate ? `Expires: ${String(expEvent.eventDate).slice(0, 10)}` : null,
        statusList.length > 0 ? `Status: ${statusList.join(', ')}` : null,
        data?.startAddress && data?.endAddress ? `Range: ${data.startAddress} - ${data.endAddress}` : null,
      ].filter(Boolean);

      return NextResponse.json({
        pluginId,
        ok: true,
        summary: lines.join('\n'),
        data: { target: cleaned, type: isIp ? 'ip' : 'domain', name, country, status: statusList },
      });
    } catch {
      return NextResponse.json(
        { error: `Unable to reach RDAP registry for ${cleaned}.` },
        { status: 502 },
      );
    }
  }

  // 3. Custom User HTTPS Webhook Plugin (requires Clerk sign-in + strict SSRF check)
  if (customWebhook) {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json(
        { error: 'Sign in required to execute custom external webhook plugins.' },
        { status: 401 },
      );
    }
    if (!isSafePublicHttpsUrl(customWebhook.endpointUrl)) {
      return NextResponse.json(
        { error: 'Blocked unsafe plugin URL. Only public HTTPS endpoints on port 443 are permitted.' },
        { status: 400 },
      );
    }

    try {
      // Mitigate DNS rebinding: resolve hostname and ensure every returned IP is public.
      const parsedHookUrl = new URL(customWebhook.endpointUrl);
      const host = parsedHookUrl.hostname.toLowerCase().replace(/^\[|\]$/g, '');
      if (!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) {
        const records = await lookup(host, { all: true, verbatim: true });
        if (records.length === 0) {
          return NextResponse.json(
            { error: 'Webhook hostname could not be resolved.' },
            { status: 400 },
          );
        }
        const hasUnsafeIp = records.some((rec) =>
          rec.family === 6
            ? isPrivateOrReservedIpv6(rec.address)
            : isPrivateOrReservedIpv4(rec.address),
        );
        if (hasUnsafeIp) {
          return NextResponse.json(
            { error: 'Blocked webhook target: hostname resolved to a private or reserved address.' },
            { status: 400 },
          );
        }
      }

      const targetUrl =
        customWebhook.httpMethod === 'GET'
          ? `${customWebhook.endpointUrl}${customWebhook.endpointUrl.includes('?') ? '&' : '?'}q=${encodeURIComponent(input)}`
          : customWebhook.endpointUrl;

      const headers: Record<string, string> = {
        'User-Agent': 'Aegis-Custom-Plugin/1.0',
      };
      if (customWebhook.httpMethod === 'POST') {
        headers['Content-Type'] = 'application/json';
      }

      const res = await fetch(targetUrl, {
        method: customWebhook.httpMethod,
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
        headers,
        body:
          customWebhook.httpMethod === 'POST'
            ? JSON.stringify({ input, source: 'aegis', timestamp: new Date().toISOString() })
            : undefined,
      });

      const respLen = Number(res.headers.get('content-length') ?? '0');
      if (Number.isFinite(respLen) && respLen > 512_000) {
        return NextResponse.json(
          { error: 'Webhook response exceeded the 512 KB safety limit.' },
          { status: 502 },
        );
      }

      const rawText = (await res.text()).slice(0, 512_000);
      if (!res.ok) {
        return NextResponse.json(
          { error: `Webhook plugin returned HTTP ${res.status}.` },
          { status: 502 },
        );
      }

      let formatted = rawText.slice(0, 4000);
      try {
        formatted = truncateJson(JSON.parse(rawText), 4000);
      } catch {
        // plain text response is fine
      }

      return NextResponse.json({
        pluginId,
        ok: true,
        summary: formatted,
      });
    } catch {
      return NextResponse.json(
        { error: 'Custom webhook plugin request failed or timed out.' },
        { status: 502 },
      );
    }
  }

  return NextResponse.json({ error: `Unknown network plugin: ${pluginId}` }, { status: 404 });
}
