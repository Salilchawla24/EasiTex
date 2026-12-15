import { getExternalNews, getOwnerFeedExternalItems, getPublishedArticles } from './articles';
import { createCorsPreflightResponse, getCorsHeaders } from './cors';
import { checkRateLimit, getClientIp, rateLimitHeaders } from './rate-limit';
import { buildOutboundRss, buildWireRss } from './rss';
import { buildUnifiedFeedItems, renderRssFeedHtml } from './rss-html';
import { SEED_ARTICLES, SEED_EXTERNAL_NEWS } from './seed';
import { SITE } from './site';

const BASE_FEED_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store, max-age=0',
  'X-Content-Type-Options': 'nosniff',
  Vary: 'Accept, Origin, Sec-Fetch-Dest, Sec-Fetch-Mode',
};

const HTML_FEED_SECURITY_HEADERS: Record<string, string> = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

export function createRssOptionsResponse(req: Request) {
  return createCorsPreflightResponse(req, 'GET, HEAD, OPTIONS', false);
}

function checkFeedRateLimit(req?: Request) {
  if (!req) return null;
  const ip = getClientIp(req);
  const result = checkRateLimit(`rss-feed:${ip}`, { limit: 60, windowMs: 60 * 1000 });
  if (!result.allowed) {
    return new Response('Too many requests. Please try again later.', {
      status: 429,
      headers: {
        ...BASE_FEED_HEADERS,
        ...getCorsHeaders(req, 'GET, HEAD, OPTIONS'),
        ...rateLimitHeaders(result),
        'Content-Type': 'text/plain; charset=utf-8',
      },
    });
  }
  return null;
}

/**
 * Serves a readable HTML view only for interactive browser document navigations
 * (unless `?format=xml` or `?raw=1` is requested). RSS readers, `curl`, and
 * `fetch()` callers receive standard RSS 2.0 XML.
 */
export function wantsHtmlFeedView(req?: Request): boolean {
  if (!req) return false;
  try {
    const url = new URL(req.url);
    const format = url.searchParams.get('format')?.toLowerCase();
    if (format === 'xml' || url.searchParams.get('raw') === '1') return false;
    if (format === 'html') return true;
  } catch {
    // Ignore malformed URLs and fall back to header inspection.
  }

  const accept = (req.headers.get('accept') ?? '').toLowerCase();
  const secFetchDest = (req.headers.get('sec-fetch-dest') ?? '').toLowerCase();
  const secFetchMode = (req.headers.get('sec-fetch-mode') ?? '').toLowerCase();

  return (
    accept.includes('text/html') &&
    (secFetchDest === 'document' || secFetchMode === 'navigate')
  );
}

export async function createOutboundRssResponse(
  selfPath: '/rss.xml' | '/api/rss/outbound',
  req?: Request,
) {
  const limited = checkFeedRateLimit(req);
  if (limited) return limited;

  let articles = SEED_ARTICLES.filter((a) => a.published).slice(0, 20);
  let ownerWireItems = SEED_EXTERNAL_NEWS.filter((item) => item.feed_target === 'owner');
  try {
    [articles, ownerWireItems] = await Promise.all([
      getPublishedArticles(20),
      getOwnerFeedExternalItems(30),
    ]);
  } catch (err) {
    console.error(`${selfPath} fallback activated:`, err instanceof Error ? err.message : err);
  }

  if (wantsHtmlFeedView(req)) {
    const html = renderRssFeedHtml({
      badge: '02 · Owner Editorial Feed · RSS 2.0',
      title: `${SITE.name} — Owner Editorial & Compliance Feed`,
      description:
        'Original sustainability insights, compliance briefs, and owner-curated dispatches from EasiTex.',
      selfPath,
      items: buildUnifiedFeedItems(articles, ownerWireItems),
    });
    return new Response(html, {
      headers: {
        ...BASE_FEED_HEADERS,
        ...HTML_FEED_SECURITY_HEADERS,
        'Content-Type': 'text/html; charset=utf-8',
      },
    });
  }

  return new Response(buildOutboundRss(articles, ownerWireItems, selfPath), {
    headers: {
      ...BASE_FEED_HEADERS,
      ...getCorsHeaders(req, 'GET, HEAD, OPTIONS'),
      'Content-Type': 'application/xml; charset=utf-8',
    },
  });
}

export async function createWireRssResponse(req?: Request) {
  const limited = checkFeedRateLimit(req);
  if (limited) return limited;

  let items = SEED_EXTERNAL_NEWS;
  try {
    items = await getExternalNews(50);
  } catch (err) {
    console.error('rss-wire.xml fallback activated:', err instanceof Error ? err.message : err);
  }

  if (wantsHtmlFeedView(req)) {
    const html = renderRssFeedHtml({
      badge: '01 · Inbound Live Wire · RSS 2.0',
      title: `${SITE.name} — Global Textile Wire`,
      description:
        'Curated global and Indian sustainable textile industry news wire aggregated in real time by EasiTex.',
      selfPath: '/rss-wire.xml',
      items: buildUnifiedFeedItems([], items),
    });
    return new Response(html, {
      headers: {
        ...BASE_FEED_HEADERS,
        ...HTML_FEED_SECURITY_HEADERS,
        'Content-Type': 'text/html; charset=utf-8',
      },
    });
  }

  return new Response(buildWireRss(items), {
    headers: {
      ...BASE_FEED_HEADERS,
      ...getCorsHeaders(req, 'GET, HEAD, OPTIONS'),
      'Content-Type': 'application/xml; charset=utf-8',
    },
  });
}
