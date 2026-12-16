import type { AdminDashboardResponse } from "./types";

const TOKEN_STORAGE_KEY = "newssnap_admin_jwt";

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

function getApiBase(): string {
  const configured =
    (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_BASE_URL;
  return configured ? configured.replace(/\/+$/, "") : "";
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

  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const errBody = (await response.json()) as { detail?: string };
      if (errBody.detail) {
        detail = errBody.detail;
      }
    } catch {
      // ignore non-JSON body
    }
    throw new AdminApiError(detail, response.status);
  }

  return (await response.json()) as T;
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
