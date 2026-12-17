import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ensureTestDb, seedTenants, superuserClient } from "../test-db";
import { closeDb } from "../../infra/db/client";
import { HealthScoringService } from "../../modules/growth/application/health-service";
import { Decimal } from "@erp/domain-core";

/**
 * PHASE-065 (W-273 — T-06, D-13) · `health.db.spec` — THE CUSTOMER HEALTH
 * SCORING over real PostgreSQL 16 (the telemetry.db.spec harness class):
 * the advisory register's own laws, proven at the migrated head through
 * the REAL service + the REAL store + the REAL lanes —
 *
 * - L1 THE EXACT STORED ROW (the formula verified end-to-end): a tenant
 *   seeded with 10 distinct login-audit days inside 30d (5 inside 14d) +
 *   3 distinct usage_events modules + 2 OPEN support tickets (+ 1
 *   RESOLVED that never counts) → recomputeOne → login 10/30×100 = 33.33
 *   · breadth 3/25×100 = 12.00 · support max(0, 100−20×2) = 60.00 ·
 *   score round(0.4×33.33 + 0.4×12 + 0.2×60, 2) = 30.13 → band AT_RISK,
 *   the narrow_module_use flag — the EXACT row asserted, computed_at
 *   excluded (the act's own stamp). The 33.33 is ALSO the per-tenant
 *   lane's proof: audit_events is RLS tenant-isolated, so the platform
 *   GUC alone reads ZERO login rows — the withTenantOnTx lane is what
 *   makes the axis real, structurally.
 * - L2 THE ADVISORY FLOOR (the phase doc §7's own mitigation): the
 *   watched tenant's subscription row is BYTE-UNCHANGED across the
 *   manual act + the full sweep + the manual act again, and its
 *   entitlement set is untouched — the score NEVER feeds an
 *   entitlement, a billing input, or a suspension trigger.
 * - L3 THE SWEEP ACT over the seeded fleet (3 probe tenants + every
 *   standing ACTIVE tenant): the bounded keyset pages cover the whole
 *   fleet (computed + failed === the fleet count, failed 0), every
 *   probe row upserts with computed_by 'SWEEP', and the two ends of
 *   the ladder verify: the all-zero floors tenant (score 0.00, ALL
 *   THREE risk flags) + the healthy tenant (30 login days, 20 modules,
 *   0 tickets → 92.00 HEALTHY, NO flags).
 * - L4 computed_by SWEEP vs MANUAL: the register's lane stamp flips
 *   with the act (SWEEP → MANUAL → SWEEP), the values stable.
 * - L5 THE BOARD READ: newest computed first (the just-recomputed probe
 *   leads), the tenant name joined, the LIMIT bound honest.
 */

/** The W-273 probe id block (the 66310000 series — disjoint from the
 * growth-foundation 66010000, the partner-program 66270000, and the
 * telemetry 66300000 probes). */
const P = (slot: string, serial: string): string =>
  `66310000-${slot}-4000-8000-${serial.padStart(12, "0")}`;

/** The exact-row tenant: 10 login days · 3 modules · 2 open tickets. */
const HEALTH_X = P("0100", "1");
/** The floors tenant: no logins · no usage · 5 open tickets. */
const HEALTH_Y = P("0100", "2");
/** The healthy tenant: 30 login days · 20 modules · 0 tickets. */
const HEALTH_Z = P("0100", "3");

/** The watched subscription row (the advisory floor's own tenant). */
const SUBSCRIPTION_X = P("0200", "1");

/** The whole spec's deterministic clock: every seeded `at`/`occurred_at`
 * offset and every act's window derive from THIS instant (the `now`
 * seam — no wall-clock drift between seed and read). */
const NOW = new Date("2026-12-18T09:00:00.000Z");

const DAY_MS = 24 * 60 * 60 * 1000;

/** X's 10 distinct login days: 3-day steps inside the 30d window, the
 * first 5 (1,4,7,10,13) inside the 14d window. */
const X_LOGIN_DAY_OFFSETS = [1, 4, 7, 10, 13, 16, 19, 22, 25, 28] as const;

/** The 20 frozen-universe members Z is active in (of the 25 — the
 * healthy tenant's breadth 80). */
const Z_MODULES = [
  "sales",
  "purchasing",
  "inventory",
  "items",
  "partners",
  "treasury",
  "tax",
  "pos",
  "distribution",
  "manufacturing",
  "crm",
  "projects",
  "hr",
  "payroll",
  "assets",
  "quality",
  "trade",
  "workflow",
  "communication",
  "analytics",
] as const;

const service = new HealthScoringService();

// ---------------------------------------------------------------------------
// The seeding helpers (the superuser client — the bootstrap role; every
// insert idempotent, the DB suite's standing corpus law).
// ---------------------------------------------------------------------------

