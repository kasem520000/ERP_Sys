import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { diffDrift, parseMatrixKeys, parseSeedKeys } from "./permissions-drift";

/**
 * PHASE-003 T2: the seed↔matrix drift checker must parse the real documents
 * (current docs → green) and fail closed on the negative fixtures (missing
 * key, unknown key) — the checker is only trustworthy if its failure mode is
 * proven (same principle as the RLS checker's negative proof).
 */

const MATRIX_PATH = join(
  process.cwd(),
  "..",
  "..",
  "docs",
  "security",
  "AUTHORIZATION_MATRIX.md",
);
const SEED_PATHS = [
  join(process.cwd(), "migrations", "0004_permissions_seed.sql"),
  join(process.cwd(), "migrations", "0024_pos_core.sql"), // PHASE-016 pos.* family
  join(process.cwd(), "migrations", "0025_automotive_distribution.sql"), // PHASE-017 automotive/distribution family
  join(process.cwd(), "migrations", "0026_manufacturing.sql"), // PHASE-018 manufacturing family
  join(process.cwd(), "migrations", "0027_crm_projects.sql"), // PHASE-019 crm/projects family
  join(process.cwd(), "migrations", "0029_sync_foundation.sql"), // PHASE-020 sync-plane re-assertions
  join(process.cwd(), "migrations", "0035_external_integrations.sql"), // PHASE-023 commerce channel gate
  join(process.cwd(), "migrations", "0049_custom_fields.sql"), // PHASE-036 extensibility core (245 → 248)
  join(process.cwd(), "migrations", "0050_zatca_phase1.sql"), // PHASE-037 ZATCA device registry (248 → 249)
  join(process.cwd(), "migrations", "0051_rfq_quotes.sql"), // PHASE-038 sourcing keys (249 → 256)
  join(process.cwd(), "migrations", "0056_dunning_collections.sql"), // PHASE-039 returns & collections keys (256 → 265)
  join(process.cwd(), "migrations", "0060_import_toolkit.sql"), // PHASE-040 data onboarding keys (265 → 267)
  join(process.cwd(), "migrations", "0064_communications_hub.sql"), // PHASE-041 communications keys (267 → 272)
  // PHASE-044 repair: the 042 manufacturing-execution seed pair was never
  // added here — the matrix §3.20 rows existed while the checker stayed
  // blind to the seed migrations, so the drift-free contract silently
  // missed its own negative (caught by the PHASE-044 gate re-run).
  join(process.cwd(), "migrations", "0065_routing_work_centers.sql"), // PHASE-042 routing/work-center keys
  join(process.cwd(), "migrations", "0066_standard_costing.sql"), // PHASE-042 standard-costing key
  join(process.cwd(), "migrations", "0071_wms_seeds.sql"), // PHASE-044 the eight WMS keys (279 → 287)
  // PHASE-043 repair (the 044 §3.20-repair precedent, caught by the
  // T-19 gate re-run): 0078's four planning keys joined the matrix §3.22
  // and the checker's list together — 287 → 291.
  join(process.cwd(), "migrations", "0078_mrp_seeds.sql"), // PHASE-043 the four planning keys
  // 59085a0 review-round repair (the 044/043 precedent, caught by the
  // round's shared-gates sweep — the unit gate failed while the CLI
  // checker passed 297 = 297): PHASE-045 (CR-15) seeded the six HR-core
  // keys in 0086 and joined them to the CLI list (matrix §3.23,
  // 291 → 297) — the spec's copy was never extended.
  join(process.cwd(), "migrations", "0086_hr_seeds.sql"), // PHASE-045 the six HR-core keys (291 → 297)
  // PHASE-046 (CR-16, W-1): 0092 seeds the three compliance keys and
  // joins both lists together (matrix §3.24, 297 → 300) — the 0086
  // lesson applied: the spec's copy extends in the SAME change.
  join(process.cwd(), "migrations", "0092_payroll_statutory_seeds.sql"), // PHASE-046 the three compliance keys (297 → 300)
  // PHASE-047 (CR-17, W-1): 0098 seeds the twelve talent keys and joins
  // both lists together (matrix §3.25, 300 → 312) — the 0086/0092 lesson
  // carried: the spec's copy extends in the SAME change.
  join(process.cwd(), "migrations", "0098_hr_talent_grants.sql"), // PHASE-047 the twelve talent keys (300 → 312)
  // PHASE-048 (CR-18, W-8, 2026-11-20): 0103 §1 seeds the fourteen
  // projects keys and joins both lists together (matrix §3.26,
  // 312 → 326) — the same lesson carried forward.
  join(process.cwd(), "migrations", "0103_projects_contracting_fieldservice.sql"), // PHASE-048 the fourteen projects keys (312 → 326)
  // PHASE-049 (CR-19 extended by v3.2/CR-50, W-16, 2026-11-21): 0108 §1
  // seeds the ten CMMS assets keys and joins both lists together (matrix
  // §3.27, 326 → 336) — the same lesson carried forward.
  join(process.cwd(), "migrations", "0108_cmms_asset_extensions.sql"), // PHASE-049 the ten assets keys (326 → 336)
  // PHASE-049 (W-19 — the tags + expiry-sweep wave, 2026-11-21): 0111 §2
  // seeds the ONE sweep threshold key assets.expiry.manage (matrix §3.27,
  // 336 → 337) over the first 049 settings keys
  // (assets.expiry_sweep_thresholds) and joins both lists together —
  // the 0086/0092/0098/0103/0108 lesson carried: the spec's copy
  // extends in the SAME change (caught by the W-19 battery's first
  // unit run: the CLI checker was green 337 = 337 while this mirror
  // still read the 336-era union — the RED log kept,
  // unit-api-first-RED.log).
  join(process.cwd(), "migrations", "0111_cmms_sweep_settings.sql"), // PHASE-049 the sweep threshold key (336 → 337)
  // PHASE-050 (CR-20 — QMS, W-24, 2026-11-22): 0116 §5a seeds the TEN
  // quality keys and joins both lists together (matrix §3.28,
  // 337 → 347) — the same lesson carried forward (the spec's copy
  // extends in the SAME change).
  join(process.cwd(), "migrations", "0116_quality_holds_recall.sql"), // PHASE-050 the ten quality keys (337 → 347)
  // PHASE-051 (CR-21 — Foreign Trade & Logistics, W-33, 2026-11-24):
  // 0122 §5a seeds the TEN trade keys and joins both lists together
  // (matrix §3.29, 347 → 357) — the same lesson carried forward (the
  // spec's copy extends in the SAME change).
  join(process.cwd(), "migrations", "0122_trade_shipments.sql"), // PHASE-051 the ten trade keys (347 → 357)
  // PHASE-052 (CR-22 — Workflow & Approvals Engine, W-43, 2026-11-27 —
  // the owner's approval dispatch §1a): 0130 §2 seeds the NINE workflow
  // keys and joins both lists together (matrix §3.30, 357 → 366 — the
  // ruling (ب): workflow.*, never platform.workflow.*, the 0060 law) —
  // the same lesson carried forward (the spec's copy extends in the
  // SAME change).
  join(process.cwd(), "migrations", "0130_approval_policies_bridge.sql"), // PHASE-052 the nine workflow keys (357 → 366)
  // PHASE-053 (CR-23 — Accounting Depth & Treasury, W-52, 2026-11-30 —
  // the owner's approval dispatch §1a, the ruling (ب)): 0142 §1 seeds
  // the FOURTEEN depth keys and joins both lists together (matrix
  // §3.1/§3.4, 366 → 380) — the same lesson carried forward (the
  // spec's copy extends in the SAME change).
  join(process.cwd(), "migrations", "0142_treasury_grants.sql"), // PHASE-053 the fourteen depth keys (366 → 380)
  // PHASE-054 (CR-24, W-67): 0152 seeds the fourteen compliance keys and
  // joins both lists together (matrix §3.7, 380 → 394) — the 0086/0092
  // lesson carried: the spec's copy extends in the SAME change.
  join(process.cwd(), "migrations", "0152_tax_grants.sql"), // PHASE-054 the fourteen compliance keys (380 → 394)
  // PHASE-055 (CR-25, W-82): 0158 seeds the seven API-platform keys and
  // joins both lists together (matrix §3.31, 394 → 401) — the standing
  // lesson carried: the spec's copy extends in the SAME change.
  join(process.cwd(), "migrations", "0158_api_platform_grants.sql"), // PHASE-055 the seven API-platform keys (394 → 401)
  join(process.cwd(), "migrations", "0163_bi_read_permission.sql"), // PHASE-055 (W-90) the BI-read scope class (401 → 402) — the same both-sides law
  join(process.cwd(), "migrations", "0169_integration_grants.sql"), // PHASE-056 (CR-26, W-97) the eight payments & commerce keys (402 → 410)
  // PHASE-057 (CR-27, W-117) the SIX analytics keys (410 → 416) — the
  // SAME-increment copy extension (the W-113 api-key-lifecycle-pin lesson).
  join(process.cwd(), "migrations", "0179_analytics_grants.sql"),
  // PHASE-058 (CR-28 + the v3.1/CR-46 extension, W-134 — the honest catch,
  // dated 2026-12-08, the W-113/W-129 pin-site class): 0187 seeds the
  // FIFTEEN identity/governance keys and joins both lists together (matrix
  // §3.34, 416 → 431). The W-133 foundation wave extended the CLI's own
  // PERMISSION_SEED_MIGRATIONS copy but missed THIS mirror — caught by the
  // W-134 unit gate re-run (the CLI was green 431 = 431 while this spec
  // still read the 416-era union); fixed in the same increment.
  join(process.cwd(), "migrations", "0187_identity_governance_grants.sql"),
  // PHASE-059 (CR-29, W-153 — the foundation wave, 2026-12-09): 0195 §1
  // seeds the TEN platform-operations keys and joins both lists together
  // (matrix §3.35, 431 → 441) — the SAME-increment copy extension (the
  // W-134 mirror class, caught by the W-154 unit gate re-run: the CLI
  // was green 441 = 441 at W-153 while this spec's copy still read the
  // 431-era union; fixed in the same increment as the first platform.*
  // route family that binds the keys).
  join(process.cwd(), "migrations", "0195_platform_ops_grants.sql"),
  // PHASE-059 (W-168 — T-16, D-19, 2026-12-11): 0200 seeds the ONE
  // tenant-plane edge-security key (matrix §3.9, 441 → 442) — the
  // SAME-increment copy extension (the W-134 mirror class carried by
  // construction: the CLI's copy and this spec's copy extend in the
  // same change, never a re-learned lesson).
  join(process.cwd(), "migrations", "0200_tenant_ip_allowlists.sql"),
  // PHASE-060 (W-174 — T-01, D-01, 2026-12-12): 0206 seeds the ELEVEN
  // sales & CRM depth keys (matrix §3.36, 442 → 453) — the
  // SAME-increment copy extension (the W-134 mirror class carried by
  // construction: the CLI's copy and this spec's copy extend in the
  // same change, never a re-learned lesson).
  join(process.cwd(), "migrations", "0206_crm_grants.sql"),
  // PHASE-060 (W-184 — T-11, D-12, 2026-12-12): 0210 seeds the ONE
  // drop-ship key (matrix §3.36, 453 → 454) — the SAME-increment copy
  // extension (the W-134 mirror class carried by construction: the
  // CLI's copy and this spec's copy extend in the same change, never a
  // re-learned lesson): sales.drop_ship.
  join(process.cwd(), "migrations", "0210_drop_ship_plane.sql"),
  // PHASE-061 (W-193 — T-01, 2026-12-12): 0215 seeds the FIVE POS &
  // retail depth keys (matrix §3.37, 454 → 459) — the SAME-increment
  // copy extension (the W-134 mirror class carried by construction):
  // pos.loyalty · pos.gift_cards · pos.hardware · pos.api_tokens ·
  // pos.e_receipts.
  join(process.cwd(), "migrations", "0215_pos_grants.sql"),
  // PHASE-062 (W-209 — T-01, 2026-12-13): 0228 seeds the EIGHT UX
  // Excellence keys (matrix §3.38, 459 → 467) — the SAME-increment
  // copy extension (the W-134 mirror class carried by construction):
  // ux.print-templates.manage · ux.labels.manage · ux.comments.create
  // · ux.comments.moderate · ux.bulk-operations.execute ·
  // ux.attachments.manage · platform.branding.manage ·
  // platform.locales.manage.
  join(process.cwd(), "migrations", "0228_ux_grants.sql"),
  // PHASE-063 (W-230 — the plan-own foundation wave, 2026-12-14): 0231
  // seeds the FIVE localization keys (matrix §3.39, 467 → 472) — the
  // SAME-increment copy extension (the W-134 mirror class carried by
  // construction): localization.seasons.manage ·
  // localization.calendar.manage · localization.islamic-finance.manage ·
  // localization.islamic-finance.post · localization.country-packs.manage.
  join(process.cwd(), "migrations", "0231_localization_grants.sql"),
  // PHASE-064 (W-248 — T-01, the foundation wave, 2026-12-16): 0234
  // seeds the FIVE AI keys (matrix §3.40, 472 → 477) — the
  // SAME-increment copy extension (the W-134 mirror class carried by
  // construction): ai.copilot.use · ai.ocr.use ·
  // ai.suggestions.review · ai.settings.manage · ai.audit.view.
  join(process.cwd(), "migrations", "0234_ai_grants.sql"),
  // PHASE-065 (W-268 — T-01, the foundation wave, 2026-12-17): 0239 seeds
  // the SIX growth keys (matrix §3.41; 477 → 483) —
  // growth.referrals.manage · growth.partners.manage ·
  // growth.campaigns.manage · growth.analytics.view ·
  // growth.feedback.moderate · platform.trust.manage (the
  // 0215/0228/0231/0234 grants-block shape, keys-seed-first; the
  // platform_admin template grants ONLY per the phase doc §4 law).
  // PHASE-065 (W-282, dated 2026-12-18): the six 0239 growth keys added —
  // the catalog lag caught by the full battery (the W-226 discipline):
  // this spec's SEED_PATHS mirror lagged the W-268 CLI extension (the
  // CLI was green 483 = 483 while this copy still read the 477-era
  // union) — the W-134 mirror class, fixed in the same increment.
  join(process.cwd(), "migrations", "0239_growth_grants.sql"),
  // PHASE-066 (W-286 — T-01, the foundation wave, 2026-12-18): 0253 seeds
  // the ELEVEN ifrs.* keys (matrix §3.42; 483 → 494) —
  // ifrs.related-parties.manage · ifrs.grants.manage ·
  // ifrs.held-for-sale.manage · ifrs.investment-property.manage ·
  // ifrs.goodwill.manage · ifrs.provisions.manage ·
  // ifrs.impairment.manage · ifrs.impairment.approve (the SoD split,
  // OWNER ONLY) · ifrs.going-concern.manage · ifrs.disclosures.read
  // (also the viewer template — the D-10 law) · ifrs.ecl.manage.
  // [dated 2026-12-20 — PHASE-066 W-298: this spec's SEED_PATHS mirror
  // lagged the W-286 CLI extension (the CLI was green 494 = 494 while
  // this copy still read the 483-era union — the full battery's RED the
  // catch, the W-226 discipline): the W-134 mirror class, fixed in the
  // same increment.]
  join(process.cwd(), "migrations", "0253_ifrs_grants.sql"),
  // PHASE-067 (W-302 — T-01, the foundation wave, 2026-12-19): 0265 seeds
  // the NINE ifrs.* keys (matrix §3.43; 494 → 503) —
  // ifrs.combinations.manage · ifrs.combinations.approve (the SoD split,
  // OWNER ONLY — the approver ≠ the author class, the D-05/D-12 law) ·
  // ifrs.sbp.manage · ifrs.db-plans.manage · ifrs.actuarial.manage ·
  // ifrs.hyperinflation.manage · ifrs.nci.manage · ifrs.xbrl.manage ·
  // ifrs.xbrl.export (the viewer template holds NONE — the disclosure
  // surfaces ride the 066 ifrs.disclosures.read key). [THE API-BATTERY
  // MIRROR CATCH OF THIS WAVE, caught at the FOUNDATION battery run
  // itself — the W-302 foundation runs the battery (unlike the 066
  // W-286, whose mirror lag rode undetected until the W-288/W-298
  // batteries): the CLI was green 503 = 503 while this copy still read
  // the 494-era union — the W-134 mirror class, fixed in the same
  // increment, never a latent lag.]
  join(process.cwd(), "migrations", "0265_ifrs_ownership_grants.sql"),
  // PHASE-068 (W-319 — T-01, the foundation wave, dated 2026-12-21):
  // 0270 seeds the NINE accrual & recurring-commerce keys (matrix
  // §3.44; 503 → 512) — accounting.schedules.manage ·
  // accounting.schedules.post · accounting.accruals.manage ·
  // sales.recurring.manage · sales.standing-orders.manage ·
  // sales.subscriptions.manage · sales.usage.manage ·
  // sales.contract-balances.read · accounting.allocation.read. Role
  // grants: the owner template holds ALL NINE; the accountant ALL
  // NINE (no SoD key this family — the posting rides the standing
  // accounting keys); the sales template the FOUR sales.* manage
  // keys (the matrix sales.commissions.manage namespace precedent);
  // the viewer template the TWO read keys (the 066
  // ifrs.disclosures.read precedent class). The SAME-increment copy
  // extension (the W-134 mirror class carried by construction: the
  // CLI's copy and this spec's copy extend in the same change, never
  // a re-learned lesson).
  join(process.cwd(), "migrations", "0270_accrual_recurring_grants.sql"),
] as const;

