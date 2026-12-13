import Link from 'next/link';
import InquiryForm from '@/components/InquiryForm';
import { SITE } from '@/lib/site';
import { WHATSAPP_DISPLAY_NUMBER, buildWhatsAppChatUrl } from '@/lib/whatsapp-links';

function WhatsAppIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
    </svg>
  );
}

export default function Footer() {
  return (
    <footer className="border-t border-rule bg-ivory text-ink">
      <div className="mx-auto max-w-[1320px] px-4 py-12 sm:px-6 sm:py-16 lg:px-10">
        <div className="grid grid-cols-1 gap-10 border-b border-rule pb-12 sm:grid-cols-2 lg:grid-cols-[1.35fr_1fr_1.15fr] lg:gap-12">
          {/* Brand & Direct Contact */}
          <div>
            <Link href="/" className="inline-block font-serif text-2xl font-bold tracking-editorial text-ink">
              {SITE.name}
            </Link>
            <p className="mt-2 text-[11px] font-semibold tracking-micro uppercase text-forest">
              {SITE.tagline}
            </p>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">
              {SITE.description}
            </p>

            <div className="mt-5 space-y-3 text-xs text-charcoal">
              <p>
                <span className="font-semibold text-ink">Email:</span>{' '}
                <a href="mailto:hello@easitex.online" className="hover:text-forest hover:underline">
                  hello@easitex.online
                </a>
              </p>

              <div>
                <a
                  href={buildWhatsAppChatUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[38px] items-center gap-2 rounded-full border border-forest/30 bg-sagemist px-4 py-1.5 text-xs font-semibold text-forest transition-colors hover:bg-forest hover:text-white"
                >
                  <WhatsAppIcon size={14} />
                  <span>WhatsApp Business: {WHATSAPP_DISPLAY_NUMBER} ↗</span>
                </a>
              </div>
            </div>
          </div>

          {/* Core Platform & Feed Links */}
          <div>
            <p className="text-[11px] font-semibold tracking-micro uppercase text-ink">Explore</p>
            <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-sm text-charcoal sm:grid-cols-1">
              <li>
                <Link href="/" className="inline-flex min-h-[40px] items-center hover:text-forest">
                  Home
                </Link>
              </li>
              <li>
                <Link href="/solutions" className="inline-flex min-h-[40px] items-center hover:text-forest">
                  Solutions
                </Link>
              </li>
              <li>
                <Link
                  href="/sustainability-score"
                  className="inline-flex min-h-[40px] items-center font-semibold text-forest hover:underline"
                >
                  Sustainability Scorer
                </Link>
              </li>
              <li>
                <Link href="/knowledge-hub" className="inline-flex min-h-[40px] items-center hover:text-forest">
                  Knowledge Hub
                </Link>
              </li>
              <li>
                <Link href="/polls" className="inline-flex min-h-[40px] items-center hover:text-forest">
                  Reader Pulse Polls
                </Link>
              </li>
              <li>
                <Link href="/about" className="inline-flex min-h-[40px] items-center hover:text-forest">
                  About
                </Link>
              </li>
              <li>
                <Link href="/faq" className="inline-flex min-h-[40px] items-center hover:text-forest">
                  FAQ
                </Link>
              </li>
              <li>
                <a href="/rss.xml" className="inline-flex min-h-[40px] items-center text-muted hover:text-forest">
                  RSS Feed
                </a>
              </li>
            </ul>
          </div>

          {/* Email Briefing Subscription */}
          <div className="rounded-2xl border border-rule bg-paper p-5 sm:col-span-2 sm:p-6 lg:col-span-1">
            <p className="text-[11px] font-semibold tracking-micro uppercase text-forest">
              Email Briefing Subscription
            </p>
            <p className="mt-1.5 text-sm font-medium text-ink">
              Receive weekly EU ESPR &amp; Indian textile intelligence dispatches.
            </p>
            <div className="mt-4">
              <InquiryForm kind="newsletter" />
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-3 pt-6 text-xs text-muted sm:flex-row sm:items-center">
          <p>
            © {new Date().getFullYear()} {SITE.name}. Global &amp; Indian Sustainable Textile Intelligence.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/privacy" className="hover:text-forest hover:underline">
              Privacy Policy
            </Link>
            <span className="text-rule" aria-hidden="true">
              ·
            </span>
            <p className="tracking-micro uppercase">www.easitex.online</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
