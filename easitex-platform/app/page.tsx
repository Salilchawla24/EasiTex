import Link from 'next/link';
import DppPassportPreview from '@/components/DppPassportPreview';
import DualNewsStream from '@/components/DualNewsStream';
import EasitexPortal3DCard from '@/components/EasitexPortal3DCard';
import FaqAccordion from '@/components/FaqAccordion';
import HomeHeroShowcase, { type HeroNewsSlide } from '@/components/HomeHeroShowcase';
import LeadershipSection from '@/components/LeadershipSection';
import WireImage from '@/components/WireImage';
import { getOwnerFeedExternalItems, getPublishedArticles, getTextileWireNews } from '@/lib/articles';
import { EASITEX_FAQS } from '@/lib/faq';
import { formatDate, formatTimeAgo } from '@/lib/format';
import { getActivePoll } from '@/lib/polls';
import { safeHttpUrl } from '@/lib/safe-url';
import { decodeHtmlEntities } from '@/lib/sanitize';
import type { Article, ExternalNewsItem } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const EDITORIAL_FRAMES = [
  {
    src: '/images/collage-beaming.jpg',
    fallback: '/images/panoramic-mill.jpg',
    alt: 'Industrial textile warp beaming lines running high-density dyed yarn',
    frameClass: 'col-span-2 aspect-[16/10]',
  },
  {
    src: '/images/collage-handloom.jpg',
    fallback: '/images/panoramic-looms.jpg',
    alt: 'Artisan weaving natural yarn on a traditional wooden handloom',
    frameClass: 'aspect-[4/3]',
  },
  {
    src: '/images/collage-garment.jpg',
    fallback: '/images/panoramic-inspection.jpg',
    alt: 'Apparel makers stitching sustainable garments on a modern textile production floor',
    frameClass: 'aspect-[4/3]',
  },
] as const;

const FRAMEWORKS = [
  'EU ESPR / DPP',
  'ZDHC MRSL v3.1',
  'GOTS 7.0',
  'GRS 4.0',
  'OEKO-TEX STeP',
  'ISO 14040 LCA',
];

function ArrowUpRightIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M7 17L17 7" />
      <path d="M7 7h10v10" />
    </svg>
  );
}

function buildHeroNewsSlides(articles: Article[], wireItems: ExternalNewsItem[]): HeroNewsSlide[] {
  const mixed: ({ kind: 'article'; item: Article } | { kind: 'wire'; item: ExternalNewsItem })[] = [];
  const maxCount = Math.max(articles.length, wireItems.length);
  for (let i = 0; i < maxCount; i++) {
    if (articles[i]) mixed.push({ kind: 'article', item: articles[i] });
    if (wireItems[i]) mixed.push({ kind: 'wire', item: wireItems[i] });
  }

  const slides: HeroNewsSlide[] = [];
  for (const entry of mixed) {
    if (slides.length >= 3) break;

    if (entry.kind === 'article') {
      const a = entry.item;
      slides.push({
        id: `hero-orig-${a.id}`,
        title: decodeHtmlEntities(a.title),
        summary: a.summary ? decodeHtmlEntities(a.summary) : undefined,
        source: a.source_attribution?.trim() || 'EasiTex Original',
        category: a.category,
        dateLabel: formatDate(a.published_at),
        href: `/knowledge-hub/${encodeURIComponent(a.slug)}`,
        isExternal: false,
      });
      continue;
    }

    const w = entry.item;
    const href = safeHttpUrl(w.source_url);
    if (!href) continue;
    slides.push({
      id: `hero-wire-${w.id}`,
      title: decodeHtmlEntities(w.title),
      source: decodeHtmlEntities(w.source_name),
      category: w.category,
      dateLabel: formatTimeAgo(w.published_at),
      href,
      isExternal: true,
    });
  }

  return slides;
}

