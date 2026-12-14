import { SITE } from './site';

function toOrigin(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const u = new URL(withScheme);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return u.origin.toLowerCase();
  } catch {
    return null;
  }
}

export function getAllowedOrigins(): Set<string> {
  const origins = new Set<string>();

  const siteOrigin = toOrigin(SITE.url);
  if (siteOrigin) origins.add(siteOrigin);

  // Support apex and www variants of the primary domain
  if (siteOrigin?.includes('://www.')) {
    origins.add(siteOrigin.replace('://www.', '://'));
  }

  const envSite = toOrigin(process.env.NEXT_PUBLIC_SITE_URL);
  if (envSite) origins.add(envSite);

  const vercelOrigin = toOrigin(process.env.VERCEL_URL);
  if (vercelOrigin) origins.add(vercelOrigin);

  const extra = process.env.ALLOWED_ORIGINS ?? '';
  for (const candidate of extra.split(',')) {
    const origin = toOrigin(candidate);
    if (origin) origins.add(origin);
  }

  if (process.env.NODE_ENV !== 'production') {
    origins.add('http://localhost:3000');
    origins.add('http://127.0.0.1:3000');
  }

  return origins;
}

export function getRequestOrigin(req?: Request): string | null {
  if (!req) return null;
  const rawHost =
    req.headers.get('x-forwarded-host')?.split(',')[0]?.trim() ||
    req.headers.get('host')?.trim();

  if (rawHost && /^[a-z0-9.-]+(?::\d{1,5})?$/i.test(rawHost)) {
    const rawProto = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
    let proto = rawProto === 'http' || rawProto === 'https' ? rawProto : null;
    if (!proto) {
      try {
        const u = new URL(req.url);
        proto = u.protocol === 'http:' ? 'http' : 'https';
      } catch {
        proto = rawHost.startsWith('localhost') || rawHost.startsWith('127.0.0.1') ? 'http' : 'https';
      }
    }
    return `${proto}://${rawHost.toLowerCase()}`;
  }

  try {
    const u = new URL(req.url);
    return u.origin.toLowerCase();
  } catch {
    return null;
  }
}

export function isOriginAllowed(
  originHeader: string | null | undefined,
  req?: Request,
): string | null {
  if (!originHeader) return null;
  const normalized = toOrigin(originHeader);
  if (!normalized) return null;

  const requestOrigin = getRequestOrigin(req);
  if (requestOrigin && normalized === requestOrigin) {
    return originHeader.trim();
  }

  const allowed = getAllowedOrigins();
  return allowed.has(normalized) ? originHeader.trim() : null;
}

export function getCorsHeaders(
  req?: Request,
  methods = 'GET, HEAD, OPTIONS',
  allowCredentials = false,
): Record<string, string> {
  const headers: Record<string, string> = {
    Vary: 'Origin',
  };

  if (!req) return headers;

  const origin = req.headers.get('origin');
  if (!origin) return headers;

  const matchedOrigin = isOriginAllowed(origin, req);
  if (!matchedOrigin) return headers;

  headers['Access-Control-Allow-Origin'] = matchedOrigin;
  headers['Access-Control-Allow-Methods'] = methods;
  headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization';
  if (allowCredentials) {
    headers['Access-Control-Allow-Credentials'] = 'true';
  }
  return headers;
}

export function createCorsPreflightResponse(
  req: Request,
  methods = 'GET, HEAD, OPTIONS',
  allowCredentials = false,
): Response {
  const origin = req.headers.get('origin');
  if (origin && !isOriginAllowed(origin, req)) {
    return new Response(null, { status: 403, headers: { Vary: 'Origin' } });
  }
  return new Response(null, {
    status: 204,
    headers: getCorsHeaders(req, methods, allowCredentials),
  });
}
