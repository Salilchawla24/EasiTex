import { NextRequest, NextResponse } from 'next/server';
import { revalidateEditorialPaths } from '@/app/actions';
import {
  isSafeExternalFeedUrl,
  requireAdminRequest,
  setAdminAuthCookies,
} from '@/lib/admin-auth';
import { jsonError, readBoundedJson, safeErrorMessage } from '@/lib/api-error';
import { getCorsHeaders } from '@/lib/cors';
import { checkRateLimit, getClientIp, tooManyRequestsResponse } from '@/lib/rate-limit';
import {
  externalNewsInputSchema,
  externalNewsPatchSchema,
  uuidSchema,
} from '@/lib/schemas';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req, 'POST, PATCH, DELETE, OPTIONS', true);
  const ip = getClientIp(req);
  const limit = checkRateLimit(`admin-wire:${ip}`, { limit: 30, windowMs: 60 * 1000 });
  if (!limit.allowed) return tooManyRequestsResponse(limit, corsHeaders);

  const auth = await requireAdminRequest(req);
  if (!auth.ok) return auth.response;

  const bodyRes = await readBoundedJson(req, 8192);
  if (!bodyRes.ok) {
    return jsonError(bodyRes.error, bodyRes.status, corsHeaders);
  }
  const raw = bodyRes.data;

  const parsed = externalNewsInputSchema.safeParse(raw);
  if (!parsed.success || !isSafeExternalFeedUrl(parsed.data.source_url)) {
    return jsonError(
      'Enter a headline (5+ chars), source name, and valid public https:// URL for the wire item.',
      400,
      corsHeaders,
    );
  }

  try {
    let { error } = await auth.userClient.from('external_news').insert({
      title: parsed.data.title,
      source_name: parsed.data.source_name,
      source_url: parsed.data.source_url,
      category: parsed.data.category,
      feed_target: parsed.data.feed_target,
      published_at: new Date().toISOString(),
      is_approved: true,
    });

    if (error && error.message?.includes('feed_target')) {
      if (parsed.data.feed_target === 'owner') {
        return jsonError(
          'Run supabase/schema.sql in Supabase SQL Editor to enable Owner Feed routing.',
          400,
          corsHeaders,
        );
      }
      const retry = await auth.userClient.from('external_news').insert({
        title: parsed.data.title,
        source_name: parsed.data.source_name,
        source_url: parsed.data.source_url,
        category: parsed.data.category,
        published_at: new Date().toISOString(),
        is_approved: true,
      });
      error = retry.error;
    }

    if (error) {
      if (error.code === '23505') {
        return jsonError('A wire item with that URL already exists.', 409, corsHeaders);
      }
      return jsonError(safeErrorMessage(error, 'Could not add wire item.'), 500, corsHeaders);
    }

    await revalidateEditorialPaths();
    const res = NextResponse.json({ ok: true }, { headers: corsHeaders });
    if (auth.refreshedSession) setAdminAuthCookies(res, auth.refreshedSession);
    return res;
  } catch (err) {
    return jsonError(safeErrorMessage(err, 'Could not add wire item.'), 500, corsHeaders);
  }
}

export async function PATCH(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req, 'POST, PATCH, DELETE, OPTIONS', true);
  const ip = getClientIp(req);
  const limit = checkRateLimit(`admin-wire:${ip}`, { limit: 40, windowMs: 60 * 1000 });
  if (!limit.allowed) return tooManyRequestsResponse(limit, corsHeaders);

  const auth = await requireAdminRequest(req);
  if (!auth.ok) return auth.response;

  const bodyRes = await readBoundedJson(req, 8192);
  if (!bodyRes.ok) {
    return jsonError(bodyRes.error, bodyRes.status, corsHeaders);
  }
  const raw = bodyRes.data;

  const parsed = externalNewsPatchSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? 'Invalid wire update.', 400, corsHeaders);
  }

  const updateFields: { is_approved?: boolean; feed_target?: 'wire' | 'owner' } = {};
  if (parsed.data.is_approved !== undefined) updateFields.is_approved = parsed.data.is_approved;
  if (parsed.data.feed_target !== undefined) updateFields.feed_target = parsed.data.feed_target;

  try {
    const { error } = await auth.userClient
      .from('external_news')
      .update(updateFields)
      .eq('id', parsed.data.id);

    if (error) {
      if (error.message?.includes('feed_target')) {
        return jsonError(
          'Run supabase/schema.sql in Supabase SQL Editor to enable Owner Feed routing.',
          400,
          corsHeaders,
        );
      }
      return jsonError(safeErrorMessage(error, 'Could not update wire item.'), 500, corsHeaders);
    }

    await revalidateEditorialPaths();
    const res = NextResponse.json({ ok: true }, { headers: corsHeaders });
    if (auth.refreshedSession) setAdminAuthCookies(res, auth.refreshedSession);
    return res;
  } catch (err) {
    return jsonError(safeErrorMessage(err, 'Could not update wire item.'), 500, corsHeaders);
  }
}

export async function DELETE(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req, 'POST, PATCH, DELETE, OPTIONS', true);
  const ip = getClientIp(req);
  const limit = checkRateLimit(`admin-wire:${ip}`, { limit: 30, windowMs: 60 * 1000 });
  if (!limit.allowed) return tooManyRequestsResponse(limit, corsHeaders);

  const auth = await requireAdminRequest(req);
  if (!auth.ok) return auth.response;

  const idParam = req.nextUrl.searchParams.get('id') ?? '';
  const parsedId = uuidSchema.safeParse(idParam);
  if (!parsedId.success) {
    return jsonError('Invalid wire item ID.', 400, corsHeaders);
  }

  try {
    const { error } = await auth.userClient.from('external_news').delete().eq('id', parsedId.data);
    if (error) {
      return jsonError(safeErrorMessage(error, 'Could not delete wire item.'), 500, corsHeaders);
    }

    await revalidateEditorialPaths();
    const res = NextResponse.json({ ok: true }, { headers: corsHeaders });
    if (auth.refreshedSession) setAdminAuthCookies(res, auth.refreshedSession);
    return res;
  } catch (err) {
    return jsonError(safeErrorMessage(err, 'Could not delete wire item.'), 500, corsHeaders);
  }
}
