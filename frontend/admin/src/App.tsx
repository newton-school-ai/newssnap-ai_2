import React, { useCallback, useEffect, useState } from "react";
import {
  AdminApiError,
  clearPipelineErrors,
  fetchAdminDashboard,
  fetchPublicDemoOverlay,
  getStoredAdminToken,
  saveAdminToken,
  triggerScrapeCycle,
} from "./api";
import { buildDemoDashboard } from "./demoData";
import { ContentStatsPanel } from "./components/ContentStatsPanel";
import { ErrorLogPanel } from "./components/ErrorLogPanel";
import {
  ActivityIcon,
  AlertIcon,
  BrandMark,
  ChartIcon,
  EyeIcon,
  EyeOffIcon,
  KeyIcon,
  LayersIcon,
  LogOutIcon,
  MoonIcon,
  PauseIcon,
  PlayIcon,
  RefreshIcon,
  ServerIcon,
  SunIcon,
} from "./components/Icons";
import { SourceHealthTable } from "./components/SourceHealthTable";
import { SystemHealthPanel } from "./components/SystemHealthPanel";
import { ThroughputChart } from "./components/ThroughputChart";
import type { AdminDashboardResponse } from "./types";

const AUTO_REFRESH_SECONDS = 60;
const THEME_STORAGE_KEY = "newssnap_admin_theme";

type ThemeMode = "dark" | "light";

