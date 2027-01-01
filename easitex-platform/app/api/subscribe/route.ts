import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { jsonError, readBoundedJson } from '@/lib/api-error';
import { createCorsPreflightResponse, getCorsHeaders } from '@/lib/cors';
import { sendSubscriptionConfirmationEmail } from '@/lib/newsletter';
import {
  checkSlidingRateLimit,
  getClientIp,
  rateLimitHeaders,
  tooManyRequestsResponse,
} from '@/lib/rate-limit';
import { getAdminServiceClient } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const subscribeBodySchema = z
  .object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .min(5, 'Please enter a valid email address.')
      .max(254, 'Email address is too long.')
      .regex(EMAIL_REGEX, 'Please enter a valid email address.'),
    source: z.enum(['homepage_top', 'footer']).optional().default('homepage_top'),
    website: z.string().max(200).optional().default(''),
  })
  .strict();

export function OPTIONS(req: NextRequest) {
  return createCorsPreflightResponse(req, 'POST, OPTIONS');
}

export async function POST(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req, 'POST, OPTIONS');
  const ip = getClientIp(req);
  const limit = checkSlidingRateLimit(`subscribe:${ip}`, {
    limit: 10,
    windowMs: 60_000,
  });

  if (!limit.allowed) {
    return tooManyRequestsResponse(limit, corsHeaders);
  }

  const responseHeaders: Record<string, string> = {
    ...corsHeaders,
    ...rateLimitHeaders(limit),
    'Cache-Control': 'no-store',
  };

  const parsedJson = await readBoundedJson(req, 4096);
  if (!parsedJson.ok) {
    return jsonError(parsedJson.error, parsedJson.status, responseHeaders);
  }

  const parsed = subscribeBodySchema.safeParse(parsedJson.data);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? 'Please enter a valid email address.';
    return jsonError(firstIssue, 400, responseHeaders);
  }

  // Silently accept honeypot bot submissions without touching the database.
  if (parsed.data.website.trim().length > 0) {
    return NextResponse.json(
      { ok: true, message: 'Thank you for subscribing.' },
      { status: 201, headers: responseHeaders }
    );
  }

  const sb = getAdminServiceClient();
  if (!sb) {
    return jsonError(
      'Subscription service is temporarily unavailable. Please try again shortly.',
      500,
      responseHeaders
    );
  }

  const normalizedEmail = parsed.data.email;
  const source = parsed.data.source;

  try {
    let { data: insertedRow, error } = await sb
      .from('subscribers')
      .insert({
        email: normalizedEmail,
        source,
        status: 'active',
      })
      .select('unsubscribe_token')
      .maybeSingle();

    // Backward compatibility if database hasn't added the status/unsubscribe_token column or 'homepage_top' source constraint yet.
    if (error && (error.code === '42703' || error.code === '23514')) {
      const retry = await sb.from('subscribers').insert({
        email: normalizedEmail,
        source: source === 'footer' ? 'footer' : 'newsletter',
      });
      error = retry.error;
      insertedRow = null;
    }

    if (error?.code === '23505') {
      // Reactivate if this subscriber previously unsubscribed; otherwise return friendly duplicate message.
      const { data: existing } = await sb
        .from('subscribers')
        .select('id, status, unsubscribe_token')
        .eq('email', normalizedEmail)
        .maybeSingle();

      if (existing && (existing as { status?: string }).status === 'unsubscribed') {
        const { error: reactivateError } = await sb
          .from('subscribers')
          .update({ status: 'active', source })
          .eq('id', (existing as { id: string }).id);
        if (!reactivateError) {
          await sendSubscriptionConfirmationEmail({
            email: normalizedEmail,
            unsubscribeToken:
              (existing as { unsubscribe_token?: string | null }).unsubscribe_token ?? null,
            isReactivation: true,
          });
          return NextResponse.json(
            {
              ok: true,
              message: 'Welcome back! Your EasiTex newsletter subscription is active again.',
            },
            { status: 201, headers: responseHeaders }
          );
        }
      }

      return NextResponse.json(
        {
          ok: false,
          alreadySubscribed: true,
          message: "You're already subscribed!",
          error: "You're already subscribed!",
        },
        { status: 409, headers: responseHeaders }
      );
    }

    if (error) {
      return jsonError(
        'Could not save your subscription right now. Please try again.',
        500,
        responseHeaders
      );
    }

    await sendSubscriptionConfirmationEmail({
      email: normalizedEmail,
      unsubscribeToken:
        (insertedRow as { unsubscribe_token?: string | null } | null)?.unsubscribe_token ?? null,
    });

    return NextResponse.json(
      {
        ok: true,
        message: "You're subscribed! Expect monthly EU textile compliance updates.",
      },
      { status: 201, headers: responseHeaders }
    );
  } catch {
    return jsonError(
      'Could not save your subscription right now. Please try again.',
      500,
      responseHeaders
    );
  }
}
