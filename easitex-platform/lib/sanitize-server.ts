import sanitizeHtmlLib from 'sanitize-html';
import { safeMediaUrl } from './safe-url';
import { decodeHtmlEntities, markdownToHtml, safeHref } from './sanitize';

const ALLOWED_TAGS = [
  'p',
  'br',
  'h2',
  'h3',
  'h4',
  'ul',
  'ol',
  'li',
  'blockquote',
  'strong',
  'em',
  'b',
  'i',
  'a',
  'code',
  'pre',
  'hr',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'img',
  'figure',
  'figcaption',
];

/**
 * Server-side HTML5-parser sanitizer (`sanitize-html`) for editorial article bodies.
 * Strips dangerous tags/attributes/schemes and enforces safe links and image URLs.
 */
export function sanitizeHtml(dirty: string): string {
  if (!dirty) return '';
  const hasHtmlTags = /<\/?(?:p|h[1-6]|ul|ol|li|blockquote|div|table|figure|br|strong|em)\b/i.test(
    dirty,
  );
  const normalized = hasHtmlTags ? dirty : markdownToHtml(dirty);

  return sanitizeHtmlLib(normalized, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: {
      a: ['href', 'title', 'rel', 'target'],
      img: ['src', 'alt', 'title', 'width', 'height'],
    },
    allowedSchemes: ['https', 'http', 'mailto'],
    allowedSchemesAppliedToAttributes: ['href', 'src'],
    allowProtocolRelative: false,
    exclusiveFilter: (frame) => {
      if (frame.tag === 'img') {
        return !safeMediaUrl(decodeHtmlEntities(frame.attribs.src ?? ''));
      }
      return false;
    },
    transformTags: {
      a: (_tagName, attribs) => {
        const cleanHref = safeHref(attribs.href ?? '');
        const cleanTitle = attribs.title ? decodeHtmlEntities(attribs.title) : undefined;
        return {
          tagName: 'a',
          attribs: {
            ...(cleanHref ? { href: cleanHref } : {}),
            ...(cleanTitle ? { title: cleanTitle } : {}),
            rel: 'noopener noreferrer nofollow',
            target: '_blank',
          },
        };
      },
      img: (_tagName, attribs) => {
        const cleanSrc = safeMediaUrl(decodeHtmlEntities(attribs.src ?? ''));
        const next: Record<string, string> = {};
        if (cleanSrc) next.src = cleanSrc;
        if (attribs.alt) next.alt = decodeHtmlEntities(attribs.alt);
        if (attribs.title) next.title = decodeHtmlEntities(attribs.title);
        if (attribs.width && /^\d{1,4}$/.test(attribs.width.trim())) {
          next.width = attribs.width.trim();
        }
        if (attribs.height && /^\d{1,4}$/.test(attribs.height.trim())) {
          next.height = attribs.height.trim();
        }
        return { tagName: 'img', attribs: next };
      },
    },
  });
}
