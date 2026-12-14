import { NextRequest, NextResponse } from 'next/server';
import {
  clearAdminAuthCookies,
  createNoStoreSupabaseClient,
  readSupabaseEnv,
  setAdminAuthCookies,
} from '@/lib/admin-auth';
import { jsonError, readBoundedJson, safeErrorMessage } from '@/lib/api-error';
import { getCorsHeaders } from '@/lib/cors';
import {
  checkRateLimit,
  getClientIp,
  rateLimitHeaders,
  tooManyRequestsResponse,
} from '@/lib/rate-limit';
import { loginSchema } from '@/lib/schemas';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req, 'POST, OPTIONS', true);
  const ip = getClientIp(req);

  const ipLimit = checkRateLimit(`auth-login-ip:${ip}`, {
    limit: 10,
    windowMs: 15 * 60 * 1000,
  });
  if (!ipLimit.allowed) {
    return tooManyRequestsResponse(ipLimit, corsHeaders);
  }

  const bodyRes = await readBoundedJson(req, 4096);
  if (!bodyRes.ok) {
    return jsonError(bodyRes.error, bodyRes.status, {
      ...corsHeaders,
      ...rateLimitHeaders(ipLimit),
    });
  }
  const body = bodyRes.data;

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      parsed.error.issues[0]?.message ?? 'Enter a valid email and password.',
      400,
      { ...corsHeaders, ...rateLimitHeaders(ipLimit) },
    );
  }

  const { email, password } = parsed.data;
  const acctLimit = checkRateLimit(`auth-login-acct:${email}`, {
    limit: 8,
    windowMs: 15 * 60 * 1000,
  });
  if (!acctLimit.allowed) {
    return tooManyRequestsResponse(acctLimit, corsHeaders);
  }

  const emailLimit = checkRateLimit(`auth-login-acct:${ip}:${email}`, {
    limit: 5,
    windowMs: 15 * 60 * 1000,
  });
  if (!emailLimit.allowed) {
    return tooManyRequestsResponse(emailLimit, corsHeaders);
  }

  const { url, anonKey } = readSupabaseEnv();
  if (!url || !anonKey) {
    return jsonError('Authentication service is not configured.', 503, corsHeaders);
  }

  try {
    const sb = createNoStoreSupabaseClient(url, anonKey);

    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error || !data.session || !data.user) {
      return jsonError('Invalid email or password.', 401, {
        ...corsHeaders,
        ...rateLimitHeaders(emailLimit),
      });
    }

    const userClient = createNoStoreSupabaseClient(url, anonKey, data.session.access_token);

    const { data: adminRow } = await userClient
      .from('admins')
      .select('user_id')
      .eq('user_id', data.user.id)
      .maybeSingle();

    if (!adminRow) {
      const res = jsonError('Your account does not have admin access.', 403, corsHeaders);
      clearAdminAuthCookies(res);
      return res;
    }

    const res = NextResponse.json(
      {
        ok: true,
        authed: true,
        isAdmin: true,
        user: { id: data.user.id, email: data.user.email ?? email },
      },
      { headers: { ...corsHeaders, ...rateLimitHeaders(emailLimit) } },
    );
    setAdminAuthCookies(res, data.session);
    return res;
  } catch (err) {
    return jsonError(safeErrorMessage(err, 'Sign-in failed. Please try again.'), 500, corsHeaders);
  }
}
