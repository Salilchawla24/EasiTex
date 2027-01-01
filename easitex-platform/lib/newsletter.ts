import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';

const BREVO_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';
const NEWSLETTER_SITE_URL = (
  process.env.NEWSLETTER_SITE_URL?.trim() || 'https://easitex.in'
).replace(/\/$/, '');

export interface NewsletterArticleRow {
  id: string;
  title: string;
  slug: string;
  summary: string;
  category: string;
  author_name: string | null;
  published_at: string | null;
  created_at: string;
}

export interface ActiveSubscriberRow {
  id: string;
  email: string;
  unsubscribe_token: string;
}

export interface NewsletterSendOutcome {
  ok: boolean;
  status: number;
  skipped?: boolean;
  alreadySent?: boolean;
  reason?: string;
  error?: string;
  articleIds: string[];
  totalSubscribers: number;
  sentCount: number;
  failedCount: number;
}

export function timingSafeBearerMatch(authHeader: string | null, secret: string): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const provided = Buffer.from(authHeader.slice(7).trim(), 'utf8');
  const expected = Buffer.from(secret, 'utf8');
  if (provided.length !== expected.length) return false;
  return crypto.timingSafeEqual(provided, expected);
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatEmailDate(iso: string | null | undefined): string {
  if (!iso) return 'Latest Dispatch';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Latest Dispatch';
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function articleUrl(slug: string): string {
  return `${NEWSLETTER_SITE_URL}/knowledge-hub/${encodeURIComponent(slug)}`;
}

function unsubscribeUrl(token: string): string {
  return `${NEWSLETTER_SITE_URL}/api/unsubscribe?token=${encodeURIComponent(token)}`;
}

function renderArticleCardHtml(article: NewsletterArticleRow): string {
  const safeTitle = escapeHtml(article.title);
  const safeSummary = escapeHtml(article.summary);
  const safeCategory = escapeHtml(article.category.toUpperCase());
  const safeDate = escapeHtml(formatEmailDate(article.published_at ?? article.created_at));
  const href = escapeHtml(articleUrl(article.slug));

  return `
    <tr>
      <td style="padding: 20px 24px; background-color: #FFFFFF; border: 1px solid #E4E2DA; border-radius: 16px;">
        <p style="margin: 0 0 8px 0; font-family: Arial, Helvetica, sans-serif; font-size: 11px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: #14532D;">
          ${safeCategory} &nbsp;·&nbsp; ${safeDate}
        </p>
        <h2 style="margin: 0 0 10px 0; font-family: Georgia, 'Times New Roman', serif; font-size: 22px; line-height: 1.25; font-weight: 700; color: #18181B;">
          <a href="${href}" style="color: #18181B; text-decoration: none;">${safeTitle}</a>
        </h2>
        <p style="margin: 0 0 18px 0; font-family: Arial, Helvetica, sans-serif; font-size: 14px; line-height: 1.65; color: #27272A;">
          ${safeSummary}
        </p>
        <a href="${href}" style="display: inline-block; padding: 11px 22px; background-color: #14532D; color: #FFFFFF; font-family: Arial, Helvetica, sans-serif; font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; text-decoration: none; border-radius: 999px;">
          Read on EasiTex &rarr;
        </a>
      </td>
    </tr>
  `;
}

function wrapEditorialEmailHtml({
  eyebrow,
  heading,
  intro,
  cardsHtml,
  unsubHref,
}: {
  eyebrow: string;
  heading: string;
  intro: string;
  cardsHtml: string;
  unsubHref: string | null;
}): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(heading)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #FAF9F5; color: #18181B;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #FAF9F5;">
    <tr>
      <td align="center" style="padding: 32px 16px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width: 600px;">
          <!-- Masthead -->
          <tr>
            <td style="padding-bottom: 18px; border-bottom: 1px solid #E4E2DA;">
              <p style="margin: 0; font-family: Georgia, 'Times New Roman', serif; font-size: 24px; font-weight: 700; color: #18181B;">
                EasiTex
              </p>
              <p style="margin: 4px 0 0 0; font-family: Arial, Helvetica, sans-serif; font-size: 11px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: #14532D;">
                ${escapeHtml(eyebrow)}
              </p>
            </td>
          </tr>

          <!-- Intro -->
          <tr>
            <td style="padding: 22px 0 18px 0;">
              <h1 style="margin: 0 0 8px 0; font-family: Georgia, 'Times New Roman', serif; font-size: 26px; line-height: 1.2; font-weight: 700; color: #18181B;">
                ${escapeHtml(heading)}
              </h1>
              <p style="margin: 0; font-family: Arial, Helvetica, sans-serif; font-size: 14px; line-height: 1.6; color: #52525B;">
                ${escapeHtml(intro)}
              </p>
            </td>
          </tr>

          <!-- Article Cards -->
          <tr>
            <td>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                ${cardsHtml}
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding-top: 24px; border-top: 1px solid #E4E2DA;">
              <p style="margin: 0 0 6px 0; font-family: Arial, Helvetica, sans-serif; font-size: 12px; line-height: 1.6; color: #52525B;">
                Sent by EasiTex Sustainability Intelligence (<a href="${escapeHtml(NEWSLETTER_SITE_URL)}" style="color: #14532D; text-decoration: none;">easitex.in</a>).
              </p>
              ${
                unsubHref
                  ? `<p style="margin: 0; font-family: Arial, Helvetica, sans-serif; font-size: 12px; line-height: 1.6; color: #52525B;">
                Don&rsquo;t want these updates?
                <a href="${escapeHtml(unsubHref)}" style="color: #14532D; font-weight: 600; text-decoration: underline;">Unsubscribe</a> in one click.
              </p>`
                  : ''
              }
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function buildDigestEmail(
  articles: NewsletterArticleRow[],
  token: string,
): { subject: string; htmlContent: string; textContent: string } {
  const subject =
    articles.length === 1
      ? `EasiTex Dispatch: ${articles[0].title}`
      : `EasiTex Dispatch: ${articles[0].title} & More`;

  const cardsHtml = articles
    .map((article, idx) =>
      idx > 0
        ? `<tr><td style="height: 16px; font-size: 0; line-height: 0;">&nbsp;</td></tr>${renderArticleCardHtml(article)}`
        : renderArticleCardHtml(article),
    )
    .join('');

  const unsub = unsubscribeUrl(token);
  const htmlContent = wrapEditorialEmailHtml({
    eyebrow: '3-Day Textile Compliance Digest',
    heading: 'Latest EasiTex Briefings',
    intro:
      'Original EasiTex reporting on EU ESPR mandates, Digital Product Passports, certifications, and sustainable mill readiness.',
    cardsHtml,
    unsubHref: unsub,
  });

  const textLines = [
    'EasiTex — 3-Day Textile Compliance Digest',
    '',
    ...articles.flatMap((a) => [
      `${a.category.toUpperCase()} · ${formatEmailDate(a.published_at ?? a.created_at)}`,
      a.title,
      a.summary,
      `Read on EasiTex: ${articleUrl(a.slug)}`,
      '',
    ]),
    `Unsubscribe: ${unsub}`,
  ];

  return { subject, htmlContent, textContent: textLines.join('\n') };
}

function buildInstantAlertEmail(
  article: NewsletterArticleRow,
  token: string,
): { subject: string; htmlContent: string; textContent: string } {
  const subject = `New EasiTex Brief: ${article.title}`;
  const cardsHtml = renderArticleCardHtml(article);
  const unsub = unsubscribeUrl(token);

  const htmlContent = wrapEditorialEmailHtml({
    eyebrow: 'New EasiTex Original Dispatch',
    heading: 'Fresh Compliance Intelligence',
    intro:
      'A new original briefing has just been published by the EasiTex editorial desk.',
    cardsHtml,
    unsubHref: unsub,
  });

  const textContent = [
    'New EasiTex Original Dispatch',
    '',
    `${article.category.toUpperCase()} · ${formatEmailDate(article.published_at ?? article.created_at)}`,
    article.title,
    article.summary,
    `Read on EasiTex: ${articleUrl(article.slug)}`,
    '',
    `Unsubscribe: ${unsub}`,
  ].join('\n');

  return { subject, htmlContent, textContent };
}

function buildSubscriptionConfirmationEmail({
  unsubscribeToken,
  isReactivation = false,
}: {
  unsubscribeToken?: string | null;
  isReactivation?: boolean;
}): { subject: string; htmlContent: string; textContent: string } {
  const hubHref = `${NEWSLETTER_SITE_URL}/knowledge-hub`;
  const unsubHref = unsubscribeToken ? unsubscribeUrl(unsubscribeToken) : null;

  const subject = isReactivation
    ? 'Welcome back to EasiTex EU Textile Briefings'
    : 'You are subscribed to EasiTex EU Textile Briefings';

  const heading = isReactivation
    ? 'Welcome back to EasiTex'
    : 'Subscription Confirmed';

  const intro = isReactivation
    ? 'Your EasiTex newsletter subscription is active again. You will receive our briefings on EU ESPR mandates, Digital Product Passports, and textile decarbonization.'
    : 'Thank you for subscribing to EasiTex. You will receive curated briefings on EU ESPR mandates, Digital Product Passports (DPPs), certifications, and mill sustainability readiness.';

  const cardsHtml = `
    <tr>
      <td style="padding: 20px 24px; background-color: #FFFFFF; border: 1px solid #E4E2DA; border-radius: 16px;">
        <p style="margin: 0 0 8px 0; font-family: Arial, Helvetica, sans-serif; font-size: 11px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: #14532D;">
          SUBSCRIPTION ACTIVE &nbsp;·&nbsp; NO SPAM
        </p>
        <h2 style="margin: 0 0 10px 0; font-family: Georgia, 'Times New Roman', serif; font-size: 22px; line-height: 1.25; font-weight: 700; color: #18181B;">
          What to expect from EasiTex
        </h2>
        <p style="margin: 0 0 18px 0; font-family: Arial, Helvetica, sans-serif; font-size: 14px; line-height: 1.65; color: #27272A;">
          Original compliance dispatches, EU buyer requirement breakdowns, and practical guidance for Indian and global textile supply chains.
        </p>
        <a href="${escapeHtml(hubHref)}" style="display: inline-block; padding: 11px 22px; background-color: #14532D; color: #FFFFFF; font-family: Arial, Helvetica, sans-serif; font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; text-decoration: none; border-radius: 999px;">
          Explore Knowledge Hub &rarr;
        </a>
      </td>
    </tr>
  `;

  const htmlContent = wrapEditorialEmailHtml({
    eyebrow: 'EU Textile Compliance Briefing',
    heading,
    intro,
    cardsHtml,
    unsubHref,
  });

  const textLines = [
    `EasiTex — ${heading}`,
    '',
    intro,
    '',
    `Explore Knowledge Hub: ${hubHref}`,
    ...(unsubHref ? ['', `Unsubscribe: ${unsubHref}`] : []),
  ];

  return { subject, htmlContent, textContent: textLines.join('\n') };
}

/**
 * Sends an immediate confirmation email to a newly subscribed or reactivated user via Brevo.
 * Returns false (without throwing) when Brevo credentials are missing or delivery fails.
 */
export async function sendSubscriptionConfirmationEmail({
  email,
  unsubscribeToken,
  isReactivation = false,
}: {
  email: string;
  unsubscribeToken?: string | null;
  isReactivation?: boolean;
}): Promise<boolean> {
  const config = readBrevoConfig();
  if (!config) return false;

  const msg = buildSubscriptionConfirmationEmail({
    unsubscribeToken,
    isReactivation,
  });

  return sendViaBrevo({
    apiKey: config.apiKey,
    fromEmail: config.fromEmail,
    toEmail: email,
    subject: msg.subject,
    htmlContent: msg.htmlContent,
    textContent: msg.textContent,
  });
}

function readBrevoConfig(): { apiKey: string; fromEmail: string } | null {
  const apiKey = process.env.BREVO_API_KEY?.trim();
  const fromEmail = process.env.NEWSLETTER_FROM_EMAIL?.trim();
  if (!apiKey || !fromEmail) return null;
  return { apiKey, fromEmail };
}

async function sendViaBrevo({
  apiKey,
  fromEmail,
  toEmail,
  subject,
  htmlContent,
  textContent,
}: {
  apiKey: string;
  fromEmail: string;
  toEmail: string;
  subject: string;
  htmlContent: string;
  textContent: string;
}): Promise<boolean> {
  try {
    const res = await fetch(BREVO_ENDPOINT, {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { name: 'EasiTex', email: fromEmail },
        to: [{ email: toEmail }],
        subject,
        htmlContent,
        textContent,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function fetchActiveSubscribers(sb: SupabaseClient): Promise<ActiveSubscriberRow[]> {
  const { data, error } = await sb
    .from('subscribers')
    .select('id, email, unsubscribe_token')
    .eq('status', 'active')
    .order('created_at', { ascending: true });

  if (error || !data) {
    throw new Error(error?.message ?? 'Could not query active subscribers.');
  }

  return (data as ActiveSubscriberRow[]).filter(
    (row) => Boolean(row.email) && Boolean(row.unsubscribe_token),
  );
}

async function deliverBatch(
  subscribers: ActiveSubscriberRow[],
  buildPayload: (sub: ActiveSubscriberRow) => {
    subject: string;
    htmlContent: string;
    textContent: string;
  },
  config: { apiKey: string; fromEmail: string },
): Promise<{ sentCount: number; failedCount: number }> {
  const BATCH_SIZE = 5;
  let sentCount = 0;
  let failedCount = 0;

  for (let i = 0; i < subscribers.length; i += BATCH_SIZE) {
    const chunk = subscribers.slice(i, i + BATCH_SIZE);
    const results = await Promise.allSettled(
      chunk.map(async (sub) => {
        const msg = buildPayload(sub);
        return sendViaBrevo({
          apiKey: config.apiKey,
          fromEmail: config.fromEmail,
          toEmail: sub.email,
          subject: msg.subject,
          htmlContent: msg.htmlContent,
          textContent: msg.textContent,
        });
      }),
    );

    for (const r of results) {
      if (r.status === 'fulfilled' && r.value) {
        sentCount += 1;
      } else {
        failedCount += 1;
      }
    }
  }

  return { sentCount, failedCount };
}

/**
 * Sends the 3-day digest containing up to 2 latest published EasiTex original articles (`easitex_posts`).
 * Never includes external/curated RSS wire items (`external_news`).
 */
export async function sendDigestToActiveSubscribers(
  sb: SupabaseClient,
): Promise<NewsletterSendOutcome> {
  const config = readBrevoConfig();
  if (!config) {
    return {
      ok: false,
      status: 503,
      error: 'Email delivery credentials are not configured.',
      articleIds: [],
      totalSubscribers: 0,
      sentCount: 0,
      failedCount: 0,
    };
  }

  const { data: posts, error: postErr } = await sb
    .from('easitex_posts')
    .select('id, title, slug, summary, category, author_name, published_at, created_at')
    .eq('published', true)
    .order('published_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false })
    .limit(2);

  if (postErr) {
    return {
      ok: false,
      status: 500,
      error: 'Failed to load published EasiTex articles.',
      articleIds: [],
      totalSubscribers: 0,
      sentCount: 0,
      failedCount: 0,
    };
  }

  const latestArticles = (posts ?? []) as NewsletterArticleRow[];
  if (latestArticles.length === 0) {
    return {
      ok: true,
      status: 200,
      skipped: true,
      reason: 'No published EasiTex original articles available.',
      articleIds: [],
      totalSubscribers: 0,
      sentCount: 0,
      failedCount: 0,
    };
  }

  const articleIds = latestArticles.map((a) => a.id);

  // Deduplication: skip if the most recent digest already sent the exact same article set.
  const { data: lastDigest } = await sb
    .from('newsletter_logs')
    .select('article_ids, sent_at')
    .eq('type', 'digest_3day')
    .order('sent_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (lastDigest && Array.isArray(lastDigest.article_ids)) {
    const prevSorted = [...(lastDigest.article_ids as string[])].sort().join(',');
    const currSorted = [...articleIds].sort().join(',');
    if (prevSorted === currSorted) {
      return {
        ok: true,
        status: 200,
        skipped: true,
        alreadySent: true,
        reason: 'Latest EasiTex original articles were already sent in the previous digest.',
        articleIds,
        totalSubscribers: 0,
        sentCount: 0,
        failedCount: 0,
      };
    }
  }

  const subscribers = await fetchActiveSubscribers(sb);
  if (subscribers.length === 0) {
    return {
      ok: true,
      status: 200,
      skipped: true,
      reason: 'No active subscribers to notify.',
      articleIds,
      totalSubscribers: 0,
      sentCount: 0,
      failedCount: 0,
    };
  }

  const { sentCount, failedCount } = await deliverBatch(
    subscribers,
    (sub) => buildDigestEmail(latestArticles, sub.unsubscribe_token),
    config,
  );

  if (sentCount > 0) {
    await sb.from('newsletter_logs').insert({
      type: 'digest_3day',
      article_ids: articleIds,
      sent_count: sentCount,
    });
  }

  return {
    ok: true,
    status: 200,
    articleIds,
    totalSubscribers: subscribers.length,
    sentCount,
    failedCount,
  };
}

/**
 * Sends a single-article instant alert for a newly published EasiTex original post (`easitex_posts`).
 * Deduplicates strictly via `newsletter_logs` (`type = 'instant_alert'`).
 */
export async function sendInstantAlertForPost(
  sb: SupabaseClient,
  postId: string,
): Promise<NewsletterSendOutcome> {
  const config = readBrevoConfig();
  if (!config) {
    return {
      ok: false,
      status: 503,
      error: 'Email delivery credentials are not configured.',
      articleIds: [postId],
      totalSubscribers: 0,
      sentCount: 0,
      failedCount: 0,
    };
  }

  const { data: post, error: postErr } = await sb
    .from('easitex_posts')
    .select('id, title, slug, summary, category, author_name, published_at, created_at')
    .eq('id', postId)
    .eq('published', true)
    .maybeSingle();

  if (postErr) {
    return {
      ok: false,
      status: 500,
      error: 'Failed to load article.',
      articleIds: [postId],
      totalSubscribers: 0,
      sentCount: 0,
      failedCount: 0,
    };
  }

  if (!post) {
    return {
      ok: false,
      status: 404,
      error: 'Published EasiTex original article not found.',
      articleIds: [postId],
      totalSubscribers: 0,
      sentCount: 0,
      failedCount: 0,
    };
  }

  const article = post as NewsletterArticleRow;

  // Prevent duplicate instant alert for the same postId.
  const { data: existingLog } = await sb
    .from('newsletter_logs')
    .select('id')
    .eq('type', 'instant_alert')
    .contains('article_ids', [article.id])
    .limit(1)
    .maybeSingle();

  if (existingLog) {
    return {
      ok: true,
      status: 200,
      skipped: true,
      alreadySent: true,
      reason: 'Instant alert was already sent for this article.',
      articleIds: [article.id],
      totalSubscribers: 0,
      sentCount: 0,
      failedCount: 0,
    };
  }

  const subscribers = await fetchActiveSubscribers(sb);
  if (subscribers.length === 0) {
    return {
      ok: true,
      status: 200,
      skipped: true,
      reason: 'No active subscribers to notify.',
      articleIds: [article.id],
      totalSubscribers: 0,
      sentCount: 0,
      failedCount: 0,
    };
  }

  const { sentCount, failedCount } = await deliverBatch(
    subscribers,
    (sub) => buildInstantAlertEmail(article, sub.unsubscribe_token),
    config,
  );

  if (sentCount > 0) {
    await sb.from('newsletter_logs').insert({
      type: 'instant_alert',
      article_ids: [article.id],
      sent_count: sentCount,
    });
  }

  return {
    ok: true,
    status: 200,
    articleIds: [article.id],
    totalSubscribers: subscribers.length,
    sentCount,
    failedCount,
  };
}
