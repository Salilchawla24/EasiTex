import { lookup as dnsLookup } from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import type { SupabaseClient } from '@supabase/supabase-js';
import { XMLParser } from 'fast-xml-parser';
import { unstable_cache } from 'next/cache';
import { assertSafePublicDestination, isPrivateIpAddress } from './admin-auth';
import { TEXTILE_FEEDS, type FeedSource } from './default-feeds';
import { safeHttpUrl } from './safe-url';
import { sanitizeText } from './sanitize';
import { getAdminServiceClient, getCacheableServerClient } from './supabase';
import type { FeedTarget, RssFeedRecord, WireCategory } from './types';

export { TEXTILE_FEEDS, type FeedSource };

const EXPLICIT_TEXTILE_PATTERNS: RegExp[] = [
  /\btextiles?\b/i,
  /\bapparel\b/i,
  /\bgarments?\b/i,
  /\bfabrics?\b/i,
  /\bcotton\b/i,
  /\byarns?\b/i,
  /\bmills?\b/i,
  /\bweaving\b/i,
  /\bspinning\b/i,
  /\bdyeing\b/i,
  /\bwet processing\b/i,
  /\bdyehouses?\b/i,
  /\blooms?\b/i,
  /\bknitwear\b/i,
  /\bhandlooms?\b/i,
  /\bfibres?\b/i,
  /\bfibers?\b/i,
  /\btiruppur\b/i,
  /\bsurat\b/i,
  /\bpanipat\b/i,
  /\bfashion supply chain\b/i,
  /\boeko-tex\b/i,
  /\bzdhc\b/i,
  /\bgots\b/i,
];

const COMPLIANCE_SUSTAINABILITY_PATTERNS: RegExp[] = [
  /\bespr\b/i,
  /digital product passport/i,
  /\bdpp\b/i,
  /\becodesign\b/i,
  /traceabilit/i,
  /supply chain/i,
  /custody/i,
  /\bzdhc\b/i,
  /\bmrsl\b/i,
  /\brsl\b/i,
  /\boeko-tex\b/i,
  /\bgots\b/i,
  /\bgrs\b/i,
  /\bbluesign\b/i,
  /\breach\b/i,
  /\bpfas\b/i,
  /\bcsddd\b/i,
  /\bcbam\b/i,
  /\blca\b/i,
  /\bscope\s*[123]\b/i,
  /decarboni/i,
  /\bcarbon\b/i,
  /emissions?/i,
  /net[- ]zero/i,
  /sustainab/i,
  /circular/i,
  /recycl/i,
  /organic cotton/i,
  /wastewater/i,
  /\bzld\b/i,
  /zero liquid discharge/i,
  /effluent/i,
  /\betp\b/i,
  /complian/i,
  /\baudits?\b/i,
  /certif/i,
  /greenwashing/i,
  /\besg\b/i,
  /regulat/i,
  /directive/i,
  /renewable|solar/i,
];

const NOISE_BLOCKLIST = [
  'red carpet',
  'celebrity',
  'kardashian',
  'horoscope',
  'zodiac',
  'bikini',
  'promo code',
  'coupon',
  'black friday deal',
  'cyber monday',
  'skincare',
  'makeup',
  'movie review',
  'memecoin',
  'cryptocurrency',
  'paper mill',
  'steel mill',
  'saw mill',
  'sawmill',
  'flour mill',
  'wind mill',
  'windmill',
  'share price',
  'stock rally',
  'sneaker drop',
  'luxury watch',
  'celebrity style',
  'flagship store',
];

export interface AggregatedExternalNews {
  title: string;
  source_name: string;
  source_url: string;
  category: WireCategory;
  feed_target: FeedTarget;
  image_url?: string;
  published_at: string;
  is_approved: boolean;
}

export interface FeedSyncStatus {
  id?: string;
  label: string;
  url: string;
  ok: boolean;
  itemCount: number;
  error?: string;
}

export interface AggregationReport {
  feedsAttempted: number;
  feedsSucceeded: number;
  feedsFailed: { label: string; reason: string }[];
  feedStatuses: FeedSyncStatus[];
  rawCount: number;
  filteredCount: number;
  items: AggregatedExternalNews[];
}

