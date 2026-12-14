import { safeMediaUrl } from './safe-url';

const ALLOWED_TAGS = new Set([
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
]);

const SELF_CLOSING_TAGS = new Set(['br', 'hr', 'img']);

const ALLOWED_ATTR = new Set(['href', 'title', 'src', 'alt', 'width', 'height']);

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  bull: '•',
  middot: '·',
  euro: '€',
  pound: '£',
  copy: '©',
  reg: '®',
  trade: '™',
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function safeHref(raw: string): string | null {
  const trimmed = decodeHtmlEntities(raw).replace(/[\u0000-\u001f\u007f]+/g, '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('#')) return trimmed;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.startsWith('/\\')) {
    return trimmed;
  }
  try {
    const u = new URL(trimmed);
    if (u.protocol === 'https:' || u.protocol === 'http:' || u.protocol === 'mailto:') {
      return u.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function sanitizeAttributes(tag: string, rawAttrs: string): string {
  const attrs: string[] = [];
  const attrRegex = /([a-zA-Z0-9:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match: RegExpExecArray | null;

  while ((match = attrRegex.exec(rawAttrs)) !== null) {
    const name = match[1].toLowerCase();
    if (!ALLOWED_ATTR.has(name)) continue;
    const rawVal = match[2] ?? match[3] ?? match[4] ?? '';

    if (name === 'href') {
      if (tag !== 'a') continue;
      const safe = safeHref(rawVal);
      if (safe) attrs.push(`href="${escapeAttr(safe)}"`);
    } else if (name === 'src') {
      if (tag !== 'img') continue;
      const safe = safeMediaUrl(decodeHtmlEntities(rawVal));
      if (safe) attrs.push(`src="${escapeAttr(safe)}"`);
    } else if (name === 'width' || name === 'height') {
      if (/^\d{1,4}$/.test(rawVal.trim())) {
        attrs.push(`${name}="${rawVal.trim()}"`);
      }
    } else if (name === 'alt' || name === 'title') {
      attrs.push(`${name}="${escapeAttr(decodeHtmlEntities(rawVal))}"`);
    }
  }

  if (tag === 'a') {
    attrs.push('rel="noopener noreferrer nofollow"', 'target="_blank"');
  }

  return attrs.length > 0 ? ' ' + attrs.join(' ') : '';
}

function inlineMarkdown(text: string): string {
  return escapeHtml(text)
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+|\/[^\s)]*)\)/g, '<a href="$2">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
}

/** Converts lightweight Markdown to HTML when content is authored without HTML tags. */
export function markdownToHtml(md: string): string {
  const blocks = md.replace(/\r\n/g, '\n').split(/\n{2,}/);
  return blocks
    .map((raw) => {
      const block = raw.trim();
      if (!block) return '';
      if (block.startsWith('### ')) return `<h3>${inlineMarkdown(block.slice(4))}</h3>`;
      if (block.startsWith('## ')) return `<h2>${inlineMarkdown(block.slice(3))}</h2>`;
      if (block.startsWith('> ')) {
        const quote = block
          .split('\n')
          .map((line) => line.replace(/^>\s?/, ''))
          .join(' ');
        return `<blockquote><p>${inlineMarkdown(quote)}</p></blockquote>`;
      }
      const lines = block.split('\n');
      if (lines.every((l) => /^[-*]\s+/.test(l.trim()))) {
        const items = lines.map((l) => `<li>${inlineMarkdown(l.trim().replace(/^[-*]\s+/, ''))}</li>`).join('');
        return `<ul>${items}</ul>`;
      }
      if (lines.every((l) => /^\d+\.\s+/.test(l.trim()))) {
        const items = lines.map((l) => `<li>${inlineMarkdown(l.trim().replace(/^\d+\.\s+/, ''))}</li>`).join('');
        return `<ol>${items}</ol>`;
      }
      return `<p>${inlineMarkdown(lines.join(' '))}</p>`;
    })
    .filter(Boolean)
    .join('\n');
}

/**
 * Pure-JS HTML/Markdown sanitizer for article bodies (no jsdom / @exodus/bytes dependency).
 * Only safe allowlisted tags, https/mailto/relative links, and safe images survive.
 */
export function sanitizeHtml(dirty: string): string {
  if (!dirty) return '';
  const hasHtmlTags = /<\/?(?:p|h[1-6]|ul|ol|li|blockquote|div|table|figure|br|strong|em)\b/i.test(dirty);
  const normalized = hasHtmlTags ? dirty : markdownToHtml(dirty);

  const withoutDangerousBlocks = normalized
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|iframe|object|embed|svg|math|noscript|template)\b[^>]*>[\s\S]*?<\/\1>/gi, '');

  return withoutDangerousBlocks.replace(/<(\/?)([a-zA-Z0-9-]+)([^>]*)>/g, (_full, slash, rawTag, rawAttrs) => {
    const tag = String(rawTag).toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) return '';
    if (slash) return SELF_CLOSING_TAGS.has(tag) ? '' : `</${tag}>`;
    const attrs = sanitizeAttributes(tag, String(rawAttrs ?? ''));
    return SELF_CLOSING_TAGS.has(tag) ? `<${tag}${attrs} />` : `<${tag}${attrs}>`;
  });
}

function decodeEntitiesOnce(text: string): string {
  return text
    .replace(/&#(\d+);/g, (match, dec) => {
      const code = Number.parseInt(dec, 10);
      if (!Number.isFinite(code) || code < 0x09 || code > 0x10ffff) return match;
      try {
        return String.fromCodePoint(code);
      } catch {
        return match;
      }
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (match, hex) => {
      const code = Number.parseInt(hex, 16);
      if (!Number.isFinite(code) || code < 0x09 || code > 0x10ffff) return match;
      try {
        return String.fromCodePoint(code);
      } catch {
        return match;
      }
    })
    .replace(/&([a-zA-Z]+);/g, (match, name) => NAMED_ENTITIES[name.toLowerCase()] ?? match);
}

/** Decodes named, decimal, and hexadecimal HTML entities (including double-encoded feeds). */
export function decodeHtmlEntities(text: string): string {
  if (!text) return '';
  const once = decodeEntitiesOnce(text);
  const twice = /&(?:#\d+|#x[0-9a-fA-F]+|[a-zA-Z]+);/.test(once) ? decodeEntitiesOnce(once) : once;
  return twice.replace(/\u00a0/g, ' ');
}

/** Pure-JS markup stripper & entity decoder (no jsdom). Use for external text or plain excerpts. */
export function sanitizeText(dirty: string, max = 500): string {
  if (!dirty) return '';
  const stripped = dirty
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
  const decoded = decodeHtmlEntities(stripped).replace(/\s+/g, ' ').trim();
  return decoded.length > max ? decoded.slice(0, max - 1) + '…' : decoded;
}
