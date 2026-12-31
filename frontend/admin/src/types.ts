export interface SourceHealthItem {
  slug: string;
  name: string;
  language?: string;
  scrape_type?: string;
  is_active?: boolean;
  is_healthy: boolean;
  status: "healthy" | "degraded" | "unhealthy" | string;
  consecutive_failures: number;
  success_count: number;
  error_count: number;
  error_rate: number;
  articles_scraped: number;
  last_scrape_time: string | null;
  cooldown_until: string | null;
  last_error: string | null;
}

export interface PipelineSummary {
  total_articles_scraped: number;
  total_duplicates_found: number;
  total_errors: number;
  total_cycles_completed: number;
  overall_error_rate: number;
  last_cycle_time: string | null;
}

export interface SourcesHealthPayload {
  sources: SourceHealthItem[];
  summary: {
    total_sources: number;
    healthy_sources: number;
    degraded_sources: number;
    unhealthy_sources: number;
  };
  pipeline: PipelineSummary;
}

export interface ThroughputPoint {
  hour: string;
  label: string;
  articles_count: number;
}

export interface ThroughputPayload {
  hours: number;
  total_articles: number;
  avg_per_hour: number;
  peak_per_hour: number;
  series: ThroughputPoint[];
}

export interface LanguageStat {
  language: string;
  label: string;
  articles: number;
  snaps: number;
}

export interface CategoryStat {
  category: string;
  name: string;
  articles: number;
}

export interface ContentStatsPayload {
  totals: {
    articles: number;
    unique_articles: number;
    duplicate_articles: number;
    archived_articles: number;
    snaps: number;
  };
  by_language: LanguageStat[];
  by_category: CategoryStat[];
}

export interface ErrorLogEntry {
  id: string;
  timestamp: string;
  source_slug: string;
  source_name: string;
  stage: string;
  error_message: string;
  consecutive_failures: number;
  status: string;
}

export interface ErrorLogPayload {
  total_recorded: number;
  returned: number;
  max_entries: number;
  sources_affected: number;
  errors: ErrorLogEntry[];
}

export interface SystemHealthPayload {
  overall_status: "healthy" | "degraded" | "unhealthy" | string;
  database: {
    status: string;
    dialect: string;
    size_bytes: number | null;
    size_human: string;
    counts: {
      articles: number;
      snaps: number;
      sources: number;
      users: number;
    };
    error?: string;
  };
  redis: {
    status: string;
    mode: string;
    used_memory_bytes: number;
    used_memory_human: string;
    used_memory_peak_human?: string;
    connected_clients: number;
    keys_count: number;
    error?: string;
  };
  meilisearch: {
    status: string;
    index_name: string;
    number_of_documents: number;
    is_indexing: boolean;
    error?: string;
  };
}

export interface AdminDashboardResponse {
  generated_at: string;
  refresh_interval_seconds: number;
  admin: {
    id: string;
    email: string;
    name: string;
  };
  source_health: SourcesHealthPayload;
  throughput: ThroughputPayload;
  content_stats: ContentStatsPayload;
  error_log: ErrorLogPayload;
  system_health: SystemHealthPayload;
  rejected_summary: {
    total: number;
    recent: Array<{
      article_id: string;
      source: string;
      title: string;
      rejection_reason: string;
      score: number;
    }>;
  };
}
