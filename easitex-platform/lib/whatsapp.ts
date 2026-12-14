import crypto from 'node:crypto';
import { SITE } from './site';
import {
  WHATSAPP_DISPLAY_NUMBER,
  WHATSAPP_E164_DIGITS,
  WHATSAPP_TOPICS,
  buildWhatsAppChatUrl,
  type WhatsAppTopicId,
} from './whatsapp-links';

export {
  WHATSAPP_DISPLAY_NUMBER,
  WHATSAPP_E164_DIGITS,
  WHATSAPP_TOPICS,
  buildWhatsAppChatUrl,
  type WhatsAppTopicId,
};

/**
 * Normalizes a visitor phone input to E.164 digits without `+`.
 * Supports 10-digit Indian mobile numbers (`6-9` prefix -> `91...`) as well as international numbers (10-15 digits).
 */
export function normalizeWhatsAppRecipient(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (!digits) return null;

  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return `91${digits}`;
  }
  if (digits.length === 11 && digits.startsWith('0') && /^[6-9]/.test(digits.slice(1))) {
    return `91${digits.slice(1)}`;
  }
  if (digits.length >= 10 && digits.length <= 15) {
    return digits;
  }
  return null;
}

export function readWhatsAppCloudConfig() {
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || null;
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim() || null;
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN?.trim() || null;
  const appSecret = process.env.WHATSAPP_APP_SECRET?.trim() || null;
  const templateName = process.env.WHATSAPP_TEMPLATE_NAME?.trim() || null;

  return {
    phoneNumberId,
    accessToken,
    verifyToken,
    appSecret,
    templateName,
    canSend: Boolean(phoneNumberId && accessToken),
  };
}

export function verifyMetaWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  appSecret: string,
): boolean {
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) return false;
  const expectedHex = crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
  const providedHex = signatureHeader.slice('sha256='.length).trim().toLowerCase();
  if (expectedHex.length !== providedHex.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expectedHex, 'utf8'), Buffer.from(providedHex, 'utf8'));
}

export function verifyWebhookTokenMatch(provided: string | null, expected: string): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** Automated reply engine for inbound Meta WhatsApp Cloud API messages. */
export function buildAutomatedReplyText(incomingText: string): string {
  const normalized = incomingText.trim().toLowerCase();

  if (
    normalized === '1' ||
    /\b(espr|dpp|passport|regulation|reach|pfas|compliance)\b/.test(normalized)
  ) {
    return [
      '*EasiTex Automated Desk — EU ESPR & Digital Product Passport*',
      '',
      'EasiTex structures batch-level fibre composition, ginning-to-dyehouse custody, and ZDHC MRSL v3.1 chemical logs into GS1-ready EU DPP evidence.',
      '',
      `Explore modules: ${SITE.url}/compliance-saas`,
      `Read FAQ: ${SITE.url}/faq`,
      '',
      'Reply *MENU* for all options or share your mill name & requirement and our team will respond directly.',
    ].join('\n');
  }

  if (
    normalized === '2' ||
    /\b(score|calculator|audit|assessment|water|zld|carbon)\b/.test(normalized)
  ) {
    return [
      '*EasiTex Automated Desk — Sustainability Score Calculator*',
      '',
      'Benchmark any fabric SKU or garment batch across carbon, ZLD water recovery, chemical conformance, circular fibre mix, and supply-chain traceability (0–100 score + A–D readiness grade):',
      `${SITE.url}/sustainability-score`,
      '',
      'Reply *MENU* anytime or write your batch details for direct assistance.',
    ].join('\n');
  }

  if (
    normalized === '3' ||
    /\b(scanner|hardware|nir|pilot|demo|trial)\b/.test(normalized)
  ) {
    return [
      '*EasiTex Automated Desk — Handheld Optical Scanner Pilot*',
      '',
      'Our handheld NIR fibre verification device pairs directly with the EasiTex compliance app for non-destructive composition & label verification.',
      '',
      `Climate-Tech details: ${SITE.url}/climate-tech`,
      '',
      'Share your city/cluster (e.g., Tiruppur, Surat, Panipat, NCR) and monthly fabric volume, and our pilot team will schedule a walkthrough.',
    ].join('\n');
  }

  if (normalized === '4' || /\b(human|team|call|talk|agent|rss|editorial)\b/.test(normalized)) {
    return [
      '*EasiTex Automated Desk — Direct Team Routing*',
      '',
      'Thank you! Your message has been logged for our team on +91-8595122407 / hello@easitex.online.',
      'Please include your name, company/mill name, and city so our specialist can respond promptly.',
    ].join('\n');
  }

  return [
    '*Welcome to EasiTex Intelligence & Compliance Desk*',
    '',
    'Thank you for messaging EasiTex on WhatsApp Business (+91-8595122407). Reply with a number or keyword for instant help:',
    '',
    '*1* — EU ESPR & Digital Product Passport',
    '*2* — Sustainability & Compliance Score Calculator',
    '*3* — Handheld Optical Scanner Pilot & Demo',
    '*4* — Connect directly with the EasiTex Team',
    '',
    `Website: ${SITE.url}/about`,
  ].join('\n');
}