async function fetchActiveFeedSourcesUncached(client?: SupabaseClient | null): Promise<FeedSource[]> {
  try {
    const sb = client ?? getAdminServiceClient() ?? getCacheableServerClient();
    if (!sb) return TEXTILE_FEEDS;
    let { data, error } = await sb
      .from('rss_feeds')
      .select('id, label, default_source_name, url, feed_target, is_google_news, is_active, skip_keyword_filter')
      .eq('is_active', true)
      .order('created_at', { ascending: true });

    if (error && error.message?.includes('feed_target')) {
      const legacy = await sb
        .from('rss_feeds')
        .select('id, label, default_source_name, url, is_google_news, is_active, skip_keyword_filter')
        .eq('is_active', true)
        .order('created_at', { ascending: true });
      data = (legacy.data ?? []).map((r) => ({ ...r, feed_target: 'wire' as FeedTarget }));
      error = legacy.error;
    }

    if (error || !data || data.length === 0) {
      return TEXTILE_FEEDS;
    }
    return (data as RssFeedRecord[]).map((row) => ({
      id: row.id,
      label: row.label,
      defaultSourceName: row.default_source_name,
      url: row.url,
      feedTarget: row.feed_target === 'owner' ? 'owner' : 'wire',
      isGoogleNews: row.is_google_news,
      skipKeywordFilter: row.skip_keyword_filter,
    }));
  } catch {
    return TEXTILE_FEEDS;
  }
}

const getCachedActiveFeedSources = unstable_cache(
  () => fetchActiveFeedSourcesUncached(null),
  ['active-rss-feeds'],
  { revalidate: 300, tags: ['wire-news'] },
);

export async function getActiveFeedSources(client?: SupabaseClient | null): Promise<FeedSource[]> {
  if (client) return fetchActiveFeedSourcesUncached(client);
  return getCachedActiveFeedSources();
}

function canonicalizeUrl(raw: string): string | null {
  const safe = safeHttpUrl(raw);
  if (!safe) return null;
  try {
    const u = new URL(safe);
    for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid']) {
      u.searchParams.delete(key);
    }
    return u.toString();
  } catch {
    return safe;
  }
}

function normalizeTitleKey(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function splitGoogleNewsTitle(rawTitle: string, xmlSourceName: string | null): { title: string; source: string } {
  const clean = sanitizeText(rawTitle, 290);
  if (xmlSourceName) {
    const suffix = ` - ${xmlSourceName}`;
    if (clean.endsWith(suffix) && clean.length > suffix.length + 10) {
      return { title: clean.slice(0, -suffix.length).trim(), source: xmlSourceName };
    }
  }
  const idx = clean.lastIndexOf(' - ');
  if (idx > 16 && clean.length - idx <= 58) {
    const candidateSource = clean.slice(idx + 3).trim();
    const candidateTitle = clean.slice(0, idx).trim();
    if (candidateSource.length >= 2 && candidateTitle.length >= 12) {
      return { title: candidateTitle, source: xmlSourceName || candidateSource };
    }
  }
  return { title: clean, source: xmlSourceName || 'Textile Trade Wire' };
}

export function classifyTextileHeadline(text: string): WireCategory {
  const lower = text.toLowerCase();
  if (
    /(espr|digital product passport|\bdpp\b|csddd|cbam|regulation|regulatory|directive|customs|policy|reach|legislation|compliance)/.test(
      lower,
    )
  ) {
    return 'Regulations';
  }
  if (/(zdhc|gots|\bgrs\b|oeko-tex|mrsl|\brsl\b|certification|certified|audit|standard 100)/.test(lower)) {
    return 'Certifications';
  }
  if (
    /(sustainab|decarboni|solar|zld|zero liquid|recycl|circular|carbon|emission|scope [123]|water|organic cotton|lca)/.test(
      lower,
    )
  ) {
    return 'Sustainability';
  }
  return 'Textile Industry';
}

export function isTextileRelevant(title: string, snippet = ''): boolean {
  const combined = `${title} ${snippet}`.toLowerCase();
  if (NOISE_BLOCKLIST.some((noise) => combined.includes(noise))) {
    return false;
  }
  const hasTextile = EXPLICIT_TEXTILE_PATTERNS.some((pattern) => pattern.test(combined));
  if (!hasTextile) return false;
  return COMPLIANCE_SUSTAINABILITY_PATTERNS.some((pattern) => pattern.test(combined));
}

function extractText(val: unknown): string {
  if (typeof val === 'string') return val;
  if (val && typeof val === 'object') {
    const rec = val as Record<string, unknown>;
    if (typeof rec['#text'] === 'string') return rec['#text'];
  }
  return '';
}

function extractLink(item: Record<string, unknown>): string {
  const raw = item.link;
  if (typeof raw === 'string') return raw;
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (entry && typeof entry === 'object' && typeof (entry as Record<string, unknown>)['@_href'] === 'string') {
        return String((entry as Record<string, unknown>)['@_href']);
      }
    }
  }
  if (raw && typeof raw === 'object') {
    const rec = raw as Record<string, unknown>;
    if (typeof rec['@_href'] === 'string') return rec['@_href'];
    if (typeof rec['#text'] === 'string') return rec['#text'];
  }
  return '';
}

