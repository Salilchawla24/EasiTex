import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminRequest, setAdminAuthCookies } from '@/lib/admin-auth';
import { jsonError, readBoundedJson, safeErrorMessage } from '@/lib/api-error';
import { createCorsPreflightResponse, getCorsHeaders } from '@/lib/cors';
import { sendInstantAlertForPost, timingSafeBearerMatch } from '@/lib/newsletter';
import { checkRateLimit, getClientIp, tooManyRequestsResponse } from '@/lib/rate-limit';
import { uuidSchema } from '@/lib/schemas';
import { getAdminServiceClient } from '@/lib/supabase';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const instantPayloadSchema = z
  .object({
    postId: uuidSchema,
  })
  .strict();

export function OPTIONS(req: NextRequest) {
  return createCorsPreflightResponse(req, 'POST, OPTIONS', true);
}

export async function POST(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req, 'POST, OPTIONS', true);
  const ip = getClientIp(req);
  const limit = checkRateLimit(`newsletter-instant:${ip}`, { limit: 20, windowMs: 60_000 });
  if (!limit.allowed) return tooManyRequestsResponse(limit, corsHeaders);

  const cronSecret = process.env.CRON_SECRET?.trim();
  const hasBearerAuth =
    Boolean(cronSecret) &&
    timingSafeBearerMatch(req.headers.get('authorization'), cronSecret as string);

  let refreshedSession: Parameters<typeof setAdminAuthCookies>[1] | undefined;

  if (!hasBearerAuth) {
    const auth = await requireAdminRequest(req);
    if (!auth.ok) return auth.response;
    refreshedSession = auth.refreshedSession;
  }

  const parsedJson = await readBoundedJson(req, 4096);
  if (!parsedJson.ok) {
    return jsonError(parsedJson.error, parsedJson.status, corsHeaders);
  }

  const validated = instantPayloadSchema.safeParse(parsedJson.data);
  if (!validated.success) {
    return jsonError('Valid article postId is required.', 400, corsHeaders);
  }

  const sb = getAdminServiceClient();
  if (!sb) {
    return jsonError('Supabase service credentials are not configured.', 503, corsHeaders);
  }

  try {
    const outcome = await sendInstantAlertForPost(sb, validated.data.postId);
    const res = NextResponse.json(outcome, {
      status: outcome.status,
      headers: { ...corsHeaders, 'Cache-Control': 'no-store' },
    });
    if (refreshedSession) setAdminAuthCookies(res, refreshedSession);
    return res;
  } catch (err) {
    return jsonError(safeErrorMessage(err, 'Failed to send instant article alert.'), 500, corsHeaders);
  }
}
