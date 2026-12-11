import { describe, expect, it, vi } from "vitest";
import type { NextFunction, Request, Response } from "express";

import {
  enforceTenantIpAllowlist,
  type TenantIpAllowlistDeps,
} from "./tenant-ip-allowlist.middleware";

/**
 * PHASE-059 (W-168 — T-16, D-19) plain unit evidence (no DB): the
 * session-plane gate's decision logic deterministically — the skip
 * cases (public routes, anonymous tokens, revoked/tenant-less sessions),
 * the empty-register allow-all (the optional plane's own law), the
 * exact-match pass + the clear typed 403 refusal, the source-IP
 * extraction convention (the first x-forwarded-for value behind the
 * trusted proxy), and the degraded-read fail-open law (disclosed in the
 * middleware's own header — the tenant limiter's class, never a silent
 * law). The end-to-end HTTP proof (real session rows, the RLS-scoped
 * register read, two tenants over the wire) lands in the wave's DB spec
 * (src/__db__/platform-ops/tenant-ip-allowlist.db.spec.ts).
 */

const TENANT_A = "aaaaaaaa-0000-4000-8000-000000000001";

function fakeRequest(input: {
  method?: string;
  path: string;
  token?: string;
  forwardedFor?: string;
  ip?: string;
}): Request {
  const headers: Record<string, string> = {};
  if (input.token !== undefined) {
    headers["x-session-token"] = input.token;
  }
  if (input.forwardedFor !== undefined) {
    headers["x-forwarded-for"] = input.forwardedFor;
  }
  return {
    method: input.method ?? "GET",
    path: input.path,
    originalUrl: input.path,
    ip: input.ip ?? "203.0.113.7",
    header: (name: string) => headers[name],
  } as unknown as Request;
}

function fakeResponse(): {
  response: Response;
  statusCode: () => number | undefined;
  body: () => unknown;
} {
  let status: number | undefined;
  let jsonBody: unknown;
  const response = {
    status(code: number) {
      status = code;
      return {
        json(payload: unknown) {
          jsonBody = payload;
        },
      };
    },
  } as unknown as Response;
  return { response, statusCode: () => status, body: () => jsonBody };
}

/** The deps seam: a resolved session tenant + a register verdict.
 * (W-170 honest catch — the first draft typed `allowlist` as `readonly
 * string[] | undefined`, an arm NO test ever passes: the degraded-read
 * case rides `degradedDeps()` (it THROWS — the fail-open law), and every
 * `deps()` call passes an array; the dead `| undefined` arm broke the
 * `readAllowlist: typeof readTenantAllowlistIps` contract at the api
 * typecheck gate this container class can finally run — narrowed here,
 * re-proven standalone at this same head.) */
function deps(
  tenantId: string | null | undefined,
  allowlist: readonly string[],
): TenantIpAllowlistDeps {
  return {
    findSessionTenant: vi.fn(async () =>
      tenantId === undefined ? undefined : { activeTenantId: tenantId },
    ),
    readAllowlist: vi.fn(async () => allowlist),
  };
}

/** The degraded-read deps: the register read throws (the catch arm). */
function degradedDeps(tenantId: string | null | undefined): TenantIpAllowlistDeps {
  return {
    findSessionTenant: vi.fn(async () =>
      tenantId === undefined ? undefined : { activeTenantId: tenantId },
    ),
    readAllowlist: vi.fn(async () => {
      throw new Error("register unreadable");
    }),
  };
}

async function run(
  request: Request,
  depsValue: TenantIpAllowlistDeps,
): Promise<{ nextCalls: number; status: () => number | undefined; body: () => unknown }> {
  let nextCalls = 0;
  const { response, statusCode, body } = fakeResponse();
  await enforceTenantIpAllowlist(
    request,
    response,
    (() => {
      nextCalls += 1;
    }) as NextFunction,
    depsValue,
  );
  return { nextCalls, status: statusCode, body };
}

