import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { readSupabaseEnv } from '@/lib/admin-auth';
import { jsonError, readBoundedJson } from '@/lib/api-error';
import { getCorsHeaders, isOriginAllowed } from '@/lib/cors';
import {
  checkRateLimit,
  getClientIp,
  rateLimitHeaders,
  tooManyRequestsResponse,
} from '@/lib/rate-limit';
import { resetPasswordSchema } from '@/lib/schemas';
import { SITE } from '@/lib/site';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req, 'POST, OPTIONS', true);
  const ip = getClientIp(req);
  const limit = checkRateLimit(`auth-reset:${ip}`, { limit: 3, windowMs: 15 * 60 * 1000 });
  if (!limit.allowed) {
    return tooManyRequestsResponse(limit, corsHeaders);
  }

  const bodyRes = await readBoundedJson(req, 4096);
  if (!bodyRes.ok) {
    return jsonError(bodyRes.error, bodyRes.status, {
      ...corsHeaders,
      ...rateLimitHeaders(limit),
    });
  }
  const body = bodyRes.data;

  const parsed = resetPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? 'Enter a valid email address.', 400, {
      ...corsHeaders,
      ...rateLimitHeaders(limit),
    });
  }

  const acctResetLimit = checkRateLimit(`auth-reset-acct:${parsed.data.email}`, {
    limit: 3,
    windowMs: 15 * 60 * 1000,
  });
  if (!acctResetLimit.allowed) {
    return tooManyRequestsResponse(acctResetLimit, corsHeaders);
  }

  const allowedOrigin = isOriginAllowed(req.headers.get('origin'), req);
  const redirectOrigin = allowedOrigin ?? SITE.url;

  const { url, anonKey } = readSupabaseEnv();
  if (url && anonKey) {
    try {
      const sb = createClient(url, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { error } = await sb.auth.resetPasswordForEmail(parsed.data.email, {
        redirectTo: `${redirectOrigin}/admin/login`,
      });
      if (error) {
        console.error('[Auth Reset] Supabase error:', error.status, error.message);
        const msgLower = (error.message ?? '').toLowerCase();
        if (error.status === 429 || msgLower.includes('rate limit')) {
          return jsonError(
            'Email sending limit reached. Supabase free-tier email allows ~2 resets/hour — wait before retrying or update the password in Supabase Authentication → Users.',
            429,
            { ...corsHeaders, ...rateLimitHeaders(limit), 'Retry-After': '3600' },
          );
        }
      }
    } catch (err) {
      console.error('[Auth Reset] Request failed:', err instanceof Error ? err.message : err);
    }
  }

  return NextResponse.json(
    {
      ok: true,
      message: 'If an admin account exists for that email, a password reset link has been sent.',
    },
    { headers: { ...corsHeaders, ...rateLimitHeaders(limit) } },
  );
}