const matrixMarkdown = readFileSync(MATRIX_PATH, "utf8");
const seedSql = SEED_PATHS.map((path) => readFileSync(path, "utf8")).join("\n");

describe("permissions drift checker (PHASE-003 T2)", () => {
  it("parses §3 of the matrix: compact rows expand, non-catalog sections excluded", () => {
    const keys = parseMatrixKeys(matrixMarkdown);
    // Compact-row expansion (§3.2): `.create` continues the previous full key.
    expect(keys).toContain("sales.quotations.view");
    expect(keys).toContain("sales.quotations.convert");
    // Two-segment keys (§3.6/§3.8) survive the expansion rules.
    expect(keys).toContain("partners.view");
    expect(keys).toContain("files.upload");
    expect(keys).toContain("audit.view");
    // Money-in/money-out keys live under the treasury section (§3.4).
    expect(keys).toContain("sales.receipts.approve");
    expect(keys).toContain("purchasing.payments.create");
    // §6 portal keys are NOT part of the seeded catalog (PHASE-022).
    expect(keys).not.toContain("portal.account.view");
    // v2.0 modules parsed from their §3.11–3.15 sections.
    expect(keys).toContain("consolidation.eliminations.post");
    expect(keys).toContain("payroll.runs.approve");
  });

  it("seed parses to the same key shape as the matrix", () => {
    const seedKeys = parseSeedKeys(seedSql);
    expect(seedKeys.length).toBeGreaterThan(150);
    for (const key of seedKeys) {
      // 2–4 segments: the PHASE-013 reports catalog uses the 4-segment
      // `reports.<domain>.<subject>.read` shape (matrix §3.9).
      expect(key).toMatch(/^[a-z][a-z0-9_-]*(\.[a-z][a-z0-9_-]*){1,3}$/);
    }
  });

  it("current docs ↔ seed is drift-free (matrix §9.1 CI contract)", () => {
    // The seed side is the UNION of permission-seeding migrations (the
    // checker's main() does the same — 0004 base + 0024 pos.* + 0025
    // automotive/distribution + 0029 sync re-assertions + 0035 commerce).
    const seedSql = SEED_PATHS.map((path) => readFileSync(path, "utf8")).join("\n");
    const result = diffDrift(parseMatrixKeys(matrixMarkdown), parseSeedKeys(seedSql));
    expect(result.missingInSeed).toEqual([]);
    expect(result.unknownInSeed).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it("negative fixture: a key present in the matrix but missing from the seed fails", () => {
    const seedKeys = parseSeedKeys(seedSql).filter((key) => key !== "audit.view");
    const result = diffDrift(parseMatrixKeys(matrixMarkdown), seedKeys);
    expect(result.ok).toBe(false);
    expect(result.missingInSeed).toContain("audit.view");
  });

  it("negative fixture: a seeded key absent from the matrix fails", () => {
    const seedKeys = [...parseSeedKeys(seedSql), "identity.users.hack"];
    const result = diffDrift(parseMatrixKeys(matrixMarkdown), seedKeys);
    expect(result.ok).toBe(false);
    expect(result.unknownInSeed).toContain("identity.users.hack");
  });
});
