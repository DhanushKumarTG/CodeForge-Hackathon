/** One place that talks to the backend. Every screen goes through `api`. */
export const BASE = (import.meta.env["VITE_API_URL"] as string | undefined) ?? "/api";
export const API_BASE_URL = BASE;
export const POLL_MS = Number(import.meta.env["VITE_POLL_MS"] ?? 2000);
export const DEFAULT_WORKSPACE =
  (import.meta.env["VITE_DEFAULT_WORKSPACE"] as string | undefined) ?? "";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      credentials: "include",
      headers: { "content-type": "application/json", "x-metamate-client": "web" },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new ApiError("Cannot reach the server. Check your connection and try again.", 0);
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const fields: Record<string, string> = {};
    for (const e of (data?.errors ?? []) as { field: string; message: string }[])
      fields[e.field] = e.message;
    throw new ApiError(data?.message ?? "Something went wrong", res.status, fields);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, body ?? {}),
  put: <T>(path: string, body?: unknown) => request<T>("PUT", path, body),
  patch: <T>(path: string, body?: unknown) => request<T>("PATCH", path, body),
  del: <T>(path: string) => request<T>("DELETE", path),
};

export const errorMessage = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong";
