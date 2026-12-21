import { readFileSync } from "node:fs";
import { join } from "node:path";

import { beforeAll, describe, expect, it } from "vitest";

import { MIGRATIONS } from "../../infra/db/migrations";
import {
  appClient,
  ensureTestDb,
  seedTenants,
  superuserClient,
  TENANT_A,
  TENANT_B,
} from "../test-db";

/**
 * PHASE-065 (W-268 — T-01, the foundation wave, 2026-12-17) ·
 * `growth-foundation.db.spec` — THE Growth Platform & Customer Success
 * FOUNDATION's structural + isolation + seeds + budgets spec (the
 * W-248 ai-foundation precedent's shape; the master plan's §0b honest
 * inventory): the ELEVEN registers + the 0239 data-only grants block,
 * proven at the migrated head (schema_version 271 — the W-331 pin, the
 * ELEVEN 066 ifrs slots 0249…0259 + the SEVEN 067 slots 0260…0266 + the
 * FIVE 068 accrual/recurring slots 0267…0271 appended after the growth
 * block).
 *
 * - L0 the chain: schema_version 271 (the W-269/W-270/W-271/W-274/
 *   W-275/W-276/W-278/W-279/W-281/W-298/W-315/W-331 pins) · the journal's THIRTEEN
 *   growth entries (236…248) + the ELEVEN 066 ifrs entries (249…259) + the
 *   SEVEN 067 entries (260…266) + the FIVE 068 entries (267…271) · the
 *   manifest tail parity (the manifest↔journal↔files
 *   law);
 * - L1 the structural floor: the FOUR tenant-scoped registers carry
 *   tenant_id + RLS ENABLED + FORCE + the tenant_isolation policy + the
 *   purge_path pair; the SEVEN platform-scoped registers carry the
 *   0193 platform_scope_only law (both predicates
 *   erp.platform_scope_active());
 * - L2 the RLS teeth: a TENANT_B row never reads under the TENANT_A GUC
 *   · foreign INSERTs refuse (42501) · the platform GUC matrix (no GUC
 *   0 rows · tenant GUC only 0 rows · the platform GUC opens them);
 * - L3 the CHECK teeth: the closed usage vocabulary · the credit
 *   amount <> 0 floor · the grant/application shapes · the commission
 *   tie · the consent review-pair law;
 * - L4 the grants shape: the append-only trio (reward_credits +
 *   usage_events + feature_request_votes) carries NO app-role UPDATE and
 *   NO DELETE — INSERT + SELECT only; NO app-role DELETE on any of the
 *   eleven; the platform registers carry S/I/U under the platform GUC;
 * - L5 the D-11 privacy law, structural: the usage_events column set is
 *   EXACTLY the closed dimension set — introspected, no payload column
 *   at all;
 * - L6 the 0239 seeds: the SIX keys (the drift 477 → 483) + the
 *   platform_admin template grants ONLY + the TWO all-plans flags;
 * - L8 the OA-06 EXPLAIN budget P6: the adoption fold rides
 *   ix_usage_events_tenant_key_time (the corpus law — a realistic load
 *   with selectivity + ANALYZE before the probe).
 */

const TENANT_TABLES = [
  "referral_codes",
  "reward_credits",
  "growth_settings",
  "usage_events",
] as const;

const PLATFORM_TABLES = [
  "partner_accounts",
  "partner_tenant_links",
  "partner_commission_statements",
  "customer_health_scores",
  "announcement_campaigns",
  "feature_requests",
  "feature_request_votes",
] as const;

const ALL_ELEVEN = [...TENANT_TABLES, ...PLATFORM_TABLES] as const;

/** The growth-foundation probe id block (the 66010000 series — disjoint
 * from the identity-isolation 6500000N fixtures and the ai-foundation
 * 64010000 probes). */
const P = (slot: string, serial: string): string =>
  `66010000-${slot}-4000-8000-${serial.padStart(12, "0")}`;

