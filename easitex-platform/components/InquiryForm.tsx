'use client';

import { useState, type FormEvent } from 'react';
import { useFormState, useFormStatus } from 'react-dom';
import { submitInquiry } from '@/app/actions';
import type { FormState } from '@/lib/types';
import { validateInquiry } from '@/lib/validation';

const INITIAL: FormState = { ok: false, message: '' };
const inputCls =
  'min-h-[44px] w-full rounded-xl border border-rule bg-ivory/40 px-3.5 py-2.5 text-base text-ink placeholder:text-muted focus:border-forest focus:bg-paper focus:outline-none sm:text-sm';

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="min-h-[44px] w-full rounded-full bg-forest px-6 py-2.5 text-xs font-semibold tracking-micro uppercase text-white transition-colors hover:bg-ink disabled:opacity-60 sm:w-auto"
    >
      {pending ? 'Submitting…' : label}
    </button>
  );
}

export default function InquiryForm({ kind: _kind = 'newsletter' }: { kind?: 'newsletter' }) {
  const [state, action] = useFormState(submitInquiry, INITIAL);
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    const fd = new FormData(e.currentTarget);
    const errs = validateInquiry({
      kind: 'newsletter',
      email: String(fd.get('email') ?? ''),
    });
    setLocalErrors(errs);
    if (Object.keys(errs).length) e.preventDefault();
  }

  const errors = Object.keys(localErrors).length ? localErrors : (state.errors ?? {});

  if (state.ok) {
    return (
      <div
        role="status"
        className="border border-forest/30 bg-sagemist p-5 text-sm font-medium text-forest"
      >
        {state.message}
      </div>
    );
  }

  return (
    <form action={action} onSubmit={onSubmit} noValidate className="grid gap-4">
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />

      <div>
        <label htmlFor="newsletter-email" className="mb-1 block text-[11px] font-semibold tracking-micro uppercase text-ink">
          Work Email
        </label>
        <input
          id="newsletter-email"
          name="email"
          type="email"
          placeholder="you@company.com"
          className={inputCls}
        />
        {errors.email && <p className="mt-1 text-xs text-red-700">{errors.email}</p>}
      </div>

      <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <SubmitButton label="Subscribe to Briefings" />
        {state.message && !state.ok && (
          <p role="alert" className="text-xs font-medium text-red-700">
            {state.message}
          </p>
        )}
      </div>
    </form>
  );
}
