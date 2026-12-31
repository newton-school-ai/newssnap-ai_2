import React, { useMemo, useState } from "react";
import type { ErrorLogPayload } from "../types";
import { TrashIcon } from "./Icons";

interface ErrorLogPanelProps {
  errorLog: ErrorLogPayload;
  onClearErrors: () => Promise<void>;
  clearing: boolean;
}

function formatErrorTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export const ErrorLogPanel: React.FC<ErrorLogPanelProps> = ({
  errorLog,
  onClearErrors,
  clearing,
}) => {
  const [searchTerm, setSearchTerm] = useState("");

  const filteredErrors = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return errorLog.errors;
    return errorLog.errors.filter(
      (err) =>
        err.source_slug.toLowerCase().includes(q) ||
        err.source_name.toLowerCase().includes(q) ||
        err.error_message.toLowerCase().includes(q) ||
        err.stage.toLowerCase().includes(q)
    );
  }, [errorLog.errors, searchTerm]);

  return (
    <section id="error-log" className="panel" aria-labelledby="error-log-heading">
      <div className="panel-header">
        <div>
          <h2 id="error-log-heading">Error log</h2>
          <p className="panel-subtitle">
            Showing {filteredErrors.length} of {errorLog.returned} recent failures across{" "}
            {errorLog.sources_affected} source(s)
          </p>
        </div>

        <div className="filter-bar">
          <label htmlFor="error-filter-input" className="visually-hidden">
            Filter error log
          </label>
          <input
            id="error-filter-input"
            type="search"
            className="text-input"
            style={{ inlineSize: "220px", minBlockSize: "36px" }}
            placeholder="Filter errors"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          <button
            type="button"
            className="btn-danger-outline"
            disabled={clearing || errorLog.errors.length === 0}
            onClick={() => void onClearErrors()}
          >
            <TrashIcon />
            <span>{clearing ? "Clearing" : "Clear log"}</span>
          </button>
        </div>
      </div>

      <div
        className="table-wrapper"
        role="region"
        tabIndex={0}
        aria-labelledby="error-log-caption"
      >
        <table className="data-table responsive-stacked">
          <caption id="error-log-caption">
            Recent scraping and pipeline failures (last 100 entries)
          </caption>
          <thead>
            <tr>
              <th scope="col">Timestamp</th>
              <th scope="col">Source</th>
              <th scope="col">Stage</th>
              <th scope="col">Streak</th>
              <th scope="col">Message</th>
            </tr>
          </thead>
          <tbody>
            {filteredErrors.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ color: "var(--text-muted)" }}>
                  No pipeline failures recorded
                </td>
              </tr>
            ) : (
              filteredErrors.map((err) => (
                <tr key={err.id}>
                  <td data-label="Timestamp" className="num">
                    <time dateTime={err.timestamp}>{formatErrorTime(err.timestamp)}</time>
                  </td>
                  <td data-label="Source">
                    <div style={{ fontWeight: 500 }}>{err.source_name}</div>
                    <div className="mono" style={{ color: "var(--text-muted)" }}>
                      {err.source_slug}
                    </div>
                  </td>
                  <td data-label="Stage">
                    <span className="status-badge status-degraded">{err.stage}</span>
                  </td>
                  <td data-label="Streak" className="num mono">
                    {err.consecutive_failures}
                  </td>
                  <td data-label="Message" className="mono">
                    {err.error_message}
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
