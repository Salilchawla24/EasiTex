import { NextRequest, NextResponse } from 'next/server';
import {
  buildAutomatedReplyText,
  readWhatsAppCloudConfig,
  sendWhatsAppCloudText,
  verifyMetaWebhookSignature,
  verifyWebhookTokenMatch,
} from '@/lib/whatsapp';

export const dynamic = 'force-dynamic';

/**
 * Meta WhatsApp Cloud API Webhook Verification Handshake.
 * Configure Callback URL as `https://www.easitex.online/api/whatsapp/webhook`.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get('hub.mode');
  const token = searchParams.get('hub.verify_token');
  const challenge = searchParams.get('hub.challenge');

  const cfg = readWhatsAppCloudConfig();
  if (!cfg.verifyToken) {
    return NextResponse.json(
      { ok: false, error: 'WHATSAPP_VERIFY_TOKEN is not configured.' },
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

interface MetaWebhookPayload {
  entry?: {
    changes?: {
      value?: {
        messages?: {
          from?: string;
          type?: string;
          text?: { body?: string };
          interactive?: {
            button_reply?: { id?: string; title?: string };
            list_reply?: { id?: string; title?: string };
          };
        }[];
      };
    }[];
  }[];
}

/**
 * Inbound WhatsApp Business Cloud API Webhook.
 * Verifies X-Hub-Signature-256 (when WHATSAPP_APP_SECRET is set) and dispatches automated replies.
 */
export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const cfg = readWhatsAppCloudConfig();

  if (cfg.appSecret) {
    const signature = req.headers.get('x-hub-signature-256');
    if (!verifyMetaWebhookSignature(rawBody, signature, cfg.appSecret)) {
      return NextResponse.json({ ok: false, error: 'Invalid signature.' }, { status: 401 });
    }
  }

  let payload: MetaWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as MetaWebhookPayload;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const outboundCalls: Promise<unknown>[] = [];

  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      for (const msg of change.value?.messages ?? []) {
        const fromDigits = msg.from?.replace(/\D/g, '');
        if (!fromDigits) continue;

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
