import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let browserClient: SupabaseClient | null = null;

function readSupabaseUrl(): string | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!url || url.includes('YOUR-PROJECT')) {
    return null;
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

function readEnv() {
  const url = readSupabaseUrl();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key || key.includes('YOUR-ANON-KEY')) {
    return null;
  }
  return { url, key };
}

/** Anon-key client for server components, route handlers, and server actions. RLS enforces read/write rules. */
export function getServerClient(): SupabaseClient | null {
  try {
    const env = readEnv();
    if (!env) return null;
    return createClient(env.url, env.key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }),
      },
    });
  } catch (err) {
    console.error('Supabase server client init failed:', err instanceof Error ? err.message : err);
    return null;
  }
}

/**
 * Server-only privileged client using SUPABASE_SERVICE_ROLE_KEY when configured.
 * Never call or import from client components.
 */
export function getAdminServiceClient(): SupabaseClient | null {
  if (typeof window !== 'undefined') return null;
  try {
    const url = readSupabaseUrl();
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (!url || !serviceKey) return null;
    return createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }),
      },
    });
  } catch (err) {
    console.error('Supabase service client init failed:', err instanceof Error ? err.message : err);
    return null;
  }
}

/** Anon-key client safe for `unstable_cache` scopes (no `cache: 'no-store'` override). */
export function getCacheableServerClient(): SupabaseClient | null {
  try {
    const env = readEnv();
    if (!env) return null;
    return createClient(env.url, env.key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  } catch (err) {
    console.error('Supabase cacheable client init failed:', err instanceof Error ? err.message : err);
    return null;
  }
}

/** Singleton browser client (prefer server API routes for auth & admin mutations). */
export function getBrowserClient(): SupabaseClient | null {
  try {
    const env = readEnv();
    if (!env) return null;
    if (!browserClient) {
      browserClient = createClient(env.url, env.key);
    }
    return browserClient;
  } catch {
    return null;
  }
}
