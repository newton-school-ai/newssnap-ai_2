import React from "react";
import type { ContentStatsPayload } from "../types";

interface ContentStatsPanelProps {
  stats: ContentStatsPayload;
}

export const ContentStatsPanel: React.FC<ContentStatsPanelProps> = ({ stats }) => {
  const maxLang = Math.max(...stats.by_language.map((l) => l.articles), 1);
  const topCategories = stats.by_category.slice(0, 10);
  const maxCat = Math.max(...topCategories.map((c) => c.articles), 1);

  return (
    <section id="content-stats" className="split-grid" aria-label="Content statistics">
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2>Content by language</h2>
            <p className="panel-subtitle">
              {stats.totals.articles.toLocaleString()} articles ·{" "}
              {stats.totals.snaps.toLocaleString()} generated snaps
            </p>
          </div>
        </div>

        <ul className="bar-list">
          {stats.by_language.map((lang) => {
            const pct = Math.round((lang.articles / maxLang) * 100);
            return (
              <li key={lang.language} className="bar-row">
                <span className="bar-label">
                  <span>{lang.label}</span>
                  <span className="mono" style={{ color: "var(--text-muted)" }}>
                    {lang.language}
                  </span>
                </span>
                <div className="bar-track" aria-hidden="true">
                  <div className="bar-fill" style={{ inlineSize: `${pct}%` }} />
                </div>
                <span className="num mono" style={{ textAlign: "end" }}>
                  {lang.articles.toLocaleString()}
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div>
            <h2>Top categories</h2>
            <p className="panel-subtitle">
              {stats.totals.duplicate_articles.toLocaleString()} duplicate articles filtered
            </p>
          </div>
        </div>

        {topCategories.length === 0 ? (
          <p className="panel-subtitle">No categories indexed yet</p>
        ) : (
          <ul className="bar-list">
            {topCategories.map((cat) => {
              const pct = Math.round((cat.articles / maxCat) * 100);
              return (
                <li key={cat.category} className="bar-row">
                  <span className="bar-label">{cat.name}</span>
                  <div className="bar-track" aria-hidden="true">
                    <div className="bar-fill" style={{ inlineSize: `${pct}%` }} />
                  </div>
                  <span className="num mono" style={{ textAlign: "end" }}>
                    {cat.articles.toLocaleString()}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
};
