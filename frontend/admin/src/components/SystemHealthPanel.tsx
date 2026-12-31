import React from "react";
import type { SystemHealthPayload } from "../types";

interface SystemHealthPanelProps {
  systemHealth: SystemHealthPayload;
}

export const SystemHealthPanel: React.FC<SystemHealthPanelProps> = ({ systemHealth }) => {
  const { database, redis, meilisearch } = systemHealth;

  return (
    <section id="system-health" className="panel" aria-labelledby="system-health-heading">
      <div className="panel-header">
        <div>
          <h2 id="system-health-heading">System Infrastructure Health</h2>
          <p className="panel-subtitle">
            Storage, in-memory cache, and search index capacity metrics
          </p>
        </div>
        <span className={`status-badge status-${systemHealth.overall_status.toLowerCase()}`}>
          Overall: {systemHealth.overall_status}
        </span>
      </div>

      <div className="infra-grid">
        <article className="infra-card">
          <div className="infra-card-head">
            <h3>Database ({database.dialect})</h3>
            <span className={`status-badge status-${database.status.toLowerCase()}`}>
              {database.status}
            </span>
          </div>
          <dl className="infra-dl">
            <dt>Database Size</dt>
            <dd>{database.size_human}</dd>
            <dt>Articles</dt>
            <dd>{database.counts.articles.toLocaleString()}</dd>
            <dt>Snaps</dt>
            <dd>{database.counts.snaps.toLocaleString()}</dd>
            <dt>Users</dt>
            <dd>{database.counts.users.toLocaleString()}</dd>
          </dl>
        </article>

        <article className="infra-card">
          <div className="infra-card-head">
            <h3>Redis Cache ({redis.mode})</h3>
            <span className={`status-badge status-${redis.status.toLowerCase()}`}>
              {redis.status}
            </span>
          </div>
          <dl className="infra-dl">
            <dt>Used Memory</dt>
            <dd>{redis.used_memory_human}</dd>
            <dt>Peak Memory</dt>
            <dd>{redis.used_memory_peak_human ?? "N/A"}</dd>
            <dt>Cached Keys</dt>
            <dd>{redis.keys_count.toLocaleString()}</dd>
            <dt>Clients</dt>
            <dd>{redis.connected_clients}</dd>
          </dl>
        </article>

        <article className="infra-card">
          <div className="infra-card-head">
            <h3>Meilisearch Index</h3>
            <span className={`status-badge status-${meilisearch.status.toLowerCase()}`}>
              {meilisearch.status}
            </span>
          </div>
          <dl className="infra-dl">
            <dt>Index Name</dt>
            <dd className="mono">{meilisearch.index_name}</dd>
            <dt>Indexed Documents</dt>
            <dd>{meilisearch.number_of_documents.toLocaleString()}</dd>
            <dt>Indexing Active</dt>
            <dd>{meilisearch.is_indexing ? "Yes" : "Idle"}</dd>
          </dl>
        </article>
      </div>
    </section>
  );
};
