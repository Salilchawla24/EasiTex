export const CATEGORIES = [
  'Textile Industry',
  'Sustainability',
  'Regulations',
  'Certifications',
  'Research',
  'Technology',
] as const;

export type Category = (typeof CATEGORIES)[number];

export interface Article {
  id: string;
  title: string;
  slug: string;
  summary: string;
  content: string;
  cover_image_url: string | null;
  category: Category;
  author_name: string;
  source_attribution: string | null;
  tags: string[];
  read_time_minutes: number;
  is_featured: boolean;
  published: boolean;
  published_at: string | null;
  created_at: string;
  updated_at?: string;
}

export interface Blueprint {
  id: string;
  title: string;
  description: string;
  category: Category;
  format: string;
  pages: string;
  highlights: string[];
  file_url: string | null;
  published: boolean;
}

export const WIRE_CATEGORIES = [
  'Regulations',
  'Sustainability',
  'Certifications',
  'Textile Industry',
] as const;

export type WireCategory = (typeof WIRE_CATEGORIES)[number];

export const FEED_TARGETS = ['wire', 'owner'] as const;
export type FeedTarget = (typeof FEED_TARGETS)[number];

export interface ExternalNewsItem {
  id: string;
  title: string;
  source_name: string;
  source_url: string;
  category: WireCategory;
  feed_target?: FeedTarget;
  image_url?: string;
  published_at: string;
  is_approved: boolean;
  created_at?: string;
}

export interface RssFeedRecord {
  id: string;
  label: string;
  default_source_name: string;
  url: string;
  feed_target?: FeedTarget;
  is_google_news: boolean;
  is_active: boolean;
  skip_keyword_filter: boolean;
  last_synced_at: string | null;
  last_status: string | null;
  last_item_count: number;
  created_at?: string;
  updated_at?: string;
}

export interface SubscriberRecord {
  id: string;
  email: string;
  source: string;
  created_at: string;
}

export interface AssessmentRecord {
  id: string;
  verification_id: string;
  sku_name: string;
  mill_name: string;
  total_score: number;
  grade: 'A' | 'B' | 'C' | 'D';
  verdict: string;
  created_at: string;
}

export interface PollRecord {
  id: string;
  question: string;
  option_1: string;
  option_2: string;
  option_3: string;
  option_4: string;
  votes_1: number;
  votes_2: number;
  votes_3: number;
  votes_4: number;
  is_active: boolean;
  created_at: string;
}

export interface FormState {
  ok: boolean;
  message: string;
  errors?: Record<string, string>;
}
