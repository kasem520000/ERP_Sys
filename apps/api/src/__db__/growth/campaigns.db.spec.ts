import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, seedTenants, superuserClient } from "../test-db";
import { closeDb } from "../../infra/db/client";
import { withTenant } from "../../infra/db/tenant-context";
import { CampaignService } from "../../modules/growth/application/campaign-service";
import { TipsService } from "../../modules/growth/application/tips-service";

/**
 * PHASE-065 (W-276 — T-09, D-16) · `campaigns.db.spec` — THE
 * ANNOUNCEMENT CAMPAIGNS + THE TIPS ENGINE over real PostgreSQL 16 (the
 * health.db.spec harness class): THE ACCEPTANCE #6 SHAPE —
 *
 * - L1 THE SEGMENT DELIVERY (the plan × usage × locale arms over real
 *   rows): a segment {plans: ['business'], locales: ['ar'],
 *   minUsageModules: 6} with THREE probe tenants — TWO matching (the
 *   business plan + the ar setting + 6 distinct usage modules) and ONE
 *   not (the starter plan + the en setting + no usage) → deliver → the
 *   matching tenants' OWNER users get the in-app inbox rows (the 062
 *   substrate's own notifications rows, category 'growth' — migration
 *   0245's own member), the non-matching tenant NOTHING, delivered_count
 *   exactly 2, and the fully-covered pass lands the register COMPLETED
 *   (the delivery's own terminal);
 * - L2 THE IDEMPOTENT RE-RUN: the second pass doubles NOTHING — the
 *   inbox rows stay one per owner, delivered_count stays 2 (the
 *   uq_notifications_dedupe law on (tenant_id, dedupe_key) with the
 *   per-user key growth-campaign:{campaign}:{user});
 * - L3 THE EMAIL CHANNEL (the 041 outbox leg — migration 0245's own
 *   GROWTH_CAMPAIGN member): an IN_APP_EMAIL campaign enqueues one
 *   delivery-evidence row per matching owner (source_type
 *   'GROWTH_CAMPAIGN' + source_id = the campaign id + the recipient),
 *   and the re-run's probe never double-enqueues;
 * - L4 THE TIP ARM: the seeded usage signals evaluate through the
 *   REAL tips service — the triggered one-liners only (the frozen
 *   registry's own members over the real telemetry rows);
 * - L5 THE RLS LAW: the campaign rows are PLATFORM-ONLY — the tenant
 *   lane reads ZERO rows and the tenant-lane INSERT refuses (the 0237
 *   platform_scope_only policy's own teeth).
 *
 * THE CORRIDOR DISCLOSURE (the standing corpus law): the deliver act
 * iterates the WHOLE ACTIVE fleet, so the segment's usage arm's floor
 * (6 distinct modules) sits deliberately ABOVE every standing corpus
 * tenant's distinct-module count inside the window (the L8 corpus's
 * four for TENANT_A, one for TENANT_B — the health spec's twenty-module
 * HEALTH_Z carries no subscription, excluded by the plan arm) — the
 * matching set is EXACTLY the two probes by construction, whatever the
 * corpus grows to under six modules.
 */

/** The W-276 probe id block (the 66340000 series — disjoint from the
 * growth-foundation 66010000, the partner-program 66270000, the
 * telemetry 66300000, the health 66310000, and the adoption 66330000
 * probes). */
const P = (slot: string, serial: string): string =>
  `66340000-${slot}-4000-8000-${serial.padStart(12, "0")}`;

/** The two MATCHING probes (business + ar + 6 modules). */
const MATCH_A = P("0100", "1");
const MATCH_B = P("0100", "2");
/** The NON-matching probe (starter + en + no usage). */
const MISS_C = P("0100", "3");

/** The probes' owner users (one per matching tenant — the delivery's
 * audience; the third probe carries none of the campaign's arms so it
 * needs no owner either). */
const OWNER_A = P("0110", "1");
const OWNER_B = P("0110", "2");

