import { formatDate } from './format';
import { safeHttpUrl } from './safe-url';
import { decodeHtmlEntities } from './sanitize';
import { SITE } from './site';
import type { Article, ExternalNewsItem } from './types';

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface FeedViewItem {
  kind: 'original' | 'wire';
  title: string;
  url: string;
  category: string;
  sourceLabel: string;
  publishedAt: string;
  ts: number;
  summary: string;
}

export function buildUnifiedFeedItems(
  articles: Article[],
  externalItems: ExternalNewsItem[],
): FeedViewItem[] {
  const items: FeedViewItem[] = [];

  for (const a of articles) {
    const link = `${SITE.url}/knowledge-hub/${encodeURIComponent(a.slug)}`;
    const iso = a.published_at ?? a.created_at;
    const ts = new Date(iso).getTime();
    const attribution = a.source_attribution
      ? `${a.author_name} (${a.source_attribution})`
      : a.author_name;

    items.push({
      kind: 'original',
      title: decodeHtmlEntities(a.title),
      url: link,
      category: a.category,
      sourceLabel: `EasiTex Original · ${attribution}`,
      publishedAt: iso,
      ts: Number.isNaN(ts) ? 0 : ts,
      summary: decodeHtmlEntities(a.summary),
    });
  }

  for (const item of externalItems) {
    const safeUrl = safeHttpUrl(item.source_url);
    if (!safeUrl) continue;
    const ts = new Date(item.published_at).getTime();
    const cleanSource = decodeHtmlEntities(item.source_name);

    items.push({
      kind: 'wire',
      title: decodeHtmlEntities(item.title),
      url: safeUrl,
      category: item.category,
      sourceLabel: cleanSource,
      publishedAt: item.published_at,
      ts: Number.isNaN(ts) ? 0 : ts,
      summary: `${item.category} dispatch curated by EasiTex from ${cleanSource}.`,
    });
  }

  items.sort((a, b) => b.ts - a.ts);
  return items;
}

