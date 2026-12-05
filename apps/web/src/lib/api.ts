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

async function doRefresh(): Promise<boolean> {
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

let refreshInFlight: Promise<boolean> | null = null;

/**
 * Single-flight refresh. The refresh cookie is rotated on every use and the
 * API treats a second use of a rotated token as theft (it revokes the whole
 * session). Pages fire several requests at once, so when the access token
 * expires they all 401 together — without this, each would call /auth/refresh
 * with the same cookie and the user would be logged out.
 */
function refreshAccessToken(): Promise<boolean> {
  refreshInFlight ??= doRefresh().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

/** Restores a session from the refresh cookie (shares any in-flight refresh). */
export function refreshSession(): Promise<boolean> {
  return refreshAccessToken();
}

/** 401s from these mean bad credentials / no session, not an expired token. */
const NO_REFRESH_PATHS = ["/auth/login", "/auth/register", "/auth/refresh"];

export interface ApiOptions {
  method?: string;
  /** Sent as JSON. */
  body?: unknown;
  /** Sent as-is with the Blob's own type (e.g. a JPEG upload). */
  raw?: Blob;
  /** "blob" returns the response body as a Blob (e.g. a photo). */
  as?: "json" | "blob";
}

export async function api<T = unknown>(
  path: string,
  options: ApiOptions = {},
  retry = true
): Promise<T> {
  const sentToken = accessToken;
  const headers: Record<string, string> = {};
  if (options.raw) headers["Content-Type"] = options.raw.type;
  else if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (sentToken) headers["Authorization"] = `Bearer ${sentToken}`;

  const res = await fetch(`${API_URL}${path}`, {
    method: options.method ?? "GET",
    headers,
    credentials: "include",
    body: options.raw ?? (options.body !== undefined ? JSON.stringify(options.body) : undefined)
  });

  if (res.status === 401 && retry && !NO_REFRESH_PATHS.includes(path)) {
    // Another tab may already have refreshed (the token is shared through
    // localStorage); reuse its token instead of spending the rotated cookie.
    const stored = localStorage.getItem("bb_access_token");
    if (stored && stored !== sentToken) {
      accessToken = stored;
      return api<T>(path, options, false);
    }
    if (await refreshAccessToken()) return api<T>(path, options, false);
    setAccessToken(null);
  }

  if (options.as === "blob" && res.ok) return (await res.blob()) as T;

  const text = await res.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      // Non-JSON (e.g. a proxy's HTML error page) — surface a generic error
      // rather than a JSON SyntaxError.
      if (res.ok) return text as T;
    }
  }

  if (!res.ok) throw new ApiError(res.status, body);
  return body as T;
}

export { API_URL };