function getInitialTheme(): ThemeMode {
  if (typeof window === "undefined") return "dark";
  const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

export const App: React.FC = () => {
  const [token, setToken] = useState<string>(() => getStoredAdminToken());
  const [tokenDraft, setTokenDraft] = useState<string>(() => getStoredAdminToken());
  const [showToken, setShowToken] = useState<boolean>(false);
  const [hours, setHours] = useState<number>(24);
  const [data, setData] = useState<AdminDashboardResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [demoMode, setDemoMode] = useState<boolean>(false);
  const [authRequired, setAuthRequired] = useState<boolean>(() => !getStoredAdminToken());
  const [autoRefreshEnabled, setAutoRefreshEnabled] = useState<boolean>(true);
  const [secondsLeft, setSecondsLeft] = useState<number>(AUTO_REFRESH_SECONDS);
  const [lastUpdated, setLastUpdated] = useState<string>("");
  const [triggering, setTriggering] = useState<boolean>(false);
  const [clearingErrors, setClearingErrors] = useState<boolean>(false);
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [activeSection, setActiveSection] = useState<string>("throughput");

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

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
        setLastUpdated(
          new Date().toLocaleTimeString(undefined, {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })
        );
      } catch (err) {
        if (err instanceof AdminApiError && (err.status === 401 || err.status === 403)) {
          setAuthRequired(true);
          setData(null);
          setError(
            err.status === 403
              ? "Access denied. An admin role JWT is required"
              : "Authentication required. Provide a valid admin Bearer JWT"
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

  const loadDemoDashboard = useCallback(async (lookbackHours: number) => {
    setError(null);
    setData(buildDemoDashboard(lookbackHours));
    setSecondsLeft(AUTO_REFRESH_SECONDS);
    setLastUpdated(
      new Date().toLocaleTimeString(undefined, {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    );

    const overlay = await fetchPublicDemoOverlay();
    if (overlay.cacheMode || (overlay.liveSources && overlay.liveSources.length > 0)) {
      setData(buildDemoDashboard(lookbackHours, overlay));
    }
  }, []);

  useEffect(() => {
    if (demoMode) {
      void loadDemoDashboard(hours);
      return;
    }
    if (token.trim()) {
      void loadDashboard(token, hours);
    }
  }, [demoMode, token, hours, loadDashboard, loadDemoDashboard]);

  useEffect(() => {
    if (!autoRefreshEnabled || authRequired || (!demoMode && !token.trim())) {
      return undefined;
    }

    const intervalId = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          if (demoMode) {
            void loadDemoDashboard(hours);
          } else {
            void loadDashboard(token, hours);
          }
          return AUTO_REFRESH_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [autoRefreshEnabled, authRequired, demoMode, token, hours, loadDashboard, loadDemoDashboard]);

  const handleAuthSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveAdminToken(tokenDraft);
    setDemoMode(false);
    setNotice(null);
    setToken(tokenDraft.trim());
    setAuthRequired(false);
  };

  const handleEnterDemo = () => {
    setError(null);
    setNotice(null);
    setDemoMode(true);
    setAuthRequired(false);
  };

  const handleSignOut = () => {
    saveAdminToken("");
    setToken("");
    setTokenDraft("");
    setDemoMode(false);
    setNotice(null);
    setData(null);
    setError(null);
    setAuthRequired(true);
  };

  const handleTriggerScrape = async () => {
    if (demoMode) {
      setNotice("Read-only demo preview: sign in with an admin JWT to trigger a live scrape cycle.");
      return;
    }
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
    if (demoMode) {
      setNotice("Read-only demo preview: sign in with an admin JWT to clear pipeline error logs.");
      return;
    }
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

  const toggleTheme = () => setTheme((prev) => (prev === "dark" ? "light" : "dark"));

  if (authRequired) {
    return (
      <main className="auth-viewport">
        <section className="auth-gate" aria-labelledby="admin-auth-heading">
          <div className="auth-brand">
            <div className="brand-row" style={{ paddingInline: 0 }}>
              <BrandMark size={22} />
              <div className="brand-wordmark">
                <span className="brand-title">NewsSnap AI</span>
                <span className="brand-tag">Pipeline operations</span>
              </div>
            </div>
            <button
              type="button"
              className="btn-ghost"
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              onClick={toggleTheme}
            >
              {theme === "dark" ? <SunIcon /> : <MoonIcon />}
            </button>
          </div>

          <div>
            <h1 id="admin-auth-heading" style={{ margin: 0, fontSize: "20px", fontWeight: 500 }}>
              Operator sign in
            </h1>
            <p className="panel-subtitle">
              Enter an administrator Bearer JWT to inspect scraper health, ingestion throughput, and system telemetry
            </p>
          </div>

          {error && (
            <div className="alert-banner" role="alert">
              <AlertIcon />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleAuthSubmit}>
            <div className="form-field">
              <label htmlFor="admin-jwt-input">Admin Bearer token</label>
              <div className="input-with-action">
                <input
                  id="admin-jwt-input"
                  type={showToken ? "text" : "password"}
                  className="text-input"
                  placeholder="eyJhbGciOiJIUzI1NiIs..."
                  aria-describedby="admin-jwt-hint"
                  autoComplete="off"
                  required
                  value={tokenDraft}
                  onChange={(e) => setTokenDraft(e.target.value)}
                />
                <button
                  type="button"
                  className="input-toggle-btn"
                  aria-label={showToken ? "Hide token" : "Show token"}
                  onClick={() => setShowToken((prev) => !prev)}
                >
                  {showToken ? <EyeOffIcon /> : <EyeIcon />}
                </button>
              </div>
              <span id="admin-jwt-hint" className="form-hint">
                Stored locally in browser storage for authenticated dashboard requests
              </span>
            </div>
            <div className="auth-actions">
              <button type="submit" className="btn-primary" style={{ inlineSize: "100%" }}>
                <KeyIcon />
                <span>Open console</span>
              </button>
              <button
                type="button"
                style={{ inlineSize: "100%" }}
                onClick={handleEnterDemo}
              >
                <ChartIcon />
                <span>Preview live demo</span>
              </button>
            </div>
          </form>
        </section>
      </main>
    );
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#dashboard-main-heading">
        Skip to content
      </a>

      <aside className="sidebar" aria-label="Operations navigation">
        <div className="brand-row">
          <BrandMark size={20} />
          <div className="brand-wordmark">
            <span className="brand-title">NewsSnap AI</span>
            <span className="brand-tag">Control desk</span>
          </div>
        </div>

        <nav className="sidebar-section" aria-label="Dashboard sections">
          <span className="sidebar-label">Telemetry</span>
          <a
            href="#throughput"
            className={`nav-link${activeSection === "throughput" ? " is-active" : ""}`}
            aria-current={activeSection === "throughput" ? "location" : undefined}
            onClick={() => setActiveSection("throughput")}
          >
            <ChartIcon />
            <span>Throughput</span>
            {data && (
              <span className="nav-count">{data.throughput.total_articles.toLocaleString()}</span>
            )}
          </a>
          <a
            href="#source-health"
            className={`nav-link${activeSection === "source-health" ? " is-active" : ""}`}
            aria-current={activeSection === "source-health" ? "location" : undefined}
            onClick={() => setActiveSection("source-health")}
          >
            <ActivityIcon />
            <span>Sources</span>
            {data && (
              <span className="nav-count">
                {data.source_health.summary.healthy_sources}/{data.source_health.summary.total_sources}
              </span>
            )}
          </a>
          <a
            href="#content-stats"
            className={`nav-link${activeSection === "content-stats" ? " is-active" : ""}`}
            aria-current={activeSection === "content-stats" ? "location" : undefined}
            onClick={() => setActiveSection("content-stats")}
          >
            <LayersIcon />
            <span>Content</span>
          </a>
          <a
            href="#system-health"
            className={`nav-link${activeSection === "system-health" ? " is-active" : ""}`}
            aria-current={activeSection === "system-health" ? "location" : undefined}
            onClick={() => setActiveSection("system-health")}
          >
            <ServerIcon />
            <span>Infrastructure</span>
          </a>
          <a
            href="#error-log"
            className={`nav-link${activeSection === "error-log" ? " is-active" : ""}`}
            aria-current={activeSection === "error-log" ? "location" : undefined}
            onClick={() => setActiveSection("error-log")}
          >
            <AlertIcon />
            <span>Errors</span>
            {data && <span className="nav-count">{data.error_log.total_recorded}</span>}
          </a>
        </nav>

        <div className="sidebar-footer">
          {data?.admin && (
            <div className="operator-card">
              <span className="operator-name">{data.admin.name}</span>
              <span className="operator-email">{data.admin.email}</span>
            </div>
          )}
          <div className="sidebar-actions">
            <button type="button" onClick={handleSignOut}>
              <LogOutIcon />
              <span>{demoMode ? "Admin sign in" : "Sign out"}</span>
            </button>
            <button
              type="button"
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              onClick={toggleTheme}
            >
              {theme === "dark" ? <SunIcon /> : <MoonIcon />}
            </button>
          </div>
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <div className="topbar-inner">
            <div className="page-heading">
              <h1 id="dashboard-main-heading" tabIndex={-1}>
                Pipeline Operations
              </h1>
              <div className="page-meta">
                <span className={`live-dot${autoRefreshEnabled ? "" : " is-paused"}`} aria-hidden="true" />
                <span>
                  {demoMode ? "Demo preview · Read-only" : autoRefreshEnabled ? `Live sync in ${secondsLeft}s` : "Sync paused"}
                  {lastUpdated ? ` · Last updated ${lastUpdated}` : ""}
                </span>
              </div>
            </div>

            <div className="topbar-controls">
              <button
                type="button"
                aria-pressed={autoRefreshEnabled}
                onClick={() => setAutoRefreshEnabled((prev) => !prev)}
              >
                {autoRefreshEnabled ? <PauseIcon /> : <PlayIcon />}
                <span>{autoRefreshEnabled ? "Pause sync" : "Resume sync"}</span>
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() =>
                  void (demoMode ? loadDemoDashboard(hours) : loadDashboard(token, hours))
                }
              >
                <RefreshIcon />
                <span>{loading ? "Syncing" : "Refresh"}</span>
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={triggering}
                onClick={() => void handleTriggerScrape()}
              >
                <PlayIcon />
                <span>{triggering ? "Scraping" : "Trigger scrape"}</span>
              </button>
            </div>
          </div>
        </header>

        <main className="dashboard-main">
          {demoMode && (
            <div className="info-banner" role="status">
              <span>
                {notice ??
                  "Viewing read-only demo telemetry synced with live backend source registry. Sign in with an admin JWT for live pipeline controls."}
              </span>
              <button type="button" className="filter-pill" onClick={handleSignOut}>
                Sign in with JWT
              </button>
            </div>
          )}

          {error && (
            <div className="alert-banner" role="alert">
              <AlertIcon />
              <span>{error}</span>
            </div>
          )}

          {data ? (
            <>
              <section className="kpi-grid" aria-label="Pipeline key metrics">
                <div className="kpi-card">
                  <div className="kpi-label">Healthy sources</div>
                  <div className="kpi-value is-accent">
                    {data.source_health.summary.healthy_sources} /{" "}
                    {data.source_health.summary.total_sources}
                  </div>
                  <div className="kpi-meta">
                    {data.source_health.summary.unhealthy_sources} unhealthy ·{" "}
                    {data.source_health.summary.degraded_sources} degraded
                  </div>
                </div>

                <div className="kpi-card">
                  <div className="kpi-label">Ingested ({hours}h)</div>
                  <div className="kpi-value">
                    {data.throughput.total_articles.toLocaleString()}
                  </div>
                  <div className="kpi-meta">
                    Avg {data.throughput.avg_per_hour}/hr · Peak {data.throughput.peak_per_hour}/hr
                  </div>
                </div>

                <div className="kpi-card">
                  <div className="kpi-label">Stored snaps</div>
                  <div className="kpi-value">
                    {data.content_stats.totals.snaps.toLocaleString()}
                  </div>
                  <div className="kpi-meta">
                    {data.content_stats.totals.articles.toLocaleString()} articles indexed
                  </div>
                </div>

                <div className="kpi-card">
                  <div className="kpi-label">Pipeline failures</div>
                  <div className="kpi-value">{data.error_log.total_recorded}</div>
                  <div className="kpi-meta">
                    {data.error_log.sources_affected} source(s) affected ·{" "}
                    {data.rejected_summary.total} quality rejections
                  </div>
                </div>
              </section>

              <div className="telemetry-hero-grid">
                <ThroughputChart
                  throughput={data.throughput}
                  selectedHours={hours}
                  onChangeHours={(nextHours) => setHours(nextHours)}
                />
                <SystemHealthPanel systemHealth={data.system_health} />
              </div>

              <ContentStatsPanel stats={data.content_stats} />

              <SourceHealthTable sources={data.source_health.sources} />

              <ErrorLogPanel
                errorLog={data.error_log}
                onClearErrors={handleClearErrors}
                clearing={clearingErrors}
              />
            </>
          ) : (
            <section className="kpi-grid" aria-label="Loading pipeline telemetry">
              {[0, 1, 2, 3].map((slot) => (
                <div key={slot} className="kpi-card">
                  <div className="skeleton-block" style={{ inlineSize: "96px", blockSize: "14px" }} />
                  <div className="skeleton-block" style={{ inlineSize: "120px", blockSize: "30px" }} />
                  <div className="skeleton-block" style={{ inlineSize: "150px", blockSize: "12px" }} />
                </div>
              ))}
            </section>
          )}
        </main>
      </div>
    </div>
  );
};

export default App;
