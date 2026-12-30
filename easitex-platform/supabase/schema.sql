-- EasiTex Platform Schema (Hardened Production Schema — Zero Seed/Dummy Data)
-- Run in the Supabase SQL Editor.

create extension if not exists pgcrypto;
grant usage on schema public to anon, authenticated, service_role;

-- ── Admins ─────────────────────────────────────────────────────────────
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon;
grant select on public.admins to authenticated;
grant all on public.admins to service_role;

create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

revoke all on function public.is_admin() from public;
revoke all on function public.is_admin() from anon;
grant execute on function public.is_admin() to authenticated;

drop policy if exists "admins can read own row" on public.admins;
create policy "admins can read own row" on public.admins
  for select to authenticated using (user_id = auth.uid());

-- ── EasiTex Original Blog Posts (`easitex_posts`) ──────────────────────
create table if not exists public.easitex_posts (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 5 and 220),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 120),
  summary text not null check (char_length(summary) between 10 and 500),
  content text not null check (char_length(content) between 1 and 200000),
  cover_image_url text check (
    cover_image_url is null
    or cover_image_url ~* '^https://'
    or (cover_image_url ~ '^/images/[a-zA-Z0-9._-]+$' and cover_image_url !~ '\.\.')
  ),
  category text not null check (
    category in (
      'Textile Industry',
      'Sustainability',
      'Regulations',
      'Certifications',
      'Research',
      'Technology'
    )
  ),
  author_name text not null default 'EasiTex Editorial Desk' check (char_length(author_name) between 1 and 120),
  source_attribution text check (source_attribution is null or char_length(source_attribution) <= 160),
  tags text[] not null default '{}' check (array_length(tags, 1) is null or array_length(tags, 1) <= 20),
  read_time_minutes integer not null default 5 check (read_time_minutes between 1 and 120),
  is_featured boolean not null default false,
  published boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists easitex_posts_editorial_idx
  on public.easitex_posts (published, is_featured desc, published_at desc);

create or replace function public.touch_easitex_post()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  if new.published and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end
$$;

drop trigger if exists easitex_posts_touch on public.easitex_posts;
create trigger easitex_posts_touch
  before insert or update on public.easitex_posts
  for each row execute function public.touch_easitex_post();

alter table public.easitex_posts enable row level security;
revoke all on public.easitex_posts from anon;
grant select on public.easitex_posts to anon;
grant select, insert, update, delete on public.easitex_posts to authenticated;
grant all on public.easitex_posts to service_role;

drop policy if exists "public reads published easitex_posts" on public.easitex_posts;
create policy "public reads published easitex_posts" on public.easitex_posts
  for select to anon, authenticated
  using (published = true);

drop policy if exists "admins read all easitex_posts" on public.easitex_posts;
create policy "admins read all easitex_posts" on public.easitex_posts
  for select to authenticated
  using (public.is_admin());

drop policy if exists "admins insert easitex_posts" on public.easitex_posts;
create policy "admins insert easitex_posts" on public.easitex_posts
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "admins update easitex_posts" on public.easitex_posts;
create policy "admins update easitex_posts" on public.easitex_posts
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "admins delete easitex_posts" on public.easitex_posts;
create policy "admins delete easitex_posts" on public.easitex_posts
  for delete to authenticated
  using (public.is_admin());

-- After creating your admin user under Authentication -> Users, grant access:
-- insert into public.admins (user_id) values ('PASTE-USER-UUID-HERE');

-- ── Subscribers (email briefing subscriptions) ─────────────────────────
create table if not exists public.subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (
    char_length(email) between 5 and 254
    and email ~* '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$'
  ),
  source text not null default 'homepage_top' check (source in ('homepage_top', 'homepage', 'web', 'footer', 'newsletter', 'api')),
  status text not null default 'active' check (status in ('active', 'unsubscribed')),
  unsubscribe_token uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now()
);

-- Safe idempotent column & constraint alignment for existing databases
alter table public.subscribers
  add column if not exists status text not null default 'active';
alter table public.subscribers
  add column if not exists unsubscribe_token uuid not null default gen_random_uuid();
alter table public.subscribers
  alter column source set default 'homepage_top';
alter table public.subscribers
  drop constraint if exists subscribers_source_check;
alter table public.subscribers
  add constraint subscribers_source_check
  check (source in ('homepage_top', 'homepage', 'web', 'footer', 'newsletter', 'api'));

create unique index if not exists subscribers_email_uq
  on public.subscribers (lower(email));
create unique index if not exists subscribers_unsubscribe_token_uq
  on public.subscribers (unsubscribe_token);

