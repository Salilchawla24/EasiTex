export const WHATSAPP_DISPLAY_NUMBER = '+91-8595122407';
export const WHATSAPP_E164_DIGITS = '918595122407';

export const WHATSAPP_TOPICS = [
  {
    id: 'espr-dpp',
    shortLabel: '01 · EU ESPR & DPP',
    label: 'EU ESPR & Digital Product Passport',
    starter:
      'Hello EasiTex Team, we need guidance on EU ESPR compliance and Digital Product Passport readiness for our export textile batches.',
  },
  {
    id: 'sustainability-score',
    shortLabel: '02 · Sustainability Score',
    label: 'Sustainability Score & Mill Audit',
    starter:
      'Hello EasiTex Team, we would like to benchmark our mill SKU Sustainability & EU Compliance Score.',
  },
  {
    id: 'scanner-pilot',
    shortLabel: '03 · Scanner Pilot',
    label: 'Handheld Optical Scanner Pilot',
    starter:
      'Hello EasiTex Team, we are interested in scheduling a pilot for the EasiTex handheld optical fibre scanner and compliance app.',
  },
  {
    id: 'editorial-rss',
    shortLabel: '04 · Editorial & Desk',
    label: 'Editorial, RSS Syndication or General Query',
    starter:
      'Hello EasiTex Team, we would like to connect with the Editorial & Engineering Desk regarding EasiTex.',
  },
] as const;

export type WhatsAppTopicId = (typeof WHATSAPP_TOPICS)[number]['id'];

export function buildWhatsAppChatUrl(params?: {
  topicLabel?: string;
  name?: string;
  organization?: string;
  message?: string;
}): string {
  const lines: string[] = ['Hello EasiTex Desk,'];

  if (params?.topicLabel) {
    lines.push(`Topic: ${params.topicLabel}`);
  }
  if (params?.name) {
    lines.push(`Name: ${params.name}`);
  }
  if (params?.organization) {
    lines.push(`Mill / Company: ${params.organization}`);
  }
  if (params?.message) {
    lines.push('');
    lines.push(params.message);
  } else if (!params?.topicLabel) {
    lines.push(
      'I would like to learn more about EasiTex sustainability compliance, EU DPP readiness, and pilot onboarding.',
    );
  }

  const text = encodeURIComponent(lines.join('\n').slice(0, 1200));
  return `https://wa.me/${WHATSAPP_E164_DIGITS}?text=${text}`;
}
