import type { DemoState } from "@/lib/types";

/** One place that talks to the backend. Every screen goes through `api`. */
export const BASE = (import.meta.env["VITE_API_URL"] as string | undefined) ?? "/api";
export const API_BASE_URL = BASE;
export const PUBLIC_API_URL =
  (import.meta.env["VITE_API_PUBLIC_URL"] as string | undefined)?.trim() || "";

/** Single frontend link that creates a new demo meeting session and joins it in the same flow. */
export function publicMeetingDemoLink(productId: string, origin = ""): string {
  const base = origin.replace(/\/+$/, "");
  return `${base}/meeting/new/${productId}`;
}

/** Absolute endpoint URL for creating a new demo meeting session from an external landing page. */
export function publicMeetingCreateUrl(productId: string, origin = ""): string {
  const rawBase = PUBLIC_API_URL || BASE;
  const base = /^https?:\/\//i.test(rawBase)
    ? rawBase.replace(/\/+$/, "")
    : `${origin.replace(/\/+$/, "")}${rawBase.startsWith("/") ? "" : "/"}${rawBase}`.replace(
        /\/+$/,
        "",
      );
  return `${base}/meeting/create/${productId}`;
}
export const POLL_MS = Number(import.meta.env["VITE_POLL_MS"] ?? 2000);
export const DEFAULT_PRODUCT =
  (import.meta.env["VITE_DEFAULT_PRODUCT"] as string | undefined) ?? "";
export const DEFAULT_WORKSPACE =
  (import.meta.env["VITE_DEMO_WORKSPACE"] as string | undefined) ??
  (import.meta.env["VITE_DEFAULT_WORKSPACE"] as string | undefined) ??
  "";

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

export const demoFrameUrl = (token: string, frameAt: number | null) =>
  `${BASE}/demo/${encodeURIComponent(token)}/frame${frameAt ? `?t=${frameAt}` : ""}`;

export const demoTtsUrl = (token: string, id: string) =>
  `${BASE}/demo/${encodeURIComponent(token)}/tts/${encodeURIComponent(id)}`;

export async function uploadDemoAudio(token: string, blob: Blob): Promise<DemoState> {
  const body = new FormData();
  body.append("audio", blob, "speech.webm");
  const res = await fetch(`${BASE}/demo/${encodeURIComponent(token)}/audio`, {
    method: "POST",
    credentials: "include",
    headers: { "x-metamate-client": "web" },
    body,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(data?.message ?? "Could not send audio", res.status);
  return data as DemoState;
}