alter table public.subscribers enable row level security;
revoke all on public.subscribers from anon;
grant select, delete on public.subscribers to authenticated;
grant all on public.subscribers to service_role;

-- Subscriptions are written strictly server-side via Next.js rate-limited handlers using service_role.
drop policy if exists "anyone can subscribe" on public.subscribers;

drop policy if exists "admins read subscribers" on public.subscribers;
create policy "admins read subscribers" on public.subscribers
  for select to authenticated using (public.is_admin());

drop policy if exists "admins delete subscribers" on public.subscribers;
create policy "admins delete subscribers" on public.subscribers
  for delete to authenticated using (public.is_admin());

-- ── Newsletter Logs (deduplication & delivery audit) ───────────────────
create table if not exists public.newsletter_logs (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('digest_3day', 'instant_alert')),
  article_ids text[] not null default '{}',
  sent_count integer not null default 0 check (sent_count >= 0),
  sent_at timestamptz not null default now()
);

create index if not exists newsletter_logs_type_sent_at_idx
  on public.newsletter_logs (type, sent_at desc);

alter table public.newsletter_logs enable row level security;
revoke all on public.newsletter_logs from anon;
revoke all on public.newsletter_logs from authenticated;
grant select on public.newsletter_logs to authenticated;
grant all on public.newsletter_logs to service_role;

drop policy if exists "admins read newsletter_logs" on public.newsletter_logs;
create policy "admins read newsletter_logs" on public.newsletter_logs
  for select to authenticated using (public.is_admin());

-- ── External News Wire (Curated Aggregator Metadata Only) ──────────────
create table if not exists public.external_news (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 5 and 300),
  source_name text not null check (char_length(source_name) between 1 and 120),
  source_url text not null unique check (
    source_url ~* '^https?://' and char_length(source_url) between 8 and 2048
  ),
  category text not null check (
    category in ('Regulations', 'Sustainability', 'Certifications', 'Textile Industry')
  ),
  feed_target text not null default 'wire' check (feed_target in ('wire', 'owner')),
  published_at timestamptz not null default now(),
  is_approved boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists external_news_approved_idx
  on public.external_news (is_approved, published_at desc);

alter table public.external_news
  drop constraint if exists external_news_source_url_check;
alter table public.external_news
  add constraint external_news_source_url_check check (
    source_url ~* '^https?://' and char_length(source_url) between 8 and 2048
  );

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

alter table public.external_news enable row level security;
revoke all on public.external_news from anon;
grant select on public.external_news to anon;
grant select, insert, update, delete on public.external_news to authenticated;
grant all on public.external_news to service_role;

drop policy if exists "public reads approved external news" on public.external_news;
create policy "public reads approved external news" on public.external_news
  for select to anon, authenticated
  using (is_approved = true);

drop policy if exists "admins read all external news" on public.external_news;
create policy "admins read all external news" on public.external_news
  for select to authenticated
  using (public.is_admin());

drop policy if exists "admins insert external news" on public.external_news;
create policy "admins insert external news" on public.external_news
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "admins update external news" on public.external_news;
create policy "admins update external news" on public.external_news
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "admins delete external news" on public.external_news;
create policy "admins delete external news" on public.external_news
  for delete to authenticated
  using (public.is_admin());

-- ── Sustainability & EU Compliance Assessments ─────────────────────────
create table if not exists public.sustainability_assessments (
  id uuid primary key default gen_random_uuid(),
  verification_id text not null unique check (char_length(verification_id) between 8 and 64),
  sku_name text not null check (char_length(sku_name) between 1 and 120),
  mill_name text not null check (char_length(mill_name) between 1 and 120),
  total_score integer not null check (total_score between 0 and 100),
  grade text not null check (grade in ('A', 'B', 'C', 'D')),
  verdict text not null check (char_length(verdict) between 1 and 200),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  created_at timestamptz not null default now()
);

alter table public.sustainability_assessments enable row level security;
revoke all on public.sustainability_assessments from anon;
grant select on public.sustainability_assessments to authenticated;
grant all on public.sustainability_assessments to service_role;

-- Sustainability assessments are scored & inserted strictly server-side via service_role.
drop policy if exists "anyone can submit assessment" on public.sustainability_assessments;

drop policy if exists "admins read assessments" on public.sustainability_assessments;
create policy "admins read assessments" on public.sustainability_assessments
  for select to authenticated
  using (public.is_admin());

