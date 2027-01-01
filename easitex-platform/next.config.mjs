import path from 'node:path';

const isDev = process.env.NODE_ENV === 'development';

function getSupabaseOrigins() {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!raw || raw.includes('YOUR-PROJECT')) {
    return { http: 'https://*.supabase.co', ws: 'wss://*.supabase.co' };
  }
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') {
      return { http: 'https://*.supabase.co', ws: 'wss://*.supabase.co' };
    }
    const wsProto = u.protocol === 'https:' ? 'wss:' : 'ws:';
    return { http: u.origin, ws: `${wsProto}//${u.host}` };
  } catch {
    return { http: 'https://*.supabase.co', ws: 'wss://*.supabase.co' };
  }
}

function getExtraImageOrigins() {
  const raw = process.env.CSP_IMAGE_ORIGINS ?? '';
  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => /^https:\/\/[a-z0-9.-]+(?::\d{1,5})?$/i.test(entry));
}

const supabaseOrigins = getSupabaseOrigins();
const extraImgOrigins = getExtraImageOrigins();
const imgSources = [
  "'self'",
  'data:',
  supabaseOrigins.http,
  'https://media.licdn.com',
  'https://i.ytimg.com',
  ...extraImgOrigins,
].join(' ');

// Next.js injects inline bootstrap scripts, so script-src keeps 'unsafe-inline' unless
// dynamic nonce rendering is used. 'unsafe-eval' is restricted strictly to development HMR.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob: https://cdn.jsdelivr.net${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src ${imgSources}`,
  "media-src 'self'",
  "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com",
  "font-src 'self' data:",
  `connect-src 'self' ${supabaseOrigins.http} ${supabaseOrigins.ws} https://huggingface.co https://*.huggingface.co https://*.hf.co https://cdn.jsdelivr.net`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ['upgrade-insecure-requests']),
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=()' },
  { key: 'X-DNS-Prefetch-Control', value: 'on' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: {
    serverComponentsExternalPackages: ['fast-xml-parser', 'sharp', 'onnxruntime-node'],
  },
  webpack: (config, { isServer }) => {
    if (isServer) {
      config.resolve.alias = {
        ...config.resolve.alias,
        '@huggingface/transformers': false,
      };
    } else {
      config.resolve.alias = {
        ...config.resolve.alias,
        sharp: false,
        'onnxruntime-node': false,
        'onnxruntime-web/webgpu': path.resolve(
          process.cwd(),
          'node_modules/onnxruntime-web/dist/ort.webgpu.min.js'
        ),
        '@huggingface/transformers': path.resolve(
          process.cwd(),
          'node_modules/@huggingface/transformers/dist/transformers.web.js'
        ),
      };
    }

    config.ignoreWarnings = [
      ...(config.ignoreWarnings ?? []),
      {
        module: /onnxruntime-web[\\/]dist[\\/]ort\.webgpu\.min\.js$/,
        message: /Critical dependency: require function is used in a way in which dependencies cannot be statically extracted/,
      },
    ];

    return config;
  },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      {
        source: '/admin/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
          { key: 'Cache-Control', value: 'no-store, max-age=0' },
        ],
      },
      {
        source: '/admin',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
          { key: 'Cache-Control', value: 'no-store, max-age=0' },
        ],
      },
      {
        source: '/api/auth/:path*',
        headers: [{ key: 'Cache-Control', value: 'no-store, max-age=0' }],
      },
      {
        source: '/api/admin/:path*',
        headers: [{ key: 'Cache-Control', value: 'no-store, max-age=0' }],
      },
    ];
  },
};
export default nextConfig;
