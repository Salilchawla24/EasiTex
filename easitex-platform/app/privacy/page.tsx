import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description:
    'EasiTex privacy commitments: zero third-party ad tracking, one-way salted cryptographic hashing for anonymous poll deduplication, and subscriber confidentiality.',
};

const PRIVACY_SECTIONS = [
  {
    kicker: '01 · Analytics & Tracking',
    title: 'Zero Third-Party Ad Tracking',
    body: 'EasiTex does not embed third-party advertising pixels, behavioral retargeting scripts, or cross-site surveillance cookies. Your reading history across Knowledge Hub briefings, sustainability tools, and industry wire dispatches stays private.',
  },
  {
    kicker: '02 · Popular Poll Deduplication',
    title: 'One-Way Salted Cryptographic Hashing (No Raw IP Storage)',
    body: 'When you participate in our Reader Pulse Popular Poll without creating an account, EasiTex computes a one-way HMAC SHA-256 hash using a private server-side salt solely to prevent duplicate repeat voting. Raw IP addresses are never stored in the poll database. A single first-party HttpOnly, SameSite=Lax cookie (easitex_pv_*) records local poll participation.',
  },
  {
    kicker: '03 · Subscribers & Mill Inquiries',
    title: 'Strict Confidentiality for Briefing Subscribers & Assessment Data',
    body: 'Work emails submitted for EasiTex Intelligence briefings and optional SKU assessment inputs submitted through our Sustainability Score Calculator are kept strictly confidential. EasiTex never sells, rents, or discloses subscriber records or mill compliance inputs to third-party brokers.',
  },
  {
    kicker: '04 · Direct Contact & Data Requests',
    title: 'Questions, Corrections & Removal Requests',
    body: 'If you have subscribed to EasiTex Intelligence briefings or contacted our WhatsApp Business desk (+91-8595122407) and wish to update or delete your contact record, write directly to hello@easitex.online.',
  },
] as const;

export default function PrivacyPage() {
  return (
    <div className="bg-ivory">
      <section className="border-b border-rule bg-paper py-10 sm:py-14 lg:py-16">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-10">
          <div className="max-w-3xl">
            <p className="text-[11px] font-semibold tracking-micro uppercase text-forest">
              Data Governance &amp; Privacy Notice
            </p>
            <h1 className="mt-3 font-serif text-3xl font-bold leading-[1.12] tracking-editorial text-ink sm:text-4xl lg:text-5xl">
              Privacy Policy
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-charcoal sm:text-lg">
              Built for high-trust B2B textile compliance and journalism—collecting only what is strictly necessary with zero ad tracking.
            </p>
          </div>
        </div>
      </section>

      <section className="py-12 sm:py-16 lg:py-20">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-10">
          <div className="max-w-3xl divide-y divide-rule border-y border-rule">
            {PRIVACY_SECTIONS.map((sec) => (
              <article key={sec.kicker} className="py-7 sm:py-8">
                <p className="text-[11px] font-semibold tracking-micro uppercase text-forest">
                  {sec.kicker}
                </p>
                <h2 className="mt-2 font-serif text-2xl font-bold tracking-editorial text-ink">
                  {sec.title}
                </h2>
                <p className="mt-3 text-sm leading-[1.75] text-charcoal sm:text-base">
                  {sec.body}
                </p>
              </article>
            ))}
          </div>

          <div className="mt-10 flex flex-wrap items-center gap-5 text-xs font-semibold tracking-micro uppercase">
            <Link href="/about#contact" className="text-forest hover:underline">
              Contact EasiTex Desk →
            </Link>
            <Link href="/" className="text-muted hover:text-ink">
              Return to Homepage
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