/** The probes' owner roles (the tenant-side 'owner' key — the
 * enumeration read's own vocabulary). */
const ROLE_A = P("0120", "1");
const ROLE_B = P("0120", "2");

/** The whole spec's deterministic clock (the deliver act's `now` seam
 * + the usage corpus's occurred_at — no wall-clock drift between the
 * seed and the read). */
const NOW = new Date("2026-12-18T09:00:00.000Z");

/** The matching probes' six distinct modules (the usage arm's floor —
 * and the tips' own arm: 'inventory' rides for the first-count tip). */
const MATCH_MODULES = [
  "sales",
  "inventory",
  "billing",
  "reporting",
  "crm",
  "partners",
] as const;

const BUSINESS_PLAN = "30000000-0000-4000-8000-000000000002";
const STARTER_PLAN = "30000000-0000-4000-8000-000000000001";

const campaigns = new CampaignService();
const tips = new TipsService();

/** L1's own register row (L2's idempotent re-run rides it). */
let ACCEPTANCE_CAMPAIGN = "";

interface StoredCampaignRow {
  status: string;
  published_at: string | null;
  completed_at: string | null;
  delivered_count: number;
}

async function storedCampaign(campaignId: string): Promise<StoredCampaignRow> {
  const su = await superuserClient();
  const rows = await su.query<StoredCampaignRow>(
    `SELECT status, published_at::text, completed_at::text, delivered_count
     FROM announcement_campaigns WHERE id = $1`,
    [campaignId],
  );
  await su.end();
  expect(rows.rows).toHaveLength(1);
  return rows.rows[0]!;
}

async function campaignInboxRows(
  campaignId: string,
  tenantId: string,
): Promise<{ user_id: string | null; category: string; dedupe_key: string | null }[]> {
  const su = await superuserClient();
  const rows = await su.query<{
    user_id: string | null;
    category: string;
    dedupe_key: string | null;
  }>(
    `SELECT user_id, category, dedupe_key FROM notifications
     WHERE tenant_id = $1 AND dedupe_key LIKE 'growth-campaign:' || $2 || ':%'`,
    [tenantId, campaignId],
  );
  await su.end();
  return rows.rows;
}

