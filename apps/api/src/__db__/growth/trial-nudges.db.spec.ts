import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, seedTenants, superuserClient } from "../test-db";
import { closeDb } from "../../infra/db/client";
import { TrialNudgeService } from "../../modules/growth/application/trial-nudge-service";

/**
 * PHASE-065 (W-280 — T-13, D-20 THE CONVERSION LAW) ·
 * `trial-nudges.db.spec` — THE TRIAL-EXPIRY NUDGES over real PostgreSQL
 * 16 (the campaigns.db.spec harness class): the frozen registry's four
 * marks delivered through the 062/041 substrates at the REAL migrated
 * head —
 *
 * - L1 THE FOUR MARKS: a TRIAL subscription seeded at each window
 *   (trial_ends_at at now+7d · now+3d · now+1d · the landing day) + the
 *   owner user/role/membership each → the sweep at the fixed now →
 *   every matching owner's inbox row lands under the 'growth' category
 *   with the per-user dedupe key
 *   `growth-trial-nudge:{mark}:{tenantId}:{userId}` (the
 *   uq_notifications_dedupe law's own shape), the landing-day mark
 *   carrying the warning severity;
 * - L2 THE IDEMPOTENT RE-RUN: the second pass at the same now doubles
 *   NOTHING — the inbox rows stay one per owner (the structural
 *   dedupe), the email leg's probe never double-enqueues;
 * - L3 THE OUTBOX NUDGE LEG: the 041 evidence rows exist —
 *   source_type 'NUDGE' + source_id the TENANT uuid + correlation_id
 *   the composite `trial-nudge:{mark}:{tenantId}` + the recipient the
 *   owner's email (the delivery-evidence seam);
 * - L4 THE NEGATIVE ARMS: an ACTIVE (non-trial) subscription gets
 *   NOTHING, and a TRIAL subscription in the no-mark gap (now+5d) gets
 *   NOTHING — the day-granular window law's honest floor.
 *
 * THE CORRIDOR DISCLOSURE (the standing corpus law): the sweep reads
 * EVERY TRIAL subscription in the outer window, so the spec asserts
 * the PROBES' rows per tenant (never a global delivered count — the
 * corpus may carry its own matching trials); the probes are disjoint
 * by their owner emails + dedupe keys.
 */

/** The W-280 probe id block (the 66380000 series — disjoint from the
 * campaigns 66340000, the feedback 66350000, the health 66310000, the
 * adoption 66330000, the telemetry 66300000, the partner-program
 * 66270000, and the growth-foundation 66010000 probes). */
const P = (slot: string, serial: string): string =>
  `66380000-${slot}-4000-8000-${serial.padStart(12, "0")}`;

const DAY = 24 * 60 * 60 * 1000;

/** The four window probes + the two negative arms. */
const T7_A = P("0100", "1");
const T3_B = P("0100", "2");
const T1_C = P("0100", "3");
const T0_D = P("0100", "4");
const GAP_F = P("0100", "5");
const NONTRIAL_E = P("0100", "6");

/** One owner user per probe tenant. */
const OWNER_A = P("0110", "1");
const OWNER_B = P("0110", "2");
const OWNER_C = P("0110", "3");
const OWNER_D = P("0110", "4");

/** The whole spec's deterministic clock (the sweep's `now` seam + the
 * seeded trial_ends_at stamps — no wall-clock drift). */
const NOW = new Date("2026-12-18T09:00:00.000Z");

const nudges = new TrialNudgeService();

interface InboxProbeRow {
  user_id: string | null;
  category: string;
  severity: string;
  dedupe_key: string | null;
}

async function inboxRowsFor(tenantId: string): Promise<InboxProbeRow[]> {
  const su = await superuserClient();
  const rows = await su.query<InboxProbeRow>(
    `SELECT user_id, category, severity, dedupe_key FROM notifications
     WHERE tenant_id = $1 AND dedupe_key LIKE 'growth-trial-nudge:%'`,
    [tenantId],
  );
  await su.end();
  return rows.rows;
}

async function outboxRowsFor(tenantId: string): Promise<
  { source_type: string | null; source_id: string | null; correlation_id: string | null; recipient: string }[]
