/**
 * API client — token handling + automatic refresh.
 * Base URL comes from VITE_API_URL (external config added later).
 */

const API_URL =
  (import.meta.env.VITE_API_URL as string | undefined) ?? "http://localhost:3000/api/v1";

let accessToken: string | null = localStorage.getItem("bb_access_token");

export function setAccessToken(token: string | null) {
  accessToken = token;
  if (token) localStorage.setItem("bb_access_token", token);
  else localStorage.removeItem("bb_access_token");
}

export function getAccessToken() {
  return accessToken;
}

function extractErrorMessage(body: unknown): string {
  if (typeof body === "string" && body.trim()) return body;
  if (typeof body !== "object" || body === null || !("message" in body)) {
    return "Request failed";
  }

  let current: unknown = (body as { message: unknown }).message;
  for (let i = 0; i < 3; i++) {
    if (Array.isArray(current)) {
      return String(current[0] ?? "Request failed");
    }
    if (typeof current === "string") return current;
    if (typeof current === "object" && current !== null && "message" in current) {
      current = (current as { message: unknown }).message;
      continue;
    }
    break;
  }
  return "Request failed";
}

export class ApiError extends Error {
  status: number;
  body: unknown;

  constructor(status: number, body: unknown) {
    super(extractErrorMessage(body));
    this.status = status;
    this.body = body;
  }
}

async function refreshAccessToken(): Promise<boolean> {
  try {
    const res = await fetch(`${API_URL}/auth/refresh`, {
      method: "POST",
      credentials: "include"
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { accessToken: string | null };
    if (!data.accessToken) return false;
    setAccessToken(data.accessToken);
    return true;
  } catch {
    return false;
  }
}

export async function api<T = unknown>(
  path: string,
  options: { method?: string; body?: unknown } = {},
  retry = true
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (accessToken) headers["Authorization"] = `Bearer ${accessToken}`;

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: options.method ?? "GET",
      headers,
      credentials: "include",
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined
    });
  } catch (error) {
    // #region agent log
    fetch("http://127.0.0.1:7936/ingest/3a2c6109-a6e6-4379-ba65-4b4b9d583acf", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Debug-Session-Id": "a8f14c" },
      body: JSON.stringify({
        sessionId: "a8f14c",
        runId: "pre-fix",
        hypothesisId: "A",
        location: "api.ts:fetch",
        message: "fetch threw",
        data: { path, apiUrl: API_URL, err: String((error as Error)?.message ?? error).slice(0, 200) },
        timestamp: Date.now()
      })
    }).catch(() => {});
    // #endregion
    throw error;
  }

  if (res.status === 401 && retry) {
    const refreshed = await refreshAccessToken();
    if (refreshed) return api<T>(path, options, false);
    setAccessToken(null);
  }

  const text = await res.text();
  let body: unknown;
  try {
    body = text ? JSON.parse(text) : null;
  } catch (error) {
    // #region agent log
    fetch("http://127.0.0.1:7936/ingest/3a2c6109-a6e6-4379-ba65-4b4b9d583acf", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Debug-Session-Id": "a8f14c" },
      body: JSON.stringify({
        sessionId: "a8f14c",
        runId: "pre-fix",
        hypothesisId: "A",
        location: "api.ts:parse",
        message: "json parse failed",
        data: { path, status: res.status, preview: text.slice(0, 120), err: String((error as Error)?.message ?? error) },
        timestamp: Date.now()
      })
    }).catch(() => {});
    // #endregion
    throw error;
  }

  // #region agent log
  if (path.startsWith("/auth/")) {
    fetch("http://127.0.0.1:7936/ingest/3a2c6109-a6e6-4379-ba65-4b4b9d583acf", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Debug-Session-Id": "a8f14c" },
      body: JSON.stringify({
        sessionId: "a8f14c",
        runId: "pre-fix",
        hypothesisId: "E",
        location: "api.ts:response",
        message: "auth response",
        data: {
          path,
          status: res.status,
          ok: res.ok,
          bodyType: typeof body,
          nestedMessageType:
            typeof body === "object" && body !== null && "message" in body
              ? typeof (body as { message: unknown }).message
              : null
        },
        timestamp: Date.now()
      })
    }).catch(() => {});
  }
  // #endregion

  if (!res.ok) throw new ApiError(res.status, body);
  return body as T;
}

export { API_URL };
