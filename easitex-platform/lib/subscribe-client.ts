export type SubscribeFeedback =
  | { kind: 'idle' }
  | { kind: 'success'; text: string }
  | { kind: 'duplicate'; text: string }
  | { kind: 'error'; text: string };

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Validates and submits a newsletter subscription to POST /api/subscribe.
 */
export async function submitNewsletterSubscription({
  email,
  website,
  source,
}: {
  email: string;
  website: string;
  source: 'homepage_top' | 'footer';
}): Promise<{ ok: boolean; feedback: Exclude<SubscribeFeedback, { kind: 'idle' }> }> {
  const normalized = email.trim().toLowerCase();
  if (!normalized || normalized.length < 5 || normalized.length > 254 || !EMAIL_PATTERN.test(normalized)) {
    return {
      ok: false,
      feedback: {
        kind: 'error',
        text: 'Please enter a valid work email address.',
      },
    };
  }

  try {
    const res = await fetch('/api/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: normalized, website, source }),
    });

    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      alreadySubscribed?: boolean;
      message?: string;
      error?: string;
    } | null;

    if (res.status === 409 || data?.alreadySubscribed) {
      return {
        ok: false,
        feedback: {
          kind: 'duplicate',
          text: data?.message ?? "You're already subscribed!",
        },
      };
    }

    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        feedback: {
          kind: 'error',
          text: data?.error ?? data?.message ?? 'Could not save your subscription right now.',
        },
      };
    }

    return {
      ok: true,
      feedback: {
        kind: 'success',
        text: data.message ?? "You're subscribed! Watch your inbox for EU updates.",
      },
    };
  } catch {
    return {
      ok: false,
      feedback: {
        kind: 'error',
        text: 'Network error while subscribing. Please try again.',
      },
    };
  }
}
