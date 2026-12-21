import { beforeAll, describe, expect, it } from "vitest";

import { ensureTestDb, seedTenants, superuserClient } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import {
  insertCost,
  insertInteraction,
  insertSuggestion,
  reviewSuggestion,
  upsertSettings,
} from "../../modules/ai/infrastructure/ai.store";
import { AiActivityQueriesService } from "../../modules/reporting/registry/ai/activity-queries";
import { fullContext, newRunService, ALL_KNOWN_PERMISSIONS } from "../reporting/fixtures";
import { REPORT_CONTRACTS } from "../../modules/reporting/registry";
import { validateRegistry } from "../../modules/reporting/registry/runtime";

/**
 * PHASE-064 (W-263 — T-15, dated 2026-12-18) · `activity-report.db.spec` —
 * THE TENANT-ADMIN REVIEW'S OWN ACCEPTANCE (the master plan's D-11 review
 * plane, proven through the REAL report engine on a real PostgreSQL 16 at
 * the migrated head): "`ai.activity-report` renders the tenant's AI
 * interactions, suggestions, and cost over a period, gated by
 * ai.audit.view".
 *
 * - S1 THE REGISTRATION: the contract validates against the boot rule's
 *   known-permission catalog (registry 159 → 160; the §13 window 62 → 63 —
 *   the ai data-source module registers at T-15's wave per the master
 *   plan §0b's own letter; the boot check's phase-readiness arm accepts
 *   the ai module's 63 ≤ 63);
 * - S2 THE ACCEPTANCE RUN: a fresh fixture tenant (the next free id class
 *   640e0000 — checked unused) with the three registers seeded through
 *   the REAL stores (upsertSettings opt-in + insertInteraction +
 *   insertCost + insertSuggestion + the store's own reviewSuggestion act),
 *   then the report run through the REAL RunService — SUCCEEDED, the
 *   rows carrying the seeded interactions'/cost figures per feature
 *   (all folds the SQL's own), the totals' money folds Decimal-exact
 *   strings;
 * - S3 THE PERIOD FILTER: an interaction seeded BEFORE dateFrom (with its
 *   out-of-window cost line) and one seeded AFTER dateTo never appear —
 *   their features are absent from the rows and the in-window count
 *   excludes them (the created_at window AND the period window both
 *   proven; the backdated rows ride the migrate-role INSERT — the
 *   append-only ledger has no update path, the fixture's only way to
 *   place a row outside the window, disclosed here);
 * - S4 THE PERMISSION FLOOR: a session WITHOUT ai.audit.view is refused
 *   at the run seam (the contract's own requiredPermission);
 * - S5 THE DISPOSITION LAW: every seeded interaction's disposition sits
 *   in the 0233 closed set — the raw read proves it directly and the
 *   rendered run's block-on-fail assertion PASSes (with the cost-tie's
 *   compared values pinned).
 */

const TENANT_AI = "640e0000-0000-4000-8000-000000000001";
const AI_ACTOR = "640e0000-0000-4000-8000-000000000002";
const AI_ACTOR_EMAIL = "ai-activity-actor@testerp.local";

/** The before-dateFrom interaction (June 2025) + its out-of-window cost line. */
const OUT_BEFORE_INTERACTION = "640e0000-0000-4000-8000-0000000000b1";
const OUT_BEFORE_COST = "640e0000-0000-4000-8000-0000000000b2";
/** The after-dateTo interaction (June 2027) + its out-of-window cost line. */
const OUT_AFTER_INTERACTION = "640e0000-0000-4000-8000-0000000000c1";
const OUT_AFTER_COST = "640e0000-0000-4000-8000-0000000000c2";

const runs = newRunService();
const queries = new AiActivityQueriesService();

/** The tests' window, derived from the clock (the registers' created_at is
 * the seeding moment — a fixed date would break the moment the clock
 * leaves it; the money figures stay fixed strings regardless). */
const NOW = new Date();
const MONTH_START = `${NOW.getUTCFullYear()}-${String(NOW.getUTCMonth() + 1).padStart(2, "0")}-01`;
const DAY_AFTER_TOMORROW = new Date(NOW.getTime() + 2 * 86_400_000).toISOString().slice(0, 10);

