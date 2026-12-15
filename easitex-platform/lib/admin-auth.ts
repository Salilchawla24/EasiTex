import { lookup } from 'node:dns/promises';
import net from 'node:net';
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';

export const ADMIN_ACCESS_COOKIE = 'easitex_admin_access';
export const ADMIN_REFRESH_COOKIE = 'easitex_admin_refresh';

const noStoreFetch: typeof fetch = (input, init) =>
  fetch(input, { ...init, cache: 'no-store' });

export function createNoStoreSupabaseClient(
  url: string,
  key: string,
  accessToken?: string,
): SupabaseClient {
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: noStoreFetch,
      ...(accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : {}),
    },
  });
}

export function readSupabaseEnv() {
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  let url: string | null = null;
  if (rawUrl && !rawUrl.includes('YOUR-PROJECT')) {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        url = parsed.origin;
      }
    } catch {
      url = null;
    }
  }
  return {
    url,
    anonKey: anonKey && !anonKey.includes('YOUR-ANON-KEY') ? anonKey : null,
    serviceKey: serviceKey || null,
  };
}

export function setAdminAuthCookies(res: NextResponse, session: Session) {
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

export function clearAdminAuthCookies(res: NextResponse) {
  const isProd = process.env.NODE_ENV === 'production';
  for (const name of [ADMIN_ACCESS_COOKIE, ADMIN_REFRESH_COOKIE]) {
    res.cookies.set(name, '', {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    });
  }
}

export type AdminAuthResult =
  | { ok: true; userClient: SupabaseClient; userId: string; refreshedSession?: Session }
  | { ok: false; response: NextResponse };

const NO_STORE_API_HEADERS = {
  'Cache-Control': 'no-store, max-age=0',
  'X-Content-Type-Options': 'nosniff',
};

/**
 * Verifies Admin session from HttpOnly cookie (preferred) or Bearer JWT header,
 * refreshing via HttpOnly refresh cookie if needed, and confirms `public.admins` membership.
 */
export async function requireAdminRequest(req: NextRequest): Promise<AdminAuthResult> {
  const { url, anonKey } = readSupabaseEnv();
  if (!url || !anonKey) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: 'Authentication service is not configured.' },
        { status: 503, headers: NO_STORE_API_HEADERS },
      ),
    };
  }

  const authHeader = req.headers.get('authorization');
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const cookieToken = req.cookies.get(ADMIN_ACCESS_COOKIE)?.value?.trim() ?? '';
  const refreshToken = req.cookies.get(ADMIN_REFRESH_COOKIE)?.value?.trim() ?? '';

  let activeToken = bearerToken || cookieToken;
  let refreshedSession: Session | undefined;

  if (!activeToken && !refreshToken) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: 'Authentication required.' },
        { status: 401, headers: NO_STORE_API_HEADERS },
      ),
    };
  }

  let userClient: SupabaseClient | null = null;
  let userId: string | null = null;

  if (activeToken) {
    const candidate = createNoStoreSupabaseClient(url, anonKey, activeToken);
    const {
      data: { user },
      error: authError,
    } = await candidate.auth.getUser(activeToken);

    if (!authError && user) {
      userClient = candidate;
      userId = user.id;
    }
  }

  if (!userClient && refreshToken && !bearerToken) {
    const refreshClient = createNoStoreSupabaseClient(url, anonKey);
    const { data: refreshed, error: refreshErr } = await refreshClient.auth.refreshSession({
      refresh_token: refreshToken,
    });
    if (!refreshErr && refreshed.session && refreshed.user) {
      activeToken = refreshed.session.access_token;
      refreshedSession = refreshed.session;
      userId = refreshed.user.id;
      userClient = createNoStoreSupabaseClient(url, anonKey, activeToken);
    }
  }

  if (!userClient || !userId) {
    const res = NextResponse.json(
      { ok: false, error: 'Invalid or expired session.' },
      { status: 401, headers: NO_STORE_API_HEADERS },
    );
    if (!bearerToken) clearAdminAuthCookies(res);
    return { ok: false, response: res };
  }

  const { data: adminRow } = await userClient
    .from('admins')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle();

  if (!adminRow) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: 'Admin role required.' },
        { status: 403, headers: NO_STORE_API_HEADERS },
      ),
    };
  }

  return { ok: true, userClient, userId, refreshedSession };
}

export function isPrivateIpAddress(ip: string): boolean {
  const normalized = ip.toLowerCase().replace(/^::ffff:/, '');
  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    const [a, b] = parts;
    if (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) ||
      a >= 224
    ) {
      return true;
    }
    return false;
  }

  if (net.isIPv6(normalized)) {
    if (
      normalized === '::1' ||
      normalized === '::' ||
      normalized.startsWith('fc') ||
      normalized.startsWith('fd') ||
      normalized.startsWith('fe80')
    ) {
      return true;
    }
    return false;
  }

  return true;
}

/** Rejects loopback, link-local, private IP literals, and non-HTTP(S) URLs to prevent SSRF. */
export function isSafeExternalFeedUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    if (u.username || u.password) return false;

    const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === '::1' ||
      host === '0.0.0.0'
    ) {
      return false;
    }

    if (net.isIP(host) && isPrivateIpAddress(host)) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

/** Performs syntactic SSRF validation plus DNS resolution check to prevent DNS-rebinding to private IPs. */
export async function assertSafePublicDestination(raw: string): Promise<boolean> {
  if (!isSafeExternalFeedUrl(raw)) return false;
  try {
    const u = new URL(raw.trim());
    const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (net.isIP(host)) return !isPrivateIpAddress(host);

    const records = await lookup(host, { all: true });
    if (!records || records.length === 0) return false;
    return records.every((rec) => !isPrivateIpAddress(rec.address));
  } catch {
    return false;
  }
}
