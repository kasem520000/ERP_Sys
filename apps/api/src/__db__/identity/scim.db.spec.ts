import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import type { Request } from "express";
import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, seedTenants, superuserClient, TENANT_A, TENANT_B } from "../test-db";
import { closeDb } from "../../infra/db/client";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import {
  ScimTokenService,
  generateRawScimToken,
  sha256Hex,
} from "../../modules/identity/application/scim-token-service";
import { ScimProvisioningService } from "../../modules/identity/application/scim-provisioning-service";
import {
  ScimGroupRuleUnknownError,
  ScimPatchUnsupportedError,
  ScimTokenExpiredError,
  ScimTokenInvalidError,
  ScimTokenRevokedError,
  ScimUserAlreadyExistsError,
  ScimUserNotFoundError,
} from "../../modules/identity/domain/scim-errors";
import { ScimAuthMiddleware } from "../../infra/auth/scim-auth.middleware";
import { identityOf } from "../../infra/context/session-context";
import * as identityStore from "../../modules/identity/infrastructure/identity.store";

/**
 * PHASE-058 (W-136 — T-04, dated 2026-12-08) · `scim.db.spec` — THE SCIM
 * 2.0 PLANE over real PG16 (the chain 189 applied from zero by the
 * suite's own boot): the token console + the provisioning round-trip's
 * own proof arms —
 *
 * - THE SHOW-ONCE LAW (D-05 — the 055 hashed-at-rest discipline): the
 *   issuance mints `erp_scim_…` + 256 bits; the whole-row scan proves
 *   the raw material appears in NO column of ANY row (only its SHA-256
 *   hash lands — GLOBALLY unique); the rotation pair (one transaction:
 *   the successor + the old token's revoke with rotated_from linked);
 *   the honest revoke terminal (the row survives as frozen evidence);
 *   the typed refusals (unknown → the GENERIC invalid, revoked, expired);
 *   THE THROTTLED LAST-USED STAMP (the 055 D-06 law: never a
 *   per-request write — the second resolution inside the window does
 *   not move the stamp).
 * - THE PROVISIONING ROUND-TRIP (D-05 — RFC 7644's Users/Groups over the
 *   platform's identity substrate): the create with a configured
 *   group→role rule grants the tenant's cloned role + writes the
 *   scim_provision.user_created audit event (the actor = the TOKEN);
 *   a group WITHOUT a rule refuses TYPED (never a silent default);
 *   the duplicate userName refuses TYPED; the A7 pair (the unknown id
 *   404s); the closed patch set (the deactivate: memberships REVOKED +
 *   the sessions killed; the userName rename + its clash floor; the
 *   empty patch refuses TYPED); the ListResponse's filtered page; the
 *   Groups READ surface over the configured rules; the RLS arm (tenant
 *   B's register never renders tenant A's users).
 * - THE MIDDLEWARE (the bearer plane's own law): the presented token
 *   resolves the SYNTHETIC principal (the tenant carried, the
 *   principalKind api_key marker — RLS preserved); the missing
 *   presentation and the malformed presentation refuse typed; the
 *   suspended-tenant floor refuses typed at the middleware (the same
 *   floors the session plane enforces).
 */

const audit = new AuditService(new DrizzleAuditStore());
const tokens = new ScimTokenService(audit);
const provisioning = new ScimProvisioningService(audit);

/** A real fixture user (the created_by FK floor — the api-key spec's own
 * actor shape). */
const ACTOR = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeee0504";

let su: Client;

beforeAll(async () => {
  ensureTestDb();
  su = await superuserClient();
  await seedTenants(su);
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status) VALUES
       ($1, 'scim-actor@fixture.test', 'SCIM Actor', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [ACTOR],
  );
  // The tenant's group→role rule (the settings plane's own vocabulary —
  // D-05: the IdP group displayName maps to the platform role key).
  await su.query(
    `INSERT INTO tenant_settings (id, tenant_id, key, value)
     VALUES ($1, $2, 'identity.scim.group_roles', $3::jsonb)
     ON CONFLICT (tenant_id, key) DO UPDATE SET value = EXCLUDED.value`,
    [generateUuidV7(), TENANT_A, JSON.stringify({ "idp-viewers": "viewer" })],
  );
});

