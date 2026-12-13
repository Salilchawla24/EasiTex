'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import ArchiveExplorer from '@/components/ArchiveExplorer';
import { formatDate, formatTimeAgo } from '@/lib/format';
import { safeHttpUrl } from '@/lib/safe-url';
import { decodeHtmlEntities } from '@/lib/sanitize';
import type { Article, ExternalNewsItem } from '@/lib/types';

export type KnowledgeFeedTab = 'all' | 'briefs' | 'wire';

const FEED_TABS: { id: KnowledgeFeedTab; label: string }[] = [
  { id: 'all', label: 'All Dispatches' },
  { id: 'briefs', label: 'EasiTex Briefs' },
  { id: 'wire', label: 'Industry Wire' },
];

type UnifiedCard =
  | {
      key: string;
      kind: 'article';
      ts: number;
      category: string;
      timeLabel: string;
      title: string;
      summary?: string;
      href: string;
      external: false;
      metaFooter: string;
    }
  | {
      key: string;
      kind: 'external';
      ts: number;
      category: string;
      timeLabel: string;
      title: string;
      href: string;
      external: true;
      metaFooter: string;
    };

export default function KnowledgeHubWorkspace({
  articles,
  wireItems,
  ownerWireItems = [],
  initialQuery = '',
  initialFeed = 'all',
}: {
  articles: Article[];
  wireItems: ExternalNewsItem[];
  ownerWireItems?: ExternalNewsItem[];
  initialQuery?: string;
  initialFeed?: KnowledgeFeedTab;
}) {
  const [selectedTab, setSelectedTab] = useState<KnowledgeFeedTab>(initialFeed);

  function selectTab(tab: KnowledgeFeedTab) {
    setSelectedTab(tab);
    try {
      const url = new URL(window.location.href);
      if (tab === 'all') {
        url.searchParams.delete('feed');
      } else {
        url.searchParams.set('feed', tab === 'briefs' ? 'owner' : 'wire');
      }
      window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    } catch {
      // Ignore history errors
    }
  }

  const briefsList = useMemo<UnifiedCard[]>(() => {
    const out: UnifiedCard[] = [];

    for (const a of articles) {
      const iso = a.published_at ?? a.created_at;
      out.push({
        key: `art-${a.id}`,
        kind: 'article',
        ts: new Date(iso).getTime() || 0,
        category: a.category,
        timeLabel: formatDate(a.published_at ?? a.created_at),
        title: decodeHtmlEntities(a.title),
        summary: a.summary ? decodeHtmlEntities(a.summary) : undefined,
        href: `/knowledge-hub/${encodeURIComponent(a.slug)}`,
        external: false,
        metaFooter: `${a.author_name} · ${a.read_time_minutes} min read`,
      });
    }

    for (const item of ownerWireItems) {
      const href = safeHttpUrl(item.source_url);
      if (!href) continue;
      out.push({
        key: `own-${item.id}`,
        kind: 'external',
        ts: new Date(item.published_at).getTime() || 0,
        category: item.category,
        timeLabel: formatTimeAgo(item.published_at),
        title: decodeHtmlEntities(item.title),
        href,
        external: true,
        metaFooter: decodeHtmlEntities(item.source_name),
      });
    }

    return out.sort((a, b) => b.ts - a.ts);
  }, [articles, ownerWireItems]);

  const wireList = useMemo<UnifiedCard[]>(() => {
    const out: UnifiedCard[] = [];
    for (const item of wireItems) {
      const href = safeHttpUrl(item.source_url);
      if (!href) continue;
      out.push({
        key: `wire-${item.id}`,
        kind: 'external',
        ts: new Date(item.published_at).getTime() || 0,
        category: item.category,
        timeLabel: formatTimeAgo(item.published_at),
        title: decodeHtmlEntities(item.title),
        href,
        external: true,
        metaFooter: decodeHtmlEntities(item.source_name),
      });
    }
    return out.sort((a, b) => b.ts - a.ts);
  }, [wireItems]);

  const visibleItems = useMemo<UnifiedCard[]>(() => {
    if (selectedTab === 'briefs') return briefsList;
    if (selectedTab === 'wire') return wireList;
    return [...briefsList, ...wireList].sort((a, b) => b.ts - a.ts);
  }, [selectedTab, briefsList, wireList]);

  return (
    <div>
      {/* 1. TOP: Knowledge Hub Header + Searchable Research Archive */}
      <section className="border-b border-rule bg-ivory py-10 sm:py-14 lg:py-16">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-10">
          <div className="max-w-3xl">
            <p className="text-[11px] font-semibold tracking-micro uppercase text-forest">
              EasiTex Knowledge Hub
            </p>
            <h1 className="mt-2 font-serif text-3xl font-bold leading-[1.12] tracking-editorial text-ink sm:text-4xl lg:text-5xl">
              Textile Sustainability Research &amp; Briefings
            </h1>
            <p className="mt-3 max-w-2xl text-base leading-relaxed text-charcoal">
              Search verified dispatches across EU ESPR regulations, wet-processing decarbonization, certification matrices, and fibre traceability technology.
            </p>
          </div>
        </div>
      </section>

      <section id="original-briefs" className="border-b border-ink/15 bg-sagemist py-12 sm:py-16 lg:py-20">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-10">
          <div className="mb-6 border-b border-ink/15 pb-4">
            <p className="text-[11px] font-semibold tracking-micro uppercase text-forest">
              EasiTex Original
            </p>
            <h2 className="mt-1 font-serif text-2xl font-bold tracking-editorial text-ink sm:text-3xl">
              Research &amp; Compliance Briefings
            </h2>
          </div>
          <ArchiveExplorer articles={articles} initialQuery={initialQuery} />
        </div>
      </section>

      {/* 2. EDITORIAL DISPATCHES & INDUSTRY WIRE */}
      <section id="textile-wire" className="bg-ivory py-12 sm:py-16 lg:py-20">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-10">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-0">
            <div
              role="tablist"
              aria-label="Filter dispatches"
              className="flex flex-wrap items-center gap-x-7 gap-y-2"
            >
              {FEED_TABS.map((tab) => {
                const active = selectedTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => selectTab(tab.id)}
                    className={`-mb-px min-h-[42px] border-b-2 pb-2.5 text-xs tracking-micro uppercase transition-colors ${
                      active
                        ? 'border-forest font-bold text-forest'
                        : 'border-transparent font-medium text-charcoal/75 hover:text-ink'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <a
              href={selectedTab === 'wire' ? '/rss-wire.xml' : '/rss.xml'}
              aria-label="Subscribe via RSS XML feed"
              className="mb-2.5 inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-micro uppercase text-muted transition-colors hover:text-forest"
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M4 11a9 9 0 0 1 9 9" />
                <path d="M4 4a16 16 0 0 1 16 16" />
                <circle cx="5" cy="19" r="1" />
              </svg>
              <span>RSS</span>
            </a>
          </div>

          {visibleItems.length === 0 ? (
            <div className="mt-8 border border-rule bg-paper px-6 py-12 text-center text-sm text-muted">
              {selectedTab === 'briefs'
                ? 'No EasiTex briefs have been published yet.'
                : 'No verified textile sustainability dispatches available right now.'}
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-1 gap-x-8 gap-y-9 md:grid-cols-2 lg:grid-cols-3">
              {visibleItems.map((item) => (
                <article
                  key={item.key}
                  className="group flex h-full flex-col border-t border-rule pt-5"
                >
                  <p className="text-[10px] font-semibold tracking-micro uppercase text-muted">
                    <span className="text-forest">{item.category}</span>
                    {' · '}
                    <time>{item.timeLabel}</time>
                  </p>

                  <h3 className="mt-2.5 font-serif text-lg font-bold leading-snug tracking-editorial text-ink sm:text-xl">
                    {item.external ? (
                      <a
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="transition-colors hover:text-forest"
                      >
                        {item.title}
                      </a>
                    ) : (
                      <Link href={item.href} className="transition-colors hover:text-forest">
                        {item.title}
                      </Link>
                    )}
                  </h3>

                  {item.kind === 'article' && item.summary && (
                    <p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-charcoal">
                      {item.summary}
                    </p>
                  )}

                  <div className="mt-auto flex items-center justify-between gap-3 pt-4 text-xs">
                    <span className="truncate text-muted">{item.metaFooter}</span>
                    {item.external ? (
                      <a
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 text-[11px] font-bold tracking-micro uppercase text-forest hover:underline"
                      >
                        Read ↗
                      </a>
                    ) : (
                      <Link
                        href={item.href}
                        className="shrink-0 text-[11px] font-bold tracking-micro uppercase text-forest hover:underline"
                      >
                        Read →
                      </Link>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
