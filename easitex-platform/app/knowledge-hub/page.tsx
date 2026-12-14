import type { Metadata } from 'next';
import KnowledgeHubWorkspace from '@/components/KnowledgeHubWorkspace';
import { getExternalNews, getOwnerFeedExternalItems, getPublishedArticles } from '@/lib/articles';
import { searchQuerySchema } from '@/lib/schemas';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Knowledge Hub',
  description:
    'Searchable industry research library covering EU textile regulations, Indian mill decarbonization, certifications, circular material science, and dual RSS feeds.',
};

export default async function KnowledgeHubPage({
  searchParams,
}: {
  searchParams?: { q?: string; feed?: string };
}) {
  const [articles, wireItems, ownerWireItems] = await Promise.all([
    getPublishedArticles(),
    getExternalNews(12),
    getOwnerFeedExternalItems(30),
  ]);
  const rawQuery = typeof searchParams?.q === 'string' ? searchParams.q : '';
  const parsedQuery = searchQuerySchema.safeParse(rawQuery);
  const initialQuery = parsedQuery.success ? parsedQuery.data : rawQuery.slice(0, 120);
  const initialFeed =
    searchParams?.feed === 'owner' || searchParams?.feed === 'briefs'
      ? 'briefs'
      : searchParams?.feed === 'wire'
        ? 'wire'
        : 'all';

  return (
    <KnowledgeHubWorkspace
      articles={articles}
      wireItems={wireItems}
      ownerWireItems={ownerWireItems}
      initialQuery={initialQuery}
      initialFeed={initialFeed}
    />
  );
}
