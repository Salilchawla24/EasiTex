import Link from 'next/link';
import WireImage from '@/components/WireImage';
import { formatDate } from '@/lib/format';
import { safeMediaUrl } from '@/lib/safe-url';
import type { Article } from '@/lib/types';

export default function ArticleCard({
  article,
  showImage = true,
}: {
  article: Article;
  showImage?: boolean;
}) {
  const cover = showImage ? safeMediaUrl(article.cover_image_url) : null;

  const articleHref = `/knowledge-hub/${encodeURIComponent(article.slug)}`;

  return (
    <article className="flex h-full flex-col border border-rule border-l-2 border-l-[#2D5A3C] bg-paper transition-colors hover:border-forest">
      {cover && (
        <Link
          href={articleHref}
          className="block aspect-[16/9] w-full overflow-hidden border-b border-rule bg-ivory"
        >
          <WireImage
            src={cover}
            alt={article.title}
            className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.01]"
          />
        </Link>
      )}
      <div className="flex flex-1 flex-col p-6">
        <span className="self-start bg-[#b0deb6]/60 px-2.5 py-0.5 text-[10px] font-bold tracking-micro uppercase text-[#14532D]">
          EASITEX ORIGINAL · {article.category}
        </span>
        <h3 className="mt-3 font-serif text-xl font-bold leading-snug tracking-editorial text-ink">
          <Link href={articleHref} className="hover:text-forest">
            {article.title}
          </Link>
        </h3>
        <p className="mt-2.5 line-clamp-3 text-sm leading-relaxed text-charcoal">{article.summary}</p>
        <p className="mt-auto pt-4 text-xs text-muted">
          <span className="font-medium text-ink">{article.author_name}</span>
          {' · '}
          {formatDate(article.published_at)}
          {' · '}
          {article.read_time_minutes} min read
        </p>
      </div>
    </article>
  );
}
