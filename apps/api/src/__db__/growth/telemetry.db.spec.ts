import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  ensureTestDb,
  seedTenants,
  superuserClient,
  TENANT_A,
  TENANT_B,
} from "../test-db";
import { closeDb } from "../../infra/db/client";
import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/application/audit.service";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import {
  __resetTelemetryStateForTests,
  TelemetryService,
  type TelemetryClock,
  type TelemetryEmitOutcome,
} from "../../modules/growth/application/telemetry-service";
import { TELEMETRY_THROTTLE_WINDOW_MS } from "../../modules/growth/application/growth-config";

/**
 * PHASE-065 (W-272 — T-05, D-11) · `telemetry.db.spec` — THE TELEMETRY
 * EMISSION over real PostgreSQL 16 (the partner-program.db.spec harness
 * class): the append-only register's own laws, proven at the migrated
 * head —
 *
 * - L1 THE PAYLOAD-INSPECTION TEST (acceptance #4's own letter): the
 *   usage_events column set is introspected and is EXACTLY the closed
 *   dimension set — the standard columns + event_key + the five
 *   dimension columns + occurred_at; every business column is a
 *   varchar dim; NO jsonb, NO json, NO text, NO array column exists at
 *   all (the inspection IS the proof: there is structurally nothing to
 *   inspect);
 * - L2 THE EMIT PATH over the REAL store: an OPTED-OUT tenant produces
 *   ZERO rows (the flip through the REAL settings act, then the emit
 *   drops before the write); a normal tenant's module.activity row
 *   lands with the exact dims (the closed vocabulary member + the
 *   route-family module + the normalized locale; entityType/
 *   featureKey/planKey NULL by the arm's own shape) — and a burst
 *   writes ONE row (the throttle over the real clock path);
 * - L3 THE THROTTLE WINDOW over the injected clock: within the window
 *   the burst refuses; past the 15-minute boundary the next emit
 *   admits — two rows over two windows;
 * - L4 THE VOCABULARY CHECK's bite: a raw INSERT with an unknown
 *   event_key refuses at the constraint (23514 — the belt beneath the
 *   service's typed guard);
 * - L5 THE SETTINGS ACTS over the REAL register: the settings read
 *   (the trust-center mirror view), the opt-out flip's upsert (ONE row
 *   per tenant), and the AUDITED write (the ai-settings standing law —
 *   the before/after pair on the existing trail).
 */

/** The W-272 probe id block (the 66300000 series — disjoint from the
 * growth-foundation 66010000 + the partner-program 66270000 probes). */
const P = (slot: string, serial: string): string =>
  `66300000-${slot}-4000-8000-${serial.padStart(12, "0")}`;

/** The seeded actor for the audited settings flips (the audit row's
 * actor FK is a real user — the ai activity-report fixture class). */
const ACTOR = "66300000-0100-4000-8000-000000000001";

const emitService = new TelemetryService();

/** The audited instance (the controller plane's own wiring: the real
 * AuditService over the real store, inside the ambient tenant UoW). */
const audited = new TelemetryService(new AuditService(new DrizzleAuditStore()));

/** The injected window clock (L3's boundary arm — deterministic, no
 * sleeps over the real DB). */
function manualClock(startMs: number): TelemetryClock & { advance(ms: number): void } {
  let at = startMs;
  return {
    now: () => new Date(at),
    advance: (ms: number) => {
      at += ms;
    },
  };
}