export async function sendWhatsAppCloudText(
  toDigits: string,
  bodyText: string,
): Promise<{ sent: boolean; reason?: string; messageId?: string }> {
  const cfg = readWhatsAppCloudConfig();
  if (!cfg.canSend || !cfg.phoneNumberId || !cfg.accessToken) {
    return { sent: false, reason: 'WhatsApp Cloud API credentials are not configured.' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);

  try {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(cfg.phoneNumberId)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: toDigits,
          type: 'text',
          text: {
            preview_url: false,
            body: bodyText.slice(0, 4096),
          },
        }),
        signal: controller.signal,
      },
    );

    const payload = (await res.json().catch(() => null)) as {
      messages?: { id?: string }[];
      error?: { message?: string };
    } | null;

    if (!res.ok) {
      return {
        sent: false,
        reason: payload?.error?.message ?? `Meta Graph API returned HTTP ${res.status}`,
      };
    }

    return {
      sent: true,
      messageId: payload?.messages?.[0]?.id,
    };
  } catch (err) {
    return {
      sent: false,
      reason: err instanceof Error ? err.message : 'Network error calling WhatsApp Cloud API.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function sendWhatsAppCloudEnquiryAck(params: {
  toDigits: string;
  name: string;
  topicLabel: string;
}): Promise<{ sent: boolean; reason?: string; messageId?: string }> {
  const cfg = readWhatsAppCloudConfig();
  if (!cfg.canSend || !cfg.phoneNumberId || !cfg.accessToken) {
    return { sent: false, reason: 'WhatsApp Cloud API credentials are not configured.' };
  }

  // If an approved Meta template is configured for business-initiated messages, use it first.
  if (cfg.templateName) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(cfg.phoneNumberId)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfg.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: params.toDigits,
            type: 'template',
            template: {
              name: cfg.templateName,
              language: { code: 'en' },
            },
          }),
          signal: controller.signal,
        },
      );
      if (res.ok) {
        const data = (await res.json().catch(() => null)) as {
          messages?: { id?: string }[];
        } | null;
        return { sent: true, messageId: data?.messages?.[0]?.id };
      }
    } catch {
      // Fall through cleanly to text attempt or Click-to-Chat
    } finally {
      clearTimeout(timer);
    }
  }

  const text = [
    `Hello ${params.name},`,
    '',
    `Thank you for contacting *EasiTex* (${WHATSAPP_DISPLAY_NUMBER}) regarding *${params.topicLabel}*.`,
    'Reply *1* for EU ESPR/DPP, *2* for Sustainability Score Calculator, *3* for Scanner Pilot, or send your requirement here.',
    '',
    `Score Calculator: ${SITE.url}/sustainability-score`,
  ].join('\n');

  return sendWhatsAppCloudText(params.toDigits, text);
}
