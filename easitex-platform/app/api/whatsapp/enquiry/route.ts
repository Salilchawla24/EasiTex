import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { readBoundedJson } from '@/lib/api-error';
import { getCorsHeaders } from '@/lib/cors';
import {
  checkRateLimit,
  getClientIp,
  rateLimitHeaders,
  tooManyRequestsResponse,
} from '@/lib/rate-limit';
import {
  WHATSAPP_DISPLAY_NUMBER,
  WHATSAPP_TOPICS,
  buildWhatsAppChatUrl,
  normalizeWhatsAppRecipient,
  readWhatsAppCloudConfig,
  sendWhatsAppCloudEnquiryAck,
} from '@/lib/whatsapp';

export const dynamic = 'force-dynamic';

const whatsappEnquirySchema = z
  .object({
    name: z.string().trim().min(2, 'Enter your name (at least 2 characters).').max(120),
    organization: z.string().trim().max(160).optional().default(''),
    phone: z.string().trim().max(32).optional().default(''),
    topicId: z.string().trim().max(60),
    message: z.string().trim().min(5, 'Add a brief message (at least 5 characters).').max(1000),
    website: z.string().max(200).optional().default(''),
  })
  .strict();

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(req, 'POST, OPTIONS'),
  });
}

export async function POST(req: NextRequest) {
  const corsHeaders = getCorsHeaders(req, 'POST, OPTIONS');
  const ip = getClientIp(req);
  const limit = checkRateLimit(`whatsapp-enquiry:${ip}`, { limit: 10, windowMs: 60 * 1000 });
  if (!limit.allowed) return tooManyRequestsResponse(limit, corsHeaders);

  const bodyRes = await readBoundedJson(req, 8192);
  if (!bodyRes.ok) {
    return NextResponse.json(
      { ok: false, error: bodyRes.error },
      { status: bodyRes.status, headers: { ...corsHeaders, ...rateLimitHeaders(limit) } },
    );
  }
  const raw = bodyRes.data;

  const parsed = whatsappEnquirySchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? 'message');
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return NextResponse.json(
      { ok: false, error: 'Please check the highlighted fields.', errors: fieldErrors },
      { status: 400, headers: { ...corsHeaders, ...rateLimitHeaders(limit) } },
    );
  }

  const data = parsed.data;
  // Honeypot check: silently accept spam submissions without calling WhatsApp APIs.
  if (data.website) {
    return NextResponse.json(
      {
        ok: true,
        mode: 'click-to-chat',
        chatUrl: buildWhatsAppChatUrl(),
      },
      { headers: { ...corsHeaders, ...rateLimitHeaders(limit) } },
    );
  }

  const topic =
    WHATSAPP_TOPICS.find((t) => t.id === data.topicId) ?? WHATSAPP_TOPICS[0];

  const chatUrl = buildWhatsAppChatUrl({
    topicLabel: topic.label,
    name: data.name,
    organization: data.organization || undefined,
    message: data.message,
  });

  const normalizedPhone = normalizeWhatsAppRecipient(data.phone);
  if (data.phone && !normalizedPhone) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Enter a valid WhatsApp number with country code (e.g. +91-98XXXXXXXX).',
        errors: { phone: 'Enter a valid 10–15 digit WhatsApp number.' },
      },
      { status: 400, headers: { ...corsHeaders, ...rateLimitHeaders(limit) } },
    );
  }

  const cloudCfg = readWhatsAppCloudConfig();
  if (normalizedPhone && cloudCfg.canSend) {
    // Prevent SMS/WhatsApp pumping to arbitrary third-party phone numbers.
    const recipientLimit = checkRateLimit(`wa-recipient:${normalizedPhone}`, {
      limit: 2,
      windowMs: 24 * 60 * 60 * 1000,
    });
    const globalCloudLimit = recipientLimit.allowed
      ? checkRateLimit('wa-cloud-global', {
          limit: 30,
          windowMs: 60 * 60 * 1000,
        })
      : null;

    if (recipientLimit.allowed && globalCloudLimit?.allowed) {
      const apiResult = await sendWhatsAppCloudEnquiryAck({
        toDigits: normalizedPhone,
        name: data.name,
        topicLabel: topic.label,
      });

      if (apiResult.sent) {
        return NextResponse.json(
          {
            ok: true,
            mode: 'cloud-api',
            chatUrl,
            message: `Automated WhatsApp confirmation dispatched from ${WHATSAPP_DISPLAY_NUMBER}. You can also open the chat thread directly below.`,
          },
          { headers: { ...corsHeaders, ...rateLimitHeaders(limit) } },
        );
      }
    }
  }

  return NextResponse.json(
    {
      ok: true,
      mode: 'click-to-chat',
      chatUrl,
      message: `Your enquiry is ready for WhatsApp Business (${WHATSAPP_DISPLAY_NUMBER}). Click below to send it in WhatsApp and receive an instant automated response.`,
    },
    { headers: { ...corsHeaders, ...rateLimitHeaders(limit) } },
  );
}