async function countRows(sql: string, params: unknown[]): Promise<number> {
  const su = await superuserClient();
  const result = await su.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM (${sql}) q`,
    params,
  );
  await su.end();
  return result.rows[0]?.n ?? 0;
}

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  await seedTenants(su);
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, $2, 'Telemetry Actor', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [ACTOR, "telemetry-actor@w272.growth.test"],
  );
  await su.end();
  // The DB suite runs sequentially in ONE process sharing module state:
  // the growth family's shared opt-out cache starts this file clean
  // (the sanctioned reset hook — the RateLimiter fixture law), and the
  // afterAll hands the next file a clean slate too.
  __resetTelemetryStateForTests();
}, 120_000);

afterAll(async () => {
  __resetTelemetryStateForTests();
  await closeDb();
});

describe("PHASE-065 W-272 L1 — THE PAYLOAD-INSPECTION TEST (D-11, structural)", () => {
  it("the usage_events column set is EXACTLY the closed dimension set — no payload column at all", async () => {
    const su = await superuserClient();
    const { rows } = await su.query<{ column_name: string; data_type: string }>(
      `SELECT column_name, data_type FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'usage_events'
        ORDER BY column_name`,
    );
    await su.end();
    // The exact closed set (alphabetical — the introspection's own
    // order): the standard columns + the event key + the FIVE dimension
    // columns + the occurred_at axis. NOTHING else — no jsonb, no text
    // payload, no free-form column: the inspection IS the proof.
    expect(rows.map((row) => row.column_name)).toEqual([
      "created_at",
      "entity_type",
      "event_key",
      "feature_key",
      "id",
      "locale",
      "module",
      "occurred_at",
      "plan_key",
      "tenant_id",
      "updated_at",
      "version",
    ]);
    // No jsonb/json column of any kind.
    expect(rows.filter((row) => row.data_type === "jsonb" || row.data_type === "json")).toEqual(
      [],
    );
    // No text, no array, no bytea — the six business columns (event_key
    // + the five dims) are ALL bounded varchars, every other column is
    // a standard primitive (uuid/timestamptz/integer).
    const business = rows.filter(
      (row) =>
        !["id", "tenant_id", "created_at", "updated_at", "version", "occurred_at"].includes(
          row.column_name,
        ),
    );
    expect(business.map((row) => row.column_name)).toEqual([
      "entity_type",
      "event_key",
      "feature_key",
      "locale",
      "module",
      "plan_key",
    ]);
    for (const column of business) {
      expect(column.data_type, `${column.column_name} is a bounded varchar dim`).toBe(
        "character varying",
      );
    }
    const forbidden = rows.filter((row) =>
      ["text", "json", "jsonb", "bytea", "ARRAY", "USER-DEFINED"].includes(row.data_type),
    );
    expect(forbidden).toEqual([]);
  });
});

describe("PHASE-065 W-272 L2 — THE EMIT PATH over the REAL store", () => {
  it("the tenant's OWN opt-out flip (the real settings act) → the emit drops: ZERO rows", async () => {
    // THE FLIP through the REAL act (the controller plane's own call
    // shape — inside the ambient tenant UoW, the audited instance).
    const view = await withTenant(TENANT_B, () =>
      audited.setOptOut({ tenantId: TENANT_B, optOut: true, actor: ACTOR }),
    );
    expect(view.telemetryOptOut).toBe(true);

    const flipped = await countRows(
      `SELECT 1 FROM growth_settings WHERE tenant_id = $1 AND telemetry_opt_out = true`,
      [TENANT_B],
    );
    expect(flipped).toBe(1);

    // THE NEGATIVE TEST's own law: an opted-out tenant produces ZERO
    // rows — the floor drops BEFORE the write (a fresh dim combination,
    // so no window state can mask the drop).
    const outcome = await emitService.record({
      tenantId: TENANT_B,
      eventKey: "module.activity",
      module: "inventory",
      entityType: null,
      featureKey: null,
      locale: "ar",
      planKey: null,
    });
    expect(outcome).toEqual({ emitted: false, reason: "opted-out" });
    const rows = await countRows(
      `SELECT 1 FROM usage_events WHERE tenant_id = $1 AND module = 'inventory'`,
      [TENANT_B],
    );
    expect(rows).toBe(0);
  });

  it("a normal tenant's module.activity burst writes ONE row with the exact dims", async () => {
    // The burst: THREE identical emits through the REAL service against
    // the REAL store — the throttle admits exactly ONE.
    const outcomes: TelemetryEmitOutcome[] = [];
    for (let i = 0; i < 3; i += 1) {
      outcomes.push(
        await emitService.record({
          tenantId: TENANT_A,
          eventKey: "module.activity",
          module: "sales",
          entityType: null,
          featureKey: null,
          locale: " AR ",
          planKey: null,
        }),
      );
    }
    expect(outcomes[0]?.emitted).toBe(true);
    expect(outcomes[1]).toEqual({ emitted: false, reason: "throttled" });
    expect(outcomes[2]).toEqual({ emitted: false, reason: "throttled" });

    // THE ROW: the closed vocabulary member + the route-family module
    // + the normalized locale; entityType/featureKey/planKey NULL (the
    // session arm's own shape — no payload exists to assert, by law).
    const rows = await countRows(
      `SELECT 1 FROM usage_events
        WHERE tenant_id = $1 AND event_key = 'module.activity' AND module = 'sales'
          AND entity_type IS NULL AND feature_key IS NULL AND plan_key IS NULL
          AND locale = 'ar' AND occurred_at IS NOT NULL`,
      [TENANT_A],
    );
    expect(rows).toBe(1);
  });
});

describe("PHASE-065 W-272 L3 — THE THROTTLE WINDOW (the injected clock, real DB)", () => {
  it("within the window the burst refuses; past the 15-minute boundary the next emit admits", async () => {
    const clock = manualClock(1_700_000_000_000);
    const windowService = new TelemetryService(undefined, clock);
    const input = {
      tenantId: TENANT_A,
      eventKey: "module.activity" as const,
      module: "projects",
      entityType: null,
      featureKey: null,
      locale: "en",
      planKey: null,
    };

    const first = await windowService.record(input);
    const second = await windowService.record(input);
    expect(first.emitted).toBe(true);
    expect(second).toEqual({ emitted: false, reason: "throttled" });
    expect(
      await countRows(
        `SELECT 1 FROM usage_events WHERE tenant_id = $1 AND event_key = 'module.activity'
           AND module = 'projects' AND locale = 'en'`,
        [TENANT_A],
      ),
    ).toBe(1);

    // PAST THE BOUNDARY (the injected clock — no sleeps): the window
    // frees and the next emit admits — two rows over two windows.
    clock.advance(TELEMETRY_THROTTLE_WINDOW_MS + 1);
    const next = await windowService.record(input);
    expect(next.emitted).toBe(true);
    expect(
      await countRows(
        `SELECT 1 FROM usage_events WHERE tenant_id = $1 AND event_key = 'module.activity'
           AND module = 'projects' AND locale = 'en'`,
        [TENANT_A],
      ),
    ).toBe(2);
  });
});

describe("PHASE-065 W-272 L4 — THE VOCABULARY CHECK's bite (0237)", () => {
  it("a raw INSERT with an unknown event_key refuses at the constraint (23514)", async () => {
    const su = await superuserClient();
    await expect(
      su.query(
        `INSERT INTO usage_events (id, tenant_id, event_key, module)
         VALUES ($1, $2, 'page.viewed', 'sales')`,
        [P("0401", "1"), TENANT_A],
      ),
    ).rejects.toMatchObject({ code: "23514" });
    await su.end();
  });
});

describe("PHASE-065 W-272 L5 — THE SETTINGS ACTS over the REAL register", () => {
  it("the settings read renders the tenant's own state + the closed description (the trust mirror)", async () => {
    // TENANT_B: the L2 flip's own state.
    const tenantB = await withTenant(TENANT_B, () => audited.settings());
    expect(tenantB.telemetryOptOut).toBe(true);
    // The trust-center mirror: the closed vocabulary + the dims + the
    // structural no-payload statement, both locales.
    expect(tenantB.collected.eventKeys).toEqual([
      "module.activity",
      "report.run",
      "entity.created",
      "feature.adopted",
    ]);
    expect(tenantB.collected.payload).toBe("none");
    expect(tenantB.collected.description.en.length).toBeGreaterThan(0);
    expect(tenantB.collected.description.ar.length).toBeGreaterThan(0);
    // TENANT_A: whatever the register says (the L2 corpus left it at
    // the default or the foundation fixture's false) — the view is the
    // row's own truth, never a fabricated state.
    const tenantA = await withTenant(TENANT_A, () => audited.settings());
    expect(typeof tenantA.telemetryOptOut).toBe("boolean");
  });

  it("the flip-back upsert keeps ONE row per tenant and lands its AUDITED write on the existing trail", async () => {
    const view = await withTenant(TENANT_B, () =>
      audited.setOptOut({ tenantId: TENANT_B, optOut: false, actor: ACTOR }),
    );
    expect(view.telemetryOptOut).toBe(false);

    // ONE settings row per tenant (the uq floor — the upsert never
    // mints a second row).
    expect(
      await countRows(`SELECT 1 FROM growth_settings WHERE tenant_id = $1`, [TENANT_B]),
    ).toBe(1);

    // THE AUDITED WRITES: the L2 flip (true) + this flip-back (false),
    // both on the existing trail with the attested actor + the
    // before/after pair (the ai-settings standing law).
    const auditedRows = await countRows(
      `SELECT 1 FROM audit_events
        WHERE tenant_id = $1 AND action = 'growth.telemetry.opt_out' AND actor_id = $2`,
      [TENANT_B, ACTOR],
    );
    expect(auditedRows).toBe(2);
  });
});