async function seedAuditLoginRows(
  slot: string,
  tenantId: string,
  offsetsDays: readonly number[],
): Promise<void> {
  const su = await superuserClient();
  for (const [index, offsetDays] of offsetsDays.entries()) {
    await su.query(
      `INSERT INTO audit_events (id, tenant_id, action, entity_type, entity_id, at)
       VALUES ($1, $2, 'user.login', 'user', $2, $3)
       ON CONFLICT (id) DO NOTHING`,
      [
        P(slot, `${offsetDays}${String(index).padStart(2, "0")}`),
        tenantId,
        new Date(NOW.getTime() - offsetDays * DAY_MS).toISOString(),
      ],
    );
  }
  await su.end();
}

async function seedUsageModules(
  slot: string,
  tenantId: string,
  modules: readonly string[],
): Promise<void> {
  const su = await superuserClient();
  for (const [index, moduleName] of modules.entries()) {
    await su.query(
      `INSERT INTO usage_events (id, tenant_id, event_key, module, occurred_at)
       VALUES ($1, $2, 'module.activity', $3, $4)
       ON CONFLICT (id) DO NOTHING`,
      [P(slot, String(index + 1)), tenantId, moduleName, NOW.toISOString()],
    );
  }
  await su.end();
}

async function seedTicket(
  serial: string,
  tenantId: string,
  status: "OPEN" | "RESOLVED",
): Promise<void> {
  const su = await superuserClient();
  await su.query(
    `INSERT INTO support_tickets (id, ticket_no, requester_email, requester_name,
       tenant_id, category, priority, status, subject, resolved_at)
     VALUES ($1, $2, $3, 'W-273 Probe', $4, 'TECHNICAL', 'NORMAL', $5,
       'Customer health probe ticket', $6)
     ON CONFLICT (ticket_no) DO NOTHING`,
    [
      P("0500", serial),
      `TCK-2027-${serial.padStart(6, "0")}`,
      `health-${serial}@w273.growth.test`,
      tenantId,
      status,
      status === "RESOLVED" ? NOW.toISOString() : null,
    ],
  );
  await su.end();
}

/** The watched subscription row's BYTE snapshot (every column, one
 * canonical json text — the advisory floor's own proof instrument). */
async function subscriptionSnapshot(tenantId: string): Promise<string> {
  const su = await superuserClient();
  const rows = await su.query<{ snapshot: string }>(
    `SELECT row_to_json(s.*)::text AS snapshot FROM subscriptions s WHERE s.tenant_id = $1`,
    [tenantId],
  );
  await su.end();
  return rows.rows[0]?.snapshot ?? "";
}

async function entitlementCount(tenantId: string): Promise<number> {
  const su = await superuserClient();
  const rows = await su.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM entitlements WHERE tenant_id = $1`,
    [tenantId],
  );
  await su.end();
  return rows.rows[0]?.n ?? 0;
}

interface StoredHealthRow {
  score: string;
  band: string;
  login_cadence_score: string;
  breadth_score: string;
  support_score: string;
  risk_flags: string[];
  computed_by: string;
}

/** The stored register row for one tenant (the raw truth, read as the
 * bootstrap role — numeric columns as the register's own text). */
async function storedHealthRow(tenantId: string): Promise<StoredHealthRow> {
  const su = await superuserClient();
  const rows = await su.query<StoredHealthRow>(
    `SELECT score::text, band, login_cadence_score::text, breadth_score::text,
            support_score::text, risk_flags, computed_by
     FROM customer_health_scores WHERE tenant_id = $1`,
    [tenantId],
  );
  await su.end();
  expect(rows.rows.length).toBe(1);
  return rows.rows[0]!;
}

async function activeTenantCount(): Promise<number> {
  const su = await superuserClient();
  const rows = await su.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM tenants WHERE status = 'ACTIVE'`,
  );
  await su.end();
  return rows.rows[0]?.n ?? 0;
}

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  await seedTenants(su);
  // The three probe tenants (the fleet's W-273 members).
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Health X (W-273 probe)', null, 'SAR', 'SA', 'Asia/Riyadh'),
       ($2, 'Health Y (W-273 floors)', null, 'SAR', 'SA', 'Asia/Riyadh'),
       ($3, 'Health Z (W-273 healthy)', null, 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [HEALTH_X, HEALTH_Y, HEALTH_Z],
  );
  // The watched subscription row (the advisory floor's subject — a TRIAL
  // subscription, the plan register's own 'starter').
  await su.query(
    `INSERT INTO subscriptions (id, tenant_id, plan_id, status, period_start, period_end)
     SELECT $1, $2, p.id, 'TRIAL', current_date, current_date + 30
       FROM plans p WHERE p.key = 'starter'
     ON CONFLICT (id) DO NOTHING`,
    [SUBSCRIPTION_X, HEALTH_X],
  );
  await su.end();

  // X's signals: 10 login days (5 inside 14d) + 3 modules + 2 OPEN + 1
  // RESOLVED ticket (the resolved row never counts).
  await seedAuditLoginRows("0310", HEALTH_X, X_LOGIN_DAY_OFFSETS);
  await seedUsageModules("0410", HEALTH_X, ["sales", "inventory", "reporting"]);
  await seedTicket("1", HEALTH_X, "OPEN");
  await seedTicket("2", HEALTH_X, "OPEN");
  await seedTicket("3", HEALTH_X, "RESOLVED");

  // Y's signals: NOTHING but 5 OPEN tickets (the floors + the third
  // flag's own end — support floors at exactly 0).
  await seedTicket("11", HEALTH_Y, "OPEN");
  await seedTicket("12", HEALTH_Y, "OPEN");
  await seedTicket("13", HEALTH_Y, "OPEN");
  await seedTicket("14", HEALTH_Y, "OPEN");
  await seedTicket("15", HEALTH_Y, "OPEN");

  // Z's signals: 30 login days (offsets 0..29 — the window's full
  // cadence) + 20 frozen-universe modules (breadth 80) + 0 tickets.
  await seedAuditLoginRows("0320", HEALTH_Z, Array.from({ length: 30 }, (_v, i) => i));
  await seedUsageModules("0420", HEALTH_Z, Z_MODULES);
}, 120_000);

