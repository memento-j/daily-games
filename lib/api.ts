// Talking to the scores API (API_URL in lib/site.ts). The games must never depend on it, so
// every call times out, and callers treat any failure as "leave that part out".

import { API_URL } from "./site";

const TIMEOUT_MS = 4000;

/** The server turned this request down (a bad request): retrying won't help. */
export class Rejected extends Error {}

/** The response's JSON, not yet checked, or null when it has no body (204). */
export async function apiRequest(path: string, init?: RequestInit): Promise<unknown> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${API_URL}${path}`, { ...init, signal: abort.signal });
    if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) throw new Rejected();
    if (!res.ok) throw new Error(`scores API: ${res.status}`);
    return res.status === 204 ? null : await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export function postJson(body: unknown): RequestInit {
  return { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}
