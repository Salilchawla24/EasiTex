import { sanitizeHtml } from '@/lib/sanitize-server';

/** Server component: HTML is sanitized cleanly before it ever reaches the browser. */
export default function SafeHtml({ html }: { html: string }) {
  return <div className="article-body" dangerouslySetInnerHTML={{ __html: sanitizeHtml(html) }} />;
}
