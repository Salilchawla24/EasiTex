import crypto from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { jsonError, readBoundedJson, safeErrorMessage } from '@/lib/api-error';
import { getCorsHeaders } from '@/lib/cors';
import { DEFAULT_FALLBACK_POLL } from '@/lib/polls';
import {
  checkSlidingRateLimit,
  getClientIp,
  rateLimitHeaders,
  tooManyRequestsResponse,
} from '@/lib/rate-limit';
import { pollVoteSchema } from '@/lib/schemas';
import { getAdminServiceClient, getServerClient } from '@/lib/supabase';
import type { PollRecord } from '@/lib/types';

export const dynamic = 'force-dynamic';

const VOTE_COOKIE_PREFIX = 'easitex_pv_';

const globalVoteFallback = globalThis as typeof globalThis & {
  __easitexPreviewPollLedger?: Map<string, number>;
  __easitexPreviewPollState?: PollRecord;
};

const previewLedger =
  globalVoteFallback.__easitexPreviewPollLedger ??
  (globalVoteFallback.__easitexPreviewPollLedger = new Map<string, number>());

function getPreviewPoll(): PollRecord {
  if (!globalVoteFallback.__easitexPreviewPollState) {
    globalVoteFallback.__easitexPreviewPollState = { ...DEFAULT_FALLBACK_POLL };
  }
  return globalVoteFallback.__easitexPreviewPollState;
}

