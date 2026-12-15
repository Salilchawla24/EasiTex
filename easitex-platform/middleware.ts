import { NextRequest, NextResponse } from 'next/server';
import { createCorsPreflightResponse, getCorsHeaders, isOriginAllowed } from '@/lib/cors';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const ADMIN_ACCESS_COOKIE = 'easitex_admin_access';
const ADMIN_REFRESH_COOKIE = 'easitex_admin_refresh';

interface RefreshedTokens {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
}

function readEdgeSupabaseConfig() {
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!rawUrl || !anonKey || rawUrl.includes('YOUR-PROJECT') || anonKey.includes('YOUR-ANON-KEY')) {
    return null;
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return { url: parsed.origin, anonKey };
  } catch {
    return null;
  }
}

async function fetchSupabaseUser(url: string, anonKey: string, token: string): Promise<string | null> {
  try {
    const res = await fetch(`${url}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${token}`,
      },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as { id?: string } | null;
    return typeof data?.id === 'string' ? data.id : null;
  } catch {
    return null;
  }
}

async function refreshSupabaseSession(
  url: string,
  anonKey: string,
  refreshToken: string,
): Promise<{ userId: string; session: RefreshedTokens } | null> {
  try {
    const res = await fetch(`${url}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ refresh_token: refreshToken }),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      user?: { id?: string };
    } | null;
    if (!data?.access_token || !data?.user?.id) return null;
    return {
      userId: data.user.id,
      session: {
        access_token: data.access_token,
        refresh_token: data.refresh_token,
        expires_in: data.expires_in,
      },
    };
  } catch {
    return null;
  }
}

async function confirmAdminMembership(
  url: string,
  anonKey: string,
  token: string,
  userId: string,
): Promise<boolean> {
  try {
    const res = await fetch(
      `${url}/rest/v1/admins?select=user_id&user_id=eq.${encodeURIComponent(userId)}&limit=1`,
      {
        method: 'GET',
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${token}`,
        },
        cache: 'no-store',
      },
    );
    if (!res.ok) return false;
    const rows = (await res.json().catch(() => null)) as unknown;
    return Array.isArray(rows) && rows.length > 0;
  } catch {
    return false;
  }
}

function applyRefreshedCookies(res: NextResponse, session: RefreshedTokens) {
  const isProd = process.env.NODE_ENV === 'production';
  const maxAge = Math.max(60, Math.min(session.expires_in || 3600, 60 * 60 * 24));
  res.cookies.set(ADMIN_ACCESS_COOKIE, session.access_token, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    maxAge,
  });
  if (session.refresh_token) {
    res.cookies.set(ADMIN_REFRESH_COOKIE, session.refresh_token, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });
  }
}

