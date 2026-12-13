import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { jsonError, readBoundedJson } from '@/lib/api-error';
import { getCorsHeaders } from '@/lib/cors';
import {
  checkRateLimit,
  getClientIp,
  rateLimitHeaders,
  tooManyRequestsResponse,
} from '@/lib/rate-limit';
import { sanitizeText } from '@/lib/sanitize';
import { sustainabilityInputSchema } from '@/lib/schemas';
import { getAdminServiceClient, getServerClient } from '@/lib/supabase';
import {
  calculateSustainabilityScore,
  type SustainabilityInput,
} from '@/lib/sustainability-score';

export async function POST(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req, 'POST, OPTIONS');
  const ip = getClientIp(req);
  const limit = checkRateLimit(`score:${ip}`, { limit: 20, windowMs: 60 * 1000 });
  if (!limit.allowed) return tooManyRequestsResponse(limit, corsHeaders);

  const bodyRes = await readBoundedJson(req, 16384);
  if (!bodyRes.ok) {
    return jsonError(bodyRes.error, bodyRes.status, {
      ...corsHeaders,
      ...rateLimitHeaders(limit),
    });
  }
  const raw = bodyRes.data;

  const parsed = sustainabilityInputSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError(
      parsed.error.issues[0]?.message ?? 'Invalid assessment payload. Please verify your numeric inputs.',
      400,
      { ...corsHeaders, ...rateLimitHeaders(limit) },
    );
  }

  const data = parsed.data;
  const input: SustainabilityInput = {
    skuName: sanitizeText(data.skuName, 120) || 'Unnamed Textile Lot',
    millName: sanitizeText(data.millName, 120) || 'Partner Export Mill',
    organicPct: data.organicPct,
    recycledPct: data.recycledPct,
    virginPct: data.virginPct,
    renewablePct: data.renewablePct,
    carbonIntensity: data.carbonIntensity,
    transportMode: data.transportMode,
    waterLiters: data.waterLiters,
    zldStatus: data.zldStatus,
    certs: data.certs,
    traceabilityTier: data.traceabilityTier,
    socialAudit: data.socialAudit,
  };

  const result = calculateSustainabilityScore(input);
  const assessedAt = new Date().toISOString();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  const verificationId = `ETX-DPP-${assessedAt.slice(0, 10).replace(/-/g, '')}-${suffix}`;

  let savedToDatabase = false;
  try {
    const sb = getAdminServiceClient() ?? getServerClient();
    if (sb) {
      const { error } = await sb.from('sustainability_assessments').insert({
        verification_id: verificationId,
        sku_name: input.skuName,
        mill_name: input.millName,
        total_score: result.totalScore,
        grade: result.grade,
        verdict: result.verdict,
        payload: input,
      });
      if (!error) {
        savedToDatabase = true;
      }
    }
  } catch {
    // Graceful fallback when Supabase table is not yet initialized
  }

  return NextResponse.json(
    {
      ok: true,
      verificationId,
      assessedAt,
      savedToDatabase,
      input,
      result,
    },
    { headers: { ...corsHeaders, ...rateLimitHeaders(limit) } },
  );
}
