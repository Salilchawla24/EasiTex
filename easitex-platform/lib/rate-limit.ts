import { NextRequest, NextResponse } from 'next/server';

export interface RateLimitConfig {
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
}

interface BucketEntry {
  count: number;
  resetAt: number;
}

const MAX_STORE_SIZE = 10_000;
const globalStore = globalThis as typeof globalThis & {
  __easitexRateLimitStore?: Map<string, BucketEntry>;
  __easitexSlidingStore?: Map<string, number[]>;
};

const store =
  globalStore.__easitexRateLimitStore ??
  (globalStore.__easitexRateLimitStore = new Map<string, BucketEntry>());

const slidingStore =
  globalStore.__easitexSlidingStore ??
  (globalStore.__easitexSlidingStore = new Map<string, number[]>());

function pruneExpired(now: number) {
  if (store.size < 1000) return;
  for (const [k, entry] of store.entries()) {
    if (entry.resetAt <= now) {
      store.delete(k);
    }
  }
  if (store.size > MAX_STORE_SIZE) {
    const excess = store.size - MAX_STORE_SIZE;
    let deleted = 0;
    for (const k of store.keys()) {
      store.delete(k);
      deleted += 1;
      if (deleted >= excess) break;
    }
  }
}

export function extractIpFromHeaders(headersList: { get(name: string): string | null }): string {
  // Prefer single-value platform-managed edge headers before X-Forwarded-For.
  for (const headerName of ['x-vercel-forwarded-for', 'cf-connecting-ip', 'x-real-ip']) {
    const val = headersList.get(headerName)?.split(',')[0]?.trim();
    if (val && /^[a-fA-F0-9:.]{3,45}$/.test(val)) {
      return val;
    }
  }
  const xff = headersList.get('x-forwarded-for');
  if (xff) {
    const parts = xff
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    const rightmost = parts[parts.length - 1];
    if (rightmost && /^[a-fA-F0-9:.]{3,45}$/.test(rightmost)) {
      return rightmost;
    }
  }
  return 'unknown';
}

export function getClientIp(req: NextRequest | Request): string {
  return extractIpFromHeaders(req.headers);
}

export function checkRateLimit(key: string, config: RateLimitConfig): RateLimitResult {
  const now = Date.now();
  pruneExpired(now);

  const existing = store.get(key);
  if (!existing || existing.resetAt <= now) {
    const resetAt = now + config.windowMs;
    store.set(key, { count: 1, resetAt });
    return {
      allowed: true,
      limit: config.limit,
      remaining: Math.max(0, config.limit - 1),
      resetAt,
      retryAfterSeconds: Math.ceil(config.windowMs / 1000),
    };
  }

  existing.count += 1;
  const remaining = Math.max(0, config.limit - existing.count);
  const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));

  return {
    allowed: existing.count <= config.limit,
    limit: config.limit,
    remaining,
    resetAt: existing.resetAt,
    retryAfterSeconds,
  };
}

/** True sliding-window limiter keeping exact timestamps within `config.windowMs`. */
export function checkSlidingRateLimit(key: string, config: RateLimitConfig): RateLimitResult {
  const now = Date.now();
  const windowStart = now - config.windowMs;

  if (slidingStore.size >= 1000) {
    for (const [k, stamps] of slidingStore.entries()) {
      const fresh = stamps.filter((t) => t > windowStart);
      if (fresh.length === 0) {
        slidingStore.delete(k);
      } else {
        slidingStore.set(k, fresh);
      }
    }
  }

  const prev = (slidingStore.get(key) ?? []).filter((t) => t > windowStart);
  if (prev.length >= config.limit) {
    const oldest = prev[0] ?? now;
    const resetAt = oldest + config.windowMs;
    return {
      allowed: false,
      limit: config.limit,
      remaining: 0,
      resetAt,
      retryAfterSeconds: Math.max(1, Math.ceil((resetAt - now) / 1000)),
    };
  }

  const next = [...prev, now];
  slidingStore.set(key, next);
  const oldest = next[0] ?? now;
  const resetAt = oldest + config.windowMs;

  return {
    allowed: true,
    limit: config.limit,
    remaining: Math.max(0, config.limit - next.length),
    resetAt,
    retryAfterSeconds: Math.max(1, Math.ceil((resetAt - now) / 1000)),
  };
}

export function rateLimitHeaders(result: RateLimitResult): Record<string, string> {
  const headers: Record<string, string> = {
    'X-RateLimit-Limit': String(result.limit),
    'X-RateLimit-Remaining': String(result.remaining),
    'X-RateLimit-Reset': String(Math.ceil(result.resetAt / 1000)),
  };
  if (!result.allowed) {
    headers['Retry-After'] = String(result.retryAfterSeconds);
  }
  return headers;
}

export function tooManyRequestsResponse(
  result: RateLimitResult,
  extraHeaders: Record<string, string> = {},
): NextResponse {
  return NextResponse.json(
    {
      ok: false,
      error: `Too many requests. Please wait ${result.retryAfterSeconds} seconds and try again.`,
    },
    {
      status: 429,
      headers: {
        ...extraHeaders,
        ...rateLimitHeaders(result),
      },
    },
  );
}
