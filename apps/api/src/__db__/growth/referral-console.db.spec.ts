import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ensureTestDb, seedTenants, superuserClient, appClient, TENANT_A, TENANT_B } from "../test-db";
import { closeDb } from "../../infra/db/client";
import { AuditService } from "../../modules/audit/application/audit.service";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { ReferralService } from "../../modules/growth/application/referral-service";
import { ReferralConsoleService } from "../../modules/growth/application/referral-console-service";
import {
  InvalidReferralCodeConfigError,
  ReferralConsoleInvalidError,
  ReferralTenantNotFoundError,
} from "../../modules/growth/domain/growth-errors";

/**
 * PHASE-065 (W-281 — T-14) · `referral-console.db.spec` — THE REFERRALS
 * CONSOLE over real PostgreSQL (the feedback.db.spec harness class —
 * the W-269 referral engine's own deferred console wave):
 *
 * - L1 THE REGISTER ARMS: seeded code rows across BOTH tenants → the
 *   0248 definer read renders them in the created_at DESC order with
 *   the id tiebreak, every visible column present (both statuses — the
 *   RETIRED row is the operators' own view), and the referrers' credit
 *   SUMs render EXACTLY the raw ledger fold (the reconciliation tie:
 *   the rendered balance equals the superuser's own SUM over the
 *   tenant's append-only reward_credits ledger — grants positive,
 *   applications negative, never a mutated balance column);
 * - L2 THE GENERATE ACT (the REAL service, the REAL pass-through): the
 *   W-269 engine's code lands on the register and renders on the
 *   board IMMEDIATELY (the shape floor, the referrer's tenant, the
 *   ACTIVE status, the balance untouched) + the act is AUDITED on the
 *   platform ledger (platform.referrals.generated — the actor NULL,
 *   the system-path class);
 * - L3 THE RLS LAW (the D-04 teeth): the raw app-role pool reads ZERO
 *   rows off BOTH base tables while the definer read serves the board
 *   under the platform GUC — and the definer read REFUSES outside a
 *   platform-scope transaction (the in-body guard — never an RLS
 *   bypass a tenant session could invoke);
 * - L4 THE TYPED REFUSALS: the limit law (0 · 101 · a non-numeric
 *   string) + the invalid tenant target (the honest typed not-found,
 *   the HealthTenantNotFoundError precedent class) + the label cap +
 *   the W-269 act's own max-redemptions floor surfacing through the
 *   pass-through.
 */

/** The W-281 probe id block (disjoint from every standing probe series
 * — the feedback 66360000 class). */
const P = (slot: string, serial: string): string =>
  `66370000-${slot}-4000-8000-${serial.padStart(12, "0")}`;

const UNKNOWN_TENANT = "66370000-9000-4000-8000-000000000099";

/** The ground-truth ledger fold per tenant (captured AFTER the seeds —
 * the reconciliation tie's own input; other waves' standing probes may
 * share the tenants, so the expectation derives from the register
 * itself, never a hard-coded sum). */
const foldByTenant = new Map<string, string>();