afterAll(async () => {
  await su.end();
  // PHASE-058 (W-149 — the full-sweep's own honest catch, disclosed):
  // the app's LAZY DB SINGLETON closes at this spec's afterAll — the
  // Node-24 container surfaces the force-terminated clients' unhandled
  // 'error' events as a process crash at the global teardown's PG stop
  // when a later spec re-creates the pool and no one closes it (the
  // W-135/W-139 containers exited before the error callbacks fired).
  // Every identity-federation spec rides the same closeDb law — the
  // LAST spec in ANY invocation order closes the pool, the re-created
  // singleton never leaks past the suite.
  await closeDb();
});

describe("scim token console (the show-once law — D-05)", () => {
  it("issues with the raw token in NO column (the whole-row scan) and resolves the tenant", async () => {
    const issued = await tokens.issue(ACTOR, TENANT_A, { name: "idp-sync", expiresAt: null });
    expect(issued.rawToken.startsWith("erp_scim_")).toBe(true);
    // The stored form is EXACTLY the SHA-256 hex of the raw.
    const rows = await su.query<Record<string, unknown>>(
      `SELECT * FROM scim_tokens WHERE id = $1`,
      [issued.row.id],
    );
    const row = rows.rows[0]!;
    expect(row.token_hash).toBe(sha256Hex(issued.rawToken));
    // THE WHOLE-ROW SCAN: the raw material appears in NO column (the
    // 055 api-keys spec's own class — the log-scrub law's substrate).
    for (const value of Object.values(row)) {
      expect(String(value ?? "")).not.toContain(issued.rawToken);
    }
    // The active resolution carries the tenant (the middleware's face).
    const resolved = await tokens.resolveActive(issued.rawToken);
    expect(resolved.tenantId).toBe(TENANT_A);
    expect(resolved.tenantStatus).toBe("ACTIVE");
  });

  it("the throttled last-used stamp: the first resolution stamps, the second inside the window does not move it", async () => {
    const issued = await tokens.issue(ACTOR, TENANT_A, { name: "throttle", expiresAt: null });
    await tokens.resolveActive(issued.rawToken);
    const first = await su.query<{ lastUsedAt: string | null }>(
      `SELECT last_used_at AS "lastUsedAt" FROM scim_tokens WHERE id = $1`,
      [issued.row.id],
    );
    expect(first.rows[0]!.lastUsedAt).not.toBeNull();
    await tokens.resolveActive(issued.rawToken);
    const second = await su.query<{ lastUsedAt: string | null }>(
      `SELECT last_used_at AS "lastUsedAt" FROM scim_tokens WHERE id = $1`,
      [issued.row.id],
    );
    // D-06's own law: at most one write per throttle window (pg's
    // timestamptz rides as a Date — the instant is what compares).
    expect(new Date(second.rows[0]!.lastUsedAt as unknown as string).getTime()).toBe(
      new Date(first.rows[0]!.lastUsedAt as unknown as string).getTime(),
    );
  });

  it("the rotation pair: the successor issued + the old token revoked, one transaction", async () => {
    const first = await tokens.issue(ACTOR, TENANT_A, { name: "rotate-a", expiresAt: null });
    const second = await tokens.rotate(ACTOR, TENANT_A, first.row.id, {
      name: "rotate-b",
      expiresAt: null,
    });
    expect(second.rawToken).not.toBe(first.rawToken);
    const pair = await su.query<{ rotatedFrom: string | null; revokedAt: string | null }>(
      `SELECT rotated_from AS "rotatedFrom", revoked_at AS "revokedAt" FROM scim_tokens
       WHERE id IN ($1, $2)`,
      [first.row.id, second.row.id],
    );
    const oldRow = pair.rows.find((row) => row.revokedAt !== null);
    const newRow = pair.rows.find((row) => row.revokedAt === null);
    expect(oldRow).toBeDefined();
    expect(newRow?.rotatedFrom).toBe(first.row.id);
    // The old credential refuses typed; the new one resolves.
    await expect(tokens.resolveActive(first.rawToken)).rejects.toBeInstanceOf(ScimTokenRevokedError);
    await expect(tokens.resolveActive(second.rawToken)).resolves.toMatchObject({
      tokenId: second.row.id,
    });
  });

  it("the honest revoke terminal + the unknown/expired typed refusals (the A7 discipline)", async () => {
    // The unknown token: the GENERIC invalid (no existence disclosure).
    await expect(tokens.resolveActive(generateRawScimToken())).rejects.toBeInstanceOf(
      ScimTokenInvalidError,
    );
    // The expired token (the DBA hat moves the whole window into the
    // past — the spec never fabricates a clock, and the row's own
    // expires_at > created_at CHECK stays satisfied).
    const expiring = await tokens.issue(ACTOR, TENANT_A, {
      name: "expired",
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });
    await su.query(
      `UPDATE scim_tokens
       SET created_at = now() - interval '2 minutes', updated_at = now() - interval '2 minutes',
           expires_at = now() - interval '1 minute'
       WHERE id = $1`,
      [expiring.row.id],
    );
    await expect(tokens.resolveActive(expiring.rawToken)).rejects.toBeInstanceOf(
      ScimTokenExpiredError,
    );
    // The revoke: frozen evidence — the row survives, the resolution refuses.
    const revoking = await tokens.issue(ACTOR, TENANT_A, { name: "revoked", expiresAt: null });
    await tokens.revoke(ACTOR, TENANT_A, revoking.row.id);
    await expect(tokens.resolveActive(revoking.rawToken)).rejects.toBeInstanceOf(
      ScimTokenRevokedError,
    );
    const frozen = await su.query(`SELECT revoked_at FROM scim_tokens WHERE id = $1`, [
      revoking.row.id,
    ]);
    expect(frozen.rows[0]!.revoked_at).not.toBeNull();
  });

  it("the tenant register read (the console's list) renders the lineage — never the raw", async () => {
    const rows = await tokens.list(TENANT_A);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.name.length).toBeGreaterThan(0);
      expect(row.tokenPrefix).toBe("erp_scim_");
    }
  });
});

