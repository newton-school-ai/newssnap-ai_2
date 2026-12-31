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
          <h2 id="system-health-heading">Infrastructure</h2>
          <p className="panel-subtitle">Storage, cache, and search index telemetry</p>
        </div>
        <span className={`status-badge status-${systemHealth.overall_status.toLowerCase()}`}>
          <span className="status-dot" aria-hidden="true" />
          {systemHealth.overall_status}
        </span>
      </div>

      <div className="infra-stack">
        <article className="infra-card">
          <div className="infra-card-head">
            <h3>Database ({database.dialect})</h3>
            <span className={`status-badge status-${database.status.toLowerCase()}`}>
              <span className="status-dot" aria-hidden="true" />
              {database.status}
            </span>
          </div>
          <dl className="infra-dl">
            <dt>Size</dt>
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
            <h3>Cache ({redis.mode})</h3>
            <span className={`status-badge status-${redis.status.toLowerCase()}`}>
              <span className="status-dot" aria-hidden="true" />
              {redis.status}
            </span>
          </div>
          <dl className="infra-dl">
            <dt>Memory</dt>
            <dd>{redis.used_memory_human}</dd>
            <dt>Keys</dt>
            <dd>{redis.keys_count.toLocaleString()}</dd>
            <dt>Clients</dt>
            <dd>{redis.connected_clients}</dd>
          </dl>
        </article>

        <article className="infra-card">
          <div className="infra-card-head">
            <h3>Meilisearch</h3>
            <span className={`status-badge status-${meilisearch.status.toLowerCase()}`}>
              <span className="status-dot" aria-hidden="true" />
              {meilisearch.status}
            </span>
          </div>
          <dl className="infra-dl">
            <dt>Index</dt>
            <dd className="mono">{meilisearch.index_name}</dd>
            <dt>Documents</dt>
            <dd>{meilisearch.number_of_documents.toLocaleString()}</dd>
            <dt>State</dt>
            <dd>{meilisearch.is_indexing ? "Indexing" : "Idle"}</dd>
          </dl>
        </article>
      </div>
    </section>
  );
};