const service = new ReferralConsoleService(
  new ReferralService(),
  new AuditService(new DrizzleAuditStore()),
);

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  await seedTenants(su);
  // The console's own probe rows (idempotent): three codes across BOTH
  // tenants with EXPLICIT created_at stamps (the stable order's own
  // deterministic input — A newest, B middle, C oldest) + the credit
  // ledger's grant lines for TENANT_A (TENANT_B renders the honest
  // zero-or-standing fold, never a fabricated sum).
  await su.query(
    `INSERT INTO referral_codes (id, tenant_id, code, label, status, max_redemptions, redemption_count, created_at)
     VALUES
       ($1, $2, 'GRW81A', 'Console Probe A', 'ACTIVE', 5, 2, '2027-01-03T10:00:00Z'),
       ($3, $4, 'GRW81B', NULL, 'ACTIVE', NULL, 0, '2027-01-02T10:00:00Z'),
       ($5, $2, 'GRW81C', 'Console Probe C', 'RETIRED', 3, 3, '2027-01-01T10:00:00Z')
     ON CONFLICT (id) DO NOTHING`,
    [P("0100", "1"), TENANT_A, P("0100", "2"), TENANT_B, P("0100", "3")],
  );
  await su.query(
    `INSERT INTO reward_credits (id, tenant_id, amount, currency_code, source_type,
        source_referral_code, attributed_tenant_id, note)
     VALUES
       ($1, $2, 25.0000, 'SAR', 'REFERRAL_GRANT', 'GRW81A', $3, 'the console probe grant one'),
       ($4, $2, 15.0000, 'SAR', 'REFERRAL_GRANT', 'GRW81C', $3, 'the console probe grant two')
     ON CONFLICT (id) DO NOTHING`,
    [P("0101", "1"), TENANT_A, TENANT_B, P("0101", "2")],
  );
  // The reconciliation tie's ground truth (AFTER the seeds).
  for (const tenant of [TENANT_A, TENANT_B]) {
    const fold = await su.query<{ balance: string }>(
      `SELECT COALESCE(SUM(amount), 0)::text AS balance FROM reward_credits WHERE tenant_id = $1`,
      [tenant],
    );
    foldByTenant.set(tenant, fold.rows[0]?.balance ?? "0");
  }
  await su.end();
});

afterAll(async () => {
  await closeDb();
});

interface RegisterRow {
  readonly id: string;
  readonly tenantId: string;
  readonly code: string;
  readonly label: string | null;
  readonly status: string;
  readonly maxRedemptions: number | null;
  readonly redemptionCount: number;
  readonly creditBalance: string;
}

describe("PHASE-065 W-281 — the console register (the 0248 definer lane)", () => {
  it("L1: renders across BOTH tenants in the stable order with every visible column + the exact ledger folds", async () => {
    const board = (await service.register("100")) as readonly RegisterRow[];
    const idxA = board.findIndex((row) => row.code === "GRW81A");
    const idxB = board.findIndex((row) => row.code === "GRW81B");
    const idxC = board.findIndex((row) => row.code === "GRW81C");
    expect(idxA).toBeGreaterThanOrEqual(0);
    expect(idxB).toBeGreaterThanOrEqual(0);
    expect(idxC).toBeGreaterThanOrEqual(0);
    // THE STABLE ORDER: created_at DESC with the id tiebreak (A's
    // 2027-01-03 > B's 01-02 > C's 01-01).
    expect(idxA).toBeLessThan(idxB);
    expect(idxB).toBeLessThan(idxC);
    // The visible columns: the cross-tenant register read carries BOTH
    // tenants' rows with the register's own shape.
    const rowA = board[idxA]!;
    expect(rowA.tenantId).toBe(TENANT_A);
    expect(rowA.label).toBe("Console Probe A");
    expect(rowA.status).toBe("ACTIVE");
    expect(rowA.maxRedemptions).toBe(5);
    expect(rowA.redemptionCount).toBe(2);
    const rowB = board[idxB]!;
    expect(rowB.tenantId).toBe(TENANT_B);
    expect(rowB.label).toBeNull();
    expect(rowB.maxRedemptions).toBeNull();
    const rowC = board[idxC]!;
    expect(rowC.status).toBe("RETIRED"); // the operators' own view — every status renders
    // THE RECONCILIATION TIE: the rendered credit SUM equals the raw
    // ledger fold per referrer (the D-07 SUM, never a fabricated or
    // stale balance column; a tenant with no ledger line renders its
    // honest standing fold).
    expect(rowA.creditBalance).toBe(foldByTenant.get(TENANT_A));
    expect(rowB.creditBalance).toBe(foldByTenant.get(TENANT_B));
  });
});

