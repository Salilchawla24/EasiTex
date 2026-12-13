'use client';

import { useState } from 'react';
import {
  WHATSAPP_DISPLAY_NUMBER,
  WHATSAPP_TOPICS,
  buildWhatsAppChatUrl,
  type WhatsAppTopicId,
} from '@/lib/whatsapp-links';

function WhatsAppIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
    </svg>
  );
}

const SHORTCUT_ITEMS = [
  { key: '1', label: 'EU ESPR & Digital Product Passport' },
  { key: '2', label: 'Sustainability & Compliance Score Calculator' },
  { key: '3', label: 'Handheld Optical Scanner Pilot & Demo' },
  { key: '4', label: 'Connect directly with the EasiTex Team' },
] as const;

export default function WhatsAppContactSection() {
  const [selectedTopicId, setSelectedTopicId] = useState<WhatsAppTopicId>(WHATSAPP_TOPICS[0].id);

  const selectedTopic =
    WHATSAPP_TOPICS.find((t) => t.id === selectedTopicId) ?? WHATSAPP_TOPICS[0];

  const quickChatUrl = buildWhatsAppChatUrl({
    topicLabel: selectedTopic.label,
    message: selectedTopic.starter,
  });

  return (
    <section id="contact" className="border-t border-rule bg-paper py-12 sm:py-16 lg:py-20">
      <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left Column: Direct WhatsApp & Editorial Desk */}
          <div className="lg:col-span-7">
            <p className="text-[11px] font-semibold tracking-micro uppercase text-forest">
              Contact &amp; Automated WhatsApp Desk
            </p>
            <h2 className="mt-2 font-serif text-3xl font-bold leading-tight tracking-editorial text-ink sm:text-4xl">
              Connect with EasiTex on WhatsApp Business
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-[1.7] text-charcoal sm:text-base">
              Start an automated WhatsApp conversation on{' '}
              <span className="font-semibold text-ink">{WHATSAPP_DISPLAY_NUMBER}</span> for instant EU ESPR guidance, Sustainability Score links, or scanner pilot scheduling—or email{' '}
              <a
                href="mailto:hello@easitex.online"
                className="font-semibold text-forest hover:underline"
              >
                hello@easitex.online
              </a>
              .
            </p>

            {/* Quick Topic Chips */}
            <div className="mt-6">
              <p className="text-[10px] font-semibold tracking-micro uppercase text-muted">
                Select a topic to pre-fill WhatsApp
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {WHATSAPP_TOPICS.map((t) => {
                  const active = t.id === selectedTopicId;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTopicId(t.id)}
                      className={`min-h-[38px] rounded-full border px-3.5 py-1.5 text-[11px] font-semibold tracking-micro uppercase transition-colors ${
                        active
                          ? 'border-forest bg-forest text-white'
                          : 'border-rule bg-ivory text-ink hover:border-forest hover:bg-sagemist'
                      }`}
                    >
                      {t.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <a
                href={quickChatUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-forest px-6 py-2.5 text-xs font-semibold tracking-micro uppercase text-white transition-colors hover:bg-ink"
              >
                <WhatsAppIcon size={15} />
                <span>Chat on {WHATSAPP_DISPLAY_NUMBER} ↗</span>
              </a>
              <a
                href="mailto:hello@easitex.online"
                className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-rule bg-ivory px-5 py-2.5 text-xs font-semibold tracking-micro uppercase text-ink transition-colors hover:border-forest hover:text-forest"
              >
                hello@easitex.online
              </a>
            </div>
          </div>

          {/* Right Column: Quiet Automated WhatsApp Menu Card (No Form Box) */}
          <div className="lg:col-span-5">
            <div className="rounded-[24px] border border-rule bg-sagemist/55 p-6 sm:p-7">
              <p className="text-[10px] font-semibold tracking-micro uppercase text-forest">
                Automated WhatsApp Menu · {WHATSAPP_DISPLAY_NUMBER}
              </p>
              <h3 className="mt-1.5 font-serif text-xl font-bold text-ink">
                Instant reply shortcuts
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-charcoal">
                Message us on WhatsApp and reply with any option below for immediate automated links and onboarding steps:
              </p>

              <ul className="mt-4 divide-y divide-rule border-y border-rule">
                {SHORTCUT_ITEMS.map((item) => (
                  <li key={item.key} className="flex items-center gap-3 py-2.5 text-xs text-ink">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-forest/30 bg-paper text-[11px] font-bold text-forest">
                      {item.key}
                    </span>
                    <span className="font-medium text-charcoal">{item.label}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
