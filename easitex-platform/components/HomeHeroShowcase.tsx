'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import NewsletterSubscribe from '@/components/NewsletterSubscribe';
import PopularPoll from '@/components/PopularPoll';
import WatchDemoButton from '@/components/WatchDemoButton';
import type { PollRecord } from '@/lib/types';

export interface HeroNewsSlide {
  id: string;
  title: string;
  summary?: string;
  source: string;
  category: string;
  dateLabel: string;
  href: string;
  isExternal: boolean;
}

const DEFAULT_HERO_NEWS: HeroNewsSlide[] = [
  {
    id: 'fallback-1',
    title: 'EU Digital Product Passport Readiness Across Global Textile Export Clusters',
    summary:
      'Preparing Tier-1 to Tier-4 textile suppliers for ESPR machine-readable product data carriers and verifiable chain-of-custody records.',
    source: 'EasiTex Desk',
    category: 'Regulations',
    dateLabel: 'Live Wire',
    href: '/knowledge-hub',
    isExternal: false,
  },
  {
    id: 'fallback-2',
    title: 'Lot-Level Mass Balance & Chemical Traceability Under ZDHC MRSL v3.1',
    summary:
      'Automated wet-processing chemical inventory verification and batch reconciliation for export-ready dye houses.',
    source: 'EasiTex Desk',
    category: 'Sustainability',
    dateLabel: 'Live Wire',
    href: '/compliance-saas',
    isExternal: false,
  },
  {
    id: 'fallback-3',
    title: 'Primary Mill Life Cycle Assessment & Circular Fibre Verification Benchmarks',
    summary:
      'Connecting handheld NIR material verification with ISO 14040 environmental impact metrics across spinning and weaving floors.',
    source: 'EasiTex Desk',
    category: 'Textile Industry',
    dateLabel: 'Live Wire',
    href: '/climate-tech',
    isExternal: false,
  },
];

function SlideLink({
  href,
  isExternal,
  className,
  ariaLabel,
  children,
}: {
  href: string;
  isExternal: boolean;
  className?: string;
  ariaLabel?: string;
  children: ReactNode;
}) {
  if (isExternal) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={ariaLabel}
        className={className}
      >
        {children}
      </a>
    );
  }
  return (
    <Link href={href} aria-label={ariaLabel} className={className}>
      {children}
    </Link>
  );
}

