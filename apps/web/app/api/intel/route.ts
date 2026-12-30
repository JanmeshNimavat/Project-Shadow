import { NextResponse } from 'next/server';
import Parser from 'rss-parser';
import { extractIOCs } from '@repo/shared';
import { checkRateLimitAsync, getClientIp } from '../../../lib/rateLimit';

export type IntelItem = {
  id: string;
  title: string;
  link: string;
  source: string;
  publishedAt: string;
  summary: string;
  indicators: string[];
};

// Strict allowlist of reputable public security advisory feeds (prevents SSRF).
const ALLOWED_FEEDS = [
  {
    name: 'CISA Cybersecurity Advisories',
    url: 'https://www.cisa.gov/cybersecurity-advisories/all.xml',
  },
  {
    name: 'BleepingComputer Security',
    url: 'https://www.bleepingcomputer.com/feed/',
  },
] as const;

type CachedIntel = {
  fetchedAt: string;
  expiresAt: number;
  items: IntelItem[];
  sources: { name: string; status: 'ok' | 'error'; count: number }[];
  degraded: boolean;
};

let cache: CachedIntel | null = null;
let lastRefreshAt = 0;
const CACHE_TTL_MS = 5 * 60_000;
const REFRESH_COOLDOWN_MS = 30_000;

function decodeBasicEntities(text: string): string {
  return text
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;|&#8217;|&#8216;/gi, "'")
    .replace(/&#8220;|&#8221;/gi, '"')
    .replace(/&nbsp;/gi, ' ');
}

function stripHtml(text: string): string {
  return decodeBasicEntities(text.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 320);
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function GET(request: Request) {
  const clientIp = getClientIp(request);
  const rate = await checkRateLimitAsync(`intel:${clientIp}`, 15, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Rate limit exceeded. Retry in ${rate.retryAfterSec}s.` },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfterSec) } },
    );
  }

  const { searchParams } = new URL(request.url);
  const wantsRefresh = searchParams.get('refresh') === '1';
  const cooldownActive = Date.now() - lastRefreshAt < REFRESH_COOLDOWN_MS;

  if (cache && ((cache.expiresAt > Date.now() && !wantsRefresh) || cooldownActive)) {
    return NextResponse.json(cache);
  }
  lastRefreshAt = Date.now();

  const parser = new Parser({ timeout: 8000 });
  const allItems: IntelItem[] = [];
  const sources: { name: string; status: 'ok' | 'error'; count: number }[] = [];

  await Promise.all(
    ALLOWED_FEEDS.map(async (feed) => {
      try {
        const res = await fetch(feed.url, {
          signal: AbortSignal.timeout(8000),
          redirect: 'error',
          headers: { 'User-Agent': 'Aegis-ThreatIntel/2.0' },
          cache: 'no-store',
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const feedBytes = Number(res.headers.get('content-length') ?? '0');
        if (Number.isFinite(feedBytes) && feedBytes > 2_000_000) {
          throw new Error('Feed response exceeded 2 MB safety limit');
        }
        const xml = (await res.text()).slice(0, 2_000_000);
        const parsed = await parser.parseString(xml);
        const items = (parsed.items ?? []).slice(0, 12);
        for (const item of items) {
          const title = (item.title ?? '').trim();
          const link = (item.link ?? '').trim();
          if (!title || !isSafeHttpUrl(link)) continue;
          const rawSummary = item.contentSnippet ?? item.content ?? item.summary ?? '';
          const summary = stripHtml(rawSummary);
          const indicators = extractIOCs(`${title} ${summary}`).slice(0, 8);
          allItems.push({
            id: item.guid ?? link,
            title,
            link,
            source: feed.name,
            publishedAt: item.isoDate ?? item.pubDate ?? new Date().toISOString(),
            summary,
            indicators,
          });
        }
        sources.push({ name: feed.name, status: 'ok', count: items.length });
      } catch (err) {
        console.error(`Intel feed fetch failed (${feed.name}):`, err);
        sources.push({ name: feed.name, status: 'error', count: 0 });
      }
    }),
  );

  allItems.sort(
    (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
  );

  const payload: CachedIntel = {
    fetchedAt: new Date().toISOString(),
    expiresAt: Date.now() + CACHE_TTL_MS,
    items: allItems.slice(0, 24),
    sources,
    degraded: sources.some((s) => s.status === 'error'),
  };

  if (allItems.length > 0) {
    cache = payload;
  }

  return NextResponse.json(payload);
}