async function campaignOutboxRows(campaignId: string): Promise<number> {
  const su = await superuserClient();
  const rows = await su.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM outbound_messages
     WHERE source_type = 'GROWTH_CAMPAIGN' AND source_id = $1`,
    [campaignId],
  );
  await su.end();
  return rows.rows[0]?.n ?? 0;
}

/** Seeds one probe tenant's full delivery corridor: the tenant row +
 * the subscription (the plan arm) + the locale setting (the locale
 * arm) + the usage corpus (the usage arm) + the owner user/role/
 * membership (the audience). */
async function seedProbeTenant(input: {
  tenantId: string;
  planId: string;
  locale: "ar" | "en";
  modules: readonly string[];
  ownerId: string;
  roleId: string;
  ownerEmail: string;
}): Promise<void> {
  const su = await superuserClient();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone, kind)
     VALUES ($1, $2, null, 'SAR', 'SA', 'Asia/Riyadh', 'STANDARD')
     ON CONFLICT (id) DO NOTHING`,
    [input.tenantId, `Campaign probe ${input.tenantId.slice(-1)} (W-276)`],
  );
  await su.query(
    `INSERT INTO subscriptions (id, tenant_id, plan_id, status, period_start, period_end)
     SELECT $1, $2, $3, 'ACTIVE', current_date, current_date + 30
     ON CONFLICT (id) DO NOTHING`,
    [P("0130", input.tenantId.slice(-1)), input.tenantId, input.planId],
  );
  await su.query(
    `INSERT INTO tenant_settings (id, tenant_id, key, value)
     VALUES ($1, $2, 'general.default_locale', $3::jsonb)
     ON CONFLICT (tenant_id, key) DO NOTHING`,
    [generateUuidV7(), input.tenantId, JSON.stringify(input.locale)],
  );
  for (const [index, moduleName] of input.modules.entries()) {
    await su.query(
      `INSERT INTO usage_events (id, tenant_id, event_key, module, occurred_at)
       VALUES ($1, $2, 'module.activity', $3, $4)
       ON CONFLICT (id) DO NOTHING`,
      [
        P(`${index + 1}`.padStart(4, "0"), `${input.tenantId.slice(-1)}${index}`),
        input.tenantId,
        moduleName,
        NOW.toISOString(),
      ],
    );
  }
  if (input.modules.length > 0) {
    // The owner user + the tenant 'owner' role + the ACTIVE membership
    // (the reorder-inapp seeding class).
    await su.query(
      `INSERT INTO users (id, email, full_name, password_hash, status, locale)
       VALUES ($1, $2, $3, 'x', 'ACTIVE', 'ar')
       ON CONFLICT (id) DO NOTHING`,
      [input.ownerId, input.ownerEmail, `W-276 Owner ${input.tenantId.slice(-1)}`],
    );
    await su.query(
      `INSERT INTO roles (id, tenant_id, key, name, name_ar, is_system)
       VALUES ($1, $2, 'owner', 'Owner', 'المالك', false)
       ON CONFLICT (id) DO NOTHING`,
      [input.roleId, input.tenantId],
    );
    await su.query(
      `INSERT INTO memberships (id, tenant_id, user_id, role_id)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO NOTHING`,
      [generateUuidV7(), input.tenantId, input.ownerId, input.roleId],
    );
  }
  await su.end();
}

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  await seedTenants(su);
  await su.end();

  // THE THREE PROBES (the acceptance's own shape: two matching, one not).
  await seedProbeTenant({
    tenantId: MATCH_A,
    planId: BUSINESS_PLAN,
    locale: "ar",
    modules: MATCH_MODULES,
    ownerId: OWNER_A,
    roleId: ROLE_A,
    ownerEmail: "w276-owner-a@growth.test",
  });
  await seedProbeTenant({
    tenantId: MATCH_B,
    planId: BUSINESS_PLAN,
    locale: "ar",
    modules: MATCH_MODULES,
    ownerId: OWNER_B,
    roleId: ROLE_B,
    ownerEmail: "w276-owner-b@growth.test",
  });
  // MISS_C: the starter plan + the en locale + NO usage — every arm
  // misses; the plan + locale arms' positive reads are proven by the
  // matching probes (a null plan read would exclude them).
  await seedProbeTenant({
    tenantId: MISS_C,
    planId: STARTER_PLAN,
    locale: "en",
    modules: [],
    ownerId: P("0110", "3"),
    roleId: P("0120", "3"),
    ownerEmail: "w276-owner-c@growth.test",
  });
}, 120_000);

afterAll(async () => {
  await closeDb();
});

