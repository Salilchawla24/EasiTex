import { NextRequest, NextResponse } from 'next/server';
import { jsonError, safeErrorMessage } from '@/lib/api-error';
import { sendDigestToActiveSubscribers, timingSafeBearerMatch } from '@/lib/newsletter';
import { checkRateLimit, getClientIp, tooManyRequestsResponse } from '@/lib/rate-limit';
import { getAdminServiceClient } from '@/lib/supabase';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

async function handleDigestCron(req: NextRequest) {
  const ip = getClientIp(req);
  const limit = checkRateLimit(`cron-digest:${ip}`, { limit: 10, windowMs: 60_000 });
  if (!limit.allowed) return tooManyRequestsResponse(limit);

  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return jsonError('Cron endpoint is not configured.', 503);
  }

  if (!timingSafeBearerMatch(req.headers.get('authorization'), secret)) {
    return jsonError('Unauthorized', 401);
  }

  const sb = getAdminServiceClient();
  if (!sb) {
    return jsonError('Supabase service credentials are not configured.', 503);
  }

  try {
    const outcome = await sendDigestToActiveSubscribers(sb);
    return NextResponse.json(outcome, {
      status: outcome.status,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    return jsonError(safeErrorMessage(err, 'Digest run failed.'), 500);
  }
}

export async function GET(req: NextRequest) {
  return handleDigestCron(req);
}

export async function POST(req: NextRequest) {
  return handleDigestCron(req);
}
