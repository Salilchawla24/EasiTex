import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_ACCESS_COOKIE,
  ADMIN_REFRESH_COOKIE,
  clearAdminAuthCookies,
  createNoStoreSupabaseClient,
  readSupabaseEnv,
  setAdminAuthCookies,
} from '@/lib/admin-auth';
import { getCorsHeaders } from '@/lib/cors';
import { checkRateLimit, getClientIp, tooManyRequestsResponse } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const headers = {
    ...getCorsHeaders(req, 'GET, OPTIONS', true),
    'Cache-Control': 'no-store, max-age=0',
    'X-Content-Type-Options': 'nosniff',
  };
  const ip = getClientIp(req);
  const limit = checkRateLimit(`auth-session:${ip}`, { limit: 60, windowMs: 60 * 1000 });
  if (!limit.allowed) {
    return tooManyRequestsResponse(limit, headers);
  }

  const { url, anonKey } = readSupabaseEnv();
  if (!url || !anonKey) {
    return NextResponse.json(
      { ok: true, configured: false, authed: false, isAdmin: false },
      { headers },
    );
  }

  const accessToken = req.cookies.get(ADMIN_ACCESS_COOKIE)?.value?.trim() ?? '';
  const refreshToken = req.cookies.get(ADMIN_REFRESH_COOKIE)?.value?.trim() ?? '';

  if (!accessToken && !refreshToken) {
    return NextResponse.json(
      { ok: true, configured: true, authed: false, isAdmin: false },
      { headers },
    );
  }

  let user: { id: string; email?: string } | null = null;
  let activeToken = accessToken;
  let refreshedSession = null;

  if (activeToken) {
    const sb = createNoStoreSupabaseClient(url, anonKey, activeToken);
    const { data, error } = await sb.auth.getUser(activeToken);
    if (!error && data.user) {
      user = { id: data.user.id, email: data.user.email };
    }
  }

  if (!user && refreshToken) {
    const sb = createNoStoreSupabaseClient(url, anonKey);
    const { data, error } = await sb.auth.refreshSession({ refresh_token: refreshToken });
    if (!error && data.session && data.user) {
      activeToken = data.session.access_token;
      refreshedSession = data.session;
      user = { id: data.user.id, email: data.user.email };
    }
  }

  if (!user || !activeToken) {
    const res = NextResponse.json(
      { ok: true, configured: true, authed: false, isAdmin: false },
      { headers },
    );
    clearAdminAuthCookies(res);
    return res;
  }

  const userClient = createNoStoreSupabaseClient(url, anonKey, activeToken);
  const { data: adminRow } = await userClient
    .from('admins')
    .select('user_id')
    .eq('user_id', user.id)
    .maybeSingle();

  const res = NextResponse.json(
    {
      ok: true,
      configured: true,
      authed: true,
      isAdmin: Boolean(adminRow),
      user,
    },
    { headers },
  );

  if (refreshedSession) {
    setAdminAuthCookies(res, refreshedSession);
  }
  return res;
}