describe("PHASE-065 W-276 L1 — THE SEGMENT DELIVERY (the acceptance #6 shape)", () => {
  it("a plan × usage × locale segment delivers to EXACTLY the matching tenants' OWNER users; delivered_count 2; the pass lands COMPLETED", async () => {
    // THE AUTHORING + THE ACT (the real service, the real platform
    // lane, the real per-tenant lanes).
    const created = await campaigns.create({
      kind: "ANNOUNCEMENT",
      title: { ar: "حملة القبول", en: "The acceptance campaign" },
      body: { ar: "متن الحملة.", en: "The campaign body." },
      segment: { plans: ["business"], locales: ["ar"], minUsageModules: 6 },
      channel: "IN_APP",
      createdBy: "w276-acceptance-operator",
    });
    expect(created.status).toBe("DRAFT");
    expect(created.publishedAt).toBeNull();

    const activated = await campaigns.activate(created.id);
    expect(activated.status).toBe("ACTIVE");
    expect(activated.publishedAt).not.toBeNull();
    ACCEPTANCE_CAMPAIGN = created.id;

    const outcome = await campaigns.deliver(created.id, NOW);
    expect(outcome.matched).toBe(2);
    expect(outcome.delivered).toBe(2);
    expect(outcome.failed).toBe(0);

    // THE MATCHING TENANTS' OWNER USERS: one inbox row each (the 062
    // substrate's own notifications rows, the 'growth' category —
    // migration 0245's member accepted by the CHECK).
    const rowsA = await campaignInboxRows(created.id, MATCH_A);
    const rowsB = await campaignInboxRows(created.id, MATCH_B);
    expect(rowsA).toHaveLength(1);
    expect(rowsB).toHaveLength(1);
    expect(rowsA[0]).toMatchObject({
      user_id: OWNER_A,
      category: "growth",
      dedupe_key: `growth-campaign:${created.id}:${OWNER_A}`,
    });
    expect(rowsB[0]!.user_id).toBe(OWNER_B);

    // THE NON-MATCHING TENANT: NOTHING (the honest no-op).
    const su = await superuserClient();
    const missRows = await su.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM notifications
       WHERE tenant_id = $1 AND category = 'growth'`,
      [MISS_C],
    );
    await su.end();
    expect(missRows.rows[0]!.n).toBe(0);

    // THE REGISTER's own truth: delivered_count exactly 2 + the fully-
    // covered pass landed COMPLETED (published_at kept, completed_at
    // stamped — the 0237 published-shape CHECK's own shape).
    const stored = await storedCampaign(created.id);
    expect(stored.delivered_count).toBe(2);
    expect(stored.status).toBe("COMPLETED");
    expect(stored.published_at).not.toBeNull();
    expect(stored.completed_at).not.toBeNull();
  });
});

describe("PHASE-065 W-276 L2 — THE IDEMPOTENT RE-RUN (no doubles)", () => {
  it("the second pass delivers NOTHING new: the same rows, the same delivered_count", async () => {
    expect(ACCEPTANCE_CAMPAIGN).not.toBe("");
    const campaignId = ACCEPTANCE_CAMPAIGN;

    const before = await campaignInboxRows(campaignId, MATCH_A);
    const outcome = await campaigns.deliver(campaignId, NOW);
    expect(outcome.matched).toBe(2);
    expect(outcome.delivered).toBe(0);

    const after = await campaignInboxRows(campaignId, MATCH_A);
    expect(after).toHaveLength(before.length);
    const stored = await storedCampaign(campaignId);
    expect(stored.delivered_count).toBe(2);
    expect(stored.status).toBe("COMPLETED");
  });
});

describe("PHASE-065 W-276 L3 — THE EMAIL CHANNEL (the 041 outbox leg)", () => {
  it("IN_APP_EMAIL enqueues the GROWTH_CAMPAIGN delivery-evidence row per matching owner; the re-run never double-enqueues", async () => {
    const created = await campaigns.create({
      kind: "ANNOUNCEMENT",
      title: { ar: "حملة البريد", en: "The email campaign" },
      body: { ar: "متن البريد.", en: "The email body." },
      segment: { plans: ["business"], locales: ["ar"], minUsageModules: 6 },
      channel: "IN_APP_EMAIL",
      createdBy: "w276-email-operator",
    });
    await campaigns.activate(created.id);
    const outcome = await campaigns.deliver(created.id, NOW);
    expect(outcome.delivered).toBe(2);

    // The EMAIL leg: one outbound row per matching owner, the evidence
    // pair ('GROWTH_CAMPAIGN', the campaign id) — migration 0245's
    // own member accepted by the CHECK.
    expect(await campaignOutboxRows(created.id)).toBe(2);
    const su = await superuserClient();
    const evidence = await su.query<{
      recipient: string;
      source_type: string;
      template_key: string;
      channel: string;
    }>(
      `SELECT recipient, source_type, template_key, channel FROM outbound_messages
       WHERE source_type = 'GROWTH_CAMPAIGN' AND source_id = $1
       ORDER BY recipient`,
      [created.id],
    );
    await su.end();
    expect(evidence.rows.map((row) => row.recipient)).toEqual([
      "w276-owner-a@growth.test",
      "w276-owner-b@growth.test",
    ]);
    expect(evidence.rows[0]).toMatchObject({
      source_type: "GROWTH_CAMPAIGN",
      template_key: "growth.campaign",
      channel: "EMAIL",
    });

    // The in-app leg rides TOO (IN_APP_EMAIL = in-app AND email).
    expect(await campaignInboxRows(created.id, MATCH_A)).toHaveLength(1);

    // THE RE-RUN: the probe never double-enqueues.
    const rerun = await campaigns.deliver(created.id, NOW);
    expect(rerun.delivered).toBe(0);
    expect(await campaignOutboxRows(created.id)).toBe(2);
    expect(await campaignInboxRows(created.id, MATCH_A)).toHaveLength(1);
  });
});

describe("PHASE-065 W-276 L4 — THE TIP ARM (the triggered one-liners only)", () => {
  it("MATCH_A's seeded signals evaluate through the REAL service: exactly the four triggered members", async () => {
    const triggered = await tips.tipsForTenant(MATCH_A, NOW);
    expect(triggered.map((tip) => tip.id)).toEqual([
      // (the registry's fixed order) reports_first (no runs, no posted
      // invoice) · inventory_first_count (inventory in use, zero stock
      // counts) · feature_discovery (broad activity, no adopted
      // feature) · invite_team (a single ACTIVE membership).
      "reports_first",
      "inventory_first_count",
      "feature_discovery",
      "invite_team",
    ]);
    // Every triggered member carries BOTH locales of its one-liner.
    for (const tip of triggered) {
      expect(tip.text.ar.length).toBeGreaterThan(0);
      expect(tip.text.en.length).toBeGreaterThan(0);
    }
  });

  it("the non-matching probe's own signals trigger the zero-usage welcome + the reports gap only", async () => {
    const triggered = await tips.tipsForTenant(MISS_C, NOW);
    // MISS_C carries no usage rows at all — the registry's welcome arm
    // + the no-runs/no-invoice reports gap (the frozen registry's own
    // honest evaluation, nothing fabricated).
    expect(triggered.map((tip) => tip.id)).toEqual([
      // The refined reports_first trigger (the W-276 catch: the fresh
      // tenant is never nagged — it requires activity) — only the
      // welcome arm fires.
      "first_steps",
    ]);
  });
});

describe("PHASE-065 W-276 L5 — THE RLS LAW (the campaign rows are platform-only)", () => {
  it("the tenant lane reads ZERO campaign rows and the tenant-lane INSERT refuses", async () => {
    const visible = await withTenant(MATCH_A, async (tx) => {
      const rows = await tx.execute<{ n: number }>(
        sql`SELECT count(*)::int AS n FROM announcement_campaigns`,
      );
      return (rows.rows as unknown as { n: number }[])[0]?.n ?? 0;
    });
    expect(visible).toBe(0);

    // The INSERT tooth: the platform_scope_only policy refuses the
    // tenant-lane write (42501).
    await expect(
      withTenant(MATCH_A, async (tx) => {
        await tx.execute(sql`
          INSERT INTO announcement_campaigns (id, kind, title, body, segment, status, channel, created_by)
          VALUES ('66340000-9999-4000-8000-0000000000ff', 'TIP',
                  '{"ar":"x","en":"x"}'::jsonb, '{"ar":"y","en":"y"}'::jsonb,
                  '{}'::jsonb, 'DRAFT', 'IN_APP', 'w276-attack')
        `);
      }),
    // Drizzle wraps the driver error — the pg 42501 rides the cause.
    ).rejects.toMatchObject({ cause: { code: "42501" } });
  });
});
