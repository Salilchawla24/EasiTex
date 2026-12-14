import LiveWireControls from '@/components/LiveWireControls';
import WireImage from '@/components/WireImage';
import { formatTimeAgo } from '@/lib/format';
import { safeHttpUrl } from '@/lib/safe-url';
import { decodeHtmlEntities } from '@/lib/sanitize';
import type { ExternalNewsItem } from '@/lib/types';

export default function ExternalNewsWire({
  items,
  showWireLink = true,
  compact = false,
}: {
  items: ExternalNewsItem[];
  showWireLink?: boolean;
  compact?: boolean;
}) {
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-ink/20 pb-5">
        <div>
          <p className="text-[11px] font-semibold tracking-micro uppercase text-forest">
            Curated Industry Syndication · Real-Time Feed
          </p>
          <h2 className="mt-2 font-serif text-3xl font-bold tracking-editorial text-ink sm:text-4xl">
            Global Textile Industry Wire
          </h2>
        </div>
        <LiveWireControls showWireLink={showWireLink} />
      </div>

      {items.length === 0 ? (
        <div className="mt-8 border border-rule bg-paper px-6 py-10 text-center text-sm text-muted">
          No live external textile dispatches loaded right now. Click Refresh Feed above to query live RSS sources.
        </div>
      ) : (
      <div
        className={`mt-8 grid grid-cols-1 gap-x-8 gap-y-8 ${
          compact ? 'sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2' : 'md:grid-cols-2 lg:grid-cols-3'
        }`}
      >
        {items.map((item) => {
          const href = safeHttpUrl(item.source_url);
          if (!href) return null;
          const rawMedia = safeHttpUrl(item.image_url);
          const externalThumb = rawMedia && /^https?:\/\//i.test(rawMedia) ? rawMedia : null;
          const cleanTitle = decodeHtmlEntities(item.title);
          const cleanSource = decodeHtmlEntities(item.source_name);

          return (
            <article key={item.id} className="group flex h-full flex-col border-t border-rule pt-5">
              {externalThumb && (
                <WireImage
                  src={externalThumb}
                  alt={cleanTitle}
                  href={href}
                  hideOnError
                  wrapperClassName="mb-3.5 block aspect-[16/10] w-full overflow-hidden bg-newsprint"
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                />
              )}
              <p className="text-[10px] font-semibold tracking-micro uppercase text-muted">
                <span className="text-forest">{item.category}</span>
                {' · '}
                <time dateTime={item.published_at}>{formatTimeAgo(item.published_at)}</time>
              </p>
              <h3 className="mt-2.5 font-serif text-lg font-bold leading-snug tracking-editorial text-ink sm:text-xl">
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="transition-colors hover:text-forest"
                >
                  {cleanTitle}
                </a>
              </h3>
              <div className="mt-auto flex items-center justify-between gap-3 pt-4 text-xs">
                <span className="truncate text-muted">{cleanSource}</span>
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 text-[11px] font-bold tracking-micro uppercase text-forest hover:underline"
                >
                  Read ↗
                </a>
              </div>
            </article>
          );
        })}
      </div>
      )}
    </div>
  );
}