const SIX_KEYS = [
  "growth.referrals.manage",
  "growth.partners.manage",
  "growth.campaigns.manage",
  "growth.analytics.view",
  "growth.feedback.moderate",
  "platform.trust.manage",
] as const;

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  await seedTenants(su);
  // The tenant-side probe rows (idempotent): the referrer's own code +
  // one grant row per tenant (the referral shape complete) + the
  // one-row-per-tenant settings floor + one usage event per tenant.
  await su.query(
    `INSERT INTO referral_codes (id, tenant_id, code, label, status)
     VALUES
       ($1, $2, 'GRW65A', 'Growth Probe A', 'ACTIVE'),
       ($3, $4, 'GRW65B', 'Growth Probe B', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [P("0001", "1"), TENANT_A, P("0001", "2"), TENANT_B],
  );
  await su.query(
    `INSERT INTO reward_credits (id, tenant_id, amount, currency_code, source_type,
        source_referral_code, attributed_tenant_id, note)
     VALUES
       ($1, $2, 40.0000, 'SAR', 'REFERRAL_GRANT', 'GRW65A', $4, 'the probe grant'),
       ($3, $4, 40.0000, 'SAR', 'REFERRAL_GRANT', 'GRW65B', $2, 'the probe grant')
     ON CONFLICT (id) DO NOTHING`,
    [P("0002", "1"), TENANT_A, P("0002", "2"), TENANT_B],
  );
  await su.query(
    `INSERT INTO growth_settings (id, tenant_id, telemetry_opt_out)
     VALUES
       ($1, $2, false),
       ($3, $4, false)
     ON CONFLICT (id) DO NOTHING`,
    [P("0003", "1"), TENANT_A, P("0003", "2"), TENANT_B],
  );
  await su.query(
    `INSERT INTO usage_events (id, tenant_id, event_key, module, feature_key)
     VALUES
       ($1, $2, 'feature.adopted', 'billing', 'growth.referrals'),
       ($3, $4, 'module.activity', 'billing', NULL)
     ON CONFLICT (id) DO NOTHING`,
    [P("0004", "1"), TENANT_A, P("0004", "2"), TENANT_B],
  );
  // The platform-side probe rows (idempotent): one partner account + the
  // attribution/consent link (the recorded consent complete) + one tied
  // commission statement + one health row for TENANT_A + one campaign +
  // the voting board pair.
  await su.query(
    `INSERT INTO partner_accounts (id, code, name, contact_email, margin_percent, status)
     VALUES ($1, 'GRW01', 'Growth Partner One', 'partner@grw.test', 12.50, 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [P("0005", "1")],
  );
  await su.query(
    `INSERT INTO partner_tenant_links (id, partner_id, tenant_id,
        consent_granted_at, consent_granted_by, consent_scope)
     VALUES ($1, $2, $3, now(), 'growth-foundation-probe', 'STATUS_ONLY')
     ON CONFLICT (id) DO NOTHING`,
    [P("0006", "1"), P("0005", "1"), TENANT_A],
  );
  await su.query(
    `INSERT INTO partner_commission_statements (id, partner_id, period_start, period_end,
        attributed_revenue, margin_percent, commission_amount, currency_code, status)
     VALUES ($1, $2, '2027-01-01', '2027-01-31', 1000.0000, 12.50, 125.0000, 'SAR', 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [P("0007", "1"), P("0005", "1")],
  );
  await su.query(
    `INSERT INTO customer_health_scores (id, tenant_id, score, band, login_cadence_score,
        breadth_score, support_score, risk_flags)
     VALUES ($1, $2, 82.50, 'HEALTHY', 80.00, 85.00, 82.50, '{}')
     ON CONFLICT (id) DO NOTHING`,
    [P("0008", "1"), TENANT_A],
  );
  await su.query(
    `INSERT INTO announcement_campaigns (id, kind, title, body, segment, status, channel,
        published_at, created_by)
     VALUES ($1, 'ANNOUNCEMENT', '{"ar": "إعلان", "en": "Announcement"}',
             '{"ar": "نص", "en": "Body"}', '{"plans": ["starter"]}', 'ACTIVE', 'IN_APP',
             now(), 'growth-foundation-probe')
     ON CONFLICT (id) DO NOTHING`,
    [P("0009", "1")],
  );
  await su.query(
    `INSERT INTO feature_requests (id, title, body, category, status, submitter_fingerprint)
     VALUES ($1, 'The growth probe request', 'Probe body', 'GROWTH', 'OPEN', $2)
     ON CONFLICT (id) DO NOTHING`,
    [P("000a", "1"), "a".repeat(64)],
  );
  await su.query(
    `INSERT INTO feature_request_votes (id, feature_request_id, voter_fingerprint)
     VALUES ($1, $2, $3)
     ON CONFLICT (id) DO NOTHING`,
    [P("000b", "1"), P("000a", "1"), "b".repeat(64)],
  );
  await su.end();
});

describe("PHASE-065 W-268 L0 — the chain + the manifest parity", () => {
  // PHASE-065 (W-269 — T-02, dated 2026-12-17): the chain pins moved
  // 239 → 240 — the referral engine's own in-flight slot
  // (0240_referral_signup_resolution: the pre-GUC code resolution + the
  // paid_via CHECK member; the 0170 in-flight addition precedent, ZERO
  // table delta). The FOUR growth slots remain pinned as the tail-4
  // growth block; the tail-1 is the W-269 slot.
  //
  // PHASE-065 (W-270 — T-03, dated 2026-12-17): the chain pins moved
  // 240 → 241 — the partner program's own in-flight slot
  // (0241_partner_aggregate_resolution: the platform-guarded commission
  // revenue fold + the CONSENT-GATED portal projection; ZERO table
  // delta — functions only, the 0198/0240 precedent class). The growth
  // block is now SIX slots (236…241); the tail-1 is the W-270 slot.
  //
  // PHASE-065 (W-271 — T-04, dated 2026-12-17): the chain pins moved
  // 241 → 242 — the partner portal surface's own in-flight slot
  // (0242_partner_branding: the partner_accounts."brand" column + the
  // pre-auth public branding resolution projection erp.public_branding_
  // by_name — D-10's white-label bind; ZERO TABLE DELTA — a column on
  // the 0236 register + a function, the 0198/0240/0241 precedent
  // class). The growth block is now SEVEN slots (236…242); the tail-1
  // is the W-271 slot.
  //
  // PHASE-065 (W-274 — T-07, dated 2026-12-18): the chain pins moved
  // 242 → 243 — the revenue dashboards' own in-flight slot
  // (0243_growth_revenue_folds: the THREE platform-guarded definer
  // folds — erp.growth_mrr_fold + erp.growth_churn_cohorts_fold +
  // erp.growth_revenue_reconcile, D-04/D-15; ZERO TABLE DELTA —
  // functions only, the 0198/0240/0241/0242 precedent class). The
  // growth block is now EIGHT slots (236…243); the tail-1 is the
  // W-274 slot.
  //
  // PHASE-065 (W-275 — T-08, dated 2026-12-18): the chain pins moved
  // 243 → 244 — the adoption dashboards' own in-flight slot
  // (0244_growth_adoption_folds: the platform-guarded definer fold
  // erp.growth_feature_adoption_fold over the 0237 usage_events
  // telemetry register — D-04; ZERO TABLE DELTA — functions only, the
  // 0198/0240/0241/0242/0243 precedent class; NO new health function —
  // the customer-health board reads through the W-273 store's own
  // board read). The growth block is now NINE slots (236…244); the
  // tail-1 is the W-275 slot.
  //
  // PHASE-065 (W-276 — T-09, dated 2026-12-18): the chain pins moved
  // 244 → 245 — the campaign-delivery DATA-ONLY slot
  // (0245_growth_campaign_delivery: the 0235 data-only-correction
  // precedent class — ZERO TABLES, ZERO FUNCTIONS; the notifications
  // category union 26 → 27 with 'growth' on BOTH CHECK domains + the
  // outbox source-type member 'GROWTH_CAMPAIGN' — D-16's substrate
  // widenings, ordered WITH the writer). The growth block is now TEN
  // slots (236…245); the tail-1 is the W-276 slot.
  //
  // PHASE-065 (W-278 — T-11, dated 2026-12-18): the chain pins moved
  // 245 → 246 — the public changelog feed's own in-flight slot
  // (0246_trust_public_changelog: the published-only SECURITY DEFINER
  // projection over the platform tenant's own 062 changelog_entries
  // rows — D-18's bind; ZERO TABLE DELTA — functions only, the
  // 0198/0199/0240/0241/0242/0243/0244 precedent class). The growth
  // block is now ELEVEN slots (236…246); the tail-1 is the W-278 slot.
  //
  // PHASE-065 (W-279 — T-12, dated 2026-12-18): the chain pins moved
  // 246 → 247 — the feedback board's public surfaces' own in-flight slot
  // (0247_feedback_public_surfaces: the 0238 header's own deferred
  // projections — the public board read + the public submit + the public
  // vote acts, D-19; ZERO TABLE DELTA — functions only, the 0006
  // definer-write precedent class for the two public acts). The growth
  // block is now TWELVE slots (236…247); the tail-1 is the W-279 slot.
  //
  // PHASE-065 (W-281 — T-14, dated 2026-12-18): the chain pins moved
  // 247 → 248 — the referrals console register's own in-flight slot
  // (0248_referral_console_register: the W-269 referral engine's own
  // deferred console wave — the platform-guarded cross-tenant register
  // read erp.platform_referral_register over the tenant-scoped 0236
  // referral registers, D-04; ZERO TABLE DELTA — functions only, and
  // NO definer write [the generate act's per-tenant withTenantOnTx
  // lane admits the insert by construction], ZERO table grants). The
  // growth block is now THIRTEEN slots (236…248); the tail-1 is the
  // W-281 slot.
  //
  // PHASE-066 (W-298 — the gates wave, dated 2026-12-20): the chain pins
  // moved 248 → 259 — the ELEVEN 066 ifrs slots appended AFTER the growth
  // block (0249_ifrs_measurement_core … 0259_ecl_purposes: the W-286
  // foundation four + the W-286 grants block + the FIVE purpose-pair
  // markers 0254…0259 of the W-288…W-294 writer waves). The growth block
  // now sits at the STABLE positions 235…247 (never length-offset again —
  // the append-only chain's own lesson), the 066 ifrs tail is the last
  // ELEVEN; this reader's copy lagged the 066 waves, the W-189
  // all-pin-sites law honored at the gates wave (e16's first run RED, the
  // -fixed re-run the proof).
  //
  // PHASE-067 (W-315 — the gates wave, dated 2026-12-20): the chain pins
  // moved 259 → 266 — the SEVEN 067 slots appended AFTER the 066 ifrs
  // block (0260_ifrs_combinations … 0265_ifrs_ownership_grants: the
  // W-302 foundation SIX + 0266_ifrs_structured_reporting_key — the
  // W-315 key-shape correction, data-only). The growth block stays at the
  // STABLE positions 235…247, the 066 ifrs block at 248…258, the 067
  // tail the last SEVEN; this reader's copy lagged the 067 waves (the
  // W-302 chain bump never re-pinned it), the W-189 all-pin-sites law
  // honored at the gates wave (e16's first run RED, the -fixed re-run
  // the proof).
  //
  // PHASE-068 (W-331 — the gates wave, dated 2026-12-21): the chain pins
  // moved 266 → 271 — the FIVE 068 accrual/recurring slots appended AFTER
  // the 067 ifrs block (0267_allocation_engine · 0268_recurring_commerce ·
  // 0269_usage_balances · 0270_accrual_recurring_grants — the W-319
  // foundation four — + 0271_subscription_escalation, the W-327
  // escalation slot). The growth block stays at the STABLE positions
  // 235…247, the 066 ifrs block at 248…258, the 067 tail at 259…265,
  // the 068 tail the last FIVE; this reader's copy lagged the 068 waves
  // (the W-319 chain bump never re-pinned it), the W-189 all-pin-sites
  // law honored at the gates wave (e16's first run RED, the -fixed
  // re-run the proof).
  it("schema_version 271; erp.schema_version() equals the manifest length; the growth slots sit at the stable positions with the 066+067+068 tail after", async () => {
    const su = await superuserClient();
    const state = await su.query<{ v: string }>(
      "SELECT erp.schema_version()::text AS v",
    );
    expect(Number(state.rows[0]?.v)).toBe(271);
    // The manifest carries exactly 271 tags — the applied chain is the
    // manifest, byte for byte (the manifest↔files parity the migrations
    // spec proves exhaustively; the tail pin here is the growth bind).
    expect(MIGRATIONS.length).toBe(271);
    // The THIRTEEN growth slots at their STABLE positions (235…247):
    expect(MIGRATIONS[235]).toBe("0236_growth_channel");
    expect(MIGRATIONS[236]).toBe("0237_growth_telemetry");
    expect(MIGRATIONS[237]).toBe("0238_growth_feedback");
    expect(MIGRATIONS[238]).toBe("0239_growth_grants");
    expect(MIGRATIONS[239]).toBe("0240_referral_signup_resolution");
    expect(MIGRATIONS[240]).toBe("0241_partner_aggregate_resolution");
    expect(MIGRATIONS[241]).toBe("0242_partner_branding");
    expect(MIGRATIONS[242]).toBe("0243_growth_revenue_folds");
    expect(MIGRATIONS[243]).toBe("0244_growth_adoption_folds");
    expect(MIGRATIONS[244]).toBe("0245_growth_campaign_delivery");
    expect(MIGRATIONS[245]).toBe("0246_trust_public_changelog");
    expect(MIGRATIONS[246]).toBe("0247_feedback_public_surfaces");
    expect(MIGRATIONS[247]).toBe("0248_referral_console_register");
    // The ELEVEN 066 ifrs slots — the chain's current tail:
    expect(MIGRATIONS[248]).toBe("0249_ifrs_measurement_core");
    expect(MIGRATIONS[249]).toBe("0250_ifrs_impairment_family");
    expect(MIGRATIONS[250]).toBe("0251_ifrs_going_concern");
    expect(MIGRATIONS[251]).toBe("0252_ifrs_ecl");
    expect(MIGRATIONS[252]).toBe("0253_ifrs_grants");
    expect(MIGRATIONS[253]).toBe("0254_gov_grant_purposes");
    expect(MIGRATIONS[254]).toBe("0255_hfs_ip_purposes");
    expect(MIGRATIONS[255]).toBe("0256_ifrs_impairment_purposes");
    expect(MIGRATIONS[256]).toBe("0257_goodwill_annual_test");
    expect(MIGRATIONS[257]).toBe("0258_provision_purposes");
    expect(MIGRATIONS[258]).toBe("0259_ecl_purposes");
    // The SEVEN 067 ifrs-ownership slots (W-302's SIX + the W-315 0266
    // key-shape correction), before the 068 tail:
    expect(MIGRATIONS[259]).toBe("0260_ifrs_combinations");
    expect(MIGRATIONS[260]).toBe("0261_ifrs_sbp");
    expect(MIGRATIONS[261]).toBe("0262_ifrs_db_plans");
    expect(MIGRATIONS[262]).toBe("0263_ifrs_hyperinflation");
    expect(MIGRATIONS[263]).toBe("0264_ifrs_xbrl");
    expect(MIGRATIONS[264]).toBe("0265_ifrs_ownership_grants");
    expect(MIGRATIONS[265]).toBe("0266_ifrs_structured_reporting_key");
    // The FIVE 068 accrual/recurring slots — the chain's current tail
    // (W-319's foundation four + the W-327 0271 escalation slot; the
    // W-331 re-pin, 266 → 271):
    expect(MIGRATIONS[266]).toBe("0267_allocation_engine");
    expect(MIGRATIONS[267]).toBe("0268_recurring_commerce");
    expect(MIGRATIONS[268]).toBe("0269_usage_balances");
    expect(MIGRATIONS[269]).toBe("0270_accrual_recurring_grants");
    expect(MIGRATIONS[270]).toBe("0271_subscription_escalation");
    await su.end();
  });

  it("the journal carries 271 entries — the THIRTEEN growth (idx 236…248) + the ELEVEN 066 ifrs (249…259) + the SEVEN 067 tail (260…266) + the FIVE 068 tail (267…271, breakpoints true, version 7)", () => {
    const journal = JSON.parse(
      readFileSync(join(process.cwd(), "migrations", "meta", "_journal.json"), "utf8"),
    ) as { entries: { idx: number; tag: string; breakpoints: boolean; version: string }[] };
    const byIdx = new Map(journal.entries.map((entry) => [entry.idx, entry]));
    expect(journal.entries).toHaveLength(271);
    expect(byIdx.get(236)?.tag).toBe("0236_growth_channel");
    expect(byIdx.get(237)?.tag).toBe("0237_growth_telemetry");
    expect(byIdx.get(238)?.tag).toBe("0238_growth_feedback");
    expect(byIdx.get(239)?.tag).toBe("0239_growth_grants");
    expect(byIdx.get(240)?.tag).toBe("0240_referral_signup_resolution");
    expect(byIdx.get(241)?.tag).toBe("0241_partner_aggregate_resolution");
    expect(byIdx.get(242)?.tag).toBe("0242_partner_branding");
    expect(byIdx.get(243)?.tag).toBe("0243_growth_revenue_folds");
    expect(byIdx.get(244)?.tag).toBe("0244_growth_adoption_folds");
    expect(byIdx.get(245)?.tag).toBe("0245_growth_campaign_delivery");
    expect(byIdx.get(246)?.tag).toBe("0246_trust_public_changelog");
    expect(byIdx.get(247)?.tag).toBe("0247_feedback_public_surfaces");
    expect(byIdx.get(248)?.tag).toBe("0248_referral_console_register");
    for (const idx of [236, 237, 238, 239, 240, 241, 242, 243, 244, 245, 246, 247, 248]) {
      expect(byIdx.get(idx)?.breakpoints).toBe(true);
      expect(byIdx.get(idx)?.version).toBe("7");
    }
  });
});

describe("PHASE-065 W-268 L1 — the structural floor (the D-03 split)", () => {
  it("the FOUR tenant registers: tenant_id + RLS ENABLED + FORCE + tenant_isolation + the purge_path pair", async () => {
    const su = await superuserClient();
    for (const table of TENANT_TABLES) {
      const cols = await su.query<{ attname: string }>(
        `SELECT attname FROM pg_attribute
          WHERE attrelid = $1::regclass AND attname = 'tenant_id' AND NOT attisdropped`,
        [`"${table}"`],
      );
      expect(cols.rows, `${table} carries tenant_id`).toHaveLength(1);
      const rls = await su.query<{ relrowsecurity: boolean; relforcerowsecurity: boolean }>(
        `SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = $1`,
        [table],
      );
      expect(rls.rows[0]?.relrowsecurity, `${table} RLS enabled`).toBe(true);
      expect(rls.rows[0]?.relforcerowsecurity, `${table} RLS forced`).toBe(true);
      const policies = await su.query<{ policyname: string; roles: string[] }>(
        `SELECT policyname, roles FROM pg_policies WHERE tablename = $1`,
        [table],
      );
      const names = policies.rows.map((row) => row.policyname);
      expect(names, `${table} tenant_isolation policy`).toContain("tenant_isolation");
      expect(names, `${table} purge_path_delete policy`).toContain("purge_path_delete");
      expect(names, `${table} purge_path_update policy`).toContain("purge_path_update");
      const purge = policies.rows.find((row) => row.policyname === "purge_path_delete");
      expect(purge?.roles, `${table} purge path is erp_migrate's`).toContain("erp_migrate");
    }
    await su.end();
  });

  it("the SEVEN platform registers: RLS ENABLED + FORCE + platform_scope_only (both predicates platform_scope_active, to erp_app)", async () => {
    const su = await superuserClient();
    for (const table of PLATFORM_TABLES) {
      const rls = await su.query<{ relrowsecurity: boolean; relforcerowsecurity: boolean }>(
        `SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = $1`,
        [table],
      );
      expect(rls.rows[0]?.relrowsecurity, `${table} RLS enabled`).toBe(true);
      expect(rls.rows[0]?.relforcerowsecurity, `${table} RLS forced`).toBe(true);
      const policy = await su.query<{ qual: string; with_check: string; roles: string[] }>(
        `SELECT qual, with_check, roles FROM pg_policies
          WHERE tablename = $1 AND policyname = 'platform_scope_only'`,
        [table],
      );
      expect(policy.rows, `${table} platform_scope_only policy`).toHaveLength(1);
      expect(policy.rows[0]?.roles, `${table} policy TO erp_app`).toContain("erp_app");
      expect(policy.rows[0]?.qual).toMatch(/platform_scope_active\(\)/);
      expect(policy.rows[0]?.with_check).toMatch(/platform_scope_active\(\)/);
      // The tenant_isolation policy is NEVER present on a platform
      // register (the D-03 split — no policy widening, ever).
      const tenantPolicy = await su.query<{ policyname: string }>(
        `SELECT policyname FROM pg_policies
          WHERE tablename = $1 AND policyname = 'tenant_isolation'`,
        [table],
      );
      expect(tenantPolicy.rows, `${table} never carries tenant_isolation`).toHaveLength(0);
    }
    await su.end();
  });
});