export function renderRssFeedHtml({
  badge,
  title,
  description,
  selfPath,
  items,
}: {
  badge: string;
  title: string;
  description: string;
  selfPath: '/rss.xml' | '/api/rss/outbound' | '/rss-wire.xml';
  items: FeedViewItem[];
}): string {
  const feedUrl = `${SITE.url}${selfPath}`;
  const rawXmlHref = `${selfPath}?format=xml`;
  const lastBuilt = new Date().toUTCString();

  const itemsHtml =
    items.length === 0
      ? `<div class="empty">
          <p>No dispatches are currently available in this feed. Check back shortly or browse the <a href="/knowledge-hub">EasiTex Knowledge Hub</a>.</p>
        </div>`
      : items
          .map((item) => {
            const badgeClass = item.kind === 'original' ? 'pill pill-original' : 'pill pill-wire';
            const dateStr = formatDate(item.publishedAt) || new Date(item.ts || Date.now()).toUTCString();
            const isExternal = item.kind === 'wire';
            const linkAttrs = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';

            return `<article class="item${item.kind === 'original' ? ' item-original' : ''}">
          <div class="meta">
            <span class="${badgeClass}">${escapeHtml(item.sourceLabel)}</span>
            <span class="cat">${escapeHtml(item.category)}</span>
            <span class="dot">&bull;</span>
            <time datetime="${escapeHtml(item.publishedAt)}">${escapeHtml(dateStr)}</time>
          </div>
          <h2><a href="${escapeHtml(item.url)}"${linkAttrs}>${escapeHtml(item.title)}</a></h2>
          <p class="summary">${escapeHtml(item.summary)}</p>
        </article>`;
          })
          .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)} | ${escapeHtml(SITE.name)}</title>
  <link rel="alternate" type="application/rss+xml" title="${escapeHtml(title)}" href="${escapeHtml(feedUrl)}" />
  <style>
    :root {
      --ivory: #FAF9F5;
      --paper: #FFFFFF;
      --sagemist: #E8F3EA;
      --sage: #b0deb6;
      --ink: #18181B;
      --charcoal: #27272A;
      --muted: #52525B;
      --rule: #E4E2DA;
      --forest: #14532D;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--ivory);
      color: var(--ink);
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      line-height: 1.6;
    }
    a { color: inherit; }
    .topbar {
      border-bottom: 1px solid var(--rule);
      background: var(--paper);
    }
    .wrap {
      max-width: 960px;
      margin: 0 auto;
      padding: 0 20px;
    }
    .topbar-inner {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 14px 0;
    }
    .brand {
      font-family: Georgia, "Times New Roman", serif;
      font-size: 1.35rem;
      font-weight: 700;
      text-decoration: none;
      letter-spacing: -0.02em;
    }
    .nav-links {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 16px;
      font-size: 0.75rem;
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    .nav-links a {
      text-decoration: none;
      color: var(--charcoal);
    }
    .nav-links a:hover { color: var(--forest); text-decoration: underline; }
    .hero {
      border-bottom: 1px solid var(--rule);
      padding: 36px 0 32px;
    }
    .eyebrow {
      margin: 0;
      font-size: 0.7rem;
      font-weight: 700;
      letter-spacing: 0.09em;
      text-transform: uppercase;
      color: var(--forest);
    }
    h1 {
      margin: 10px 0 12px;
      font-family: Georgia, "Times New Roman", serif;
      font-size: clamp(1.65rem, 3vw, 2.35rem);
      line-height: 1.18;
      letter-spacing: -0.02em;
    }
    .desc {
      margin: 0;
      max-width: 68ch;
      color: var(--charcoal);
      font-size: 0.975rem;
    }
    .feed-box {
      margin-top: 24px;
      background: var(--paper);
      border: 1px solid var(--rule);
      border-left: 3px solid var(--forest);
      padding: 18px 20px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
    }
    .feed-url-label {
      font-size: 0.68rem;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--muted);
      margin: 0 0 4px;
    }
    .feed-url {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 0.875rem;
      font-weight: 600;
      color: var(--ink);
      word-break: break-all;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 38px;
      padding: 0 18px;
      border-radius: 999px;
      font-size: 0.72rem;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      text-decoration: none;
      cursor: pointer;
      border: 1px solid var(--forest);
      background: var(--forest);
      color: #FFFFFF;
    }
    .btn:hover { background: var(--ink); border-color: var(--ink); }
    .btn-outline {
      background: var(--paper);
      color: var(--ink);
      border-color: var(--rule);
    }
    .btn-outline:hover {
      background: var(--sagemist);
      border-color: var(--forest);
      color: var(--forest);
    }
    .stats {
      margin-top: 14px;
      font-size: 0.75rem;
      color: var(--muted);
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
    }
    .list {
      padding: 20px 0 56px;
    }
    .item {
      background: var(--paper);
      border: 1px solid var(--rule);
      padding: 20px 22px;
      margin-bottom: 14px;
    }
    .item-original {
      border-left: 3px solid var(--forest);
    }
    .meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      font-size: 0.68rem;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--muted);
    }
    .pill {
      padding: 3px 9px;
      font-size: 0.66rem;
    }
    .pill-original {
      background: rgba(176, 222, 182, 0.55);
      color: var(--forest);
    }
    .pill-wire {
      background: var(--ivory);
      border: 1px solid var(--rule);
      color: var(--muted);
    }
    .cat { color: var(--forest); }
    .item h2 {
      margin: 10px 0 8px;
      font-family: Georgia, "Times New Roman", serif;
      font-size: 1.2rem;
      line-height: 1.32;
    }
    .item h2 a { text-decoration: none; }
    .item h2 a:hover { color: var(--forest); text-decoration: underline; }
    .summary {
      margin: 0;
      font-size: 0.9rem;
      color: var(--charcoal);
    }
    .empty {
      background: var(--paper);
      border: 1px solid var(--rule);
      padding: 28px;
      color: var(--muted);
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="wrap topbar-inner">
      <a class="brand" href="/">EasiTex</a>
      <nav class="nav-links" aria-label="Feed navigation">
        <a href="/knowledge-hub">Knowledge Hub</a>
        <a href="/rss-feeds">RSS Integration Guide</a>
        <a href="${escapeHtml(rawXmlHref)}">Raw XML &lt;/&gt;</a>
      </nav>
    </div>
  </header>

  <section class="hero">
    <div class="wrap">
      <p class="eyebrow">${escapeHtml(badge)}</p>
      <h1>${escapeHtml(title)}</h1>
      <p class="desc">${escapeHtml(description)}</p>

      <div class="feed-box">
        <div>
          <p class="feed-url-label">RSS 2.0 Syndication Endpoint</p>
          <div class="feed-url" id="rss-feed-url">${escapeHtml(feedUrl)}</div>
        </div>
        <div class="actions">
          <button type="button" class="btn" id="copy-feed-btn" data-self-path="${escapeHtml(selfPath)}">Copy Feed URL</button>
          <a class="btn btn-outline" href="${escapeHtml(rawXmlHref)}">View Raw XML</a>
        </div>
      </div>

      <div class="stats">
        <span><strong>${items.length}</strong> curated items</span>
        <span>&bull;</span>
        <span>Last built: ${escapeHtml(lastBuilt)}</span>
        <span>&bull;</span>
        <span>Readable preview for browsers; RSS readers &amp; <code>fetch()</code> automatically receive standard RSS 2.0 XML.</span>
      </div>
    </div>
  </section>

  <main class="wrap list">
    ${itemsHtml}
  </main>

  <script src="/js/rss-preview.js" defer></script>
</body>
</html>
`;
}
