import { NextRequest, NextResponse } from 'next/server';
import {
  assertSafePublicDestination,
  requireAdminRequest,
  setAdminAuthCookies,
} from '@/lib/admin-auth';
import { jsonError, readBoundedJson, safeErrorMessage } from '@/lib/api-error';
import { getCorsHeaders } from '@/lib/cors';
import { checkRateLimit, getClientIp, tooManyRequestsResponse } from '@/lib/rate-limit';
import { fetchSingleFeed } from '@/lib/rss-aggregator';
import { testFeedSchema } from '@/lib/schemas';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req, 'POST, OPTIONS', true);
  const ip = getClientIp(req);
  const limit = checkRateLimit(`admin-test-feed:${ip}`, { limit: 15, windowMs: 60 * 1000 });
  if (!limit.allowed) return tooManyRequestsResponse(limit, corsHeaders);

  const auth = await requireAdminRequest(req);
  if (!auth.ok) return auth.response;

  const bodyRes = await readBoundedJson(req, 8192);
  if (!bodyRes.ok) {
    return jsonError(bodyRes.error, bodyRes.status, corsHeaders);
  }
  const raw = bodyRes.data;

  const parsed = testFeedSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError(
      parsed.error.issues[0]?.message ?? 'Enter a valid public https:// or http:// RSS feed URL.',
      400,
      corsHeaders,
    );
  }

  const safeDest = await assertSafePublicDestination(parsed.data.url);
  if (!safeDest) {
    return jsonError(
      'Enter a valid public https:// or http:// RSS feed URL.',
      400,
      corsHeaders,
    );
  }

  try {
    const items = await fetchSingleFeed({
      label: parsed.data.label || 'Test Feed',
      defaultSourceName: parsed.data.default_source_name || 'External Source',
      url: parsed.data.url,
      isGoogleNews: parsed.data.is_google_news,
      skipKeywordFilter: parsed.data.skip_keyword_filter,
    });

    const res = NextResponse.json(
      {
        ok: true,
        count: items.length,
        preview: items.slice(0, 5).map((item) => ({
          title: item.title,
          source_name: item.source_name,
          category: item.category,
          published_at: item.published_at,
          source_url: item.source_url,
        })),
      },
      { headers: corsHeaders },
    );
    if (auth.refreshedSession) setAdminAuthCookies(res, auth.refreshedSession);
    return res;
  } catch (err) {
    return jsonError(
      safeErrorMessage(err, 'Failed to fetch or parse RSS XML from that URL.'),
      422,
      corsHeaders,
    );
  }
}
