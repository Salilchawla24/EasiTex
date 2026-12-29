'use client';

import { useState, type FormEvent } from 'react';
import {
  submitNewsletterSubscription,
  type SubscribeFeedback,
} from '@/lib/subscribe-client';

export default function NewsletterSubscribe() {
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<SubscribeFeedback>({ kind: 'idle' });

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    setFeedback({ kind: 'idle' });

    const result = await submitNewsletterSubscription({
      email,
      website,
      source: 'homepage_top',
    });

    if (result.ok) setEmail('');
    setFeedback(result.feedback);
    setSubmitting(false);
  }

  return (
    <div
      id="newsletter"
      className="mt-4 rounded-2xl border border-rule bg-paper px-4 py-3 shadow-sm sm:px-5 sm:py-3.5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        {/* Short Editorial Label */}
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-micro uppercase text-forest">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-forest" aria-hidden="true" />
            <span>Monthly EU Briefing</span>
          </div>
          <p className="mt-0.5 text-xs font-medium text-charcoal">
            ESPR, DPP &amp; compliance updates · No spam.
          </p>
        </div>

        {/* Single-Row Desktop / Stacked Mobile Form */}
        <form onSubmit={handleSubmit} noValidate className="w-full shrink-0 sm:w-auto sm:flex-1 sm:max-w-[350px]">
          <input
            type="text"
            name="website"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            tabIndex={-1}
            autoComplete="off"
            className="hidden"
            aria-hidden="true"
          />

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <label htmlFor="hero-newsletter-email" className="sr-only">
              Email address
            </label>
            <input
              id="hero-newsletter-email"
              name="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              placeholder="you@company.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (feedback.kind !== 'idle') setFeedback({ kind: 'idle' });
              }}
              disabled={submitting}
              className="min-h-[40px] flex-1 rounded-full border border-rule bg-ivory px-4 py-1.5 text-base text-ink placeholder:text-muted/80 transition-colors focus:border-forest focus:bg-paper focus:outline-none disabled:opacity-60 sm:text-xs"
            />

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-full bg-forest px-5 py-1.5 text-[11px] font-semibold tracking-micro uppercase text-white transition-colors hover:bg-ink disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting && (
                <span
                  className="h-1.5 w-1.5 animate-ping rounded-full bg-sage"
                  aria-hidden="true"
                />
              )}
              <span>{submitting ? 'Saving…' : 'Subscribe'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Inline Feedback State */}
      {feedback.kind !== 'idle' && (
        <div className="mt-2.5 border-t border-rule pt-2">
          {feedback.kind === 'success' && (
            <p role="status" className="text-xs font-medium text-forest">
              ✓ {feedback.text}
            </p>
          )}
          {feedback.kind === 'duplicate' && (
            <p role="status" className="text-xs font-medium text-ink">
              {feedback.text}
            </p>
          )}
          {feedback.kind === 'error' && (
            <p role="alert" className="text-xs font-medium text-red-700">
              {feedback.text}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
