// Shapes returned by server.py. Field names match engine.py / account.py exactly.
export type RiskBand = "low" | "medium" | "high" | "unknown";

export interface Cost { low: number; high: number; small: boolean; basis: string; note: string }
export interface Risk { band: RiskBand; score: number | null; reasons: string[] }
export interface Collab { handle: string; posts: number; sponsored: number; last: string }

export interface CreatorRow {
  username: string;
  name: string;
  picture?: string | null;
  biography?: string;
  website?: string | null;
  fetched_at: string;
  followers: number;
  following: number;
  total_posts: number;
  er_median: number | null;
  er_avg: number | null;
  likes_median: number | null;
  views_median: number | null;
  posts_per_week: number | null;
  sponsored_share: number | null;
  last_post: string | null;
  by_kind?: Record<string, { posts: number; er: number | null; views: number | null }>;
  niches: string[];
  cities: string[];
  tier: string;
  risk: Risk;
  collabs: Collab[];
  languages: string[];
  city: { tier1: string[]; tier2: string[]; tier: string | null };
  cost: Cost | null;
  contact_email: string | null;
  contact_phone?: string | null;
  growth_30d: number | null;
  niche_source?: string;
  sub_niche?: string;
  content_style?: string;
  content_language?: string;
  brand_safe?: boolean;
  safety_note?: string;
}

export interface SearchFilters {
  niches?: string[]; cities?: string[]; brands?: string[]; languages?: string[];
  min_followers?: number; max_followers?: number; min_er?: number; city_tier?: string; max_risk?: string;
}
export interface SearchResult { filters: SearchFilters; results: CreatorRow[] }

export interface Post {
  id: string;
  kind: "reel" | "carousel" | "image" | "video";
  date: string;
  age_h: number;
  likes: number | null;
  comments: number | null;
  views: number | null;
  er: number | null;
  sponsored: boolean;
  mentions: string[];
  url: string;
  caption: string;
  thumb?: string | null;
}

export interface YouTube { id: string; handle?: string; title: string; subscribers: number; median_views: number | null }
export interface PipelineEntry { stage: string; email: string | null; phone: string | null; rate: number | null; notes: string; updated: string }

export interface Creator {
  id: string;
  username: string;
  name: string;
  biography: string;
  website: string | null;
  followers_count: number;
  follows_count: number;
  media_count: number;
  profile_picture_url?: string | null;
  fetched_at: string;
  history: { date: string; followers: number; er_median: number | null }[];
  lists: number[];
  pipeline: PipelineEntry | null;
  youtube: YouTube | null;
  youtube_hint: string | null;
  youtube_enabled: boolean;
  metrics: Omit<CreatorRow, "username" | "name" | "fetched_at" | "picture"> & {
    posts: Post[];
    by_kind: Record<string, { posts: number; er: number | null; views: number | null }>;
    best_post: string | null;
    likes_hidden: boolean;
  };
  error?: string;
}

export interface FetchResult { handle: string; ok: boolean; message: string }
export interface Suggestion { handle: string; tagged_by: string[]; posts: number; sponsored: number }
export interface ShortList { id: number; name: string; client: string; created: string; count: number }

export interface PipelineItem extends PipelineEntry {
  username: string; name: string; picture: string | null; followers: number; er_median: number | null; cost: Cost | null;
}
export interface Pipeline { stages: string[]; items: PipelineItem[] }

export interface CampaignSummary { id: number; name: string; client: string; brand: string; budget: number | null; created: string; posts: number }
export interface CampaignPost {
  username: string; shortcode: string; url: string; cost: number | null; added: string;
  snapshots: { at: string; likes: number | null; comments: number | null; views: number | null }[];
  likes: number | null; comments: number | null; views: number | null; thumb: string | null; kind: string | null; date: string | null;
  followers: number | null; er: number | null; emv: number | null;
}
export interface Campaign extends Omit<CampaignSummary, "posts"> {
  posts: CampaignPost[];
  totals: { likes: number; comments: number; views: number; cost: number; emv: number; engagements: number; cpe: number | null; cpm: number | null };
}

export interface KV { key: string; value: number }
export interface DailyPoint { date: string; value: number }
export interface Account {
  profile: { id?: string; username: string; name?: string; followers_count: number; follows_count: number; media_count: number; profile_picture_url?: string; error?: { message: string } };
  insights: {
    days: number;
    totals: Record<"views" | "reach" | "accounts_engaged" | "total_interactions" | "likes" | "comments" | "shares" | "saves" | "replies" | "profile_views" | "website_clicks", number>;
    views_by_format: KV[];
    views_by_audience: KV[];
    reach_daily: DailyPoint[];
    new_followers_daily: DailyPoint[];
  };
  audience: { age: KV[]; gender: KV[]; city: KV[]; country: KV[] };
}
export interface AccountPost {
  id: string; url: string; thumb: string | null; caption: string; kind: string; date: string; timestamp: string;
  views: number | null; reach: number | null; likes: number | null; comments: number | null; shares: number | null; saves: number | null;
  watch_s: number | null; engagement_on_reach: number | null;
}
export interface AttentionAction { label: string; href: string }
export interface AttentionItem {
  id: string;
  kind: string;
  severity: "bad" | "warn";
  title: string;          // one sentence (bell, MCP)
  label?: string;         // short noun for the Home row: "DMs failed"
  value?: string;         // the number that leads the row: "1", "87%"
  detail?: string;        // quiet context: "Permissions error"
  progress?: number;      // 0..1 when the value is a share of a limit
  count: number;
  action: AttentionAction;
}
export interface AttentionResponse { count: number; items: AttentionItem[] }

export interface AccountPosts {
  posts: AccountPost[];
  summary: { posts: number; median_views: number | null; median_reach: number | null; median_engagement_on_reach: number | null; median_watch_s: number | null; best_post: string | null };
  best_times: { posts_analysed: number; posts_used?: number; enough: boolean; slots: { weekday: number; block: number; median_engagement: number }[] };
}