describe("PHASE-065 W-268 L2 — the RLS teeth", () => {
  it("the tenant registers: own rows visible under the own GUC; the TENANT_B row never reads", async () => {
    const app = await appClient();
    for (const table of TENANT_TABLES) {
      await app.query("BEGIN");
      await app.query("SELECT set_config('erp.tenant_id', $1, true)", [TENANT_A]);
      const own = await app.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM ${table} WHERE tenant_id = $1`,
        [TENANT_A],
      );
      const foreign = await app.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM ${table} WHERE tenant_id = $1`,
        [TENANT_B],
      );
      await app.query("COMMIT");
      expect(own.rows[0]?.n, `${table} own rows visible`).toBeGreaterThan(0);
      expect(foreign.rows[0]?.n, `${table} the foreign row never reads`).toBe(0);
    }
    await app.end();
  });

  it("a foreign-tenant INSERT under the TENANT_A GUC is policy-denied (A3 — 42501)", async () => {
    const attacker = await appClient();
    // Each denial rides its own transaction — a rejected statement poisons
    // the surrounding tx (25P02); the per-statement BEGIN/ROLLBACK pair
    // keeps every rejection its own clean 42501 (the ai-foundation A3
    // shape).
    const arms: { sql: string; params: unknown[] }[] = [
      {
        sql: `INSERT INTO referral_codes (id, tenant_id, code, label)
              VALUES ($1, $2, 'GWFRA1', 'attack')`,
        params: [P("0101", "1"), TENANT_B],
      },
      {
        sql: `INSERT INTO reward_credits (id, tenant_id, amount, currency_code, source_type,
              source_referral_code, attributed_tenant_id)
              VALUES ($1, $2, 5.0000, 'SAR', 'REFERRAL_GRANT', 'GWFRA1', $3)`,
        params: [P("0102", "1"), TENANT_B, TENANT_A],
      },
      {
        sql: `INSERT INTO growth_settings (id, tenant_id, telemetry_opt_out)
              VALUES ($1, $2, true)`,
        params: [P("0103", "1"), TENANT_B],
      },
      {
        sql: `INSERT INTO usage_events (id, tenant_id, event_key, module)
              VALUES ($1, $2, 'module.activity', 'billing')`,
        params: [P("0104", "1"), TENANT_B],
      },
    ];
    for (const arm of arms) {
      await attacker.query("BEGIN");
      await attacker.query("SELECT set_config('erp.tenant_id', $1, true)", [TENANT_A]);
      await expect(attacker.query(arm.sql, arm.params)).rejects.toMatchObject({
        code: "42501",
      });
      await attacker.query("ROLLBACK");
    }
    await attacker.end();
  });

  it("the platform registers: no GUC 0 rows; a tenant GUC only 0 rows; the platform GUC opens them", async () => {
    // No GUC: everything invisible (fail closed).
    const fresh = await appClient();
    for (const table of PLATFORM_TABLES) {
      const rows = await fresh.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM ${table}`,
      );
      expect(rows.rows[0]?.n, `${table} without GUC reads 0`).toBe(0);
    }
    await fresh.end();
    // A tenant GUC is NOT a platform GUC (the 0193 law).
    const tenantSession = await appClient();
    await tenantSession.query("BEGIN");
    await tenantSession.query("SELECT set_config('erp.tenant_id', $1, true)", [TENANT_A]);
    for (const table of PLATFORM_TABLES) {
      const rows = await tenantSession.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM ${table}`,
      );
      expect(rows.rows[0]?.n, `${table} under a tenant GUC reads 0`).toBe(0);
    }
    await tenantSession.query("COMMIT");
    await tenantSession.end();
    // The platform GUC opens the console plane (the S-07 substrate).
    const platformSession = await appClient();
    await platformSession.query("BEGIN");
    await platformSession.query("SELECT set_config('erp.platform_scope', 'on', true)");
    for (const table of PLATFORM_TABLES) {
      const rows = await platformSession.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM ${table}`,
      );
      expect(rows.rows[0]?.n, `${table} under the platform GUC opens`).toBeGreaterThan(0);
    }
    await platformSession.query("COMMIT");
    await platformSession.end();
  });
});

describe("PHASE-065 W-268 L3 — the CHECK teeth (the schema floors)", () => {
  it("usage_events: the closed vocabulary refuses unknown members (D-11)", async () => {
    const su = await superuserClient();
    await expect(
      su.query(
        `INSERT INTO usage_events (id, tenant_id, event_key)
         VALUES ($1, $2, 'page.viewed')`,
        [P("0201", "1"), TENANT_A],
      ),
    ).rejects.toThrow();
    await su.end();
  });

  it("reward_credits: amount <> 0; the grant shape; the application shape (D-07)", async () => {
    const su = await superuserClient();
    // The amount floor: a zero line is neither a grant nor an application.
    await expect(
      su.query(
        `INSERT INTO reward_credits (id, tenant_id, amount, currency_code, source_type,
            source_referral_code, attributed_tenant_id)
         VALUES ($1, $2, 0.0000, 'SAR', 'REFERRAL_GRANT', 'GRW65A', $3)`,
        [P("0202", "1"), TENANT_A, TENANT_B],
      ),
    ).rejects.toThrow();
    // The grant shape: REFERRAL_GRANT without the attributed tenant refuses.
    await expect(
      su.query(
        `INSERT INTO reward_credits (id, tenant_id, amount, currency_code, source_type,
            source_referral_code)
         VALUES ($1, $2, 25.0000, 'SAR', 'REFERRAL_GRANT', 'GRW65A')`,
        [P("0203", "1"), TENANT_A],
      ),
    ).rejects.toThrow();
    // The application shape: INVOICE_APPLICATION without the applied
    // invoice refuses.
    await expect(
      su.query(
        `INSERT INTO reward_credits (id, tenant_id, amount, currency_code, source_type)
         VALUES ($1, $2, -10.0000, 'SAR', 'INVOICE_APPLICATION')`,
        [P("0204", "1"), TENANT_A],
      ),
    ).rejects.toThrow();
    await su.end();
  });

  it("the commission tie + the consent review-pair law (D-09/D-15)", async () => {
    const su = await superuserClient();
    // The tie: commission != revenue × margin / 100 refuses.
    await expect(
      su.query(
        `INSERT INTO partner_commission_statements (id, partner_id, period_start, period_end,
            attributed_revenue, margin_percent, commission_amount, currency_code)
         VALUES ($1, $2, '2027-02-01', '2027-02-28', 1000.0000, 12.50, 130.0000, 'SAR')`,
        [P("0205", "1"), P("0005", "1")],
      ),
    ).rejects.toThrow();
    // The consent review-pair: consent_granted_at without the by-stamp refuses.
    await expect(
      su.query(
        `INSERT INTO partner_tenant_links (id, partner_id, tenant_id, consent_granted_at,
            consent_scope)
         VALUES ($1, $2, $3, now(), 'STATUS_ONLY')`,
        [P("0206", "1"), P("0005", "1"), TENANT_B],
      ),
    ).rejects.toThrow();
    await su.end();
  });
});

describe("PHASE-065 W-268 L4 — the grants shape (the append-only floors)", () => {
  it("the append-only trio carries INSERT + SELECT only; NO app-role DELETE on ANY of the eleven", async () => {
    const su = await superuserClient();
    for (const table of ALL_ELEVEN) {
      const { rows } = await su.query<{ privilege_type: string }>(
        `SELECT privilege_type FROM information_schema.role_table_grants
          WHERE grantee = 'erp_app' AND table_name = $1 AND privilege_type IN ('DELETE', 'INSERT', 'SELECT', 'UPDATE')`,
        [table],
      );
      const privs = rows.map((r) => r.privilege_type).sort();
      if (
        table === "reward_credits"
        || table === "usage_events"
        || table === "feature_request_votes"
      ) {
        expect(
          privs,
          `${table} carries INSERT + SELECT ONLY (the append-only floor — a ledger line / an event / a vote is a fact)`,
        ).toEqual(["INSERT", "SELECT"]);
      } else {
        expect(
          privs,
          `${table} carries S/I/U with NO DELETE (the retained-records discipline — the RETIRED/HIDDEN/DECLINED terminals are UPDATEs)`,
        ).toEqual(["INSERT", "SELECT", "UPDATE"]);
      }
    }
    await su.end();
  });

  it("the append-only denials proven live: UPDATEs as erp_app are grant-denied (42501)", async () => {
    const app = await appClient();
    // Each denial rides its own transaction — a rejected statement poisons
    // the surrounding tx (25P02); the per-statement BEGIN/ROLLBACK pair
    // keeps every rejection its own clean 42501 (the ai-foundation A3
    // shape).
    await app.query("BEGIN");
    await app.query("SELECT set_config('erp.tenant_id', $1, true)", [TENANT_A]);
    await expect(
      app.query(`UPDATE reward_credits SET note = note WHERE tenant_id = $1`, [TENANT_A]),
    ).rejects.toMatchObject({ code: "42501" });
    await app.query("ROLLBACK");
    await app.query("BEGIN");
    await app.query("SELECT set_config('erp.tenant_id', $1, true)", [TENANT_A]);
    await expect(
      app.query(`UPDATE usage_events SET module = module WHERE tenant_id = $1`, [TENANT_A]),
    ).rejects.toMatchObject({ code: "42501" });
    await app.query("ROLLBACK");
    await app.end();
    // feature_request_votes: the platform plane (the platform GUC).
    const platformSession = await appClient();
    await platformSession.query("BEGIN");
    await platformSession.query("SELECT set_config('erp.platform_scope', 'on', true)");
    await expect(
      platformSession.query(
        `UPDATE feature_request_votes SET voter_fingerprint = voter_fingerprint`,
      ),
    ).rejects.toMatchObject({ code: "42501" });
    await platformSession.query("ROLLBACK");
    await platformSession.end();
  });

  it("erp_readonly + erp_definer carry SELECT on the eleven (the 0200 §3 shape — the 0247 definer write grants disclosed)", async () => {
    const su = await superuserClient();
    for (const grantee of ["erp_readonly", "erp_definer"]) {
      for (const table of ALL_ELEVEN) {
        const { rows } = await su.query<{ privilege_type: string }>(
          `SELECT privilege_type FROM information_schema.role_table_grants
            WHERE grantee = $1 AND table_name = $2 AND privilege_type IN ('DELETE', 'INSERT', 'SELECT', 'UPDATE')`,
          [grantee, table],
        );
        // PHASE-065 (W-279 — T-12, dated 2026-12-18): THE 0247 DEFINDER
        // WRITE GRANTS — the public submit + vote functions (owned by
        // erp_definer) carry their own narrow write legs on the two
        // feedback registers: feature_requests SELECT+INSERT+UPDATE (the
        // submit act + the vote transaction's maintained aggregate) and
        // feature_request_votes SELECT+INSERT (the append-only vote
        // ledger). Every other grantee/table pair stays the read-only
        // 0200 §3 shape; the DELETE never granted to anyone (the
        // append-only floor).
        const expected =
          grantee === "erp_definer" && table === "feature_requests"
            ? ["INSERT", "SELECT", "UPDATE"]
            : grantee === "erp_definer" && table === "feature_request_votes"
              ? ["INSERT", "SELECT"]
              : ["SELECT"];
        expect(
          rows.map((r) => r.privilege_type).sort(),
          `${grantee} on ${table}`,
        ).toEqual(expected);
      }
    }
    await su.end();
  });
});

describe("PHASE-065 W-268 L5 — the D-11 privacy law (structural, introspected)", () => {
  it("the usage_events column set is EXACTLY the closed dimension set — no payload column at all", async () => {
    const su = await superuserClient();
    const { rows } = await su.query<{ column_name: string; data_type: string }>(
      `SELECT column_name, data_type FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'usage_events'
        ORDER BY column_name`,
    );
    const columns = rows.map((row) => row.column_name);
    // The exact closed set (alphabetical — the query orders by
    // column_name): the standard columns + the event key + the five
    // dimension columns + the occurred_at axis. NOTHING else — no
    // jsonb, no text payload, no free-form column (the inspection IS
    // the proof: nothing to inspect by construction).
    expect(columns).toEqual([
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
    const jsonColumns = rows.filter(
      (row) => row.data_type === "jsonb" || row.data_type === "json",
    );
    expect(jsonColumns, "NO jsonb/json column on usage_events").toEqual([]);
    await su.end();
  });
});

describe("PHASE-065 W-268 L6 — the 0239 seeds (the zero-drift floor)", () => {
  it("the SIX keys exist; the permissions count is 483 (the drift 477 → 483)", async () => {
    const su = await superuserClient();
    const { rows } = await su.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM permissions",
    );
    // [dated 2026-12-20 — PHASE-066 W-298: the 0253_ifrs_grants seed (W-286)
    // landed the ELEVEN ifrs.* keys (matrix §3.42) 483 → 494 — this
    // reader's copy lagged the 066 ifrs waves, the W-189 all-pin-sites law
    // honored at the gates wave (the full sweep surfaced what the per-wave
    // touched-family gates could not).]
        // [dated 2026-12-20 — PHASE-067 W-315: the 0265_ifrs_ownership_grants
    // seed (W-302) landed the NINE ifrs-ownership keys (matrix §3.43)
    // 494 → 503 — this reader's copy lagged the 067 waves, the W-189
    // all-pin-sites law honored at the gates wave.]
    // [dated 2026-12-21 — PHASE-068 W-331: the 0270_accrual_recurring_grants
    // seed (W-319) landed the NINE 068 keys (matrix §3.44: the accrual
    // engine, revenue recognition & recurring-commerce family — owner ALL
    // NINE · accountant ALL NINE · sales the FOUR sales.* manage keys ·
    // viewer the TWO read keys) 503 → 512 — this reader's copy lagged the
    // 068 waves, the W-189 all-pin-sites law honored at the gates wave (the
    // full sweep surfaced what the per-wave touched-family gates could
    // not).]
    expect(rows[0]?.n).toBe(512);
    for (const key of SIX_KEYS) {
      const found = await su.query<{ key: string }>(
        "SELECT key FROM permissions WHERE key = $1",
        [key],
      );
      expect(found.rows, `${key} seeded`).toHaveLength(1);
    }
    await su.end();
  });

  it("the platform_admin template holds ALL SIX; every other template NONE (the phase doc §4 law)", async () => {
    const su = await superuserClient();
    const grants = await su.query<{ role_key: string; n: number }>(
      `SELECT r.key AS role_key, count(*)::int AS n
         FROM role_permissions rp
         JOIN roles r ON r.id = rp.role_id
         JOIN permissions p ON p.key = rp.permission_id
        WHERE r.tenant_id IS NULL AND p.key = ANY($1)
        GROUP BY r.key`,
      [[...SIX_KEYS]],
    );
    const byRole = new Map(grants.rows.map((row) => [row.role_key, row.n]));
    expect(byRole.get("platform_admin")).toBe(6);
    for (const other of [
      "owner",
      "accountant",
      "sales",
      "purchasing",
      "warehouse",
      "cashier",
      "viewer",
      "payroll_officer",
    ]) {
      expect(byRole.has(other), `${other} template gets NONE`).toBe(false);
    }
    await su.end();
  });

  it("the TWO flags on ALL THREE plans (starter + business + enterprise — the all-plans reading)", async () => {
    const su = await superuserClient();
    const flags = await su.query<{ key: string; feature_keys: string[] }>(
      `SELECT key, feature_keys FROM plans WHERE key IN ('starter', 'business', 'enterprise')`,
    );
    const byPlan = new Map(flags.rows.map((row) => [row.key, row.feature_keys]));
    for (const plan of ["starter", "business", "enterprise"]) {
      expect(
        byPlan.get(plan),
        `${plan} carries both growth flags (the public-plane all-plans reading)`,
      ).toEqual(expect.arrayContaining(["growth.referrals", "growth.tips"]));
    }
    await su.end();
  });
});

describe("PHASE-065 W-268 L8 — the OA-06 EXPLAIN budget (the adoption fold)", () => {
  /**
   * The corpus law (the 063/064 world-building precedent): the planner
   * prefers seq scans over tiny tables AND over non-selective probes —
   * the register carries a realistic load with SELECTIVITY on the
   * probed axis (a working tenant's adoption fold: four event keys ×
   * a 28-day window, plus the neighbor tenant's own rows) + ANALYZE
   * before the probe.
   */
  beforeAll(async () => {
    const su = await superuserClient();
    await su.query(
      `INSERT INTO usage_events (id, tenant_id, event_key, module, feature_key, occurred_at)
       SELECT ('66010010-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
              $1,
              (ARRAY['feature.adopted','module.activity','report.run','entity.created'])[1 + (g % 4)],
              (ARRAY['billing','reporting','inventory','crm'])[1 + (g % 4)],
              CASE WHEN g % 4 = 0 THEN 'growth.referrals' ELSE NULL END,
              ('2027-01-01'::timestamptz + (((g % 28)) || ' days')::interval)
         FROM generate_series(1, 400) g`,
      [TENANT_A],
    );
    await su.query(
      `INSERT INTO usage_events (id, tenant_id, event_key, module, occurred_at)
       SELECT ('66010011-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
              $1, 'module.activity', 'billing',
              ('2027-01-01'::timestamptz + (((g % 28)) || ' days')::interval)
         FROM generate_series(1, 40) g`,
      [TENANT_B],
    );
    await su.query("ANALYZE usage_events");
    await su.end();
  });

  interface PlanNode {
    "Index Name"?: string;
    Plans?: PlanNode[];
    "Node Type"?: string;
  }
  interface ExplainRow {
    "QUERY PLAN": { Plan: PlanNode }[];
  }

  async function indexesUsed(sqlText: string): Promise<string[]> {
    const su = await superuserClient();
    const rows = await su.query<ExplainRow>(`EXPLAIN (FORMAT JSON) ${sqlText}`);
    await su.end();
    const names: string[] = [];
    const walk = (node: PlanNode | undefined): void => {
      if (node === undefined) return;
      if (node["Index Name"] !== undefined) names.push(node["Index Name"]);
      for (const child of node.Plans ?? []) walk(child);
    };
    walk(rows.rows[0]?.["QUERY PLAN"]?.[0]?.Plan);
    return names;
  }

  it("P6 the adoption fold rides ix_usage_events_tenant_key_time", async () => {
    const names = await indexesUsed(
      `SELECT * FROM usage_events
        WHERE tenant_id = '${TENANT_A}' AND event_key = 'feature.adopted'
          AND occurred_at >= '2027-01-01'
        ORDER BY occurred_at DESC LIMIT 50`,
    );
    expect(names).toContain("ix_usage_events_tenant_key_time");
  });
});
