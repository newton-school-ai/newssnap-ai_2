import React, { useCallback, useEffect, useState } from "react";
import {
  AdminApiError,
  clearPipelineErrors,
  fetchAdminDashboard,
  getStoredAdminToken,
  saveAdminToken,
  triggerScrapeCycle,
} from "./api";
import { ContentStatsPanel } from "./components/ContentStatsPanel";
import { ErrorLogPanel } from "./components/ErrorLogPanel";
import { SourceHealthTable } from "./components/SourceHealthTable";
import { SystemHealthPanel } from "./components/SystemHealthPanel";
import { ThroughputChart } from "./components/ThroughputChart";
import type { AdminDashboardResponse } from "./types";

const AUTO_REFRESH_SECONDS = 60;

export const App: React.FC = () => {
  const [token, setToken] = useState<string>(() => getStoredAdminToken());
  const [tokenDraft, setTokenDraft] = useState<string>(() => getStoredAdminToken());
  const [hours, setHours] = useState<number>(24);
  const [data, setData] = useState<AdminDashboardResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [authRequired, setAuthRequired] = useState<boolean>(() => !getStoredAdminToken());
  const [autoRefreshEnabled, setAutoRefreshEnabled] = useState<boolean>(true);
  const [secondsLeft, setSecondsLeft] = useState<number>(AUTO_REFRESH_SECONDS);
  const [lastUpdated, setLastUpdated] = useState<string>("");
  const [triggering, setTriggering] = useState<boolean>(false);
  const [clearingErrors, setClearingErrors] = useState<boolean>(false);

  const loadDashboard = useCallback(
    async (activeToken: string, lookbackHours: number) => {
      if (!activeToken.trim()) {
        setAuthRequired(true);
        setData(null);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const res = await fetchAdminDashboard(activeToken, lookbackHours);
        setData(res);
        setAuthRequired(false);
        setSecondsLeft(AUTO_REFRESH_SECONDS);
        setLastUpdated(new Date().toLocaleTimeString());
      } catch (err) {
        if (err instanceof AdminApiError && (err.status === 401 || err.status === 403)) {
          setAuthRequired(true);
          setData(null);
          setError(
            err.status === 403
              ? "Access denied: an admin role account JWT is required."
              : "Authentication required: provide a valid admin Bearer JWT."
          );
        } else {
          setError(err instanceof Error ? err.message : "Failed to load dashboard telemetry");
        }
      } finally {
        setLoading(false);
      }
    },
    []
  );

  // Initial load & when token/hours change
  useEffect(() => {
    if (token.trim()) {
      void loadDashboard(token, hours);
    }
  }, [token, hours, loadDashboard]);

  // 60-second auto-refresh ticker
  useEffect(() => {
    if (!autoRefreshEnabled || authRequired || !token.trim()) {
      return undefined;
    }

    const intervalId = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          void loadDashboard(token, hours);
          return AUTO_REFRESH_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [autoRefreshEnabled, authRequired, token, hours, loadDashboard]);

  const handleAuthSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveAdminToken(tokenDraft);
    setToken(tokenDraft.trim());
    setAuthRequired(false);
  };

  const handleSignOut = () => {
    saveAdminToken("");
    setToken("");
    setTokenDraft("");
    setData(null);
    setError(null);
    setAuthRequired(true);
  };

  const handleTriggerScrape = async () => {
    if (!token.trim()) return;
    setTriggering(true);
    try {
      await triggerScrapeCycle(token);
      await loadDashboard(token, hours);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to trigger scrape cycle");
    } finally {
      setTriggering(false);
    }
  };

  const handleClearErrors = async () => {
    if (!token.trim()) return;
    setClearingErrors(true);
    try {
      await clearPipelineErrors(token);
      await loadDashboard(token, hours);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to clear error log");
    } finally {
      setClearingErrors(false);
    }
  };

  return (
    <>
      <a className="skip-link" href="#dashboard-main-heading">
        Skip to content
      </a>

      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand-block">
            <h1 id="dashboard-main-heading" tabIndex={-1}>
              NewsSnap AI · Pipeline Operations
            </h1>
            <p className="brand-subtitle">
              Real-time scraper health, throughput, content metrics, and infrastructure status
            </p>
          </div>

          {!authRequired && (
            <div className="topbar-controls">
              <span className="refresh-pill" aria-live="off">
                {autoRefreshEnabled
                  ? `Auto-refresh in ${secondsLeft}s`
                  : "Auto-refresh paused"}
                {lastUpdated ? ` · Updated ${lastUpdated}` : ""}
              </span>
              <button
                type="button"
                aria-pressed={autoRefreshEnabled}
                onClick={() => setAutoRefreshEnabled((prev) => !prev)}
              >
                {autoRefreshEnabled ? "Pause 60s Sync" : "Resume 60s Sync"}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void loadDashboard(token, hours)}
              >
                {loading ? "Refreshing..." : "Refresh Now"}
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={triggering}
                onClick={() => void handleTriggerScrape()}
              >
                {triggering ? "Running Scrape..." : "Trigger Scrape"}
              </button>
              <button type="button" onClick={handleSignOut}>
                Sign Out
              </button>
            </div>
          )}
        </div>
      </header>

      {!authRequired && (
        <nav className="section-nav" aria-label="Dashboard sections">
          <ul>
            <li>
              <a href="#source-health">Source Health</a>
            </li>
            <li>
              <a href="#throughput">Throughput</a>
            </li>
            <li>
              <a href="#content-stats">Content Stats</a>
            </li>
            <li>
              <a href="#system-health">System Health</a>
            </li>
            <li>
              <a href="#error-log">Error Log</a>
            </li>
          </ul>
        </nav>
      )}

      <main className="dashboard-main">
        {error && (
          <div className="alert-banner" role="alert">
            {error}
          </div>
        )}

        {authRequired ? (
          <section className="panel auth-gate" aria-labelledby="admin-auth-heading">
            <div className="panel-header">
              <div>
                <h2 id="admin-auth-heading">Admin Authentication Required</h2>
                <p className="panel-subtitle">
                  Protected by role-based access control (UserRole.ADMIN)
                </p>
              </div>
            </div>

            <form onSubmit={handleAuthSubmit}>
              <div className="form-field">
                <label htmlFor="admin-jwt-input">Admin Bearer Token (JWT)</label>
                <span id="admin-jwt-hint" className="form-hint">
                  Paste an access token belonging to an admin user to load pipeline telemetry.
                </span>
                <input
                  id="admin-jwt-input"
                  type="password"
                  className="text-input"
                  aria-describedby="admin-jwt-hint"
                  autoComplete="off"
                  required
                  value={tokenDraft}
                  onChange={(e) => setTokenDraft(e.target.value)}
                />
              </div>
              <button type="submit" className="btn-primary">
                Unlock Admin Dashboard
              </button>
            </form>
          </section>
        ) : data ? (
          <>
            <section className="kpi-grid" aria-label="Pipeline key metrics">
              <div className="kpi-card">
                <div className="kpi-label">Sources Healthy</div>
                <div className="kpi-value">
                  {data.source_health.summary.healthy_sources} /{" "}
                  {data.source_health.summary.total_sources}
                </div>
                <div className="kpi-meta">
                  {data.source_health.summary.unhealthy_sources} unhealthy ·{" "}
                  {data.source_health.summary.degraded_sources} degraded
                </div>
              </div>

              <div className="kpi-card">
                <div className="kpi-label">Articles ({hours}h Window)</div>
                <div className="kpi-value">
                  {data.throughput.total_articles.toLocaleString()}
                </div>
                <div className="kpi-meta">
                  Avg {data.throughput.avg_per_hour}/hr · Peak {data.throughput.peak_per_hour}/hr
                </div>
              </div>

              <div className="kpi-card">
                <div className="kpi-label">Total Stored Snaps</div>
                <div className="kpi-value">
                  {data.content_stats.totals.snaps.toLocaleString()}
                </div>
                <div className="kpi-meta">
                  {data.content_stats.totals.articles.toLocaleString()} total articles indexed
                </div>
              </div>

              <div className="kpi-card">
                <div className="kpi-label">Recent Failures</div>
                <div className="kpi-value">{data.error_log.total_recorded}</div>
                <div className="kpi-meta">
                  {data.error_log.sources_affected} source(s) affected ·{" "}
                  {data.rejected_summary.total} quality rejections
                </div>
              </div>
            </section>

            <SourceHealthTable sources={data.source_health.sources} />

            <ThroughputChart
              throughput={data.throughput}
              selectedHours={hours}
              onChangeHours={(nextHours) => setHours(nextHours)}
            />

            <ContentStatsPanel stats={data.content_stats} />

            <SystemHealthPanel systemHealth={data.system_health} />

            <ErrorLogPanel
              errorLog={data.error_log}
              onClearErrors={handleClearErrors}
              clearing={clearingErrors}
            />
          </>
        ) : (
          <section className="panel">
            <p className="panel-subtitle">Loading admin telemetry...</p>
          </section>
        )}
      </main>
    </>
  );
};

export default App;
