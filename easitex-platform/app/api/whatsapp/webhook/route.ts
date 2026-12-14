import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimit, getClientIp, tooManyRequestsResponse } from '@/lib/rate-limit';
import {
  buildAutomatedReplyText,
  readWhatsAppCloudConfig,
  sendWhatsAppCloudText,
  verifyMetaWebhookSignature,
  verifyWebhookTokenMatch,
} from '@/lib/whatsapp';

export const dynamic = 'force-dynamic';

const MAX_WEBHOOK_BYTES = 64 * 1024;
const MAX_MESSAGES_PER_DELIVERY = 20;

const metaWebhookSchema = z.object({
  entry: z
    .array(
      z.object({
        changes: z
          .array(
            z.object({
              value: z
                .object({
                  messages: z
                    .array(
                      z.object({
                        from: z.string().max(32).optional(),
                        type: z.string().max(32).optional(),
                        text: z.object({ body: z.string().max(4096).optional() }).optional(),
                        interactive: z
                          .object({
                            button_reply: z
                              .object({
                                id: z.string().max(120).optional(),
                                title: z.string().max(256).optional(),
                              })
                              .optional(),
                            list_reply: z
                              .object({
                                id: z.string().max(120).optional(),
                                title: z.string().max(256).optional(),
                              })
                              .optional(),
                          })
                          .optional(),
                      }),
                    )
                    .max(MAX_MESSAGES_PER_DELIVERY)
                    .optional(),
                })
                .optional(),
            }),
          )
          .max(10)
          .optional(),
      }),
    )
    .max(10)
    .optional(),
});

/**
 * Meta WhatsApp Cloud API Webhook Verification Handshake.
 * Configure Callback URL as `https://www.easitex.online/api/whatsapp/webhook`.
 */
export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const limit = checkRateLimit(`wa-webhook-verify:${ip}`, { limit: 30, windowMs: 60 * 1000 });
  if (!limit.allowed) return tooManyRequestsResponse(limit);

  const { searchParams } = new URL(req.url);
  const mode = searchParams.get('hub.mode');
  const token = searchParams.get('hub.verify_token');
  const challenge = searchParams.get('hub.challenge');

  const cfg = readWhatsAppCloudConfig();
  if (!cfg.verifyToken) {
    return NextResponse.json(
      { ok: false, error: 'Webhook verification is unavailable.' },
      { status: 503 },
    );
  }

  if (mode === 'subscribe' && challenge && verifyWebhookTokenMatch(token, cfg.verifyToken)) {
    return new NextResponse(challenge, {
      status: 200,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
}

/**
 * Inbound WhatsApp Business Cloud API Webhook.
 * Fails closed without WHATSAPP_APP_SECRET, verifies X-Hub-Signature-256, validates payload bounds,
 * and dispatches automated replies.
 */
export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const limit = checkRateLimit(`wa-webhook-post:${ip}`, { limit: 120, windowMs: 60 * 1000 });
  if (!limit.allowed) return tooManyRequestsResponse(limit);

  const cfg = readWhatsAppCloudConfig();
  if (!cfg.appSecret) {
    return NextResponse.json(
      { ok: false, error: 'Webhook signature secret is not configured.' },
      { status: 503 },
    );
  }

  const contentLength = Number.parseInt(req.headers.get('content-length') ?? '0', 10);
  if (Number.isFinite(contentLength) && contentLength > MAX_WEBHOOK_BYTES) {
    return NextResponse.json({ ok: false, error: 'Payload too large.' }, { status: 413 });
  }

  const rawBody = await req.text();
  if (Buffer.byteLength(rawBody, 'utf8') > MAX_WEBHOOK_BYTES) {
    return NextResponse.json({ ok: false, error: 'Payload too large.' }, { status: 413 });
  }

  const signature = req.headers.get('x-hub-signature-256');
  if (!verifyMetaWebhookSignature(rawBody, signature, cfg.appSecret)) {
    return NextResponse.json({ ok: false, error: 'Invalid signature.' }, { status: 401 });
  }

  let rawJson: unknown;
  try {
    rawJson = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = metaWebhookSchema.safeParse(rawJson);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid webhook payload structure.' }, { status: 400 });
  }

  const outboundCalls: Promise<unknown>[] = [];

  for (const entry of parsed.data.entry ?? []) {
    for (const change of entry.changes ?? []) {
      for (const msg of change.value?.messages ?? []) {
        if (outboundCalls.length >= MAX_MESSAGES_PER_DELIVERY) break;
        const fromDigits = msg.from?.replace(/\D/g, '');
        if (!fromDigits || fromDigits.length < 10 || fromDigits.length > 15) continue;

        const textBody =
          msg.text?.body ??
          msg.interactive?.button_reply?.title ??
          msg.interactive?.list_reply?.title ??
          'menu';

        const reply = buildAutomatedReplyText(textBody);
        outboundCalls.push(sendWhatsAppCloudText(fromDigits, reply));
      }
    }
  }

  if (outboundCalls.length > 0 && cfg.canSend) {
    await Promise.allSettled(outboundCalls);
  }

  return NextResponse.json({ ok: true });
}
