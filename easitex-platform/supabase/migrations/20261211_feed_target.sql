-- Add feed_target routing ('wire' = Inbound Live Wire, 'owner' = EasiTex Owner Feed)
-- Run in the Supabase SQL Editor.

alter table public.rss_feeds
  add column if not exists feed_target text not null default 'wire';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'rss_feeds_feed_target_check'
  ) then
    alter table public.rss_feeds
      add constraint rss_feeds_feed_target_check check (feed_target in ('wire', 'owner'));
  end if;
end $$;

alter table public.external_news
alter table public.external_news
  add column if not exists feed_target text not null default 'wire';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'external_news_feed_target_check'
  ) then
    alter table public.external_news
      add constraint external_news_feed_target_check check (feed_target in ('wire', 'owner'));
  end if;
end $$;

-- Update column-level anon grant on rss_feeds to include feed_target
revoke all on public.rss_feeds from anon;
grant select (id, label, default_source_name, url, feed_target, is_google_news, is_active, skip_keyword_filter, created_at)
  on public.rss_feeds to anon;