function voteCookieName(pollId: string): string {
  return `${VOTE_COOKIE_PREFIX}${pollId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
}

function setVoteCookie(res: NextResponse, pollId: string, optionNumber: number) {
  res.cookies.set(voteCookieName(pollId), String(optionNumber), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  });
}

function computeVoterHash(pollId: string, ip: string): string | null {
  const explicitSalt =
    process.env.POLL_HASH_SALT?.trim() || process.env.CRON_SECRET?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  let salt = explicitSalt;
  if (!salt && serviceKey) {
    salt = crypto
      .createHmac('sha256', serviceKey)
      .update('easitex-poll-salt-v1')
      .digest('hex');
  }
  if (!salt) {
    if (process.env.NODE_ENV === 'production') return null;
    salt = 'dev-only-poll-salt';
  }

  return crypto.createHmac('sha256', salt).update(`${pollId}:${ip}`).digest('hex');
}

async function fetchCurrentPoll(
  sb: SupabaseClient | null,
  pollId: string,
): Promise<PollRecord | null> {
  if (!sb || pollId === DEFAULT_FALLBACK_POLL.id) return getPreviewPoll();
  const { data } = await sb
    .from('polls')
    .select('*')
    .eq('id', pollId)
    .maybeSingle();
  return (data as PollRecord | null) ?? null;
}

function isDuplicateVoteError(error: { code?: string; message?: string; details?: string } | null): boolean {
  if (!error) return false;
  if (error.code === '23505') return true;
  const combined = `${error.message ?? ''} ${error.details ?? ''}`.toLowerCase();
  return combined.includes('duplicate') || combined.includes('poll_votes_unique_voter');
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(req, 'POST, OPTIONS'),
  });
}

export async function POST(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req, 'POST, OPTIONS');
  const ip = getClientIp(req);
  const limit = checkSlidingRateLimit(`poll-vote:${ip}`, { limit: 5, windowMs: 60 * 1000 });
  if (!limit.allowed) return tooManyRequestsResponse(limit, corsHeaders);

  const rlHeaders = rateLimitHeaders(limit);

  const bodyRes = await readBoundedJson(req, 4096);
  if (!bodyRes.ok) {
    return jsonError(bodyRes.error, bodyRes.status, { ...corsHeaders, ...rlHeaders });
  }
  const raw = bodyRes.data;

  const parsed = pollVoteSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? 'Invalid poll vote.', 400, {
      ...corsHeaders,
      ...rlHeaders,
    });
  }

  const { pollId, optionNumber, website } = parsed.data;
  const serviceSb = getAdminServiceClient();
  const publicSb = getServerClient();
  const readSb = serviceSb ?? publicSb;

  // Silent honeypot rejection for automated bots without counting any vote.
  if (website.trim().length > 0) {
    const current = (await fetchCurrentPoll(readSb, pollId)) ?? getPreviewPoll();
    return NextResponse.json(
      { ok: true, status: 'voted', poll: current },
      { headers: { ...corsHeaders, ...rlHeaders } },
    );
  }

  const voterHash = computeVoterHash(pollId, ip);
  if (!voterHash) {
    return jsonError('Voting service is not securely configured.', 503, {
      ...corsHeaders,
      ...rlHeaders,
    });
  }
  const cookieKey = voteCookieName(pollId);
  const existingCookieVal = req.cookies.get(cookieKey)?.value?.trim();
  const parsedCookieOption =
    existingCookieVal && /^[1-4]$/.test(existingCookieVal)
      ? (Number.parseInt(existingCookieVal, 10) as 1 | 2 | 3 | 4)
      : undefined;

  // Preview mode ONLY for the offline fallback poll when Supabase isn't serving a real DB poll.
  if (pollId === DEFAULT_FALLBACK_POLL.id) {
    const previewKey = `${pollId}:${voterHash}`;
    const currentPreview = getPreviewPoll();
    const previewTotal =
      currentPreview.votes_1 +
      currentPreview.votes_2 +
      currentPreview.votes_3 +
      currentPreview.votes_4;

    if (existingCookieVal && previewTotal > 0) {
      return NextResponse.json(
        {
          ok: true,
          status: 'already_voted',
          votedOption: parsedCookieOption,
          poll: currentPreview,
        },
        { headers: { ...corsHeaders, ...rlHeaders } },
      );
    }

    const existingOpt = previewLedger.get(previewKey);

    if (existingOpt !== undefined) {
      const res = NextResponse.json(
        {
          ok: true,
          status: 'already_voted',
          votedOption: existingOpt,
          poll: currentPreview,
        },
        { headers: { ...corsHeaders, ...rlHeaders } },
      );
      setVoteCookie(res, pollId, existingOpt);
      return res;
    }

    previewLedger.set(previewKey, optionNumber);
    const updatedPreview: PollRecord = {
      ...currentPreview,
      votes_1: currentPreview.votes_1 + (optionNumber === 1 ? 1 : 0),
      votes_2: currentPreview.votes_2 + (optionNumber === 2 ? 1 : 0),
      votes_3: currentPreview.votes_3 + (optionNumber === 3 ? 1 : 0),
      votes_4: currentPreview.votes_4 + (optionNumber === 4 ? 1 : 0),
    };
    globalVoteFallback.__easitexPreviewPollState = updatedPreview;

    const res = NextResponse.json(
      { ok: true, status: 'voted', votedOption: optionNumber, poll: updatedPreview },
      { headers: { ...corsHeaders, ...rlHeaders } },
    );
    setVoteCookie(res, pollId, optionNumber);
    return res;
  }

  if (!serviceSb) {
    return jsonError('Voting service is temporarily unavailable.', 503, {
      ...corsHeaders,
      ...rlHeaders,
    });
  }

  // Only treat the browser cookie as `already_voted` when the live poll actually has recorded votes
  // AND this voter/cookie isn't stale from an admin reset or earlier preview session.
  if (existingCookieVal) {
    const { data: existingVoteRow } = await serviceSb
      .from('poll_votes')
      .select('option_number')
      .eq('poll_id', pollId)
      .eq('voter_hash', voterHash)
      .maybeSingle();

    if (existingVoteRow) {
      const current = await fetchCurrentPoll(serviceSb, pollId);
      if (current) {
        return NextResponse.json(
          {
            ok: true,
            status: 'already_voted',
            votedOption: (existingVoteRow as { option_number?: number }).option_number ?? parsedCookieOption,
            poll: current,
          },
          { headers: { ...corsHeaders, ...rlHeaders } },
        );
      }
    }
  }

  // Production path: call locked-down service-role RPC `cast_secure_poll_vote`.
  try {
    const { data, error } = await serviceSb.rpc('cast_secure_poll_vote', {
      target_poll_id: pollId,
      option_number: optionNumber,
      p_voter_hash: voterHash,
    });

    if (isDuplicateVoteError(error)) {
      const [current, voteLookup] = await Promise.all([
        fetchCurrentPoll(serviceSb, pollId),
        serviceSb
          .from('poll_votes')
          .select('option_number')
          .eq('poll_id', pollId)
          .eq('voter_hash', voterHash)
          .maybeSingle(),
      ]);
      if (!current) {
        return jsonError('Active poll not found.', 404, { ...corsHeaders, ...rlHeaders });
      }
      const recordedOpt =
        (voteLookup.data as { option_number?: number } | null)?.option_number ??
        parsedCookieOption ??
        optionNumber;
      const res = NextResponse.json(
        {
          ok: true,
          status: 'already_voted',
          votedOption: recordedOpt,
          poll: current,
        },
        { headers: { ...corsHeaders, ...rlHeaders } },
      );
      setVoteCookie(res, pollId, recordedOpt);
      return res;
    }

    if (error || !data) {
      return jsonError(
        safeErrorMessage(error ?? new Error('Vote update failed'), 'Could not record vote.'),
        400,
        { ...corsHeaders, ...rlHeaders },
      );
    }

    revalidatePath('/');
    revalidatePath('/polls');

    const res = NextResponse.json(
      { ok: true, status: 'voted', votedOption: optionNumber, poll: data as PollRecord },
      { headers: { ...corsHeaders, ...rlHeaders } },
    );
    setVoteCookie(res, pollId, optionNumber);
    return res;
  } catch (err) {
    return jsonError(safeErrorMessage(err, 'Could not record vote.'), 500, {
      ...corsHeaders,
      ...rlHeaders,
    });
  }
}
