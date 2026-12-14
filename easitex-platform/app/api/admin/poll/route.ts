import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRequest, setAdminAuthCookies } from '@/lib/admin-auth';
import { jsonError, readBoundedJson, safeErrorMessage } from '@/lib/api-error';
import { getCorsHeaders } from '@/lib/cors';
import { checkRateLimit, getClientIp, tooManyRequestsResponse } from '@/lib/rate-limit';
import { pollDeleteSchema, pollInputSchema, pollPatchSchema } from '@/lib/schemas';
import { getAdminServiceClient } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(req, 'POST, PATCH, DELETE, OPTIONS', true),
  });
}

/** Publishes a fresh 4-option active poll (deactivating any previous active poll). */
export async function POST(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req, 'POST, PATCH, DELETE, OPTIONS', true);
  const ip = getClientIp(req);
  const limit = checkRateLimit(`admin-poll:${ip}`, { limit: 25, windowMs: 60 * 1000 });
  if (!limit.allowed) return tooManyRequestsResponse(limit, corsHeaders);

  const auth = await requireAdminRequest(req);
  if (!auth.ok) return auth.response;

  const bodyRes = await readBoundedJson(req, 8192);
  if (!bodyRes.ok) {
    return jsonError(bodyRes.error, bodyRes.status, corsHeaders);
  }

  const parsed = pollInputSchema.safeParse(bodyRes.data);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? 'Invalid poll details.', 400, corsHeaders);
  }

  try {
    const sb = getAdminServiceClient() ?? auth.userClient;

    const { error: deactivateErr } = await sb
      .from('polls')
      .update({ is_active: false })
      .eq('is_active', true);

    if (deactivateErr) {
      return jsonError(safeErrorMessage(deactivateErr, 'Could not deactivate prior poll.'), 500, corsHeaders);
    }

    const { data, error: insertErr } = await sb
      .from('polls')
      .insert({
        question: parsed.data.question,
        option_1: parsed.data.option_1,
        option_2: parsed.data.option_2,
        option_3: parsed.data.option_3,
        option_4: parsed.data.option_4,
        is_active: true,
      })
      .select('*')
      .single();

    if (insertErr) {
      return jsonError(safeErrorMessage(insertErr, 'Could not publish new poll.'), 500, corsHeaders);
    }

    revalidatePath('/');
    revalidatePath('/polls');

    const res = NextResponse.json({ ok: true, poll: data }, { headers: corsHeaders });
    if (auth.refreshedSession) setAdminAuthCookies(res, auth.refreshedSession);
    return res;
  } catch (err) {
    return jsonError(safeErrorMessage(err, 'Could not publish new poll.'), 500, corsHeaders);
  }
}

/** Updates a poll's text (preserving votes), toggles LIVE/CLOSED status, or resets its votes to 0. */
export async function PATCH(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req, 'POST, PATCH, DELETE, OPTIONS', true);
  const ip = getClientIp(req);
  const limit = checkRateLimit(`admin-poll:${ip}`, { limit: 30, windowMs: 60 * 1000 });
  if (!limit.allowed) return tooManyRequestsResponse(limit, corsHeaders);

  const auth = await requireAdminRequest(req);
  if (!auth.ok) return auth.response;

  const bodyRes = await readBoundedJson(req, 8192);
  if (!bodyRes.ok) {
    return jsonError(bodyRes.error, bodyRes.status, corsHeaders);
  }

  const parsed = pollPatchSchema.safeParse(bodyRes.data);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? 'Invalid poll update.', 400, corsHeaders);
  }

  try {
    const sb = getAdminServiceClient() ?? auth.userClient;
    const data = parsed.data;

    if (data.action === 'toggle' && data.is_active) {
      const { error: closeOthersErr } = await sb
        .from('polls')
        .update({ is_active: false })
        .eq('is_active', true)
        .neq('id', data.id);

      if (closeOthersErr) {
        return jsonError(
          safeErrorMessage(closeOthersErr, 'Could not close other active polls.'),
          500,
          corsHeaders,
        );
      }
    }

    const patchFields =
      data.action === 'reset'
        ? { votes_1: 0, votes_2: 0, votes_3: 0, votes_4: 0 }
        : data.action === 'toggle'
          ? { is_active: data.is_active }
          : {
              question: data.question,
              option_1: data.option_1,
              option_2: data.option_2,
              option_3: data.option_3,
              option_4: data.option_4,
            };

    const { data: updated, error } = await sb
      .from('polls')
      .update(patchFields)
      .eq('id', data.id)
      .select('*')
      .single();

    if (error) {
      return jsonError(safeErrorMessage(error, 'Could not update poll.'), 500, corsHeaders);
    }

    if (data.action === 'reset') {
      await sb.from('poll_votes').delete().eq('poll_id', data.id);
    }

    revalidatePath('/');
    revalidatePath('/polls');

    const res = NextResponse.json({ ok: true, poll: updated }, { headers: corsHeaders });
    if (auth.refreshedSession) setAdminAuthCookies(res, auth.refreshedSession);
    return res;
  } catch (err) {
    return jsonError(safeErrorMessage(err, 'Could not update poll.'), 500, corsHeaders);
  }
}

/** Permanently deletes a poll (removing child `poll_votes` first and verifying deletion). */
export async function DELETE(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req, 'POST, PATCH, DELETE, OPTIONS', true);
  const ip = getClientIp(req);
  const limit = checkRateLimit(`admin-poll:${ip}`, { limit: 25, windowMs: 60 * 1000 });
  if (!limit.allowed) return tooManyRequestsResponse(limit, corsHeaders);

  const auth = await requireAdminRequest(req);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const queryId = searchParams.get('id');

  let targetId: string | null = null;
  if (queryId) {
    const parsedQuery = pollDeleteSchema.safeParse({ id: queryId });
    if (!parsedQuery.success) {
      return jsonError('Invalid poll ID.', 400, corsHeaders);
    }
    targetId = parsedQuery.data.id;
  } else {
    const bodyRes = await readBoundedJson(req, 2048);
    if (!bodyRes.ok) {
      return jsonError(bodyRes.error, bodyRes.status, corsHeaders);
    }
    const parsedBody = pollDeleteSchema.safeParse(bodyRes.data);
    if (!parsedBody.success) {
      return jsonError('Invalid poll ID.', 400, corsHeaders);
    }
    targetId = parsedBody.data.id;
  }

  try {
    const sb = getAdminServiceClient() ?? auth.userClient;

    // Delete child vote records first, then the poll row and confirm deletion.
    const { error: votesErr } = await sb.from('poll_votes').delete().eq('poll_id', targetId);
    if (votesErr && votesErr.code !== '42P01') {
      return jsonError(
        safeErrorMessage(votesErr, 'Could not remove poll vote records.'),
        500,
        corsHeaders,
      );
    }

    const { data: deletedRows, error } = await sb
      .from('polls')
      .delete()
      .eq('id', targetId)
      .select('id');

    if (error) {
      return jsonError(safeErrorMessage(error, 'Could not delete poll.'), 500, corsHeaders);
    }
    if (!deletedRows || deletedRows.length === 0) {
      return jsonError(
        'Poll could not be deleted (not found or missing delete permission).',
        403,
        corsHeaders,
      );
    }

    revalidatePath('/');
    revalidatePath('/polls');

    const res = NextResponse.json({ ok: true, deletedId: targetId }, { headers: corsHeaders });
    if (auth.refreshedSession) setAdminAuthCookies(res, auth.refreshedSession);
    return res;
  } catch (err) {
    return jsonError(safeErrorMessage(err, 'Could not delete poll.'), 500, corsHeaders);
  }
}
