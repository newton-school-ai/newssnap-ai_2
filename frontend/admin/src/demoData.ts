import type { AdminDashboardResponse, SourceHealthItem, ThroughputPoint } from "./types";

const BASE_SOURCES: Array<{
  slug: string;
  name: string;
  language: string;
  scrape_type: string;
  articles: number;
  minutesAgo: number;
  status: "healthy" | "degraded";
  errorCount: number;
  lastError: string | null;
}> = [
  { slug: "indianexpress", name: "Indian Express", language: "en", scrape_type: "playwright", articles: 184, minutesAgo: 4, status: "healthy", errorCount: 0, lastError: null },
  { slug: "thehindu", name: "The Hindu", language: "en", scrape_type: "rss", articles: 162, minutesAgo: 6, status: "healthy", errorCount: 0, lastError: null },
  { slug: "ndtv", name: "NDTV", language: "en", scrape_type: "playwright", articles: 149, minutesAgo: 5, status: "healthy", errorCount: 1, lastError: null },
  { slug: "timesofindia", name: "Times of India", language: "en", scrape_type: "playwright", articles: 141, minutesAgo: 8, status: "healthy", errorCount: 0, lastError: null },
  { slug: "hindustantimes", name: "Hindustan Times", language: "en", scrape_type: "playwright", articles: 128, minutesAgo: 7, status: "healthy", errorCount: 0, lastError: null },
  { slug: "mint", name: "Mint", language: "en", scrape_type: "playwright", articles: 112, minutesAgo: 11, status: "healthy", errorCount: 0, lastError: null },
  { slug: "aajtak", name: "Aaj Tak", language: "hi", scrape_type: "playwright", articles: 136, minutesAgo: 9, status: "healthy", errorCount: 1, lastError: null },
  { slug: "dainikbhaskar", name: "Dainik Bhaskar", language: "hi", scrape_type: "playwright", articles: 118, minutesAgo: 12, status: "healthy", errorCount: 0, lastError: null },
  { slug: "zeenews_hindi", name: "Zee News Hindi", language: "hi", scrape_type: "playwright", articles: 94, minutesAgo: 19, status: "degraded", errorCount: 3, lastError: "Timeout waiting for selector .story-body (retried)" },
  { slug: "news18", name: "News18", language: "en", scrape_type: "playwright", articles: 108, minutesAgo: 10, status: "healthy", errorCount: 0, lastError: null },
];

const HOURLY_WAVE = [28, 22, 19, 17, 24, 38, 52, 64, 71, 58, 62, 79, 86, 74, 66, 61, 69, 82, 91, 84, 73, 65, 59, 68];

