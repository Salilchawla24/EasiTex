import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRequest, setAdminAuthCookies } from '@/lib/admin-auth';
import { jsonError, safeErrorMessage } from '@/lib/api-error';
import { getCorsHeaders } from '@/lib/cors';
import { checkRateLimit, getClientIp, tooManyRequestsResponse } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req, 'GET, OPTIONS', true);
  const ip = getClientIp(req);
  const limit = checkRateLimit(`admin-dash:${ip}`, { limit: 60, windowMs: 60 * 1000 });
  if (!limit.allowed) return tooManyRequestsResponse(limit, corsHeaders);

  const auth = await requireAdminRequest(req);
  if (!auth.ok) return auth.response;

  try {
    const sb = auth.userClient;
    const [articlesRes, wireRes, feedsRes, subsRes, assessRes, pollRes] = await Promise.all([
      sb
        .from('easitex_posts')
        .select('*')
        .order('is_featured', { ascending: false })
        .order('published_at', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false }),
      sb
        .from('external_news')
        .select('*')
        .order('published_at', { ascending: false })
        .limit(40),
      sb.from('rss_feeds').select('*').order('created_at', { ascending: true }),
      sb
        .from('subscribers')
        .select('id, email, source, created_at')
        .order('created_at', { ascending: false })
        .limit(100),
      sb
        .from('sustainability_assessments')
        .select('id, verification_id, sku_name, mill_name, total_score, grade, verdict, created_at')
        .order('created_at', { ascending: false })
        .limit(50),
      sb
        .from('polls')
        .select('*')
        .order('is_active', { ascending: false })
        .order('created_at', { ascending: false }),
    ]);

    if (articlesRes.error) {
      return jsonError(
        safeErrorMessage(articlesRes.error, 'Could not load articles.'),
        500,
        corsHeaders,
      );
    }

    for (const [name, queryRes] of [
      ['external_news', wireRes],
      ['rss_feeds', feedsRes],
      ['subscribers', subsRes],
      ['sustainability_assessments', assessRes],
      ['polls', pollRes],
    ] as const) {
      if (queryRes.error) {
        console.error(`[Admin Dashboard] ${name} query error:`, queryRes.error.message);
      }
    }

    const pollList = pollRes.error ? [] : (pollRes.data ?? []);
    const activePoll = pollList.find((p) => (p as { is_active?: boolean }).is_active) ?? null;

    const res = NextResponse.json(
      {
        ok: true,
        articles: articlesRes.data ?? [],
        wireItems: wireRes.error ? [] : (wireRes.data ?? []),
        feedsTableMissing: Boolean(feedsRes.error),
        feeds: feedsRes.error ? [] : (feedsRes.data ?? []),
        subscribers: subsRes.error ? [] : (subsRes.data ?? []),
        assessments: assessRes.error ? [] : (assessRes.data ?? []),
        pollsTableMissing: Boolean(pollRes.error),
        polls: pollList,
        activePoll,
      },
      {
        headers: {
          ...corsHeaders,
          'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
        },
      },
    );
    if (auth.refreshedSession) setAdminAuthCookies(res, auth.refreshedSession);
    return res;
  } catch (err) {
    return jsonError(safeErrorMessage(err, 'Failed to load dashboard data.'), 500, corsHeaders);
  }
}
