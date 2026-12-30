import { NextRequest } from 'next/server';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { uuidSchema } from '@/lib/schemas';
import { getAdminServiceClient } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

function renderConfirmationHtml({
  title,
  heading,
  message,
  statusCode,
}: {
  title: string;
  heading: string;
  message: string;
  statusCode: number;
}) {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} | EasiTex</title>
</head>
<body style="margin:0;padding:40px 16px;background:#FAF9F5;color:#18181B;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;">
  <main style="max-width:520px;margin:48px auto;background:#FFFFFF;border:1px solid #E4E2DA;border-radius:20px;padding:36px 28px;text-align:center;">
    <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#14532D;">
      EasiTex Intelligence
    </p>
    <h1 style="margin:12px 0 12px 0;font-family:Georgia,'Times New Roman',serif;font-size:28px;line-height:1.2;color:#18181B;">
      ${heading}
    </h1>
    <p style="margin:0 0 24px 0;font-size:15px;line-height:1.65;color:#27272A;">
      ${message}
    </p>
    <a href="https://easitex.in" style="display:inline-block;padding:11px 24px;border-radius:999px;background:#14532D;color:#FFFFFF;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;text-decoration:none;">
      Return to EasiTex
    </a>
  </main>
</body>
</html>`;

  return new Response(html, {
    status: statusCode,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const limit = checkRateLimit(`unsubscribe:${ip}`, { limit: 30, windowMs: 60_000 });
  if (!limit.allowed) {
    return renderConfirmationHtml({
      title: 'Please Wait',
      heading: 'Too many requests',
      message: 'Please wait a moment and try clicking the unsubscribe link again.',
      statusCode: 429,
    });
  }

  const token = req.nextUrl.searchParams.get('token')?.trim() ?? '';
  const parsed = uuidSchema.safeParse(token);
  if (!parsed.success) {
    return renderConfirmationHtml({
      title: 'Invalid Link',
      heading: 'Invalid unsubscribe link',
      message: 'This unsubscribe link is missing or malformed. If you need help, write to hello@easitex.online.',
      statusCode: 400,
    });
  }

  const sb = getAdminServiceClient();
  if (!sb) {
    return renderConfirmationHtml({
      title: 'Service Unavailable',
      heading: 'Unable to process request',
      message: 'Subscription service is temporarily unavailable. Please try again shortly or email hello@easitex.online.',
      statusCode: 503,
    });
  }

  try {
    const { data, error } = await sb
      .from('subscribers')
      .update({ status: 'unsubscribed' })
      .eq('unsubscribe_token', parsed.data)
      .select('id, status')
      .maybeSingle();

    if (error || !data) {
      return renderConfirmationHtml({
        title: 'Link Not Found',
        heading: 'Subscription not found',
        message: 'We could not match this unsubscribe token, or the subscription has already been removed.',
        statusCode: 404,
      });
    }

    return renderConfirmationHtml({
      title: 'Unsubscribed',
      heading: 'You have been unsubscribed',
      message:
        'You will no longer receive EasiTex digest or article alert emails. You can re-subscribe anytime at easitex.in.',
      statusCode: 200,
    });
  } catch {
    return renderConfirmationHtml({
      title: 'Error',
      heading: 'Something went wrong',
      message: 'Could not update your preferences right now. Please try again shortly.',
      statusCode: 500,
    });
  }
}