export function buildDemoDashboard(
  hours: number,
  liveOverlay?: {
    cacheMode?: string;
    liveSources?: Array<{ slug: string; name: string; language?: string; scrape_type?: string; is_active?: boolean; is_healthy?: boolean }>;
  }
): AdminDashboardResponse {
  const now = new Date();
  const series: ThroughputPoint[] = [];

  for (let i = hours - 1; i >= 0; i -= 1) {
    const slot = new Date(now.getTime() - i * 3600 * 1000);
    slot.setUTCMinutes(0, 0, 0);
    const waveVal = HOURLY_WAVE[(slot.getUTCHours() + (i >= 24 ? 3 : 0)) % HOURLY_WAVE.length];
    const hh = String(slot.getUTCHours()).padStart(2, "0");
    series.push({
      hour: slot.toISOString(),
      label: `${hh}:00`,
      articles_count: waveVal,
    });
  }

  const totalArticlesWindow = series.reduce((sum, pt) => sum + pt.articles_count, 0);
  const peakPerHour = Math.max(...series.map((pt) => pt.articles_count), 0);
  const avgPerHour = series.length > 0 ? Math.round((totalArticlesWindow / series.length) * 10) / 10 : 0;

  const baseBySlug = new Map(BASE_SOURCES.map((s) => [s.slug, s]));
  const sources: SourceHealthItem[] = (
    liveOverlay?.liveSources && liveOverlay.liveSources.length > 0
      ? liveOverlay.liveSources.map((src, idx) => {
          const fallback = baseBySlug.get(src.slug);
          const articles = fallback?.articles ?? 90 + ((idx * 17) % 60);
          const errors = fallback?.errorCount ?? 0;
          const isHealthy = src.is_healthy ?? fallback?.status !== "degraded";
          const status = isHealthy ? "healthy" : "degraded";
          return {
            slug: src.slug,
            name: src.name,
            language: src.language ?? fallback?.language ?? "en",
            scrape_type: src.scrape_type ?? fallback?.scrape_type ?? "playwright",
            is_active: src.is_active ?? true,
            is_healthy: isHealthy,
            status,
            consecutive_failures: status === "degraded" ? 2 : 0,
            success_count: Math.max(12, Math.round(articles / 6)),
            error_count: errors,
            error_rate: errors > 0 ? Math.round((errors / Math.max(articles, 1)) * 1000) / 1000 : 0,
            articles_scraped: articles,
            last_scrape_time: new Date(now.getTime() - (fallback?.minutesAgo ?? 7) * 60 * 1000).toISOString(),
            cooldown_until: null,
            last_error: fallback?.lastError ?? null,
          };
        })
      : BASE_SOURCES.map((s) => ({
          slug: s.slug,
          name: s.name,
          language: s.language,
          scrape_type: s.scrape_type,
          is_active: true,
          is_healthy: s.status === "healthy",
          status: s.status,
          consecutive_failures: s.status === "degraded" ? 2 : 0,
          success_count: Math.round(s.articles / 6),
          error_count: s.errorCount,
          error_rate: s.errorCount > 0 ? Math.round((s.errorCount / s.articles) * 1000) / 1000 : 0,
          articles_scraped: s.articles,
          last_scrape_time: new Date(now.getTime() - s.minutesAgo * 60 * 1000).toISOString(),
          cooldown_until: null,
          last_error: s.lastError,
        }))
  );

  const healthyCount = sources.filter((s) => s.status === "healthy").length;
  const degradedCount = sources.filter((s) => s.status === "degraded").length;
  const unhealthyCount = sources.filter((s) => s.status === "unhealthy").length;
  const totalScraped = sources.reduce((sum, s) => sum + s.articles_scraped, 0);

  return {
    generated_at: now.toISOString(),
    refresh_interval_seconds: 60,
    admin: {
      id: "demo-viewer",
      email: "demo@newssnap.ai",
      name: "Demo Viewer (Read-only)",
    },
    source_health: {
      sources,
      summary: {
        total_sources: sources.length,
        healthy_sources: healthyCount,
        degraded_sources: degradedCount,
        unhealthy_sources: unhealthyCount,
      },
      pipeline: {
        total_articles_scraped: totalScraped,
        total_duplicates_found: 194,
        total_errors: 5,
        total_cycles_completed: 48,
        overall_error_rate: 0.004,
        last_cycle_time: new Date(now.getTime() - 4 * 60 * 1000).toISOString(),
      },
    },
    throughput: {
      hours,
      total_articles: totalArticlesWindow,
      avg_per_hour: avgPerHour,
      peak_per_hour: peakPerHour,
      series,
    },
    content_stats: {
      totals: {
        articles: totalScraped,
        unique_articles: totalScraped - 194,
        duplicate_articles: 194,
        archived_articles: 86,
        snaps: (totalScraped - 194) * 5,
      },
      by_language: [
        { language: "en", label: "English", articles: 786, snaps: 786 },
        { language: "hi", label: "Hindi", articles: 348, snaps: 1134 },
        { language: "ta", label: "Tamil", articles: 198, snaps: 1134 },
        { language: "te", label: "Telugu", articles: 184, snaps: 1134 },
        { language: "kn", label: "Kannada", articles: 162, snaps: 1134 },
      ],
      by_category: [
        { category: "national", name: "National", articles: 294 },
        { category: "business", name: "Business", articles: 218 },
        { category: "technology", name: "Technology", articles: 196 },
        { category: "sports", name: "Sports", articles: 172 },
        { category: "politics", name: "Politics", articles: 148 },
        { category: "finance", name: "Finance", articles: 124 },
        { category: "international", name: "International", articles: 109 },
        { category: "science", name: "Science", articles: 71 },
      ],
    },
    error_log: {
      total_recorded: 3,
      returned: 3,
      max_entries: 100,
      sources_affected: 2,
      errors: [
        {
          id: "err-demo-1",
          timestamp: new Date(now.getTime() - 19 * 60 * 1000).toISOString(),
          source_slug: "zeenews_hindi",
          source_name: "Zee News Hindi",
          stage: "scrape",
          error_message: "Timeout waiting for selector .story-body after 15000ms (retried)",
          consecutive_failures: 2,
          status: "retrying",
        },
        {
          id: "err-demo-2",
          timestamp: new Date(now.getTime() - 62 * 60 * 1000).toISOString(),
          source_slug: "ndtv",
          source_name: "NDTV",
          stage: "summarize",
          error_message: "Groq rate limit 429; backed off 2000ms and completed",
          consecutive_failures: 1,
          status: "recovered",
        },
        {
          id: "err-demo-3",
          timestamp: new Date(now.getTime() - 135 * 60 * 1000).toISOString(),
          source_slug: "aajtak",
          source_name: "Aaj Tak",
          stage: "translate",
          error_message: "Transient HTTP 502 on image fetch; fallback placeholder applied",
          consecutive_failures: 1,
          status: "recovered",
        },
      ],
    },
    system_health: {
      overall_status: "healthy",
      database: {
        status: "healthy",
        dialect: "postgresql",
        size_bytes: 18454937,
        size_human: "17.6 MB",
        counts: {
          articles: totalScraped,
          snaps: (totalScraped - 194) * 5,
          sources: sources.length,
          users: 42,
        },
      },
      redis: {
        status: liveOverlay?.cacheMode === "redis" ? "healthy" : "fallback",
        mode: liveOverlay?.cacheMode ?? "in_memory_fallback",
        used_memory_bytes: 3145728,
        used_memory_human: "3.0 MB",
        used_memory_peak_human: "4.8 MB",
        connected_clients: 1,
        keys_count: 148,
      },
      meilisearch: {
        status: "healthy",
        index_name: "articles",
        number_of_documents: totalScraped - 194,
        is_indexing: false,
      },
    },
    rejected_summary: {
      total: 18,
      recent: [],
    },
  };
}