describe("scim provisioning (the RFC 7644 Users/Groups plane — D-05)", () => {
  let tokenActor: string;

  beforeAll(async () => {
    const issued = await tokens.issue(ACTOR, TENANT_A, { name: "provision", expiresAt: null });
    tokenActor = issued.row.id;
  });

  it("creates a user under a configured group→role rule: the role granted + the audit event carries the TOKEN", async () => {
    const created = await provisioning.createUser(tokenActor, TENANT_A, {
      userName: "scim-provisioned@fixture.test",
      givenName: "Provisioned",
      familyName: "Via SCIM",
      active: true,
      externalId: "idp-789",
      groups: ["idp-viewers"],
    });
    expect(created.active).toBe(true);
    expect(created.userName).toBe("scim-provisioned@fixture.test");
    // The tenant's viewer role (the system template cloned at the grant).
    const memberships = await identityStore.membershipOptions(created.id);
    const own = memberships.find((row) => row.tenantId === TENANT_A);
    expect(own?.roleKey).toBe("viewer");
    expect(own?.membershipStatus).toBe("ACTIVE");
    // The provisioning audit: the actor IS the token (the 0190 axis —
    // never a fabricated user, never the api-key axis).
    const events = await su.query<{ actorId: string | null; actorScimTokenId: string | null }>(
      `SELECT actor_id AS "actorId", actor_scim_token_id AS "actorScimTokenId" FROM audit_events
       WHERE entity_type = 'user' AND entity_id = $1 AND action = 'scim_provision.user_created'`,
      [created.id],
    );
    expect(events.rows[0]?.actorScimTokenId).toBe(tokenActor);
    expect(events.rows[0]?.actorId).toBeNull();
  });

  it("a group WITHOUT a rule refuses typed — never a silent default role", async () => {
    await expect(
      provisioning.createUser(tokenActor, TENANT_A, {
        userName: "unruled@fixture.test",
        givenName: null,
        familyName: null,
        active: true,
        externalId: null,
        groups: ["unmapped-group"],
      }),
    ).rejects.toBeInstanceOf(ScimGroupRuleUnknownError);
  });

  it("the duplicate userName refuses typed (RFC 7644 §3.5.1's 409 class)", async () => {
    await expect(
      provisioning.createUser(tokenActor, TENANT_A, {
        userName: "scim-provisioned@fixture.test",
        givenName: null,
        familyName: null,
        active: true,
        externalId: null,
        groups: ["idp-viewers"],
      }),
    ).rejects.toBeInstanceOf(ScimUserAlreadyExistsError);
  });

  it("the A7 pair: the unknown id refuses typed (no existence oracle)", async () => {
    await expect(provisioning.getUser(TENANT_A, generateUuidV7())).rejects.toBeInstanceOf(
      ScimUserNotFoundError,
    );
  });

  it("the closed patch set: the deactivate revokes memberships + kills the tenant's sessions", async () => {
    // A live session under the tenant first (the honest terminal's own
    // evidence).
    const user = await identityStore.findUserByEmail("scim-provisioned@fixture.test");
    expect(user).toBeDefined();
    const session = await identityStore.insertSession({
      userId: user!.id,
      tokenHash: sha256Hex(generateRawScimToken()),
      activeTenantId: TENANT_A,
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    });
    const patched = await provisioning.patchUser(tokenActor, TENANT_A, user!.id, {
      active: false,
    });
    expect(patched.active).toBe(false);
    const deactivated = await identityStore.findUserById(user!.id);
    expect(deactivated?.status).toBe("DEACTIVATED");
    const memberships = await identityStore.membershipOptions(user!.id);
    const own = memberships.find((row) => row.tenantId === TENANT_A);
    expect(own?.membershipStatus).toBe("REVOKED");
    const killed = await su.query<{ revokedAt: string | null }>(
      `SELECT revoked_at AS "revokedAt" FROM sessions WHERE id = $1`,
      [session.id],
    );
    expect(killed.rows[0]!.revokedAt).not.toBeNull();
    // The audit event rides the deactivate.
    const events = await su.query(
      `SELECT 1 FROM audit_events
       WHERE entity_type = 'user' AND entity_id = $1 AND action = 'scim_provision.user_patched'`,
      [user!.id],
    );
    expect(events.rows.length).toBeGreaterThan(0);
  });

  it("the empty patch refuses typed; the userName rename rides with its clash floor", async () => {
    const user = await identityStore.findUserByEmail("scim-provisioned@fixture.test");
    await expect(
      provisioning.patchUser(tokenActor, TENANT_A, user!.id, {}),
    ).rejects.toBeInstanceOf(ScimPatchUnsupportedError);
    const renamed = await provisioning.patchUser(tokenActor, TENANT_A, user!.id, {
      userName: "renamed-via-scim@fixture.test",
    });
    expect(renamed.userName).toBe("renamed-via-scim@fixture.test");
    // The clash floor: renaming onto an existing email refuses typed.
    await expect(
      provisioning.patchUser(tokenActor, TENANT_A, user!.id, {
        userName: "scim-actor@fixture.test",
      }),
    ).rejects.toBeInstanceOf(ScimUserAlreadyExistsError);
  });

  it("the ListResponse: the filtered page + the honest totalResults; the RLS arm (tenant B never renders tenant A's users)", async () => {
    // The unfiltered register renders the deactivated user HONESTLY
    // (active: false — the row survives the terminal).
    const all = await provisioning.listUsers(TENANT_A, {});
    const deactivated = all.users.find((u) => u.userName === "renamed-via-scim@fixture.test");
    expect(deactivated).toBeDefined();
    expect(deactivated?.active).toBe(false);
    // The ACTIVE filter page excludes the deactivated user (the
    // filtered totalResults counts the FILTERED set).
    const activeOnly = await provisioning.listUsers(TENANT_A, { active: true });
    expect(
      activeOnly.users.find((u) => u.userName === "renamed-via-scim@fixture.test"),
    ).toBeUndefined();
    expect(activeOnly.users.every((u) => u.active)).toBe(true);
    // The RLS arm: tenant B's register never renders tenant A's users.
    const tenantB = await provisioning.listUsers(TENANT_B, {});
    expect(tenantB.users.find((u) => u.userName === "renamed-via-scim@fixture.test")).toBeUndefined();
  });

  it("the Groups READ surface renders the configured rules (never a mutation)", async () => {
    const groups = await provisioning.listGroups(TENANT_A);
    expect(groups).toContainEqual(
      expect.objectContaining({ displayName: "idp-viewers", roleKey: "viewer" }),
    );
    // The tenant B register renders its own rules only.
    const tenantBGroups = await provisioning.listGroups(TENANT_B);
    expect(tenantBGroups.find((g) => g.displayName === "idp-viewers")).toBeUndefined();
  });
});

