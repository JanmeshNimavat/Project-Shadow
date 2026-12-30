/**
 * Validates outbound URLs used by server-side plugins/enrichment to prevent SSRF.
 * Blocks non-HTTPS, credentials in URL, localhost, RFC1918 private ranges,
 * link-local / cloud metadata (169.254.x.x), CGNAT, TEST-NET, multicast,
 * and .local/.internal domains.
 */
export function isPrivateOrReservedIpv4(ip: string): boolean {
  const m = ip.trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return true;
  const o = m.slice(1).map(Number);
  if (o.some((n) => n < 0 || n > 255)) return true;
  const [a, b, c] = o as [number, number, number, number];
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0 && (c === 0 || c === 2)) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113) ||
    a >= 224
  );
}

export function isPrivateOrReservedIpv6(ip: string): boolean {
  const norm = ip.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!norm.includes(':')) return true;
  return (
    norm === '::' ||
    norm === '::1' ||
    norm.startsWith('fe80:') ||
    norm.startsWith('fe9') ||
    norm.startsWith('fea') ||
    norm.startsWith('feb') ||
    norm.startsWith('fc') ||
    norm.startsWith('fd') ||
    norm.startsWith('ff') ||
    norm.startsWith('::ffff:') ||
    norm.startsWith('2001:db8:')
  );
}

export function isSafePublicHttpsUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return false;
  }
  if (url.protocol !== 'https:') return false;
  if (url.username || url.password) return false;
  if (url.port && url.port !== '443') return false;

  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return false;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    return false;
  }

  // Conservatively reject raw IPv6 literals on plugin calls
  if (host.includes(':')) {
    return false;
  }

  // Block private/reserved IPv4 literals
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) {
    return !isPrivateOrReservedIpv4(host);
  }

  return true;
}

export function isValidDomainName(input: string): boolean {
  const d = input.trim().toLowerCase().replace(/\.$/, '');
  if (d.length < 3 || d.length > 253) return false;
  return /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(d);
}

export function isValidPublicIpv4(input: string): boolean {
  if (!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(input.trim())) return false;
  return !isPrivateOrReservedIpv4(input);
}

export function isValidCveId(input: string): boolean {
  return /^CVE-\d{4}-\d{4,7}$/i.test(input.trim());
}
