const TOKEN_KEY = "reflectai_token";
const DEFAULT_PROD_API_URL = "https://students-goal-reflection-tracker-2c02.onrender.com";

export function getApiBase(): string {
  const url =
    import.meta.env.VITE_API_URL?.trim() ||
    (import.meta.env.PROD ? DEFAULT_PROD_API_URL : "");
  return url.replace(/\/+$/, "");
}

function isNetworkFetchError(err: unknown): boolean {
  if (!(err instanceof TypeError)) return false;
  const msg = err.message.toLowerCase();
  return (
    msg.includes("failed to fetch") ||
    msg.includes("networkerror") ||
    msg.includes("load failed") ||
    msg.includes("fetch")
  );
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null | undefined) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // ignore storage failures
  }
}

export function clearAuthToken() {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore
  }
}

/**
 * Wrapper around fetch that automatically prepends VITE_API_URL,
 * attaches Bearer token (for cross-origin deployment compatibility),
 * and includes cookies.
 */
export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const base = getApiBase();
  const url = input.startsWith("http") ? input : `${base}${input.startsWith("/") ? input : `/${input}`}`;

  const headers = new Headers(init.headers || {});
  const token = getAuthToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const requestInit: RequestInit = {
    ...init,
    headers,
    credentials: "include",
  };

  try {
    return await fetch(url, requestInit);
  } catch (err) {
    if (isNetworkFetchError(err) && !init.signal?.aborted) {
      await sleep(1200);
      try {
        return await fetch(url, requestInit);
      } catch (retryErr) {
        if (isNetworkFetchError(retryErr)) {
          const origin = typeof window !== "undefined" ? window.location.origin : "this app";
          const target = base || `${origin}/api`;
          throw new Error(
            `Cannot connect to backend (${target}). If using Render, wait a few seconds for cold start or add "${origin}" to FRONTEND_URL / CORS_ORIGINS on the backend.`
          );
        }
        throw retryErr;
      }
    }
    throw err;
  }
}

export async function parseApiJson<T = any>(res: Response): Promise<T> {
  const text = await res.text();
  const target = getApiBase() || "local backend (port 5000)";
  if (!text || !text.trim()) {
    if (!res.ok) {
      throw new Error(
        res.status >= 500
          ? `Backend server (${target}) returned an empty error (HTTP ${res.status}). It may be restarting.`
          : `Request failed (HTTP ${res.status})`
      );
    }
    return {} as T;
  }

  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(
      res.status >= 500
        ? `Backend server (${target}) returned an unexpected response (HTTP ${res.status}).`
        : "Received invalid response from server."
    );
  }
}

export async function downloadCohortCsv() {
  const res = await apiFetch("/api/admin/export?type=csv");
  if (!res.ok) {
    throw new Error("Failed to export cohort CSV");
  }
  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `student_cohort_export_${new Date().toISOString().substring(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}
