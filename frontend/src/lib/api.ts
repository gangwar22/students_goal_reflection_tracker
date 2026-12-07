const TOKEN_KEY = "reflectai_token";

export function getApiBase(): string {
  const url = import.meta.env.VITE_API_URL || "";
  return url.replace(/\/$/, "");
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
export function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const base = getApiBase();
  const url = input.startsWith("http") ? input : `${base}${input.startsWith("/") ? input : `/${input}`}`;

  const headers = new Headers(init.headers || {});
  const token = getAuthToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  return fetch(url, {
    ...init,
    headers,
    credentials: "include",
  });
}

export async function parseApiJson<T = any>(res: Response): Promise<T> {
  const text = await res.text();
  if (!text || !text.trim()) {
    if (!res.ok) {
      throw new Error(
        res.status >= 500
          ? "Backend server is not responding on port 5000. Please start the backend server and try again."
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
        ? "Backend server returned an unexpected response. Make sure the backend server is running."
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