describe("PHASE-065 W-281 — the generate act (the real pass-through + the audit)", () => {
  it("L2: the W-269 engine's code lands on the register and renders immediately; the act is audited on the platform ledger", async () => {
    const before = (await service.register("100")) as readonly RegisterRow[];
    const born = await service.generate(null, {
      tenantId: TENANT_A,
      label: "console-born",
      maxRedemptions: 2,
    });
    // THE W-269 SHAPE: the unambiguous alphabet inside the public floor,
    // the referrer's tenant, the ACTIVE status, the requested cap.
    expect(born.code).toMatch(/^[A-Z0-9]{6,24}$/);
    expect(born.tenantId).toBe(TENANT_A);
    expect(born.status).toBe("ACTIVE");
    expect(born.maxRedemptions).toBe(2);
    expect(born.label).toBe("console-born");

    // Renders on the board IMMEDIATELY (the same definer lane), with
    // the ledger fold byte-unchanged (the generate act never touches
    // reward_credits — the D-07 append-only ledger's own floor).
    const after = (await service.register("100")) as readonly RegisterRow[];
    expect(after.length).toBe(before.length + 1);
    const rendered = after.find((row) => row.id === born.id);
    expect(rendered).toBeDefined();
    expect(rendered!.code).toBe(born.code);
    expect(rendered!.creditBalance).toBe(foldByTenant.get(TENANT_A));

    // THE AUDITED TRAIL: the platform ledger's platform.referrals.
    // generated row (the actor NULL — the system-path class, the
    // feedback transition precedent).
    const su = await superuserClient();
    const trail = await su.query<{ action: string }>(
      `SELECT action FROM audit_events
       WHERE entity_type = 'referral_code' AND entity_id = $1`,
      [born.id],
    );
    await su.end();
    expect(trail.rows.map((row) => row.action)).toContain("platform.referrals.generated");
  });
});

describe("PHASE-065 W-281 — the RLS law (the D-04 teeth)", () => {
  it("L3: the raw app pool reads ZERO rows off both base tables; the definer read refuses outside the platform scope and serves under it", async () => {
    const app = await appClient();
    // The base tables stay closed under the tenant_isolation policies
    // (no GUC → no rows) — the cross-tenant board NEVER rides a policy
    // widening.
    const codes = await app.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM referral_codes",
    );
    expect(codes.rows[0]?.n).toBe(0);
    const credits = await app.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM reward_credits",
    );
    expect(credits.rows[0]?.n).toBe(0);
    // THE IN-BODY GUARD: the definer read REFUSES outside a
    // platform-scope transaction — never an RLS bypass a tenant
    // session could invoke.
    await expect(
      app.query("SELECT count(*) FROM erp.platform_referral_register(50)"),
    ).rejects.toMatchObject({ code: "42501" });
    // Under the platform GUC the definer read serves the board.
    await app.query("BEGIN");
    await app.query("SELECT set_config('erp.platform_scope', 'on', true)");
    const served = await app.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM erp.platform_referral_register(100)",
    );
    await app.query("ROLLBACK");
    expect(served.rows[0]?.n).toBeGreaterThanOrEqual(3);
    await app.end();
  });
});

describe("PHASE-065 W-281 — the typed refusals (the console's own floors)", () => {
  it("L4a: the limit law refuses 0, 101, and a non-numeric string typed — never a guessed default", async () => {
    for (const bad of [0, 101, "abc", "1e2"]) {
      await expect(service.register(bad)).rejects.toBeInstanceOf(ReferralConsoleInvalidError);
    }
  });

  it("L4b: an unknown tenant target is the honest typed not-found (never the raw FK violation); the label cap + the W-269 max-redemptions floor refuse typed", async () => {
    await expect(
      service.generate(null, { tenantId: UNKNOWN_TENANT, label: "nowhere" }),
    ).rejects.toBeInstanceOf(ReferralTenantNotFoundError);
    await expect(
      service.generate(null, { tenantId: TENANT_A, label: "x".repeat(121) }),
    ).rejects.toBeInstanceOf(ReferralConsoleInvalidError);
    await expect(
      service.generate(null, { tenantId: TENANT_A, maxRedemptions: 0 }),
    ).rejects.toBeInstanceOf(InvalidReferralCodeConfigError);
    // No refused act ever wrote a register row: the only born codes are
    // the L2 act's own (its audit row is the register's sole write).
    const su = await superuserClient();
    const refused = await su.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM referral_codes WHERE label IN ('nowhere', $1)`,
      ["x".repeat(121)],
    );
    await su.end();
    expect(refused.rows[0]?.n).toBe(0);
  });
});