afterAll(async () => {
  await closeDb();
});

describe("PHASE-065 W-273 L1 — THE EXACT STORED ROW (the formula end-to-end)", () => {
  it("recomputeOne stores login 33.33 · breadth 12.00 · support 60.00 · score 30.13 AT_RISK · [narrow_module_use] · MANUAL", async () => {
    const row = await service.recomputeOne(HEALTH_X, NOW);
    // The act's own return — the register's stored row.
    expect(row).toMatchObject({
      tenantId: HEALTH_X,
      score: "30.13",
      band: "AT_RISK",
      loginCadenceScore: "33.33",
      breadthScore: "12.00",
      supportScore: "60.00",
      riskFlags: ["narrow_module_use"],
      computedBy: "MANUAL",
    });

    // The REGISTER's own truth — the exact stored row (computed_at is
    // the act's own stamp, never asserted).
    const stored = await storedHealthRow(HEALTH_X);
    expect(stored).toEqual({
      score: "30.13",
      band: "AT_RISK",
      login_cadence_score: "33.33",
      breadth_score: "12.00",
      support_score: "60.00",
      risk_flags: ["narrow_module_use"],
      computed_by: "MANUAL",
    });

    // THE ARITHMETIC, restated: 10/30×100 = 33.33 · 3/25×100 = 12 ·
    // max(0, 100−20×2) = 60 · round(0.4×33.33 + 0.4×12 + 0.2×60, 2) =
    // 30.13 — the rubric the row asserts (the axes feed the composite,
    // the composite the band).
    expect(
      Number(new Decimal((10 / 30) * 100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2)),
    ).toBe(33.33);
    expect((3 / 25) * 100).toBe(12);
    expect(Math.max(0, 100 - 20 * 2)).toBe(60);
    expect(
      Number(
        new Decimal(0.4 * 33.33 + 0.4 * 12 + 0.2 * 60)
          .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
          .toFixed(2),
      ),
    ).toBe(30.13);
  });

  it("ONE row per tenant (the uq floor — the recompute refreshes IN PLACE)", async () => {
    await service.recomputeOne(HEALTH_X, NOW);
    await service.recomputeOne(HEALTH_X, NOW);
    const su = await superuserClient();
    const rows = await su.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM customer_health_scores WHERE tenant_id = $1`,
      [HEALTH_X],
    );
    await su.end();
    expect(rows.rows[0]!.n).toBe(1);
  });
});

describe("PHASE-065 W-273 L2 — THE ADVISORY FLOOR (never an entitlement, never a billing input)", () => {
  it("the watched tenant's subscription row is BYTE-UNCHANGED across every act; its entitlement set untouched", async () => {
    const before = await subscriptionSnapshot(HEALTH_X);
    const entitlementsBefore = await entitlementCount(HEALTH_X);
    // The row is real (the watched subject exists).
    expect(before).not.toBe("");

    // THE ACTS: the manual recompute + the FULL sweep + the manual act
    // again — the heaviest advisory load the register can carry.
    await service.recomputeOne(HEALTH_X, NOW);
    await service.recomputeAll(NOW);
    await service.recomputeOne(HEALTH_X, NOW);

    const after = await subscriptionSnapshot(HEALTH_X);
    const entitlementsAfter = await entitlementCount(HEALTH_X);
    expect(after).toBe(before);
    expect(entitlementsAfter).toBe(entitlementsBefore);
    expect(entitlementsAfter).toBe(0);
  });
});

describe("PHASE-065 W-273 L3 — THE SWEEP ACT (the bounded pages over the fleet)", () => {
  it("upserts EVERY ACTIVE tenant (computed + failed === the fleet; failed 0) with computed_by 'SWEEP'", async () => {
    const fleet = await activeTenantCount();
    expect(fleet).toBeGreaterThanOrEqual(3);

    const outcome = await service.recomputeAll(NOW);
    expect(outcome.computed + outcome.failed).toBe(fleet);
    expect(outcome.failed).toBe(0);
    expect(outcome.computed).toBeGreaterThanOrEqual(3);

    // The lane stamp: every probe row flipped MANUAL → SWEEP.
    for (const tenantId of [HEALTH_X, HEALTH_Y, HEALTH_Z]) {
      const stored = await storedHealthRow(tenantId);
      expect(stored.computed_by).toBe("SWEEP");
    }

    // X's values are STABLE under the sweep (the same signals — the
    // register never drifts between lanes).
    const x = await storedHealthRow(HEALTH_X);
    expect(x.score).toBe("30.13");
    expect(x.band).toBe("AT_RISK");
  });

  it("the floors tenant: 0 · 0 · 0 axes → score 0.00 AT_RISK with ALL THREE risk flags", async () => {
    const y = await storedHealthRow(HEALTH_Y);
    expect(y).toEqual({
      score: "0.00",
      band: "AT_RISK",
      login_cadence_score: "0.00",
      breadth_score: "0.00",
      support_score: "0.00",
      risk_flags: ["no_recent_logins", "narrow_module_use", "open_support_tickets"],
      computed_by: "SWEEP",
    });
  });

  it("the healthy tenant: 100 · 80 · 100 axes → score 92.00 HEALTHY with NO flags", async () => {
    const z = await storedHealthRow(HEALTH_Z);
    expect(z).toEqual({
      score: "92.00",
      band: "HEALTHY",
      login_cadence_score: "100.00",
      breadth_score: "80.00",
      support_score: "100.00",
      risk_flags: [],
      computed_by: "SWEEP",
    });
  });
});

describe("PHASE-065 W-273 L4 — computed_by SWEEP vs MANUAL (the register's lane stamp)", () => {
  it("flips with the act, the values stable", async () => {
    // L3 left every row SWEEP.
    expect((await storedHealthRow(HEALTH_X)).computed_by).toBe("SWEEP");

    // THE MANUAL ACT: one tenant, the 'MANUAL' stamp.
    await service.recomputeOne(HEALTH_X, NOW);
    expect((await storedHealthRow(HEALTH_X)).computed_by).toBe("MANUAL");
    expect((await storedHealthRow(HEALTH_X)).score).toBe("30.13");

    // THE SWEEP: the lane stamp returns — the values never moved.
    await service.recomputeAll(NOW);
    const stored = await storedHealthRow(HEALTH_X);
    expect(stored.computed_by).toBe("SWEEP");
    expect(stored.score).toBe("30.13");
  });

  it("the manual act refuses the honest typed not-found for an unknown tenant (no row fabricated)", async () => {
    const ghost = P("0900", "1");
    await expect(service.recomputeOne(ghost, NOW)).rejects.toMatchObject({
      code: "HEALTH_TENANT_NOT_FOUND",
    });
    const su = await superuserClient();
    const rows = await su.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM customer_health_scores WHERE tenant_id = $1`,
      [ghost],
    );
    await su.end();
    expect(rows.rows[0]!.n).toBe(0);
  });
});

describe("PHASE-065 W-273 L5 — THE BOARD READ (the console's plane)", () => {
  it("renders newest computed first, the tenant name joined, the honest LIMIT", async () => {
    // The last act for X is a MANUAL recompute — strictly newer than the
    // fleet's sweep stamps: X leads the board.
    await service.recomputeOne(HEALTH_X, NOW);

    const board = await service.board();
    expect(board.length).toBeGreaterThanOrEqual(3);
    expect(board[0]).toMatchObject({
      tenantId: HEALTH_X,
      tenantName: "Health X (W-273 probe)",
      score: "30.13",
      band: "AT_RISK",
      riskFlags: ["narrow_module_use"],
      computedBy: "MANUAL",
    });
    // The whole probe trio renders.
    const ids = board.map((row) => row.tenantId);
    expect(ids).toContain(HEALTH_Y);
    expect(ids).toContain(HEALTH_Z);

    // THE HONEST LIMIT: the bound is the caller's, clamped at the cap.
    const two = await service.board(2);
    expect(two).toHaveLength(2);
    expect(two[0]!.tenantId).toBe(HEALTH_X);
  });
});
