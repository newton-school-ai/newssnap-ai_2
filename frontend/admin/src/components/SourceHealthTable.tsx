import React, { useMemo, useState } from "react";
import type { SourceHealthItem } from "../types";

interface SourceHealthTableProps {
  sources: SourceHealthItem[];
}

type SortKey = "name" | "status" | "error_count" | "articles_scraped" | "last_scrape_time";
type SortDir = "ascending" | "descending";

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

function formatTimestamp(iso: string | null): string {
  if (!iso) return "Never";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const SourceHealthTable: React.FC<SourceHealthTableProps> = ({ sources }) => {
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<SortDir>("ascending");
  const [sortAnnouncement, setSortAnnouncement] = useState<string>("");

  const filteredAndSorted = useMemo(() => {
    const subset =
      statusFilter === "all"
        ? sources
        : sources.filter((s) => s.status.toLowerCase() === statusFilter);

    const factor = sortDir === "ascending" ? 1 : -1;
    return [...subset].sort((a, b) => {
      if (sortKey === "error_count") {
        return factor * (a.error_count - b.error_count);
      }
      if (sortKey === "articles_scraped") {
        return factor * (a.articles_scraped - b.articles_scraped);
      }
      if (sortKey === "last_scrape_time") {
        const ta = a.last_scrape_time ? Date.parse(a.last_scrape_time) : 0;
        const tb = b.last_scrape_time ? Date.parse(b.last_scrape_time) : 0;
        return factor * (ta - tb);
      }
      if (sortKey === "status") {
        return factor * collator.compare(a.status, b.status);
      }
      return factor * collator.compare(a.name || a.slug, b.name || b.slug);
    });
  }, [sources, statusFilter, sortKey, sortDir]);

  const handleSort = (column: SortKey, label: string) => {
    const nextDir: SortDir =
      sortKey === column && sortDir === "ascending" ? "descending" : "ascending";
    setSortKey(column);
    setSortDir(nextDir);
    setSortAnnouncement(`Sorted by ${label}, ${nextDir}, ${filteredAndSorted.length} rows`);
  };

  return (
    <section id="source-health" className="panel" aria-labelledby="source-health-heading">
      <div className="panel-header">
        <div>
          <h2 id="source-health-heading">Source health</h2>
          <p className="panel-subtitle">
            Scraper availability, last run time, ingested volume, and failure streaks
          </p>
        </div>

        <div className="segmented" role="group" aria-label="Filter sources by status">
          {["all", "healthy", "degraded", "unhealthy"].map((key) => (
            <button
              key={key}
              type="button"
              className="filter-pill"
              aria-pressed={statusFilter === key}
              onClick={() => setStatusFilter(key)}
            >
              {key === "all" ? `All (${sources.length})` : key[0].toUpperCase() + key.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <div className="visually-hidden" role="status" aria-live="polite">
        {sortAnnouncement}
      </div>

      <div
        className="table-wrapper"
        role="region"
        tabIndex={0}
        aria-labelledby="source-table-caption"
      >
        <table className="data-table responsive-stacked">
          <caption id="source-table-caption">
            Registered news publications and live scraping status
          </caption>
          <thead>
            <tr>
              <th scope="col" aria-sort={sortKey === "name" ? sortDir : undefined}>
                <button
                  type="button"
                  className="sort-btn"
                  aria-description="Sortable"
                  onClick={() => handleSort("name", "Source")}
                >
                  <span>Source</span>
                  <span className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" aria-sort={sortKey === "status" ? sortDir : undefined}>
                <button
                  type="button"
                  className="sort-btn"
                  aria-description="Sortable"
                  onClick={() => handleSort("status", "Status")}
                >
                  <span>Status</span>
                  <span className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" aria-sort={sortKey === "last_scrape_time" ? sortDir : undefined}>
                <button
                  type="button"
                  className="sort-btn"
                  aria-description="Sortable"
                  onClick={() => handleSort("last_scrape_time", "Last scrape")}
                >
                  <span>Last scrape</span>
                  <span className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" aria-sort={sortKey === "articles_scraped" ? sortDir : undefined}>
                <button
                  type="button"
                  className="sort-btn"
                  aria-description="Sortable"
                  onClick={() => handleSort("articles_scraped", "Articles")}
                >
                  <span>Articles</span>
                  <span className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" aria-sort={sortKey === "error_count" ? sortDir : undefined}>
                <button
                  type="button"
                  className="sort-btn"
                  aria-description="Sortable"
                  onClick={() => handleSort("error_count", "Errors")}
                >
                  <span>Errors</span>
                  <span className="sort-indicator" aria-hidden="true" />
                </button>
              </th>
              <th scope="col">Last error</th>
            </tr>
          </thead>
          <tbody>
            {filteredAndSorted.length === 0 ? (
              <tr>
                <td colSpan={6}>No sources match the selected filter</td>
              </tr>
            ) : (
              filteredAndSorted.map((source) => (
                <tr key={source.slug}>
                  <td data-label="Source">
                    <div style={{ fontWeight: 500 }}>{source.name}</div>
                    <div className="mono" style={{ color: "var(--text-muted)" }}>
                      {source.slug}
                    </div>
                  </td>
                  <td data-label="Status">
                    <span className={`status-badge status-${source.status.toLowerCase()}`}>
                      <span className="status-dot" aria-hidden="true" />
                      {source.status}
                    </span>
                  </td>
                  <td data-label="Last scrape" className="num">
                    {source.last_scrape_time ? (
                      <time dateTime={source.last_scrape_time}>
                        {formatTimestamp(source.last_scrape_time)}
                      </time>
                    ) : (
                      <span style={{ color: "var(--text-muted)" }}>Never</span>
                    )}
                  </td>
                  <td data-label="Articles" data-type="number" className="num mono">
                    {source.articles_scraped.toLocaleString()}
                  </td>
                  <td data-label="Errors" data-type="number" className="num mono">
                    {source.error_count} ({Math.round(source.error_rate * 100)}%)
                  </td>
                  <td data-label="Last error">
                    {source.last_error ? (
                      <span className="mono">{source.last_error}</span>
                    ) : (
                      <span style={{ color: "var(--text-muted)" }}>—</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};
