/**
 * Browser-side fetch wrapper for the BFF (`/api/bff/*`).
 *
 * - unsafe methods echo the readable `erp_csrf` cookie in `X-CSRF-Token`
 *   (double-submit; the BFF answers 403 on mismatch — M-03);
 * - every unsafe request sends a fresh `Idempotency-Key` (one per browser
 *   attempt; the BFF generates one when absent);
 * - responses are narrowed into the same `ApiResult` the server side uses.
 *
 * PHASE-062 (W-221 — T-13; FD-35): every READ is duration-observed —
 * a call over SLOW_QUERY_BUDGET_MS dispatches SLOW_QUERY_EVENT (the
 * SlowQueryNotice's own door); the observation never alters results.
 */
import {
  CSRF_COOKIE,
  PORTAL_CSRF_COOKIE,
  SAFE_METHODS,
  errorBodyOf,
  isSuccessEnvelope,
  paginatedMetaOf,
  parseJsonOrUndefined,
  retrySecondsFrom,
  retrySecondsFromHeader,
  type ApiResult,
} from "./api-types";

function readCookie(name: string): string | undefined {
  for (const part of document.cookie.split(";")) {
    const trimmed = part.trim();
    if (trimmed === "") {
      continue;
    }
    const separator = trimmed.indexOf("=");
    if (separator === -1) {
      continue;
    }
    if (trimmed.slice(0, separator) === name) {
      return trimmed.slice(separator + 1);
    }
  }
  return undefined;
}

function randomId(): string {
  if (typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** PHASE-062 (W-221 — FD-35): the slow-read budget — a BFF read at or
 * above this many milliseconds dispatches the slow-query event (the
 * affordance's honest threshold: well past a normal list read, never
 * a nag). */
export const SLOW_QUERY_BUDGET_MS = 1500;

/** The slow-query affordance's event name (`erp:slow-query`). */
export const SLOW_QUERY_EVENT = "erp:slow-query";

/** The event detail the SlowQueryNotice consumes (CustomEvent's detail). */
export interface SlowQueryDetail {
  readonly path: string;
  readonly elapsed: number;
  readonly status: number;
}

export async function bffFetch<T>(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<ApiResult<T>> {
  const method = init.method ?? "GET";
  const headers = new Headers();
  if (!SAFE_METHODS.has(method)) {
    const csrf = readCookie(CSRF_COOKIE);
    if (csrf !== undefined && csrf !== "") {
      headers.set("x-csrf-token", csrf);
    }
    headers.set("idempotency-key", randomId());
  }
  let body: string | undefined;
  if (init.body !== undefined) {
    headers.set("content-type", "application/json");
    body = JSON.stringify(init.body);
  }

  // PHASE-062 (W-221 — T-13; FD-35 — the slow-query affordance): the
  // DURATION OBSERVATION — every BFF call is timed and an over-budget
  // read dispatches the `erp:slow-query` CustomEvent (the SlowQueryNotice
  // toast listens; the threshold rides the event, never a hard-coded
  // toast). Writes are exempt (a slow post is the idempotency plane's
  // own story); the observer NEVER alters the call's own result.
  const startedAt = Date.now();
  const observeSlow = (status: number): void => {
    const elapsed = Date.now() - startedAt;
    if (
      SAFE_METHODS.has(method) &&
      elapsed >= SLOW_QUERY_BUDGET_MS &&
      typeof window !== "undefined" &&
      typeof window.dispatchEvent === "function"
    ) {
      window.dispatchEvent(
        new CustomEvent(SLOW_QUERY_EVENT, { detail: { path, elapsed, status } }),
      );
    }
  };

  let response: Response;
  try {
    response = await fetch(`/api/bff/${path}`, { method, headers, body, credentials: "same-origin" });
  } catch {
    observeSlow(0);
    return {
      ok: false,
      status: 0,
      error: { code: "NETWORK_ERROR", message: "network request failed" },
    };
  }

  const retryAfterHeader = response.headers.get("retry-after");
  // PHASE-057 (W-127 — T-12) THE DISCLOSED 204 REPAIR (the BFF's own
  // null-body passthrough): a 204 carries NO body by the Fetch law — the
  // honest success with no payload (the delete/revoke acts). The empty
  // body is NOT the INTERNAL "empty upstream response" error it used to
  // narrow into (the passthrough BFF now returns a proper empty 204 —
  // see the route's dated note).
  if (response.status === 204) {
    observeSlow(response.status);
    return { ok: true, data: undefined as T, meta: undefined };
  }
  const json = parseJsonOrUndefined(await response.text());
  if (isSuccessEnvelope(json)) {
    observeSlow(response.status);
    // P4-T12a: cursor-pagination meta (hasMore/nextCursor) rides along for
    // paginated endpoints; single-object endpoints simply carry no meta.
    return { ok: true, data: json.data as T, meta: paginatedMetaOf(json) };
  }
  observeSlow(response.status);
  const error = errorBodyOf(json);
  return {
    ok: false,
    status: response.status,
    error,
    retryAfterSeconds:
      retrySecondsFrom(error.details) ?? retrySecondsFromHeader(retryAfterHeader) ?? undefined,
  };
}

/**
 * PHASE-060 (W-186 — T-13, D-14): the customer portal's fetch wrapper —
 * the `bffFetch` law mirrored onto the portal's DEDICATED BFF pair:
 * - the path rides `/api/bff/portal/*` (the portal proxy forwards the
 *   httpOnly `erp_portal_session` cookie as the Bearer session — the
 *   browser NEVER reads the token);
 * - unsafe methods echo the readable `erp_portal_csrf` cookie in
 *   `X-CSRF-Token` (double-submit on the PORTAL pair — never the staff
 *   `erp_csrf`) + a fresh `Idempotency-Key`;
 * - the 204/no-body/empty-envelope laws match `bffFetch` verbatim.
 */
export async function portalFetch<T>(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<ApiResult<T>> {
  const method = init.method ?? "GET";
  const headers = new Headers();
  if (!SAFE_METHODS.has(method)) {
    const csrf = readCookie(PORTAL_CSRF_COOKIE);
    if (csrf !== undefined && csrf !== "") {
      headers.set("x-csrf-token", csrf);
    }
    headers.set("idempotency-key", randomId());
  }
  let body: string | undefined;
  if (init.body !== undefined) {
    headers.set("content-type", "application/json");
    body = JSON.stringify(init.body);
  }

  let response: Response;
  try {
    response = await fetch(`/api/bff/portal/${path}`, { method, headers, body, credentials: "same-origin" });
  } catch {
    return {
      ok: false,
      status: 0,
      error: { code: "NETWORK_ERROR", message: "network request failed" },
    };
  }
  if (response.status === 204) {
    return { ok: true, data: undefined as T, meta: undefined };
  }
  const json = parseJsonOrUndefined(await response.text());
  if (isSuccessEnvelope(json)) {
    return { ok: true, data: json.data as T, meta: paginatedMetaOf(json) };
  }
  const error = errorBodyOf(json);
  return {
    ok: false,
    status: response.status,
    error,
    retryAfterSeconds:
      retrySecondsFrom(error.details) ?? retrySecondsFromHeader(response.headers.get("retry-after")) ?? undefined,
  };
}