describe("the scim auth middleware (the bearer plane's own law)", () => {
  const middleware = new ScimAuthMiddleware(tokens);

  function fakeRequest(url: string, authorization?: string): Request {
    return {
      originalUrl: url,
      header(name: string) {
        return name === "authorization" ? authorization : undefined;
      },
    } as unknown as Request;
  }

  it("the synthetic principal: the token resolves the tenant + the api_key marker", async () => {
    const issued = await tokens.issue(ACTOR, TENANT_A, { name: "middleware", expiresAt: null });
    const request = fakeRequest("/scim/v2/Users", `Bearer ${issued.rawToken}`);
    await middleware.use(request, {} as never, () => undefined);
    const identity = identityOf(request);
    expect(identity?.activeTenantId).toBe(TENANT_A);
    expect(identity?.principalKind).toBe("api_key");
    expect(identity?.userId).toBe(issued.row.id);
    expect(identity?.permissions?.has("identity.scim")).toBe(true);
  });

  it("the missing presentation refuses typed (the pre-session class)", async () => {
    const request = fakeRequest("/scim/v2/Users");
    await expect(middleware.use(request, {} as never, () => undefined)).rejects.toThrowError(
      /bearer token/i,
    );
  });

  it("the non-/scim path passes through untouched (the pathless guard's own floor)", async () => {
    let passed = false;
    await middleware.use(fakeRequest("/api/v1/identity/sessions"), {} as never, () => {
      passed = true;
    });
    expect(passed).toBe(true);
  });

  it("the suspended-tenant floor refuses typed at the middleware (the same floors the session plane enforces)", async () => {
    // A third tenant for the suspension arm (never the shared fixtures).
    const tenantC = generateUuidV7();
    await su.query(
      `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone, status)
       VALUES ($1, 'Tenant C (suspended)', 'مستأجر ج', 'SAR', 'SA', 'Asia/Riyadh', 'SUSPENDED')`,
      [tenantC],
    );
    const issued = await tokens.issue(ACTOR, tenantC, { name: "suspended", expiresAt: null });
    const request = fakeRequest("/scim/v2/Users", `Bearer ${issued.rawToken}`);
    await expect(middleware.use(request, {} as never, () => undefined)).rejects.toThrowError(
      /refused/i,
    );
    // The suspended terminal is restored (the cross-spec hygiene law).
    await su.query(`UPDATE tenants SET status = 'ACTIVE' WHERE id = $1`, [tenantC]);
  });

  it("the unknown bearer refuses the GENERIC invalid (no existence disclosure)", async () => {
    const request = fakeRequest("/scim/v2/Users", `Bearer ${generateRawScimToken()}`);
    await expect(middleware.use(request, {} as never, () => undefined)).rejects.toThrowError(
      /invalid/i,
    );
  });
});