export default function HomeHeroShowcase({
  slides = DEFAULT_HERO_NEWS,
  poll = null,
  pollIsLive = false,
}: {
  slides?: HeroNewsSlide[];
  poll?: PollRecord | null;
  pollIsLive?: boolean;
}) {
  const items = slides.length > 0 ? slides.slice(0, 3) : DEFAULT_HERO_NEWS;
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (items.length <= 1 || paused) return;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % items.length);
    }, 7000);

    return () => window.clearInterval(timer);
  }, [items.length, paused]);

  const safeIndex = activeIndex % items.length;
  const current = items[safeIndex];

  return (
    <section
      className="relative border-b border-rule bg-ivory pb-10 pt-6 sm:pb-12 sm:pt-8 lg:pb-14 lg:pt-10"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-10">
        {/* SVG clipPath for the smooth bottom-left concave cutout on desktop */}
        <svg className="pointer-events-none absolute h-0 w-0 overflow-hidden" aria-hidden="true">
          <defs>
            <clipPath id="easitex-hero-notch" clipPathUnits="objectBoundingBox">
              <path d="M 0.045,0 L 0.955,0 Q 1,0 1,0.055 L 1,0.945 Q 1,1 0.955,1 L 0.255,1 Q 0.21,1 0.21,0.945 L 0.21,0.805 C 0.21,0.705 0.16,0.655 0.085,0.61 C 0.025,0.575 0,0.535 0,0.46 L 0,0.055 Q 0,0 0.045,0 Z" />
            </clipPath>
          </defs>
        </svg>

        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-8 xl:gap-10">
          {/* LEFT COLUMN: Editorial Headline + CTA + Optional Popular Poll */}
          <div
            className={`flex flex-col gap-6 lg:col-span-5 ${
              poll ? 'justify-between' : 'justify-center'
            }`}
          >
            <div>
              <h1 className="font-serif text-2xl font-bold leading-[1.18] tracking-[-0.02em] text-ink sm:text-3xl lg:text-[2.1rem] xl:text-[2.35rem]">
                Transparent, Compliant &amp; Sustainable Textiles.
              </h1>

              <p className="mt-3 max-w-sm text-[13px] leading-[1.6] text-charcoal sm:text-sm">
                Textile compliance intelligence, EU DPP readiness, and live trade dispatches.
              </p>

              {/* Primary Pill CTA + Watch Demo */}
              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <Link
                  href="/sustainability-score"
                  className="group inline-flex min-h-[40px] items-center gap-2.5 rounded-full bg-forest py-1 pl-4 pr-1.5 text-[11px] font-semibold tracking-micro uppercase text-white transition-colors hover:bg-ink"
                >
                  <span>Sustainability Score</span>
                  <span
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-paper text-ink transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    aria-hidden="true"
                  >
                    <svg
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M7 17L17 7" />
                      <path d="M7 7h10v10" />
                    </svg>
                  </span>
                </Link>

                <WatchDemoButton
                  label="Tutorial Video"
                  variant="outline"
                  youtubeVideoId="rW5bm285O6w"
                  modalEyebrow="EasiTex Platform Walkthrough"
                  modalTitle="Tutorial Video"
                  className="!min-h-[40px] !gap-2 !px-4 !py-2 !text-[11px]"
                />
              </div>
            </div>

            {/* Bottom-Left Popular Poll (only shown when an active poll exists) */}
            {poll && <PopularPoll initialPoll={poll} isLive={pollIsLive} compact />}
          </div>

          {/* RIGHT COLUMN: Notched Editorial News Showcase Card (News is the Main Highlight) */}
          <div className="flex flex-col justify-between lg:col-span-7">
            <div className="relative flex-1">
              {/* Mobile/Tablet Standard Rounded News Card (< lg) */}
              <div className="flex h-full flex-col justify-between rounded-[24px] border border-rule bg-paper p-5 shadow-sm lg:hidden">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-3">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-micro uppercase text-forest">
                      <span className="inline-block h-1.5 w-1.5 rounded-full bg-forest" aria-hidden="true" />
                      Lead Dispatch · {current.source}
                    </span>
                    <span className="text-[10px] font-semibold tracking-micro uppercase text-muted">
                      {current.category}
                      {current.dateLabel ? ` • ${current.dateLabel}` : ''}
                    </span>
                  </div>

                  <SlideLink
                    href={current.href}
                    isExternal={current.isExternal}
                    className="group mt-4 block"
                  >
                    <h2 className="font-serif text-xl font-bold leading-snug tracking-editorial text-ink transition-colors group-hover:text-forest sm:text-2xl">
                      {current.title}
                    </h2>
                  </SlideLink>

                  {current.summary ? (
                    <p className="mt-2.5 line-clamp-3 text-sm leading-relaxed text-charcoal">
                      {current.summary}
                    </p>
                  ) : (
                    <p className="mt-2.5 text-xs font-medium text-muted">
                      Reported by {current.source} · Filed under {current.category} on the EasiTex textile wire.
                    </p>
                  )}
                </div>

                <div className="mt-5 flex items-center justify-between gap-3 border-t border-rule pt-4">
                  <SlideLink
                    href={current.href}
                    isExternal={current.isExternal}
                    className="inline-flex items-center gap-2 rounded-full bg-forest px-5 py-2 text-[11px] font-semibold tracking-micro uppercase text-white transition-colors hover:bg-ink"
                  >
                    <span>{current.isExternal ? 'Read on Source ↗' : 'Read Brief →'}</span>
                  </SlideLink>
                  <Link
                    href="/knowledge-hub"
                    className="text-[11px] font-semibold tracking-micro uppercase text-muted hover:text-forest"
                  >
                    All Briefs →
                  </Link>
                </div>
              </div>

              {/* Desktop Notched Editorial News Card (lg+) */}
              <div className="hidden h-full min-h-[400px] drop-shadow-[0_1px_3px_rgba(24,24,27,0.08)] lg:block xl:min-h-[415px]">
                <div
                  className="flex h-full flex-col justify-between bg-paper p-6 lg:p-7"
                  style={{ clipPath: 'url(#easitex-hero-notch)' }}
                >
                  {/* Top unclipped zone: News Meta + Full-Width Lead Headline */}
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule pb-3.5">
                      <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-semibold tracking-micro uppercase">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-forest/25 bg-sagemist px-3 py-0.5 font-bold text-forest">
                          <span className="inline-block h-1.5 w-1.5 rounded-full bg-forest" aria-hidden="true" />
                          {current.source}
                        </span>
                        <span className="text-muted">
                          {current.category}
                          {current.dateLabel ? ` • ${current.dateLabel}` : ''}
                        </span>
                      </div>
                      <span className="text-[10px] font-bold tracking-micro uppercase text-forest">
                        Lead Intelligence
                      </span>
                    </div>

                    <SlideLink
                      href={current.href}
                      isExternal={current.isExternal}
                      className="group mt-4 block"
                    >
                      <h2 className="line-clamp-3 font-serif text-2xl font-bold leading-[1.18] tracking-editorial text-ink transition-colors group-hover:text-forest lg:text-[1.75rem] xl:text-[2rem]">
                        {current.title}
                      </h2>
                    </SlideLink>
                  </div>

                  {/* Bottom-right zone: Safely clear of the bottom-left notch (pl-[25%]) — Brief Details & Read CTA */}
                  <div className="mt-5 flex flex-1 flex-col justify-between pl-[25%]">
                    <div className="border-t border-rule/70 pt-4">
                      {current.summary ? (
                        <>
                          <p className="line-clamp-3 text-sm leading-[1.65] text-charcoal lg:text-[15px]">
                            {current.summary}
                          </p>
                          <p className="mt-2.5 text-xs font-medium text-muted">
                            Reported by {current.source} · Filed under {current.category} on the EasiTex textile wire.
                          </p>
                        </>
                      ) : (
                        <div className="rounded-2xl border border-rule bg-ivory/60 p-3.5">
                          <p className="text-[10px] font-bold tracking-micro uppercase text-forest">
                            Wire Dispatch · {current.category}
                          </p>
                          <p className="mt-1 text-sm leading-relaxed text-charcoal">
                            Reported by {current.source} · Filed under {current.category} on the EasiTex textile wire.
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-3 border-t border-rule pt-3.5">
                      <SlideLink
                        href={current.href}
                        isExternal={current.isExternal}
                        className="group inline-flex items-center gap-2.5 text-xs font-bold tracking-micro uppercase text-forest hover:text-ink"
                      >
                        <span>{current.isExternal ? 'Read Full Dispatch on Source' : 'Read Full Editorial Brief'}</span>
                        <span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">
                          {current.isExternal ? '↗' : '→'}
                        </span>
                      </SlideLink>

                      <Link
                        href="/knowledge-hub"
                        className="text-[11px] font-semibold tracking-micro uppercase text-muted hover:text-forest"
                      >
                        All Briefs →
                      </Link>
                    </div>
                  </div>
                </div>
              </div>

              {/* Circular Stamp Badge nestled inside the bottom-left concave cutout on desktop */}
              <Link
                href="/solutions"
                aria-label="Explore EasiTex Solutions"
                className="group hidden lg:flex lg:absolute lg:bottom-3 lg:left-[-0.5rem] lg:z-10 lg:h-32 lg:w-32 lg:items-center lg:justify-center"
              >
                <svg
                  viewBox="0 0 140 140"
                  className="h-full w-full animate-[spin_24s_linear_infinite] text-ink motion-reduce:animate-none"
                  aria-hidden="true"
                >
                  <defs>
                    <path
                      id="easitex-stamp-ring"
                      d="M 70, 70 m -53, 0 a 53,53 0 1,1 106,0 a 53,53 0 1,1 -106,0"
                    />
                  </defs>
                  <text className="fill-current font-sans text-[9.5px] font-semibold uppercase tracking-[0.16em]">
                    <textPath
                      href="#easitex-stamp-ring"
                      startOffset="0%"
                      textLength="322"
                      lengthAdjust="spacing"
                    >
                      EU ESPR READY • TRACEABILITY • COMPLIANCE •
                    </textPath>
                  </text>
                </svg>

                <span className="absolute flex h-[76px] w-[76px] flex-col items-center justify-center rounded-full bg-ink text-white shadow-sm transition-transform duration-300 group-hover:scale-105 group-hover:bg-forest">
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="mb-0.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    aria-hidden="true"
                  >
                    <path d="M7 17L17 7" />
                    <path d="M7 7h10v10" />
                  </svg>
                  <span className="text-[10.5px] font-semibold tracking-wide">
                    Explore
                  </span>
                </span>
              </Link>
            </div>

            {/* Bottom-Right Carousel Progress Indicator Bars */}
            <div className="mt-5 flex items-center justify-between gap-4 lg:pr-2">
              <span className="text-[11px] font-semibold tracking-micro uppercase text-muted">
                0{safeIndex + 1} / 0{items.length} · Featured News
              </span>
              <div
                className="flex items-center gap-2"
                role="tablist"
                aria-label="Hero news slides"
              >
                {items.map((slide, idx) => {
                  const isActive = idx === safeIndex;
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-label={`Show news slide ${idx + 1}: ${slide.title}`}
                      onClick={() => setActiveIndex(idx)}
                      className={`h-1.5 rounded-full transition-all duration-300 ${
                        isActive
                          ? 'w-12 bg-forest'
                          : 'w-6 bg-rule hover:bg-muted/60'
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            {/* Compact Newsletter Subscribe Bar under Featured News */}
            <NewsletterSubscribe />
          </div>
        </div>
      </div>
    </section>
  );
}