function extractMediaImage(item: Record<string, unknown>): string | undefined {
  const candidates: unknown[] = [item.enclosure, item['media:content'], item['media:thumbnail']];
  for (const cand of candidates) {
    const entries = Array.isArray(cand) ? cand : [cand];
    for (const entry of entries) {
      if (entry && typeof entry === 'object') {
        const rec = entry as Record<string, unknown>;
        const rawUrl =
          typeof rec['@_url'] === 'string'
            ? rec['@_url']
            : typeof rec.url === 'string'
              ? rec.url
              : null;
        const type = typeof rec['@_type'] === 'string' ? rec['@_type'] : '';
        if (rawUrl && (!type || type.startsWith('image/'))) {
          const safe = safeHttpUrl(rawUrl);
          if (safe) return safe;
        }
      }
    }
  }
  return undefined;
}

const MAX_FEED_BYTES = 2 * 1024 * 1024; // 2 MB cap per RSS feed fetch
const MAX_REDIRECT_HOPS = 3;

const ssrfSafeLookup: http.RequestOptions['lookup'] = (hostname, options, callback) => {
  const opts = typeof options === 'object' && options !== null ? options : {};
  dnsLookup(hostname, { ...opts, all: true }, (err, addresses) => {
    if (err) {
      callback(err, '', 4);
      return;
    }
    const list = Array.isArray(addresses) ? addresses : [];
    const safe = list.filter((entry) => !isPrivateIpAddress(entry.address));
    if (safe.length === 0) {
      callback(new Error('Blocked private DNS resolution'), '', 4);
      return;
    }
    if (opts.all) {
      (callback as unknown as (e: NodeJS.ErrnoException | null, addrs: typeof safe) => void)(null, safe);
      return;
    }
    callback(null, safe[0].address, safe[0].family);
  });
};

function requestPinnedPublicUrl(
  targetUrl: string,
  signal: AbortSignal,
): Promise<{ status: number; location?: string; contentLength: number; body: Buffer }> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new Error('Request aborted'));
      return;
    }

    const parsed = new URL(targetUrl);
    const transport = parsed.protocol === 'https:' ? https : http;
    let settled = false;

    const finishError = (err: unknown) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', onAbort);
      reject(err instanceof Error ? err : new Error(String(err)));
    };

    const req = transport.request(
      parsed,
      {
        method: 'GET',
        lookup: ssrfSafeLookup,
        headers: {
          'User-Agent': 'EasiTex-Intelligence-Bot/1.0 (+https://www.easitex.online)',
          Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const locationHeader = res.headers.location;
        const location = Array.isArray(locationHeader) ? locationHeader[0] : locationHeader;
        const contentLength = Number(res.headers['content-length'] ?? '0');

        if (status >= 300 && status < 400) {
          res.resume();
          if (settled) return;
          settled = true;
          signal.removeEventListener('abort', onAbort);
          resolve({ status, location, contentLength: 0, body: Buffer.alloc(0) });
          return;
        }

        if (Number.isFinite(contentLength) && contentLength > MAX_FEED_BYTES) {
          res.destroy();
          finishError(new Error('Feed response exceeded size limit'));
          return;
        }

        const chunks: Buffer[] = [];
        let totalBytes = 0;

        res.on('data', (chunk: Buffer | string) => {
          const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          totalBytes += buf.byteLength;
          if (totalBytes > MAX_FEED_BYTES) {
            res.destroy();
            finishError(new Error('Feed response exceeded size limit'));
            return;
          }
          chunks.push(buf);
        });

        res.on('end', () => {
          if (settled) return;
          settled = true;
          signal.removeEventListener('abort', onAbort);
          resolve({
            status,
            location,
            contentLength,
            body: Buffer.concat(chunks),
          });
        });

        res.on('error', finishError);
      },
    );

    const onAbort = () => {
      req.destroy(new Error('Feed fetch timed out'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
    req.on('error', finishError);
    req.end();
  });
}

async function fetchSafeXml(feedUrl: string, signal: AbortSignal): Promise<string> {
  let currentUrl = feedUrl;

  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop += 1) {
    const isSafe = await assertSafePublicDestination(currentUrl);
    if (!isSafe) {
      throw new Error('Blocked unsafe feed destination');
    }

    const res = await requestPinnedPublicUrl(currentUrl, signal);

    if (res.status >= 300 && res.status < 400) {
      if (!res.location) throw new Error('Redirect without location');
      currentUrl = new URL(res.location, currentUrl).toString();
      continue;
    }

    if (res.status < 200 || res.status >= 300) {
      throw new Error(`HTTP ${res.status}`);
    }

    if (res.body.byteLength > MAX_FEED_BYTES) {
      throw new Error('Feed response exceeded size limit');
    }

    return new TextDecoder('utf-8').decode(res.body);
  }

  throw new Error('Too many redirects');
}

