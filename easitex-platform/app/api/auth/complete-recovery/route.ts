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
import { completeRecoverySchema } from '@/lib/schemas';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req, 'POST, OPTIONS', true);
  const ip = getClientIp(req);

  const ipLimit = checkRateLimit(`auth-complete-recovery:${ip}`, {
    limit: 5,
    windowMs: 15 * 60 * 1000,
  });
  if (!ipLimit.allowed) {
    return tooManyRequestsResponse(ipLimit, corsHeaders);
  }

  const rlHeaders = rateLimitHeaders(ipLimit);
  const bodyRes = await readBoundedJson(req, 8192);
  if (!bodyRes.ok) {
    return jsonError(bodyRes.error, bodyRes.status, { ...corsHeaders, ...rlHeaders });
  }

  const parsed = completeRecoverySchema.safeParse(bodyRes.data);
  if (!parsed.success) {
    return jsonError(
      parsed.error.issues[0]?.message ?? 'Invalid password recovery payload.',
      400,
      { ...corsHeaders, ...rlHeaders },
    );
  }

  const { url, anonKey } = readSupabaseEnv();
  if (!url || !anonKey) {
    return jsonError('Authentication service is not configured.', 503, corsHeaders);
  }

  const { accessToken, tokenHash, newPassword } = parsed.data;

  try {
    let activeAccessToken = accessToken ?? '';
    let activeSession = null;
    let userId: string | null = null;
    let userEmail: string | null = null;

    if (tokenHash && !activeAccessToken) {
      const sb = createNoStoreSupabaseClient(url, anonKey);
      const { data: otpData, error: otpErr } = await sb.auth.verifyOtp({
        token_hash: tokenHash,
        type: 'recovery',
      });
      if (otpErr || !otpData.session || !otpData.user) {
        return jsonError('Password reset link is invalid or expired. Please request a new one.', 401, {
          ...corsHeaders,
          ...rlHeaders,
        });
      }
      activeAccessToken = otpData.session.access_token;
      activeSession = otpData.session;
      userId = otpData.user.id;
      userEmail = otpData.user.email ?? null;
    } else {
      const candidate = createNoStoreSupabaseClient(url, anonKey, activeAccessToken);
      const {
        data: { user },
        error: userErr,
      } = await candidate.auth.getUser(activeAccessToken);
      if (userErr || !user) {
        return jsonError('Password reset link is invalid or expired. Please request a new one.', 401, {
          ...corsHeaders,
          ...rlHeaders,
        });
      }
      userId = user.id;
      userEmail = user.email ?? null;
    }

    const userClient = createNoStoreSupabaseClient(url, anonKey, activeAccessToken);
    const { data: adminRow } = await userClient
      .from('admins')
      .select('user_id')
      .eq('user_id', userId)
      .maybeSingle();

    if (!adminRow) {
      const res = jsonError('Your account does not have admin access.', 403, corsHeaders);
      clearAdminAuthCookies(res);
      return res;
    }

    // Update password on Supabase Auth using the verified recovery access token.
    const updateRes = await fetch(`${url}/auth/v1/user`, {
      method: 'PUT',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${activeAccessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ password: newPassword }),
      cache: 'no-store',
    });

    if (!updateRes.ok) {
      const errBody = (await updateRes.json().catch(() => null)) as { msg?: string; message?: string } | null;
      const msg = errBody?.msg || errBody?.message || 'Could not update password. Please request a new reset link.';
      return jsonError(msg, 400, { ...corsHeaders, ...rlHeaders });
    }

    // Establish a fresh HttpOnly admin session cookie so the admin lands directly in /admin.
    if (!activeSession && userEmail) {
      const signInClient = createNoStoreSupabaseClient(url, anonKey);
      const { data: signInData } = await signInClient.auth.signInWithPassword({
        email: userEmail,
        password: newPassword,
      });
      if (signInData.session) {
        activeSession = signInData.session;
      }
    }

    const res = NextResponse.json(
      {
        ok: true,
        authed: Boolean(activeSession),
        message: 'Password updated successfully.',
      },
      { headers: { ...corsHeaders, ...rlHeaders, 'Cache-Control': 'no-store, max-age=0' } },
    );

    if (activeSession) {
      setAdminAuthCookies(res, activeSession);
    }

    return res;
  } catch (err) {
    return jsonError(safeErrorMessage(err, 'Could not complete password reset.'), 500, corsHeaders);
  }
}