-- ── RSS Feed Sources (`rss_feeds`, managed via /admin) ─────────────────
create table if not exists public.rss_feeds (
  id uuid primary key default gen_random_uuid(),
  label text not null check (char_length(label) between 2 and 120),
  default_source_name text not null check (char_length(default_source_name) between 2 and 100),
  url text not null unique check (url ~* '^https?://' and char_length(url) between 8 and 2048),
  feed_target text not null default 'wire' check (feed_target in ('wire', 'owner')),
  is_google_news boolean not null default false,
  is_active boolean not null default true,
  skip_keyword_filter boolean not null default false,
  last_synced_at timestamptz,
  last_status text,
  last_item_count integer not null default 0 check (last_item_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists rss_feeds_active_idx
  on public.rss_feeds (is_active, created_at asc);

alter table public.rss_feeds
  drop constraint if exists rss_feeds_url_check;
alter table public.rss_feeds
  add constraint rss_feeds_url_check check (
    url ~* '^https?://' and char_length(url) between 8 and 2048
  );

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

alter table public.rss_feeds enable row level security;
-- Least privilege: rss_feeds config & third-party URLs are only read server-side (service_role) or by admins.
revoke all on public.rss_feeds from anon;
grant select, insert, update, delete on public.rss_feeds to authenticated;
grant all on public.rss_feeds to service_role;

drop policy if exists "public reads active rss_feeds" on public.rss_feeds;

drop policy if exists "admins read all rss_feeds" on public.rss_feeds;
create policy "admins read all rss_feeds" on public.rss_feeds
  for select to authenticated
  using (public.is_admin());

drop policy if exists "admins insert rss_feeds" on public.rss_feeds;
create policy "admins insert rss_feeds" on public.rss_feeds
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "admins update rss_feeds" on public.rss_feeds;
create policy "admins update rss_feeds" on public.rss_feeds
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "admins delete rss_feeds" on public.rss_feeds;
create policy "admins delete rss_feeds" on public.rss_feeds
  for delete to authenticated
  using (public.is_admin());

insert into public.rss_feeds (label, default_source_name, url, is_google_news, is_active, skip_keyword_filter)
values
  (
    'Google News — Global Textile Compliance & DPP',
    'Google News Textile Compliance',
    'https://news.google.com/rss/search?q=("textile"+OR+"apparel"+OR+"garment")+("Digital+Product+Passport"+OR+"ESPR"+OR+"ZDHC"+OR+"compliance"+OR+"traceability")+when:3d&hl=en-US&gl=US&ceid=US:en',
    true,
    true,
    false
  ),
  (
    'Google News — Sustainable Materials & Circularity',
    'Google News Sustainable Materials',
    'https://news.google.com/rss/search?q=("sustainable+textile"+OR+"organic+cotton"+OR+"recycled+polyester"+OR+"textile+decarbonization"+OR+"GOTS"+OR+("GRS"+AND+"textile"))+when:3d&hl=en-US&gl=US&ceid=US:en',
    true,
    true,
    false
  ),
  (
    'Google News — India Textile & Apparel Exports',
    'Google News India Textiles',
    'https://news.google.com/rss/search?q=("Indian+textile"+OR+"apparel+exports"+OR+"Tiruppur"+OR+"Surat+textile")+("sustainability"+OR+"EU"+OR+"compliance"+OR+"mills")+when:3d&hl=en-IN&gl=IN&ceid=IN:en',
    true,
    true,
    false
  ),
  (
    'The Indian Textile Journal',
    'The Indian Textile Journal',
    'https://indiantextilejournal.com/feed/',
    false,
    true,
    false
  ),
  (
    'Textile South Asia',
    'Textile South Asia',
    'https://textilesouthasia.com/feed/',
    false,
    true,
    false
  ),
  (
    'Apparel Views',
    'Apparel Views',
    'https://www.apparelviews.com/feed/',
    false,
    true,
    false
  )
on conflict (url) do nothing;

-- ── Reader Pulse / Popular Poll (`polls`) ──────────────────────────────
create table if not exists public.polls (
  id uuid primary key default gen_random_uuid(),
  question text not null check (char_length(question) between 5 and 300),
  option_1 text not null check (char_length(option_1) between 1 and 180),
  option_2 text not null check (char_length(option_2) between 1 and 180),
  option_3 text not null check (char_length(option_3) between 1 and 180),
  option_4 text not null check (char_length(option_4) between 1 and 180),
  votes_1 integer not null default 0 check (votes_1 >= 0),
  votes_2 integer not null default 0 check (votes_2 >= 0),
  votes_3 integer not null default 0 check (votes_3 >= 0),
  votes_4 integer not null default 0 check (votes_4 >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists polls_active_idx
  on public.polls (is_active, created_at desc);

alter table public.polls enable row level security;
revoke all on public.polls from anon;
grant select on public.polls to anon;
grant select, insert, update, delete on public.polls to authenticated;
grant all on public.polls to service_role;

drop policy if exists "public reads active polls" on public.polls;
create policy "public reads active polls" on public.polls
  for select to anon, authenticated
  using (is_active = true);

drop policy if exists "admins read all polls" on public.polls;
create policy "admins read all polls" on public.polls
  for select to authenticated
  using (public.is_admin());

drop policy if exists "admins insert polls" on public.polls;
create policy "admins insert polls" on public.polls
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "admins update polls" on public.polls;
create policy "admins update polls" on public.polls
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "admins delete polls" on public.polls;
create policy "admins delete polls" on public.polls
  for delete to authenticated
  using (public.is_admin());

create or replace function public.increment_poll_vote(target_poll_id uuid, option_number int)
returns public.polls
language plpgsql
security definer
set search_path = public
as $$
declare
  updated_row public.polls;
begin
  if option_number < 1 or option_number > 4 then
    raise exception 'option_number must be between 1 and 4';
  end if;

  update public.polls
  set
    votes_1 = votes_1 + case when option_number = 1 then 1 else 0 end,
    votes_2 = votes_2 + case when option_number = 2 then 1 else 0 end,
    votes_3 = votes_3 + case when option_number = 3 then 1 else 0 end,
    votes_4 = votes_4 + case when option_number = 4 then 1 else 0 end
  where id = target_poll_id
    and is_active = true
  returning * into updated_row;

  if updated_row.id is null then
    raise exception 'Active poll not found';
  end if;

  return updated_row;
end
$$;

revoke all on function public.increment_poll_vote(uuid, int) from public, anon, authenticated;

-- Locked-down voter ledger to prevent duplicate/incognito repeat votes without storing raw IPs
create table if not exists public.poll_votes (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls (id) on delete cascade,
  voter_hash text not null check (char_length(voter_hash) between 16 and 128),
  option_number integer not null check (option_number between 1 and 4),
  created_at timestamptz not null default now(),
  constraint poll_votes_unique_voter unique (poll_id, voter_hash)
);

alter table public.poll_votes enable row level security;
revoke all on public.poll_votes from anon;
grant select, delete on public.poll_votes to authenticated;
grant all on public.poll_votes to service_role;

drop policy if exists "admins read poll_votes" on public.poll_votes;
create policy "admins read poll_votes" on public.poll_votes
  for select to authenticated
  using (public.is_admin());

drop policy if exists "admins delete poll_votes" on public.poll_votes;
create policy "admins delete poll_votes" on public.poll_votes
  for delete to authenticated
  using (public.is_admin());

create or replace function public.cast_secure_poll_vote(
  target_poll_id uuid,
  option_number int,
  p_voter_hash text
)
returns public.polls
language plpgsql
security definer
set search_path = public
as $$
declare
  updated_row public.polls;
begin
  if option_number < 1 or option_number > 4 then
    raise exception 'option_number must be between 1 and 4';
  end if;

  if p_voter_hash is null or char_length(trim(p_voter_hash)) < 16 then
    raise exception 'Invalid voter hash';
  end if;

  if not exists (
    select 1 from public.polls where id = target_poll_id and is_active = true
  ) then
    raise exception 'Active poll not found';
  end if;

  insert into public.poll_votes (poll_id, voter_hash, option_number)
  values (target_poll_id, trim(p_voter_hash), option_number);

  update public.polls
  set
    votes_1 = votes_1 + case when option_number = 1 then 1 else 0 end,
    votes_2 = votes_2 + case when option_number = 2 then 1 else 0 end,
    votes_3 = votes_3 + case when option_number = 3 then 1 else 0 end,
    votes_4 = votes_4 + case when option_number = 4 then 1 else 0 end
  where id = target_poll_id
    and is_active = true
  returning * into updated_row;

  return updated_row;
end
$$;

revoke all on function public.cast_secure_poll_vote(uuid, int, text) from public, anon, authenticated;
grant execute on function public.cast_secure_poll_vote(uuid, int, text) to service_role;

insert into public.polls (question, option_1, option_2, option_3, option_4, is_active)
select
  'Which EU ESPR & sustainability compliance priority is top of mind for your facility in 2026–2027?',
  'Digital Product Passport (DPP) & lot-level traceability',
  'ZDHC MRSL chemical inventory & wastewater compliance',
  'Primary mill Scope 1–3 carbon & LCA footprint reporting',
  'Fibre blend verification & recycled content auditing',
  true
where not exists (
  select 1 from public.polls where is_active = true
);
