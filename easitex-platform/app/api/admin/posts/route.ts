import { NextRequest, NextResponse } from 'next/server';
import { revalidateEditorialPaths } from '@/app/actions';
import { requireAdminRequest, setAdminAuthCookies } from '@/lib/admin-auth';
import { jsonError, readBoundedJson, safeErrorMessage } from '@/lib/api-error';
import { getCorsHeaders } from '@/lib/cors';
import { checkRateLimit, getClientIp, tooManyRequestsResponse } from '@/lib/rate-limit';
import { sendInstantAlertForPost } from '@/lib/newsletter';
import { articleInputSchema, articlePatchSchema, uuidSchema } from '@/lib/schemas';
import { getAdminServiceClient } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req, 'POST, PATCH, DELETE, OPTIONS', true);
  const ip = getClientIp(req);
  const limit = checkRateLimit(`admin-posts:${ip}`, { limit: 30, windowMs: 60 * 1000 });
  if (!limit.allowed) return tooManyRequestsResponse(limit, corsHeaders);

  const auth = await requireAdminRequest(req);
  if (!auth.ok) return auth.response;

  const bodyRes = await readBoundedJson(req, 262144);
  if (!bodyRes.ok) {
    return jsonError(bodyRes.error, bodyRes.status, corsHeaders);
  }
  const raw = bodyRes.data;

  const parsed = articleInputSchema.safeParse(raw);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? 'form');
      if (!errors[key]) errors[key] = issue.message;
    }
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid dispatch fields.', errors },
      { status: 400, headers: corsHeaders },
    );
  }

  const data = parsed.data;
  const payload = {
    title: data.title,
    slug: data.slug,
    category: data.category,
    summary: data.summary,
    content: data.content,
    author_name: data.author_name,
    source_attribution: data.source_attribution?.trim() || null,
    tags: data.tags,
    read_time_minutes: data.read_time_minutes,
    cover_image_url: data.cover_image_url?.trim() || null,
    is_featured: data.is_featured,
    published: data.published,
  };

  try {
    const { data: savedRow, error } = data.id
      ? await auth.userClient.from('easitex_posts').update(payload).eq('id', data.id).select('id').maybeSingle()
      : await auth.userClient.from('easitex_posts').insert(payload).select('id').maybeSingle();

    if (error) {
      if (error.code === '23505') {
        return jsonError('That slug is already in use. Choose another slug.', 409, corsHeaders);
      }
      return jsonError(safeErrorMessage(error, 'Could not save dispatch.'), 500, corsHeaders);
    }

    await revalidateEditorialPaths(payload.slug);

    if (payload.published && savedRow?.id) {
      const sb = getAdminServiceClient();
      if (sb) {
        await sendInstantAlertForPost(sb, savedRow.id).catch(() => null);
      }
    }

    const res = NextResponse.json(
      { ok: true, id: savedRow?.id ?? data.id ?? null, slug: payload.slug },
      { headers: corsHeaders },
    );
    if (auth.refreshedSession) setAdminAuthCookies(res, auth.refreshedSession);
    return res;
  } catch (err) {
    return jsonError(safeErrorMessage(err, 'Could not save dispatch.'), 500, corsHeaders);
  }
}

export async function PATCH(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req, 'POST, PATCH, DELETE, OPTIONS', true);
  const ip = getClientIp(req);
  const limit = checkRateLimit(`admin-posts:${ip}`, { limit: 40, windowMs: 60 * 1000 });
  if (!limit.allowed) return tooManyRequestsResponse(limit, corsHeaders);

  const auth = await requireAdminRequest(req);
  if (!auth.ok) return auth.response;

  const bodyRes = await readBoundedJson(req, 262144);
  if (!bodyRes.ok) {
    return jsonError(bodyRes.error, bodyRes.status, corsHeaders);
  }
  const raw = bodyRes.data;

  const parsed = articlePatchSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? 'Invalid update payload.', 400, corsHeaders);
  }

  const updateFields: { published?: boolean; is_featured?: boolean } = {};
  if (parsed.data.published !== undefined) updateFields.published = parsed.data.published;
  if (parsed.data.is_featured !== undefined) updateFields.is_featured = parsed.data.is_featured;

  try {
    const { data: updated, error } = await auth.userClient
      .from('easitex_posts')
      .update(updateFields)
      .eq('id', parsed.data.id)
      .select('slug')
      .maybeSingle();

    if (error) {
      return jsonError(safeErrorMessage(error, 'Could not update dispatch.'), 500, corsHeaders);
    }

    await revalidateEditorialPaths(updated?.slug);

    if (parsed.data.published === true) {
      const sb = getAdminServiceClient();
      if (sb) {
        await sendInstantAlertForPost(sb, parsed.data.id).catch(() => null);
      }
    }

    const res = NextResponse.json({ ok: true }, { headers: corsHeaders });
    if (auth.refreshedSession) setAdminAuthCookies(res, auth.refreshedSession);
    return res;
  } catch (err) {
    return jsonError(safeErrorMessage(err, 'Could not update dispatch.'), 500, corsHeaders);
  }
}

export async function DELETE(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req, 'POST, PATCH, DELETE, OPTIONS', true);
  const ip = getClientIp(req);
  const limit = checkRateLimit(`admin-posts:${ip}`, { limit: 30, windowMs: 60 * 1000 });
  if (!limit.allowed) return tooManyRequestsResponse(limit, corsHeaders);

  const auth = await requireAdminRequest(req);
  if (!auth.ok) return auth.response;

  const idParam = req.nextUrl.searchParams.get('id') ?? '';
  const parsedId = uuidSchema.safeParse(idParam);
  if (!parsedId.success) {
    return jsonError('Invalid dispatch ID.', 400, corsHeaders);
  }

  try {
    const { data: removed, error } = await auth.userClient
      .from('easitex_posts')
      .delete()
      .eq('id', parsedId.data)
      .select('slug')
      .maybeSingle();

    if (error) {
      return jsonError(safeErrorMessage(error, 'Could not delete dispatch.'), 500, corsHeaders);
    }

    await revalidateEditorialPaths(removed?.slug);
    const res = NextResponse.json({ ok: true }, { headers: corsHeaders });
    if (auth.refreshedSession) setAdminAuthCookies(res, auth.refreshedSession);
    return res;
  } catch (err) {
    return jsonError(safeErrorMessage(err, 'Could not delete dispatch.'), 500, corsHeaders);
  }
}
