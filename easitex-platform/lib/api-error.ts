import { NextResponse } from 'next/server';

const INTERNAL_PATTERNS = [
  /postgres/i,
  /supabase/i,
  /schema/i,
  /relation\s+"[^"]+"/i,
  /column\s+"[^"]+"/i,
  /constraint\s+"[^"]+"/i,
  /at\s+\S+\s+\([^)]+:\d+:\d+\)/,
  /[A-Z]:\\[^\s]+/,
  /\/(?:var|home|Users|app|usr|etc)\/[^\s]+/,
  /ECONNREFUSED|ENOTFOUND|ETIMEDOUT|getaddrinfo/i,
  /_(?:KEY|SECRET|TOKEN|SALT|URL)\b/,
  /SUPABASE_|WHATSAPP_|POLL_HASH_SALT|CRON_SECRET/,
];

export type BoundedJsonResult =
  | { ok: true; data: unknown }
  | { ok: false; error: string; status: number };

/** Reads and parses a JSON request body up to `maxBytes`, returning 413 if oversized. */
export async function readBoundedJson(
  req: Request,
  maxBytes = 8192,
): Promise<BoundedJsonResult> {
  const lenHeader = req.headers.get('content-length');
  if (lenHeader) {
    const declared = Number.parseInt(lenHeader, 10);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return { ok: false, error: 'Request payload is too large.', status: 413 };
    }
  }

  let rawText: string;
  try {
    rawText = await req.text();
  } catch {
    return { ok: false, error: 'Invalid request body.', status: 400 };
  }

  if (Buffer.byteLength(rawText, 'utf8') > maxBytes) {
    return { ok: false, error: 'Request payload is too large.', status: 413 };
  }

  try {
    return { ok: true, data: JSON.parse(rawText) as unknown };
  } catch {
    return { ok: false, error: 'Invalid JSON request body.', status: 400 };
  }
}

export function safeErrorMessage(err: unknown, fallback: string): string {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null && 'message' in err && typeof (err as { message?: unknown }).message === 'string'
        ? (err as { message: string }).message
        : '';

  if (err) {
    console.error(`[API Error] ${fallback}:`, raw || err);
  }

  if (process.env.DEBUG_API_ERRORS === 'true' && process.env.NODE_ENV !== 'production') {
    if (raw && raw.length <= 180 && !INTERNAL_PATTERNS.some((re) => re.test(raw))) {
      return raw.split('\n')[0]?.trim() || fallback;
    }
  }

  return fallback;
}

export function jsonError(
  message: string,
  status = 400,
  headers?: Record<string, string>,
): NextResponse {
  return NextResponse.json(
    { ok: false, error: message },
    {
      status,
      headers: {
        'X-Content-Type-Options': 'nosniff',
        ...headers,
      },
    },
  );
}