> {
  const su = await superuserClient();
  const rows = await su.query<{
    source_type: string | null;
    source_id: string | null;
    correlation_id: string | null;
    recipient: string;
  }>(
    `SELECT source_type, source_id::text, correlation_id, recipient FROM outbound_messages
     WHERE tenant_id = $1 AND source_type = 'NUDGE'`,
    [tenantId],
  );
  await su.end();
  return rows.rows;
}

/** Seeds one probe tenant: the tenant row + the subscription (the
 * status + trial_ends_at axes) + the owner user/role/membership. */
async function seedProbe(input: {
  tenantId: string;
  status: "TRIAL" | "ACTIVE";
  trialEndsAt: Date | null;
  ownerId: string | null;
  ownerEmail: string;
}): Promise<void> {
  const su = await superuserClient();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone, kind)
     VALUES ($1, $2, null, 'SAR', 'SA', 'Asia/Riyadh', 'STANDARD')
     ON CONFLICT (id) DO NOTHING`,
    [input.tenantId, `Trial-nudge probe ${input.tenantId.slice(-1)} (W-280)`],
  );
  await su.query(
    `INSERT INTO subscriptions (id, tenant_id, plan_id, status, period_start, period_end, trial_ends_at)
     SELECT $1, $2, '30000000-0000-4000-8000-000000000002', $3, current_date, current_date + 30, $4
     ON CONFLICT (id) DO NOTHING`,
    [
      P("0130", input.tenantId.slice(-1)),
      input.tenantId,
      input.status,
      input.trialEndsAt === null ? null : input.trialEndsAt.toISOString(),
    ],
  );
  if (input.ownerId !== null) {
    await su.query(
      `INSERT INTO users (id, email, full_name, password_hash, status, locale)
       VALUES ($1, $2, $3, 'x', 'ACTIVE', 'ar')
       ON CONFLICT (id) DO NOTHING`,
      [input.ownerId, input.ownerEmail, `W-280 Owner ${input.tenantId.slice(-1)}`],
    );
    await su.query(
      `INSERT INTO roles (id, tenant_id, key, name, name_ar, is_system)
       VALUES ($1, $2, 'owner', 'Owner', 'المالك', false)
       ON CONFLICT (id) DO NOTHING`,
      [P("0120", input.tenantId.slice(-1)), input.tenantId],
    );
    await su.query(
      `INSERT INTO memberships (id, tenant_id, user_id, role_id)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO NOTHING`,
      [generateUuidV7(), input.tenantId, input.ownerId, P("0120", input.tenantId.slice(-1))],
    );
  }
  await su.end();
}

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  await seedTenants(su);
  await su.end();

  // THE FOUR WINDOW PROBES (the registry's own bands).
  await seedProbe({
    tenantId: T7_A,
    status: "TRIAL",
    trialEndsAt: new Date(NOW.getTime() + 7 * DAY),
    ownerId: OWNER_A,
    ownerEmail: "w280-t7-owner@growth.test",
  });
  await seedProbe({
    tenantId: T3_B,
    status: "TRIAL",
    trialEndsAt: new Date(NOW.getTime() + 3 * DAY),
    ownerId: OWNER_B,
    ownerEmail: "w280-t3-owner@growth.test",
  });
  await seedProbe({
    tenantId: T1_C,
    status: "TRIAL",
    trialEndsAt: new Date(NOW.getTime() + 1 * DAY),
    ownerId: OWNER_C,
    ownerEmail: "w280-t1-owner@growth.test",
  });
  // The landing-day probe: trial_ends_at later TODAY (any time inside
  // the day lands on the T+0 mark).
  await seedProbe({
    tenantId: T0_D,
    status: "TRIAL",
    trialEndsAt: new Date(NOW.getTime() + 6 * 60 * 60 * 1000),
    ownerId: OWNER_D,
    ownerEmail: "w280-t0-owner@growth.test",
  });
  // THE GAP PROBE: TRIAL but at now+5d — no mark (the band gap).
  await seedProbe({
    tenantId: GAP_F,
    status: "TRIAL",
    trialEndsAt: new Date(NOW.getTime() + 5 * DAY),
    ownerId: P("0110", "5"),
    ownerEmail: "w280-gap-owner@growth.test",
  });
  // THE NON-TRIAL PROBE: an ACTIVE subscription never nags.
  await seedProbe({
    tenantId: NONTRIAL_E,
    status: "ACTIVE",
    trialEndsAt: new Date(NOW.getTime() + 7 * DAY),
    ownerId: P("0110", "6"),
    ownerEmail: "w280-active-owner@growth.test",
  });
}, 120_000);

afterAll(async () => {
  await closeDb();
});

describe("PHASE-065 W-280 L1 — THE FOUR MARKS (the frozen registry at the real head)", () => {
  it("the sweep delivers the per-owner inbox rows with the per-user dedupe keys; the landing day carries the warning severity", async () => {
    const outcome = await nudges.sweep(NOW);
    // The probes' four matching candidates are all in the count (the
    // corpus may carry its own — the corridor disclosure above).
    expect(outcome.matched).toBeGreaterThanOrEqual(4);
    expect(outcome.failed).toBe(0);

    const rowsA = await inboxRowsFor(T7_A);
    expect(rowsA).toHaveLength(1);
    expect(rowsA[0]).toMatchObject({
      user_id: OWNER_A,
      category: "growth",
      severity: "info",
      dedupe_key: `growth-trial-nudge:T-7:${T7_A}:${OWNER_A}`,
    });

    const rowsB = await inboxRowsFor(T3_B);
    expect(rowsB).toHaveLength(1);
    expect(rowsB[0]).toMatchObject({
      user_id: OWNER_B,
      severity: "info",
      dedupe_key: `growth-trial-nudge:T-3:${T3_B}:${OWNER_B}`,
    });

    const rowsC = await inboxRowsFor(T1_C);
    expect(rowsC).toHaveLength(1);
    expect(rowsC[0]).toMatchObject({
      user_id: OWNER_C,
      severity: "warning",
      dedupe_key: `growth-trial-nudge:T-1:${T1_C}:${OWNER_C}`,
    });

    const rowsD = await inboxRowsFor(T0_D);
    expect(rowsD).toHaveLength(1);
    expect(rowsD[0]).toMatchObject({
      user_id: OWNER_D,
      severity: "warning",
      dedupe_key: `growth-trial-nudge:T+0:${T0_D}:${OWNER_D}`,
    });
  });
});

describe("PHASE-065 W-280 L2 — THE IDEMPOTENT RE-RUN (no doubles)", () => {
  it("the second pass at the same now delivers nothing new: the same single row per owner", async () => {
    await nudges.sweep(NOW);
    const rowsA = await inboxRowsFor(T7_A);
    expect(rowsA).toHaveLength(1);
    const rowsD = await inboxRowsFor(T0_D);
    expect(rowsD).toHaveLength(1);
    // The email leg stays single too (the probe's guard).
    expect((await outboxRowsFor(T7_A)).length).toBeLessThanOrEqual(1);
  });
});

describe("PHASE-065 W-280 L3 — THE OUTBOX NUDGE LEG (the 041 evidence rows)", () => {
  it("every matching owner's email leg carries the NUDGE evidence pair: source_id the tenant uuid + the composite correlation key", async () => {
    const rowsA = await outboxRowsFor(T7_A);
    expect(rowsA).toHaveLength(1);
    expect(rowsA[0]).toMatchObject({
      source_type: "NUDGE",
      source_id: T7_A,
      correlation_id: `trial-nudge:T-7:${T7_A}`,
      recipient: "w280-t7-owner@growth.test",
    });

    const rowsD = await outboxRowsFor(T0_D);
    expect(rowsD).toHaveLength(1);
    expect(rowsD[0]).toMatchObject({
      source_type: "NUDGE",
      source_id: T0_D,
      correlation_id: `trial-nudge:T+0:${T0_D}`,
      recipient: "w280-t0-owner@growth.test",
    });
  });
});

describe("PHASE-065 W-280 L4 — THE NEGATIVE ARMS (the window law's honest floor)", () => {
  it("a non-trial subscription gets NOTHING; a trial in the no-mark gap (now+5d) gets NOTHING", async () => {
    const nonTrialInbox = await inboxRowsFor(NONTRIAL_E);
    expect(nonTrialInbox).toHaveLength(0);
    const nonTrialOutbox = await outboxRowsFor(NONTRIAL_E);
    expect(nonTrialOutbox).toHaveLength(0);

    const gapInbox = await inboxRowsFor(GAP_F);
    expect(gapInbox).toHaveLength(0);
    const gapOutbox = await outboxRowsFor(GAP_F);
    expect(gapOutbox).toHaveLength(0);
  });
});