export default async function HomePage() {
  const [articles, wireItems, ownerWireItems, activePoll] = await Promise.all([
    getPublishedArticles(),
    getTextileWireNews(6),
    getOwnerFeedExternalItems(6),
    getActivePoll(),
  ]);
  const heroNewsSlides = buildHeroNewsSlides(articles, [...ownerWireItems, ...wireItems]);

  return (
    <>
      {/* 1. ASYMMETRIC HERO SHOWCASE (#FAF9F5) */}
      <HomeHeroShowcase slides={heroNewsSlides} poll={activePoll.poll} pollIsLive={activePoll.isLive} />

      {/* 2. EDITORIAL SPREAD & LIVE TEXTILE INTELLIGENCE (#FAF9F5) */}
      <section className="border-b border-rule bg-ivory py-12 sm:py-16">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-10">
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
            <div className="flex flex-col gap-7 lg:sticky lg:top-24 lg:col-span-5">
              <div>
                <p className="text-[11px] font-semibold tracking-micro uppercase text-forest">
                  Editorial &amp; Market Wire
                </p>
                <h2 className="mt-2 font-serif text-3xl font-bold tracking-editorial text-ink sm:text-4xl">
                  Real-time compliance &amp; supply-chain briefings
                </h2>
                <p className="mt-3 text-sm leading-[1.7] text-charcoal">
                  Follow EasiTex original regulatory analyses alongside live dispatches from global and Indian textile trade desks.
                </p>
                <div className="mt-5 flex flex-wrap items-center gap-4">
                  <Link
                    href="/knowledge-hub"
                    className="text-xs font-semibold tracking-micro uppercase text-forest hover:underline"
                  >
                    Open Knowledge Hub →
                  </Link>
                  <Link
                    href="/solutions"
                    className="text-xs font-semibold tracking-micro uppercase text-ink hover:text-forest hover:underline"
                  >
                    Explore EasiTex →
                  </Link>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {EDITORIAL_FRAMES.map((photo) => (
                  <div
                    key={photo.src}
                    className={`group overflow-hidden rounded-2xl border border-rule bg-newsprint ${photo.frameClass}`}
                  >
                    <WireImage
                      src={photo.src}
                      fallbackSrc={photo.fallback}
                      alt={photo.alt}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col lg:col-span-7">
              <DualNewsStream
                articles={articles}
                wireItems={wireItems}
                ownerWireItems={ownerWireItems}
              />
            </div>
          </div>
        </div>
      </section>

      {/* 3. CORE SOLUTIONS OVERVIEW — HERO-MATCHED BENTO SHOWCASE (#FFFFFF) */}
      <section className="border-b border-rule bg-paper py-12 sm:py-16 lg:py-20">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-10">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-6">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-forest/25 bg-sagemist px-3.5 py-1 text-[10px] font-semibold tracking-micro uppercase text-forest">
                Platform Architecture
              </span>
              <h2 className="mt-3 font-serif text-3xl font-bold tracking-editorial text-ink sm:text-4xl">
                Built for every layer of textile export readiness
              </h2>
            </div>
            <Link
              href="/solutions"
              className="group inline-flex min-h-[44px] items-center gap-3 rounded-full border border-rule bg-ivory py-1.5 pl-5 pr-1.5 text-xs font-semibold tracking-micro uppercase text-ink transition-colors hover:border-forest hover:bg-forest hover:text-white"
            >
              <span>View All Solutions</span>
              <span
                className="flex h-7 w-7 items-center justify-center rounded-full bg-forest text-white transition-all duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:bg-paper group-hover:text-ink"
                aria-hidden="true"
              >
                <ArrowUpRightIcon size={13} />
              </span>
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:mt-10 lg:grid-cols-12">
            {/* Large Featured Showcase Tile */}
            <Link
              href="/compliance-saas"
              className="group flex h-full flex-col justify-between rounded-[28px] border border-rule bg-ivory p-6 transition-all duration-300 hover:-translate-y-0.5 hover:border-forest/50 sm:p-8 md:col-span-2 lg:col-span-6 lg:row-span-2"
            >
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-block rounded-full border border-forest/30 bg-sagemist px-3.5 py-1 text-[10px] font-semibold tracking-micro uppercase text-forest">
                    Core SaaS · Live
                  </span>
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-forest text-white transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:bg-ink"
                    aria-hidden="true"
                  >
                    <ArrowUpRightIcon size={15} />
                  </span>
                </div>

                <DppPassportPreview />

                <h3 className="mt-6 font-serif text-2xl font-bold leading-tight text-ink transition-colors group-hover:text-forest sm:text-3xl">
                  Compliance SaaS &amp; Regulatory Readiness
                </h3>
                <p className="mt-3 text-sm leading-[1.7] text-charcoal">
                  Unify EU Digital Product Passport (ESPR) schemas, ZDHC MRSL v3.1 chemical logs, and automated readiness scoring in one compliance workspace.
                </p>
              </div>

              <div className="mt-6 flex flex-wrap gap-2 border-t border-rule pt-5">
                <span className="rounded-full border border-rule bg-paper px-3 py-1 text-[11px] font-medium text-charcoal">
                  SKU &amp; lot diagnostics
                </span>
                <span className="rounded-full border border-rule bg-paper px-3 py-1 text-[11px] font-medium text-charcoal">
                  GS1 Digital Link export
                </span>
                <span className="rounded-full border border-rule bg-paper px-3 py-1 text-[11px] font-medium text-charcoal">
                  GOTS &amp; OEKO-TEX matrix
                </span>
              </div>
            </Link>

            {/* Wide Right-Top Visual Tile */}
            <Link
              href="/solutions#traceability"
              className="group flex h-full flex-col justify-between gap-4 rounded-[28px] border border-rule bg-sagemist p-6 transition-all duration-300 hover:-translate-y-0.5 hover:border-forest/50 sm:p-7 md:col-span-2 lg:col-span-6"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="inline-block rounded-full border border-forest/25 bg-paper/80 px-3 py-1 text-[10px] font-semibold tracking-micro uppercase text-forest">
                  Chain of Custody
                </span>
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-paper text-ink shadow-sm transition-all duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:bg-forest group-hover:text-white"
                  aria-hidden="true"
                >
                  <ArrowUpRightIcon size={14} />
                </span>
              </div>

              <div className="grid grid-cols-1 items-center gap-5 sm:grid-cols-12">
                <div className="flex h-full flex-col justify-between sm:col-span-7">
                  <div>
                    <h3 className="font-serif text-2xl font-bold leading-snug text-ink transition-colors group-hover:text-forest">
                      Supply-Chain Traceability
                    </h3>
                    <p className="mt-2.5 text-sm leading-[1.65] text-charcoal">
                      Lot-level fibre-to-garment mapping linking cotton bales, spinning yields, and wet-processing batches with mass-balance reconciliation.
                    </p>
                  </div>
                  <p className="mt-4 text-[11px] font-semibold tracking-micro uppercase text-forest">
                    Ginning → Spinning → Dyehouse → Export
                  </p>
                </div>

                <div className="sm:col-span-5">
                  <div className="overflow-hidden rounded-2xl border border-ink/10 bg-paper aspect-[4/3]">
                    <WireImage
                      src="/images/panoramic-cotton.jpg"
                      fallbackSrc="/images/collage-cotton.jpg"
                      alt="Verified cotton provenance from bale to export"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                  </div>
                </div>
              </div>
            </Link>

            {/* Compact Card 1 */}
            <Link
              href="/climate-tech"
              className="group flex h-full flex-col justify-between rounded-[28px] border border-rule bg-paper p-6 transition-all duration-300 hover:-translate-y-0.5 hover:border-forest/50 lg:col-span-3"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold tracking-micro uppercase text-muted">
                    Next-Phase R&amp;D
                  </span>
                  <span
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-rule bg-ivory text-ink transition-all duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:border-forest group-hover:bg-forest group-hover:text-white"
                    aria-hidden="true"
                  >
                    <ArrowUpRightIcon size={13} />
                  </span>
                </div>

                <div className="mt-4 overflow-hidden rounded-2xl border border-rule bg-newsprint aspect-[16/10]">
                  <WireImage
                    src="/images/easitex-scanner-kit.png"
                    fallbackSrc="/images/panoramic-mill.jpg"
                    alt="EasiTex handheld NIR fibre verification scanner on organic cotton swatches"
                    className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                </div>

                <h3 className="mt-4 font-serif text-xl font-bold leading-snug text-ink transition-colors group-hover:text-forest">
                  Climate-Tech Innovation
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-charcoal sm:text-sm">
                  Handheld NIR material verification paired with primary mill Life Cycle Assessment (LCA) integration.
                </p>
              </div>
            </Link>

            {/* Compact Card 2 */}
            <Link
              href="/knowledge-hub"
              className="group flex h-full flex-col justify-between rounded-[28px] border border-rule bg-paper p-6 transition-all duration-300 hover:-translate-y-0.5 hover:border-forest/50 lg:col-span-3"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold tracking-micro uppercase text-forest">
                    Research &amp; Briefings
                  </span>
                  <span
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-rule bg-ivory text-ink transition-all duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:border-forest group-hover:bg-forest group-hover:text-white"
                    aria-hidden="true"
                  >
                    <ArrowUpRightIcon size={13} />
                  </span>
                </div>

                <div className="mt-4 overflow-hidden rounded-2xl border border-rule bg-newsprint aspect-[16/10]">
                  <WireImage
                    src="/images/panoramic-inspection.jpg"
                    fallbackSrc="/images/panoramic-looms.jpg"
                    alt="Textile research and global regulatory intelligence"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                </div>

                <h3 className="mt-4 font-serif text-xl font-bold leading-snug text-ink transition-colors group-hover:text-forest">
                  Industry Knowledge Hub
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-charcoal sm:text-sm">
                  Searchable reporting on EU ESPR mandates, cluster decarbonization benchmarks, and the live textile wire.
                </p>
              </div>
            </Link>

            {/* Bottom Wide Showcase Banner */}
            <Link
              href="/solutions#sourcing"
              className="group flex h-full flex-col justify-between gap-6 rounded-[28px] border border-rule bg-ivory p-6 transition-all duration-300 hover:-translate-y-0.5 hover:border-forest/50 sm:p-8 md:col-span-2 lg:col-span-12 lg:flex-row lg:items-center"
            >
              <div className="max-w-2xl">
                <span className="inline-block rounded-full border border-forest/25 bg-sagemist px-3 py-1 text-[10px] font-semibold tracking-micro uppercase text-forest">
                  Enterprise Governance
                </span>
                <h3 className="mt-3 font-serif text-2xl font-bold text-ink transition-colors group-hover:text-forest">
                  Global Buyer &amp; Sourcing Alignment
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-charcoal">
                  Standardized ESG disclosures across Tier-1 to Tier-4 facilities—enabling global apparel brands and buying offices to benchmark verified suppliers.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 lg:justify-end">
                <div className="hidden flex-wrap gap-2 sm:flex">
                  {['Tier 1 · Garment', 'Tier 2 · Wet Process', 'Tier 3 · Spinning', 'Tier 4 · Fibre'].map((tier) => (
                    <span
                      key={tier}
                      className="rounded-full border border-rule bg-paper px-3 py-1.5 text-[11px] font-medium text-charcoal"
                    >
                      {tier}
                    </span>
                  ))}
                </div>
                <span className="inline-flex min-h-[44px] shrink-0 items-center gap-2.5 rounded-full bg-forest py-1.5 pl-5 pr-1.5 text-xs font-semibold tracking-micro uppercase text-white transition-colors group-hover:bg-ink">
                  <span>Sourcing Alignment</span>
                  <span
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-paper text-ink transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    aria-hidden="true"
                  >
                    <ArrowUpRightIcon size={13} />
                  </span>
                </span>
              </div>
            </Link>
          </div>
        </div>
      </section>

      {/* 4. STANDARDS & TRUST ALIGNMENT (#FAF9F5) */}
      <section className="border-b border-rule bg-ivory py-12 sm:py-16">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-10">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div>
              <p className="text-[11px] font-semibold tracking-micro uppercase text-forest">
                Standards &amp; Trust Alignment
              </p>
              <h2 className="mt-1 font-serif text-2xl font-bold text-ink sm:text-3xl">
                Built around global textile compliance frameworks
              </h2>
            </div>
            <div className="flex flex-wrap gap-2.5">
              {FRAMEWORKS.map((fw) => (
                <span
                  key={fw}
                  className="rounded-full border border-rule bg-paper px-4 py-2 text-xs font-semibold tracking-micro uppercase text-ink"
                >
                  {fw}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 5. FREQUENTLY ASKED QUESTIONS (#FAF9F5) */}
      <section id="faq" className="bg-ivory py-12 sm:py-16 lg:py-20">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-10">
          <div className="mx-auto max-w-4xl">
            <div className="flex flex-wrap items-end justify-between gap-4 pb-8">
              <div>
                <p className="text-[11px] font-semibold tracking-micro uppercase text-forest">
                  Frequently Asked Questions
                </p>
                <h2 className="mt-1 font-serif text-2xl font-bold tracking-editorial text-ink sm:text-3xl">
                  Common questions on compliance &amp; product circularity
                </h2>
              </div>
              <Link
                href="/faq"
                className="text-xs font-semibold tracking-micro uppercase text-forest hover:underline"
              >
                Full FAQ Page →
              </Link>
            </div>

            <FaqAccordion items={EASITEX_FAQS} defaultOpenIndex={0} />
          </div>
        </div>
      </section>

      {/* 6. 3D COMPANION PORTAL SHOWCASE (easitex.netlify.app) */}
      <EasitexPortal3DCard />

      {/* 7. THE PEOPLE BEHIND EASITEX (#FAF9F5) */}
      <LeadershipSection surface="ivory" borderClass="border-t border-rule" />
    </>
  );
}
