import type { AdminDashboardResponse } from "./types";

const TOKEN_STORAGE_KEY = "newssnap_admin_jwt";
const RENDER_ADMIN_HOST = "newssnap-admin.onrender.com";
const RENDER_API_FALLBACK = "https://newssnap-ai-2.onrender.com";

export class AdminApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "AdminApiError";
    this.status = status;
  }
}

export function getStoredAdminToken(): string {
  if (typeof window === "undefined") {
    return "";
  }
  return window.localStorage.getItem(TOKEN_STORAGE_KEY) ?? "";
}

export function saveAdminToken(token: string): void {
  if (typeof window === "undefined") {
    return;
  }
  if (token.trim()) {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token.trim());
  } else {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export function getApiBase(): string {
  const configured =
    (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_BASE_URL;
  if (configured && configured.trim()) {
    return configured.trim().replace(/\/+$/, "");
  }
  if (typeof window !== "undefined" && window.location.hostname === RENDER_ADMIN_HOST) {
    return RENDER_API_FALLBACK;
  }
  return "";
}

export async function fetchPublicDemoOverlay(): Promise<{
  cacheMode?: string;
  liveSources?: Array<{
    slug: string;
    name: string;
    language?: string;
    scrape_type?: string;
    is_active?: boolean;
    is_healthy?: boolean;
  }>;
}> {
  const base = getApiBase();
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 5000);
  try {
    const [healthRes, sourcesRes] = await Promise.allSettled([
      fetch(`${base}/health`, { signal: controller.signal }),
      fetch(`${base}/api/sources`, { signal: controller.signal }),
    ]);

    let cacheMode: string | undefined;
    if (healthRes.status === "fulfilled" && healthRes.value.ok) {
      const hJson = (await healthRes.value.json()) as { cache?: string };
      cacheMode = hJson.cache;
    }

    let liveSources:
      | Array<{
          slug: string;
          name: string;
          language?: string;
          scrape_type?: string;
          is_active?: boolean;
          is_healthy?: boolean;
        }>
      | undefined;
    if (sourcesRes.status === "fulfilled" && sourcesRes.value.ok) {
      const sJson = (await sourcesRes.value.json()) as unknown;
      if (Array.isArray(sJson)) {
        liveSources = sJson;
      }
    }

    return { cacheMode, liveSources };
  } catch {
    return {};
  } finally {
    window.clearTimeout(timeout);
  }
}

async function requestJson<T>(
  path: string,
  token: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("Accept", "application/json");
  if (token.trim()) {
    headers.set("Authorization", `Bearer ${token.trim()}`);
  }

  const response = await fetch(`${getApiBase()}${path}`, {
    ...options,
    headers,
  });

  const rawText = await response.text();
  let parsed: unknown = null;

  if (rawText.trim()) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    if (parsed && typeof parsed === "object" && "detail" in parsed) {
      const maybeDetail = (parsed as { detail?: unknown }).detail;
      if (typeof maybeDetail === "string" && maybeDetail.trim()) {
        detail = maybeDetail;
      }
    }
    throw new AdminApiError(detail, response.status);
  }

  if (parsed === null) {
    throw new AdminApiError(
      "Received an empty or non-JSON response from the API server.",
      response.status
    );
  }

  return parsed as T;
}

export function fetchAdminDashboard(
  token: string,
  hours = 24
): Promise<AdminDashboardResponse> {
  return requestJson<AdminDashboardResponse>(
    `/api/admin/dashboard?hours=${encodeURIComponent(String(hours))}`,
    token
  );
}

export function triggerScrapeCycle(token: string): Promise<{ status: string }> {
  return requestJson<{ status: string }>("/api/admin/dashboard/trigger-scrape", token, {
    method: "POST",
  });
}

export function clearPipelineErrors(token: string): Promise<{ status: string }> {
  return requestJson<{ status: string }>("/api/admin/errors/clear", token, {
    method: "DELETE",
  });
}