describe("TenantIpAllowlistMiddleware (D-19 — the session-plane exact-match gate)", () => {
  it("skips public routes — anonymous traffic never carries a tenant gate", async () => {
    const seam = vi.fn();
    const result = await run(fakeRequest({ path: "/api/v1/public/plans" }), {
      findSessionTenant: seam as never,
      readAllowlist: seam as never,
    });
    expect(result.nextCalls).toBe(1);
    expect(result.status()).toBeUndefined();
    expect(seam).not.toHaveBeenCalled();
  });

  it("skips non-/api/v1 paths (health probes are not session plane)", async () => {
    const seam = vi.fn();
    const result = await run(fakeRequest({ path: "/health/live", token: "tok-a" }), {
      findSessionTenant: seam as never,
      readAllowlist: seam as never,
    });
    expect(result.nextCalls).toBe(1);
    expect(seam).not.toHaveBeenCalled();
  });

  it("skips requests without a session token — the guard chain owns the 401", async () => {
    const seam = vi.fn();
    const result = await run(fakeRequest({ path: "/api/v1/partners" }), {
      findSessionTenant: seam as never,
      readAllowlist: seam as never,
    });
    expect(result.nextCalls).toBe(1);
    expect(seam).not.toHaveBeenCalled();
  });

  it("skips revoked or tenant-less sessions — the guard chain owns the refusal", async () => {
    const result = await run(
      fakeRequest({ path: "/api/v1/partners", token: "tok-a" }),
      deps(null, ["203.0.113.7"]),
    );
    expect(result.nextCalls).toBe(1);
    expect(result.status()).toBeUndefined();
  });

  it("THE EMPTY REGISTER = ALLOW-ALL — the optional plane's own law (a tenant with no rows never sees a refusal)", async () => {
    const result = await run(
      fakeRequest({ path: "/api/v1/partners", token: "tok-a" }),
      deps(TENANT_A, []),
    );
    expect(result.nextCalls).toBe(1);
    expect(result.status()).toBeUndefined();
  });

  it("THE EXACT MATCH PASSES — the on-list source continues the chain", async () => {
    const result = await run(
      fakeRequest({ path: "/api/v1/partners", token: "tok-a", ip: "203.0.113.7" }),
      deps(TENANT_A, ["198.51.100.2", "203.0.113.7"]),
    );
    expect(result.nextCalls).toBe(1);
    expect(result.status()).toBeUndefined();
  });

  it("THE CLEAR 403 — an off-list source refuses the typed TENANT_IP_NOT_ALLOWED envelope", async () => {
    const result = await run(
      fakeRequest({ path: "/api/v1/partners", token: "tok-a", ip: "203.0.113.99" }),
      deps(TENANT_A, ["198.51.100.2", "203.0.113.7"]),
    );
    expect(result.nextCalls).toBe(0);
    expect(result.status()).toBe(403);
    const body = result.body() as { error: { code: string; message: string; retryable: boolean } };
    expect(body.error.code).toBe("TENANT_IP_NOT_ALLOWED");
    expect(body.error.retryable).toBe(false);
    expect(body.error.message).toContain("allowlist");
  });

  it("NEVER CIDR — the exact-match law refuses a source inside a listed range's network but not EXACTLY listed", async () => {
    // 10.0.0.5 is inside 10.0.0.0/8's range but only 10.0.0.1 is listed:
    // the register stores LITERALS (never a parsed range) — the exact-
    // match law's own letter (CIDR never parsed, recorded, never a
    // silent parse).
    const result = await run(
      fakeRequest({ path: "/api/v1/partners", token: "tok-a", ip: "10.0.0.5" }),
      deps(TENANT_A, ["10.0.0.1"]),
    );
    expect(result.nextCalls).toBe(0);
    expect(result.status()).toBe(403);
  });

  it("IPv6 literals match exactly (case-insensitive input, exact text compare on the wire form)", async () => {
    const pass = await run(
      fakeRequest({ path: "/api/v1/partners", token: "tok-a", ip: "2001:db8::1" }),
      deps(TENANT_A, ["2001:db8::1"]),
    );
    expect(pass.nextCalls).toBe(1);
    expect(pass.status()).toBeUndefined();

    const refuse = await run(
      fakeRequest({ path: "/api/v1/partners", token: "tok-a", ip: "2001:db8::2" }),
      deps(TENANT_A, ["2001:db8::1"]),
    );
    expect(refuse.status()).toBe(403);
  });

  it("THE SOURCE-IP CONVENTION — the FIRST x-forwarded-for value behind the trusted proxy wins over the socket address", async () => {
    const result = await run(
      fakeRequest({
        path: "/api/v1/partners",
        token: "tok-a",
        forwardedFor: "198.51.100.2, 10.0.0.9",
        ip: "10.0.0.9",
      }),
      deps(TENANT_A, ["198.51.100.2"]),
    );
    expect(result.nextCalls).toBe(1);
    expect(result.status()).toBeUndefined();
  });

  it("THE DEGRADED-READ LAW (disclosed): an unreadable register degrades to allow-all — never a silent 403 storm", async () => {
    const result = await run(
      fakeRequest({ path: "/api/v1/partners", token: "tok-a", ip: "203.0.113.7" }),
      degradedDeps(TENANT_A),
    );
    expect(result.nextCalls).toBe(1);
    expect(result.status()).toBeUndefined();
  });

  it("the exact-match verdict is per-tenant — the deps seam resolves the caller's OWN register", async () => {
    const seam = deps(TENANT_A, ["203.0.113.7"]);
    await run(fakeRequest({ path: "/api/v1/partners", token: "tok-a" }), seam);
    expect(seam.readAllowlist).toHaveBeenCalledWith(TENANT_A);
  });
});
