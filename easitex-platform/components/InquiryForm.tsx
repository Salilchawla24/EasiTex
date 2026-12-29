'use client';

import { useState, type FormEvent } from 'react';
import {
  submitNewsletterSubscription,
  type SubscribeFeedback,
} from '@/lib/subscribe-client';

const inputCls =
  'min-h-[44px] w-full rounded-xl border border-rule bg-ivory/40 px-3.5 py-2.5 text-base text-ink placeholder:text-muted focus:border-forest focus:bg-paper focus:outline-none disabled:opacity-60 sm:text-sm';

export default function InquiryForm({ kind: _kind = 'newsletter' }: { kind?: 'newsletter' }) {
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<SubscribeFeedback>({ kind: 'idle' });

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    setFeedback({ kind: 'idle' });

    const result = await submitNewsletterSubscription({
      email,
      website,
      source: 'footer',
    });

    if (result.ok) setEmail('');
    setFeedback(result.feedback);
    setSubmitting(false);
  }

  if (feedback.kind === 'success') {
    return (
      <div
        role="status"
        className="rounded-xl border border-forest/30 bg-sagemist p-4 text-sm font-medium text-forest"
      >
        ✓ {feedback.text}
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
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

      <div>
        <label
          htmlFor="newsletter-email"
          className="mb-1 block text-[11px] font-semibold tracking-micro uppercase text-ink"
        >
          Work Email
        </label>
        <input
          id="newsletter-email"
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
          className={inputCls}
        />
        {feedback.kind === 'error' && (
          <p role="alert" className="mt-1.5 text-xs font-medium text-red-700">
            {feedback.text}
          </p>
        )}
        {feedback.kind === 'duplicate' && (
          <p role="status" className="mt-1.5 text-xs font-medium text-forest">
            {feedback.text}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <button
          type="submit"
          disabled={submitting}
          className="min-h-[44px] w-full rounded-full bg-forest px-6 py-2.5 text-xs font-semibold tracking-micro uppercase text-white transition-colors hover:bg-ink disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
        >
          {submitting ? 'Subscribing…' : 'Subscribe to Briefings'}
        </button>
      </div>
    </form>
  );
}