/** The 0233 closed set (ck_ai_interactions_disposition_values). */
const CLOSED_DISPOSITIONS = new Set([
  "answered",
  "refused",
  "error",
  "staged",
  "suggested",
  "skipped",
]);

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  await seedTenants(su as never);
  // The fixture tenant — USD base (the cost ledger's own currency, so the
  // report's base-currency presentation is the figures' own currency).
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant AI Activity (test)', 'مستأجر نشاط الذكاء (فحص)', 'USD', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_AI],
  );
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, $2, 'AI Activity Actor', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [AI_ACTOR, AI_ACTOR_EMAIL],
  );
  // THE OUT-OF-WINDOW PROBE PAIR (S3's arms): the append-only ledgers have
  // no update path, so the migrate-role INSERT is the only way to place a
  // row outside the run window — one interaction BEFORE dateFrom (June
  // 2025, with its own-period cost line) + one AFTER dateTo (June 2027).
  await su.query(
    `INSERT INTO ai_interactions (id, tenant_id, actor_user_id, feature, provider_id,
        model, prompt_tokens, completion_tokens, disposition, duration_ms, created_at)
     VALUES ($1, $2, $3, 'copilot-archive', 'scripted', 'probe-old', 10, 5, 'answered', 40,
             '2025-06-15T10:00:00Z'),
            ($4, $2, $3, 'copilot-future', 'scripted', 'probe-future', 20, 8, 'answered', 50,
             '2027-06-15T10:00:00Z')
     ON CONFLICT (id) DO NOTHING`,
    [OUT_BEFORE_INTERACTION, TENANT_AI, AI_ACTOR, OUT_AFTER_INTERACTION],
  );
  await su.query(
    `INSERT INTO ai_cost_ledgers (id, tenant_id, ai_interaction_id, feature, provider_id,
        model, input_tokens, output_tokens, cost_amount, currency_code, period_start)
     VALUES ($1, $2, $3, 'copilot-archive', 'scripted', 'probe-old', 10, 5, 0.0310, 'USD', '2025-06-01'),
            ($4, $2, $5, 'copilot-future', 'scripted', 'probe-future', 20, 8, 0.0420, 'USD', '2027-06-01')
     ON CONFLICT (id) DO NOTHING`,
    [OUT_BEFORE_COST, TENANT_AI, OUT_BEFORE_INTERACTION, OUT_AFTER_COST, OUT_AFTER_INTERACTION],
  );
  await su.end();

  // THE IN-WINDOW SEEDS — through the REAL stores: the owner's opt-in +
  // five recorded calls (copilot ×2 · ocr ×1 · narration ×1 · voice ×1,
  // every disposition inside the 0233 closed set) each with its cost line
  // at the current period + the two staged suggestions (one reviewed
  // through the store's own review-pair act).
  await withTenant(TENANT_AI, async () => {
    await upsertSettings({
      optIn: true,
      providerId: "scripted",
      providerConfig: { model: "probe" },
      monthlyCostCap: "100.0000",
      alertThresholdPct: "80.00",
      costCurrency: "USD",
      note: null,
      noteAr: null,
    });

    const copilotAnswered = await insertInteraction({
      actorUserId: AI_ACTOR,
      feature: "copilot",
      providerId: "scripted",
      model: "probe-copilot",
      promptTokens: 330,
      completionTokens: 36,
      toolCalls: [],
      outcome: { question: "رصيد الأستاذ العام؟", tools: ["gl_balance"] },
      disposition: "answered",
      durationMs: 1200,
    });
    await insertCost({
      interactionId: copilotAnswered,
      feature: "copilot",
      providerId: "scripted",
      model: "probe-copilot",
      inputTokens: 330,
      outputTokens: 36,
      costAmount: "0.0007",
      currencyCode: "USD",
      periodStart: MONTH_START,
    });

    const copilotRefused = await insertInteraction({
      actorUserId: AI_ACTOR,
      feature: "copilot",
      providerId: "scripted",
      model: "probe-copilot",
      promptTokens: 210,
      completionTokens: 48,
      toolCalls: [],
      outcome: { question: "ما أفضل استثمار؟", tools: [] },
      disposition: "refused",
      durationMs: 300,
    });
    await insertCost({
      interactionId: copilotRefused,
      feature: "copilot",
      providerId: "scripted",
      model: "probe-copilot",
      inputTokens: 210,
      outputTokens: 48,
      costAmount: "0.0004",
      currencyCode: "USD",
      periodStart: MONTH_START,
    });

    const ocrStaged = await insertInteraction({
      actorUserId: AI_ACTOR,
      feature: "ocr",
      providerId: "scripted",
      model: "probe-ocr",
      promptTokens: null,
      completionTokens: 850,
      toolCalls: [],
      outcome: { invoice: "INV-2026-118", confidence: 0.82 },
      disposition: "staged",
      durationMs: 900,
    });
    await insertCost({
      interactionId: ocrStaged,
      feature: "ocr",
      providerId: "scripted",
      model: "probe-ocr",
      inputTokens: 0,
      outputTokens: 850,
      costAmount: "0.0125",
      currencyCode: "USD",
      periodStart: MONTH_START,
    });

    const narrationAnswered = await insertInteraction({
      actorUserId: AI_ACTOR,
      feature: "narration",
      providerId: "scripted",
      model: "probe-narration",
      promptTokens: 180,
      completionTokens: 35,
      toolCalls: [],
      outcome: { reportKey: "financial.trial-balance" },
      disposition: "answered",
      durationMs: 640,
    });
    await insertCost({
      interactionId: narrationAnswered,
      feature: "narration",
      providerId: "scripted",
      model: "probe-narration",
      inputTokens: 180,
      outputTokens: 35,
      costAmount: "0.0005",
      currencyCode: "USD",
      periodStart: MONTH_START,
    });

    const voiceAnswered = await insertInteraction({
      actorUserId: AI_ACTOR,
      feature: "voice",
      providerId: "scripted",
      model: "probe-voice",
      promptTokens: 120,
      completionTokens: 60,
      toolCalls: [],
      outcome: { locale: "ar", mimeType: "audio/webm", textLength: 28 },
      disposition: "answered",
      durationMs: 2100,
    });
    await insertCost({
      interactionId: voiceAnswered,
      feature: "voice",
      providerId: "scripted",
      model: "probe-voice",
      inputTokens: 120,
      outputTokens: 60,
      costAmount: "0.0025",
      currencyCode: "USD",
      periodStart: MONTH_START,
    });

    await insertSuggestion({
      type: "ocr_invoice_draft",
      payload: { invoice: "INV-2026-118", grossTotal: "1200.0000" },
      status: "pending",
      confidence: 0.82,
      targetEntityType: "supplier_invoice",
      targetEntityId: null,
      aiInteractionId: ocrStaged,
      source: "inline",
    });
    const glSuggestion = await insertSuggestion({
      type: "gl_account",
      payload: { accountId: "5100", reason: "historical pattern" },
      status: "pending",
      confidence: 0.75,
      targetEntityType: "journal_line",
      targetEntityId: null,
      aiInteractionId: null,
      source: "inline",
    });
    // The review-pair act — the store's own transition (pending → accepted,
    // reviewed_by + reviewed_at landing together).
    await reviewSuggestion(glSuggestion.id, {
      status: "accepted",
      reviewedBy: AI_ACTOR,
      note: "correct account",
    });
  });
});