async function verifyAdminEdgeSession(
  req: NextRequest,
  allowBearer: boolean,
): Promise<{
  status: 'ok' | 'unauthenticated' | 'forbidden' | 'unconfigured';
  refreshed?: RefreshedTokens;
}> {
  const cfg = readEdgeSupabaseConfig();
  if (!cfg) return { status: 'unconfigured' };

  const authHeader = allowBearer ? req.headers.get('authorization') : null;
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const cookieToken = req.cookies.get(ADMIN_ACCESS_COOKIE)?.value?.trim() ?? '';
  const refreshToken = req.cookies.get(ADMIN_REFRESH_COOKIE)?.value?.trim() ?? '';

  let activeToken = bearerToken || cookieToken;
  let userId: string | null = null;
  let refreshed: RefreshedTokens | undefined;

  if (activeToken) {
    userId = await fetchSupabaseUser(cfg.url, cfg.anonKey, activeToken);
  }

  if (!userId && refreshToken && !bearerToken) {
    const refResult = await refreshSupabaseSession(cfg.url, cfg.anonKey, refreshToken);
    if (refResult) {
      activeToken = refResult.session.access_token;
      userId = refResult.userId;
      refreshed = refResult.session;
    }
  }

  if (!userId || !activeToken) {
    return { status: 'unauthenticated' };
  }

  const isAdmin = await confirmAdminMembership(cfg.url, cfg.anonKey, activeToken, userId);
  if (!isAdmin) {
    return { status: 'forbidden' };
  }

  return { status: 'ok', refreshed };
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isAuthOrAdminApi = pathname.startsWith('/api/auth/') || pathname.startsWith('/api/admin/');
  const isApi = pathname.startsWith('/api/');
  const isProtectedAdminPage = pathname === '/admin' || (pathname.startsWith('/admin/') && pathname !== '/admin/login');
  const isProtectedAdminApi = pathname.startsWith('/api/admin/');

  if (req.method === 'OPTIONS' && isApi) {
    return createCorsPreflightResponse(
      req,
      isAuthOrAdminApi ? 'GET, POST, PATCH, DELETE, OPTIONS' : 'GET, POST, OPTIONS',
      isAuthOrAdminApi,
    );
  }

  // CSRF / Cross-origin guard on mutating requests when an Origin header is supplied.
  if (isApi && MUTATING_METHODS.has(req.method)) {
    const origin = req.headers.get('origin');
    if (origin && !isOriginAllowed(origin, req)) {
      return NextResponse.json(
        { ok: false, error: 'Cross-origin request blocked.' },
        {
          status: 403,
          headers: {
            Vary: 'Origin',
            'Cache-Control': 'no-store, max-age=0',
            'X-Content-Type-Options': 'nosniff',
          },
        },
      );
    }
  }

  // Server-side verification for `/api/admin/*` routes.
  if (isProtectedAdminApi) {
    const cors = getCorsHeaders(req, 'GET, POST, PATCH, DELETE, OPTIONS', true);
    const adminApiHeaders = {
      ...cors,
      'Cache-Control': 'no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff',
    };
    const sessionCheck = await verifyAdminEdgeSession(req, true);
    if (sessionCheck.status === 'unconfigured') {
      return NextResponse.json(
        { ok: false, error: 'Authentication service is unavailable.' },
        { status: 503, headers: adminApiHeaders },
      );
    }
    if (sessionCheck.status === 'unauthenticated') {
      return NextResponse.json(
        { ok: false, error: 'Authentication required.' },
        { status: 401, headers: adminApiHeaders },
      );
    }
    if (sessionCheck.status === 'forbidden') {
      return NextResponse.json(
        { ok: false, error: 'Admin role required.' },
        { status: 403, headers: adminApiHeaders },
      );
    }

    const res = NextResponse.next();
    for (const [k, v] of Object.entries(adminApiHeaders)) {
      res.headers.set(k, v);
    }
    if (sessionCheck.refreshed) applyRefreshedCookies(res, sessionCheck.refreshed);
    return res;
  }

  // Server-side guard for `/admin` UI (excluding `/admin/login`).
  if (isProtectedAdminPage) {
    const sessionCheck = await verifyAdminEdgeSession(req, false);
    if (sessionCheck.status !== 'ok') {
      const targetPath = sessionCheck.status === 'forbidden' ? '/forbidden' : '/admin/login';
      const redirectUrl = new URL(targetPath, req.url);
      if (targetPath === '/admin/login' && req.nextUrl.search) {
        redirectUrl.search = req.nextUrl.search;
      }
      const res = NextResponse.redirect(redirectUrl);
      res.headers.set('Content-Type', 'text/html; charset=utf-8');
      res.headers.set('Cache-Control', 'no-store, max-age=0');
      res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
      res.headers.set('X-Content-Type-Options', 'nosniff');
      return res;
    }

    const res = NextResponse.next();
    res.headers.set('Cache-Control', 'no-store, max-age=0');
    res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    if (sessionCheck.refreshed) applyRefreshedCookies(res, sessionCheck.refreshed);
    return res;
  }

  const res = NextResponse.next();
  if (isApi) {
    const cors = getCorsHeaders(
      req,
      isAuthOrAdminApi ? 'GET, POST, PATCH, DELETE, OPTIONS' : 'GET, POST, OPTIONS',
      isAuthOrAdminApi,
    );
    for (const [k, v] of Object.entries(cors)) {
      res.headers.set(k, v);
    }
  }
  return res;
}

export const config = {
  matcher: ['/admin', '/admin/:path*', '/api/:path*', '/rss.xml', '/rss-wire.xml'],
};
