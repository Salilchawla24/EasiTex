import type { Metadata } from 'next';
import Link from 'next/link';
import FaqAccordion from '@/components/FaqAccordion';
import { EASITEX_FAQS } from '@/lib/faq';

export const metadata: Metadata = {
  title: 'Frequently Asked Questions',
  description:
    'Answers to common questions about EasiTex sustainability assessments, EU ESPR compliance, Digital Product Passports, and verified regulatory sources.',
};

export default function FaqPage() {
  return (
    <div className="bg-ivory">
      {/* Header */}
      <section className="border-b border-rule bg-paper py-10 sm:py-14 lg:py-16">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-10">
          <div className="max-w-3xl">
            <p className="text-[11px] font-semibold tracking-micro uppercase text-forest">
              Frequently Asked Questions
            </p>
            <h1 className="mt-3 font-serif text-3xl font-bold leading-[1.12] tracking-editorial text-ink sm:text-4xl lg:text-5xl">
              Clear answers on EasiTex compliance, scoring, and DPP workflows
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-charcoal sm:text-lg">
              Everything textile exporters, mills, and sustainability teams ask about EU ESPR readiness, Digital Product Passports, and product circularity.
            </p>
          </div>
        </div>
      </section>

      {/* Accordion Section */}
      <section className="py-12 sm:py-16 lg:py-20">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-10">
          <div className="mx-auto max-w-4xl">
            <FaqAccordion items={EASITEX_FAQS} defaultOpenIndex={0} />

            <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-rule pt-8 sm:flex-row sm:items-center">
              <p className="text-sm text-charcoal">
                Want to benchmark a specific fabric SKU or export batch?
              </p>
              <div className="flex flex-wrap items-center gap-4">
                <Link
                  href="/sustainability-score"
                  className="inline-flex min-h-[42px] items-center justify-center rounded-full bg-forest px-6 py-2 text-xs font-semibold tracking-micro uppercase text-white transition-colors hover:bg-ink"
                >
                  Sustainability Score Calculator →
                </Link>
                <Link
                  href="/solutions"
                  className="text-xs font-semibold tracking-micro uppercase text-ink hover:text-forest hover:underline"
                >
                  Explore Solutions →
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
