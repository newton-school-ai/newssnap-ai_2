import React, { useMemo, useState } from "react";
import type { ErrorLogPayload } from "../types";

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
          <h2 id="error-log-heading">Error Log (Last 100 Failures)</h2>
          <p className="panel-subtitle">
            Showing {filteredErrors.length} of {errorLog.returned} recorded failures across{" "}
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
            style={{ inlineSize: "230px", minBlockSize: "36px" }}
            placeholder="Filter by source or message"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          <button
            type="button"
            className="btn-danger-outline"
            disabled={clearing || errorLog.errors.length === 0}
            onClick={() => void onClearErrors()}
          >
            {clearing ? "Clearing..." : "Clear Log"}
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
            Recent scraping and pipeline failure events (capped at last 100 entries)
          </caption>
          <thead>
            <tr>
              <th scope="col">Timestamp</th>
              <th scope="col">Source</th>
              <th scope="col">Stage</th>
              <th scope="col">Streak</th>
              <th scope="col">Error Message</th>
            </tr>
          </thead>
          <tbody>
            {filteredErrors.length === 0 ? (
              <tr>
                <td colSpan={5}>No pipeline failures recorded.</td>
              </tr>
            ) : (
              filteredErrors.map((err) => (
                <tr key={err.id}>
                  <td data-label="Timestamp" className="num">
                    {formatErrorTime(err.timestamp)}
                  </td>
                  <td data-label="Source">
                    <strong>{err.source_name}</strong>
                    <div className="mono">{err.source_slug}</div>
                  </td>
                  <td data-label="Stage">
                    <span className="status-badge status-degraded">{err.stage}</span>
                  </td>
                  <td data-label="Streak" className="num">
                    {err.consecutive_failures}
                  </td>
                  <td data-label="Error Message" className="mono">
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