describe("PHASE-064 W-263 — the ai activity-report registration + acceptance", () => {
  it("S1 — the registry 159 → 160: the contract validates against the boot rule's known-permission catalog (ai.audit.view present; the window 62 → 63 — the ai data-source module registers)", () => {
    const result = validateRegistry([...REPORT_CONTRACTS], {
      knownPermissions: ALL_KNOWN_PERMISSIONS,
    });
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.count).toBe(177)  // PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21): 174 → 177 (+3 accrual & recurring-commerce: accounting.deferred-prepaid-balances · sales.recurring-billing-register · sales.rpo-disclosure — the THREE 068 data-source modules register at their own consecutive slots 76…78, the window 75 → 78 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-067 (W-312 — T-11, dated 2026-12-20): 169 → 174 (+5 ifrs ownership disclosure: ifrs.combination-note · ifrs.sbp.expense · ifrs.db-plan-position · ifrs.nci.statement · ifrs.xbrl.validation — the FIVE 067 ifrs data-source modules register at their own consecutive slots 71…75, the window 70 → 75 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-066 (W-295 — T-09, dated 2026-12-19): 164 → 169 (+5 ifrs disclosure: ifrs.related-party-disclosure · ifrs.provision-movements · ifrs.impairment-summary · ifrs.going-concern · ifrs.ecl-matrix — the FIVE ifrs data-source modules register at 66…70, the window 65 → 70; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment); // PHASE-065 (W-282, dated 2026-12-18): re-anchored 160 → 164 — the four growth report contracts (W-274/W-275: growth.revenue-overview · growth.churn-cohorts · growth.feature-adoption · growth.customer-health), the W-189 all-pin-sites law honored at the gates wave // PHASE-064 (W-263 — T-15, dated 2026-12-18): 159 → 160 (+1 ai: ai.activity-report — the ai data-source module registers; the window 62 → 63) — ALL PIN SITES TOGETHER at the wave, the W-241 law; this reader's copy extended in the SAME increment
    const contract = REPORT_CONTRACTS.find((row) => row.id === "ai.activity-report");
    expect(contract).toBeDefined();
    expect(contract!.requiredPermission).toBe("ai.audit.view");
    expect(contract!.category).toBe("ai");
    // The boot check's phase-readiness arm accepted the ai module
    // (MODULE_DATA_PHASE.ai = 63 ≤ the window 63) — the validation above
    // would have refused the contract otherwise.
    expect(contract!.dataSources[0]!.module).toBe("ai");
    expect(contract!.dataSources[0]!.tables).toEqual([
      "ai_interactions",
      "ai_suggestions",
      "ai_cost_ledgers",
    ]);
  });

  it("S2 — THE ACCEPTANCE RUN: the report renders the seeded interactions/cost per feature through the REAL RunService (the SQL's own folds, the totals' money Decimal-exact strings)", async () => {
    const outcome = await withTenant(TENANT_AI, () =>
      runs.run({
        reportKey: "ai.activity-report",
        params: { dateFrom: MONTH_START, dateTo: DAY_AFTER_TOMORROW, locale: "en" },
        ctx: fullContext(TENANT_AI, { userId: AI_ACTOR, baseCurrency: "USD" }),
      }),
    );
    expect(outcome.status).toBe("SUCCEEDED");
    const result = outcome.result as unknown as {
      groups: { key: string }[];
      rows: { key: string; groupKey: string; values: Record<string, string | number | null> }[];
      totals: { id: string; amount: string }[];
      assertions: { id: string; status: string }[];
    };
    // Four in-window (feature, period) folds — every figure the SQL's own.
    expect(result.rows).toHaveLength(4);
    expect(result.groups.map((group) => group.key)).toEqual(["copilot", "narration", "ocr", "voice"]);
    const copilot = result.rows.find((row) => row.values.feature === "copilot")!;
    expect(copilot.groupKey).toBe("copilot");
    expect(copilot.values.periodStart).toBe(MONTH_START);
    expect(copilot.values.calls).toBe(2);
    expect(copilot.values.tokensIn).toBe(540);
    expect(copilot.values.tokensOut).toBe(84);
    expect(copilot.values.costAmount).toBe("0.0011");
    expect(result.rows.find((row) => row.values.feature === "narration")!.values).toMatchObject({
      calls: 1,
      tokensIn: 180,
      tokensOut: 35,
      costAmount: "0.0005",
    });
    expect(result.rows.find((row) => row.values.feature === "ocr")!.values).toMatchObject({
      calls: 1,
      tokensIn: 0,
      tokensOut: 850,
      costAmount: "0.0125",
    });
    expect(result.rows.find((row) => row.values.feature === "voice")!.values).toMatchObject({
      calls: 1,
      tokensIn: 120,
      tokensOut: 60,
      costAmount: "0.0025",
    });
    // The totals: the FULL in-window interaction count (the out-of-window
    // probe rows excluded), the rendered suggestions, the Σ folds, and the
    // money grand total as the Decimal-exact 4-dp string.
    expect(result.totals.find((t) => t.id === "interactions-total")!.amount).toBe("5");
    expect(result.totals.find((t) => t.id === "suggestions-rendered")!.amount).toBe("2");
    expect(result.totals.find((t) => t.id === "calls-total")!.amount).toBe("5");
    expect(result.totals.find((t) => t.id === "tokens-in-total")!.amount).toBe("840");
    expect(result.totals.find((t) => t.id === "tokens-out-total")!.amount).toBe("1029");
    expect(result.totals.find((t) => t.id === "cost-grand-total")!.amount).toBe("0.0166");
    expect(result.assertions.every((a) => a.status === "PASS")).toBe(true);
  });

  it("S3 — the period filter: an interaction outside the window never appears — the before-dateFrom and after-dateTo rows' features are absent from the rows and excluded from the count", async () => {
    const outcome = await withTenant(TENANT_AI, () =>
      runs.run({
        reportKey: "ai.activity-report",
        params: { dateFrom: MONTH_START, dateTo: DAY_AFTER_TOMORROW, locale: "en" },
        ctx: fullContext(TENANT_AI, { userId: AI_ACTOR, baseCurrency: "USD" }),
      }),
    );
    expect(outcome.status).toBe("SUCCEEDED");
    const result = outcome.result as unknown as {
      rows: { values: Record<string, string | number | null> }[];
      totals: { id: string; amount: string }[];
      assertions: { id: string; status: string }[];
    };
    // The out-of-window probe pair (created_at June 2025 / June 2027, cost
    // periods 2025-06 / 2027-06) never renders — neither feature appears.
    const features = result.rows.map((row) => row.values.feature);
    expect(features).not.toContain("copilot-archive");
    expect(features).not.toContain("copilot-future");
    expect(features).toEqual(["copilot", "narration", "ocr", "voice"]);
    // The FULL in-window count excludes both probes (5 of 7 recorded).
    expect(result.totals.find((t) => t.id === "interactions-total")!.amount).toBe("5");
    expect(result.totals.find((t) => t.id === "cost-grand-total")!.amount).toBe("0.0166");
    expect(result.assertions.every((a) => a.status === "PASS")).toBe(true);
  });

  it("S4 — the permission floor: a session without ai.audit.view is refused at the run seam (the contract's own requiredPermission)", async () => {
    await expect(
      withTenant(TENANT_AI, () =>
        runs.run({
          reportKey: "ai.activity-report",
          params: { dateFrom: MONTH_START, dateTo: DAY_AFTER_TOMORROW, locale: "en" },
          ctx: fullContext(TENANT_AI, {
            userId: AI_ACTOR,
            baseCurrency: "USD",
            permissions: new Set(["reporting.reports.run"]),
          }),
        }),
      ),
    ).rejects.toThrow(/ai\.audit\.view/);
  });

  it("S5 — THE DISPOSITION LAW: every seeded interaction's disposition sits in the 0233 closed set (the raw read proven directly + the rendered run's block-on-fail assertion PASSing)", async () => {
    // The raw read — the register's own rows, every disposition in the
    // closed vocabulary {answered, refused, error, staged, suggested,
    // skipped}.
    const read = await withTenant(TENANT_AI, () =>
      queries.aiActivityQueries({ dateFrom: MONTH_START, dateTo: DAY_AFTER_TOMORROW }),
    );
    expect(read.interactions.count).toBe(5);
    expect(read.interactions.rows).toHaveLength(5);
    for (const row of read.interactions.rows) {
      expect(CLOSED_DISPOSITIONS.has(row.disposition), `disposition ${row.disposition}`).toBe(true);
    }
    // The staged suggestions render with the review pair (the accepted
    // gl_account row carries the reviewer; the ocr draft stays pending).
    const accepted = read.suggestions.find((row) => row.type === "gl_account")!;
    expect(accepted.status).toBe("accepted");
    expect(accepted.reviewedBy).toBe(AI_ACTOR);
    expect(read.suggestions.find((row) => row.type === "ocr_invoice_draft")!.status).toBe("pending");

    // The rendered run's own block-on-fail laws: the disposition
    // vocabulary over the read rows + the cost tie's compared values.
    const outcome = await withTenant(TENANT_AI, () =>
      runs.run({
        reportKey: "ai.activity-report",
        params: { dateFrom: MONTH_START, dateTo: DAY_AFTER_TOMORROW, locale: "ar" },
        ctx: fullContext(TENANT_AI, { userId: AI_ACTOR, baseCurrency: "USD" }),
      }),
    );
    expect(outcome.status).toBe("SUCCEEDED");
    const result = outcome.result as unknown as {
      totals: { id: string; amount: string }[];
      assertions: { id: string; status: string; compared?: { left: string; right: string } }[];
    };
    const disposition = result.assertions.find((a) => a.id === "ai.disposition-vocabulary")!;
    expect(disposition.status).toBe("PASS");
    const tie = result.assertions.find((a) => a.id === "ai.cost-tie")!;
    expect(tie.status).toBe("PASS");
    expect(tie.compared).toEqual({ left: "0.0166", right: "0.0166" });
    expect(result.totals.find((t) => t.id === "cost-grand-total")!.amount).toBe("0.0166");
  });
});