export async function fetchSingleFeed(feed: FeedSource): Promise<AggregatedExternalNews[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);

  try {
    const xml = await fetchSafeXml(feed.url, controller.signal);
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
      trimValues: true,
      processEntities: false,
    });
    const parsed = parser.parse(xml) as Record<string, unknown>;

    const rssChannel = (parsed.rss as Record<string, unknown> | undefined)?.channel as
      | Record<string, unknown>
      | undefined;
    const atomFeed = parsed.feed as Record<string, unknown> | undefined;

    const rawItems = rssChannel?.item ?? atomFeed?.entry ?? [];
    const list = (Array.isArray(rawItems) ? rawItems : [rawItems]).filter(
      (x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'),
    );

    const out: AggregatedExternalNews[] = [];
    for (const item of list) {
      const rawTitle = extractText(item.title);
      const rawUrl = extractLink(item);
      const url = canonicalizeUrl(rawUrl);
      if (!rawTitle || !url) continue;

      const xmlSource = sanitizeText(extractText(item.source), 80) || null;
      const { title, source } = feed.isGoogleNews
        ? splitGoogleNewsTitle(rawTitle, xmlSource)
        : { title: sanitizeText(rawTitle, 280), source: xmlSource || feed.defaultSourceName };

      if (title.length < 10) continue;

      const snippet = sanitizeText(
        extractText(item.description) || extractText(item.summary),
        320,
      );
      if (!feed.skipKeywordFilter && !isTextileRelevant(title, snippet)) continue;

      const rawDate = extractText(item.pubDate) || extractText(item.published) || extractText(item.updated);
      const parsedDate = rawDate ? new Date(rawDate) : new Date();
      const published_at = Number.isNaN(parsedDate.getTime())
        ? new Date().toISOString()
        : parsedDate.toISOString();

      const category = classifyTextileHeadline(`${title} ${snippet}`);
      const image_url = extractMediaImage(item);

      out.push({
        title,
        source_name: source,
        source_url: url,
        category,
        feed_target: feed.feedTarget === 'owner' ? 'owner' : 'wire',
        ...(image_url ? { image_url } : {}),
        published_at,
        is_approved: true,
      });
    }
    return out;
  } finally {
    clearTimeout(timer);
  }
}

export async function aggregateTextileNews(client?: SupabaseClient | null): Promise<AggregationReport> {
  const feeds = await getActiveFeedSources(client);
  const settled = await Promise.allSettled(feeds.map((f) => fetchSingleFeed(f)));

  let feedsSucceeded = 0;
  const feedsFailed: { label: string; reason: string }[] = [];
  const feedStatuses: FeedSyncStatus[] = [];
  const allItems: AggregatedExternalNews[] = [];

  settled.forEach((result, idx) => {
    const feed = feeds[idx];
    if (result.status === 'fulfilled') {
      feedsSucceeded += 1;
      allItems.push(...result.value);
      feedStatuses.push({
        ...(feed.id ? { id: feed.id } : {}),
        label: feed.label,
        url: feed.url,
        ok: true,
        itemCount: result.value.length,
      });
    } else {
      const reason = result.reason instanceof Error ? result.reason.message : 'Feed fetch failed';
      feedsFailed.push({
        label: feed.label,
        reason,
      });
      feedStatuses.push({
        ...(feed.id ? { id: feed.id } : {}),
        label: feed.label,
        url: feed.url,
        ok: false,
        itemCount: 0,
        error: reason,
      });
    }
  });

  // Sort newest first and deduplicate by canonical URL + normalized title
  allItems.sort((a, b) => new Date(b.published_at).getTime() - new Date(a.published_at).getTime());

  const seenUrls = new Set<string>();
  const seenTitles = new Set<string>();
  const deduped: AggregatedExternalNews[] = [];

  for (const item of allItems) {
    const titleKey = normalizeTitleKey(item.title);
    if (seenUrls.has(item.source_url) || seenTitles.has(titleKey)) continue;
    seenUrls.add(item.source_url);
    seenTitles.add(titleKey);
    deduped.push(item);
  }

  return {
    feedsAttempted: feeds.length,
    feedsSucceeded,
    feedsFailed,
    feedStatuses,
    rawCount: allItems.length,
    filteredCount: deduped.length,
    items: deduped.slice(0, 60),
  };
}
