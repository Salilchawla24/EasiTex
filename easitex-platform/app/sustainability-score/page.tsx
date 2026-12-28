import type { Metadata } from 'next';
import SustainabilityScorer from '@/components/SustainabilityScorer';
import WatchDemoButton from '@/components/WatchDemoButton';

export const metadata: Metadata = {
  title: 'Sustainability & EU Compliance Score Calculator',
  description:
    'Interactive 0–100 EasiTex Sustainability & EU ESPR Digital Product Passport readiness calculator for textile mills, dye houses, and garment exporters.',
};

export default function SustainabilityScorePage() {
  return (
    <div>
      <section className="border-b border-rule bg-ivory py-10 sm:py-14 lg:py-16">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-10">
          <div className="grid grid-cols-1 items-center gap-7 lg:grid-cols-12 lg:gap-10">
            <div className="lg:col-span-7 xl:col-span-8">
              <p className="text-[11px] font-semibold tracking-micro uppercase text-forest">
                EU ESPR Readiness · Manufacturer Scoring Engine
              </p>
              <h1 className="mt-2 font-serif text-3xl font-bold leading-[1.14] tracking-editorial text-ink sm:text-4xl lg:text-5xl">
                Sustainability &amp; EU Compliance Score Generator
              </h1>
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-charcoal">
                Benchmark a garment SKU or fabric batch across carbon intensity, wet-processing ZLD water recovery, ZDHC/PFAS chemical safety, circular fibre mix, and supply-chain custody before buyer audits or EU Digital Product Passport filings.
              </p>
            </div>

            <div className="lg:col-span-5 xl:col-span-4 lg:flex lg:justify-end">
              <WatchDemoButton
                label="Tutorial Video"
                variant="card"
                youtubeVideoId="rW5bm285O6w"
                modalEyebrow="Guided Walkthrough"
                modalTitle="Tutorial Video"
                subtitle="Watch how EasiTex & the scorer work"
              />
            </div>
          </div>
        </div>
      </section>

      <section className="bg-ivory py-10 sm:py-14">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-10">
          <SustainabilityScorer />
        </div>
      </section>
    </div>
  );
}
