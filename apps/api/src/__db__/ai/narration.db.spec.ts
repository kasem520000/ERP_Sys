import { beforeAll, describe, expect, it } from "vitest";
import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, superuserClient } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { NarrationService } from "../../modules/ai/application/narration-service";
import { AiSettingsService } from "../../modules/ai/application/ai-settings-service";
import { AiUsageService } from "../../modules/ai/application/ai-usage-service";
import { ScriptedModelAdapter } from "../../modules/ai/application/model-adapters/scripted-adapter";
import { OutboxService } from "../../modules/communication/application/outbox/outbox-service";
import { TemplateService } from "../../modules/communication/application/template-service";
import {
  AiNarrationSourceUnsupportedError,
  AiNotOptedInError,
} from "../../modules/ai/domain/ai-errors";
import * as store from "../../modules/ai/infrastructure/ai.store";

/**
 * PHASE-064 (W-261 — T-13) · `narration.db.spec` — THE NARRATION
 * FAMILY over the REAL substrate (the master plan's D-08; the phase
 * doc §2 item 4 + DF-32 + PP-16 + acceptance #9):
 *
 * - (i) THE PP-16 ENTRY NARRATIVE: a REAL posted entry (the REAL
 *   PostingService, sourceType sales_invoice) + the REAL source-doc
 *   fact read (the sales_invoices row + the customer's own name) →
 *   the scripted adapter's paragraph + ONE audited ai_interactions
 *   row (feature "narration", the outcome's entryId + sourceType) +
 *   ONE ai_cost_ledgers row (a narration IS a model call — INV-045
 *   clauses (3)+(4), unlike the W-256…W-260 deterministic substrate).
 * - (ii) THE REPORT NARRATION (DF-32): a REAL completed trial-balance
 *   run through the REAL RunService (the stored envelope — you
 *   narrate what you saw) → the paragraph + the interaction/cost pair
 *   carrying the reportKey + runId.
 * - (iii) THE FAIL-CLOSED NEGATIVE: the SAME tenant BEFORE the
 *   opt-in (no ai_settings row — the fail-closed default OFF) → the
 *   typed AiNotOptedInError + ZERO rows (nothing was spent).
 * - (iv) THE UNSUPPORTED-SOURCE NEGATIVE: an entry whose sourceType
 *   rides outside the closed core-financial set → the typed
 *   AiNarrationSourceUnsupportedError (never a guessed narrative;
 *   the PP-08 floor stays beneath) + ZERO rows.
 */
const TENANT_NA = "640c0000-0000-4000-8000-000000000001";
const NA_ACTOR = "640c0000-0000-4000-8000-000000000064";
const NA_CUSTOMER = "640c0000-0000-4000-8000-0000000000c1";
const NA_INVOICE = "640c0000-0000-4000-8000-0000000000d1";

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());

const settings = new AiSettingsService(audit);
const usage = new AiUsageService(settings, {} as OutboxService, {} as TemplateService);
const narration = new NarrationService(settings, usage);

/** The tests' provider (the D-03 law): a scripted adapter whose
 * single turn echoes the fixture paragraph. */
const scriptedAdapter = new ScriptedModelAdapter(
  [
    {
      content: "وُجد هذا القيد لترحيل فاتورة البيع SI-0001 بقيمة إجمالية 115.0000 ريال، حيث مُدّن حساب الذمم ومُدّائ حساب الإيراد.",
      finishReason: "stop",
      usage: { promptTokens: 180, completionTokens: 35 },
    },
  ],
  "scripted-narration",
);

let suClient: Awaited<ReturnType<typeof superuserClient>>;
let entryId = "";
let runId = "";
let arControlId = "";
let revenueGlId = "";

beforeAll(async () => {
  ensureTestDb();
  suClient = await superuserClient();
  await suClient.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'AI Narration (test)', 'السرد الذكي (فحص)', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_NA],
  );
  await suClient.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, 'narration-actor@testerp.local', 'AI Narration Actor', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [NA_ACTOR],
  );

  await withTenant(TENANT_NA, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics, insertBranch } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    const { findAccountByCode, findActivePurpose } = await import(
      "../../modules/accounting/infrastructure/accounting.store"
    );
    const ar = await findActivePurpose("AR_CONTROL");
    const revenue = await findAccountByCode("4100");
    if (ar === undefined || revenue === undefined) {
      throw new Error("NA fixture purposes/accounts missing");
    }
    arControlId = ar.accountId;
    revenueGlId = revenue.id;

    await insertBranch({
      code: "NA-HQ",
      name: "NA Headquarters",
      nameAr: "المركز الرئيسي",
      address: null,
    });

    await suClient.query(
      `INSERT INTO partners (id, tenant_id, kind, code, name, name_ar, status) VALUES
         ($1, $2, 'CUSTOMER', 'NA-CUST-1', 'Unit Trading Co', 'شركة الوحدة للتجارة', 'ACTIVE')
       ON CONFLICT (id, tenant_id) DO NOTHING`,
      [NA_CUSTOMER, TENANT_NA],
    );

    // The fiscal year + the periods (the postings' own floor).
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(audit);
    await periods.createYear(NA_ACTOR, {
      name: "NA-FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });

    // THE SOURCE DOCUMENT: the sales invoice the entry rides (the
    // PP-16 ground truth — the read arm resolves its OWN fields). Both
    // the branch read AND the insert ride the AMBIENT tenant
    // transaction (the superuser connection can neither SEE the
    // uncommitted branch row nor satisfy the FK against it — the
    // W-259 su-plane FK-blindness precedent).
    const { requireTenantContext } = await import("../../infra/db/tenant-context");
    const { sql } = await import("drizzle-orm");
    const ambient = requireTenantContext().tx!;
    const branchRows = (await ambient.execute(sql`
      SELECT id FROM branches WHERE tenant_id = ${TENANT_NA} AND code = 'NA-HQ' LIMIT 1
    `)) as unknown as { rows: { id: string }[] };
    const branchId = branchRows.rows[0]!.id;
    await ambient.execute(sql`
      INSERT INTO sales_invoices (id, tenant_id, branch_id, customer_id, kind, invoice_no,
          invoice_date, due_date, currency_code, status, total_net, total_tax, total_gross)
      VALUES (${NA_INVOICE}, ${TENANT_NA}, ${branchId}, ${NA_CUSTOMER}, 'CREDIT', 'SI-0001',
          '2026-12-05', '2026-12-19', 'SAR', 'APPROVED', 100.0000, 15.0000, 115.0000)
      ON CONFLICT (id, tenant_id) DO NOTHING
    `);

    // THE POSTED ENTRY through the REAL PostingService (sourceType
    // sales_invoice — the PP-16 chain's own anchor).
    await posting.post({
      source: { docType: "sales_invoice", docId: NA_INVOICE, operation: "post" },
      entryDate: "2026-12-05",
      description: { en: "SI-0001 posting", ar: "ترحيل فاتورة SI-0001" },
      currency: "SAR",
      lines: [
        { accountId: arControlId, direction: "DEBIT", amount: "115.0000", partnerId: NA_CUSTOMER },
        { accountId: revenueGlId, direction: "CREDIT", amount: "115.0000" },
      ],
    });
    // THE REPORT RUN through the REAL RunService (the REAL registry
    // + the stored envelope — the narration's own subject).
    const { newRunService, fullContext } = await import("../reporting/fixtures");
    const outcome = await newRunService().run({
      reportKey: "financial.trial-balance",
      params: { dateFrom: "2026-01-01", dateTo: "2026-12-31", locale: "en" },
      ctx: fullContext(TENANT_NA),
    });
    if (outcome.status !== "SUCCEEDED" || outcome.result === undefined) {
      throw new Error(`NA fixture report run failed: ${outcome.status}`);
    }
    runId = outcome.result.runId;
  });

  // Resolve the posted entry's id (the posting's own stored row — the
  // narration's subject read).
  const entryRow = await suClient.query<{ id: string }>(
    `SELECT id FROM journal_entries WHERE tenant_id = $1 AND source_type = 'sales_invoice'
       AND source_id = $2 AND operation = 'post' LIMIT 1`,
    [TENANT_NA, NA_INVOICE],
  );
  entryId = entryRow.rows[0]!.id;
}, 240_000);

describe("PHASE-064 W-261 — the narration family over the REAL substrate", () => {
  it("(i) THE PP-16 ENTRY NARRATIVE: the source-doc facts feed the adapter; ONE interaction + ONE cost row (feature narration — a model call)", async () => {
    // (a) THE FAIL-CLOSED FLOOR FIRST: the same tenant BEFORE the
    // opt-in — the typed refusal, ZERO rows (nothing was spent).
    await expect(
      withTenant(TENANT_NA, () =>
        narration.narrateEntry({ actorId: NA_ACTOR, entryId, locale: "ar" }),
      ),
    ).rejects.toBeInstanceOf(AiNotOptedInError);
    let su = await superuserClient();
    const rows = await su.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM ai_interactions WHERE tenant_id = $1`,
      [TENANT_NA],
    );
    expect(rows.rows[0]?.n).toBe("0");

    // (b) THE OPT-IN (the tenant's own settings row — INV-045's
    // clause-1 floor flips by the owner's act, never by a default).
    await withTenant(TENANT_NA, () =>
      store.upsertSettings({
        optIn: true,
        providerId: "scripted",
        providerConfig: {
          model: "scripted-narration",
          inputCostPer1kTokens: "0.0015",
          outputCostPer1kTokens: "0.006",
        },
        monthlyCostCap: "100.0000",
        alertThresholdPct: "80.00",
        costCurrency: "USD",
        note: null,
        noteAr: null,
      }),
    );

    // (c) THE ENTRY NARRATIVE: the scripted adapter's paragraph + the
    // audited + cost-accounted record.
    const result = await withTenant(TENANT_NA, () =>
      narration.narrateEntry({ actorId: NA_ACTOR, entryId, locale: "ar" }, scriptedAdapter),
    );
    expect(result.narration).toContain("SI-0001");
    expect(result.narration).toContain("115.0000");
    expect(result.labelAr).toBe("سرد مولَّد");
    expect(result.labelEn).toBe("Generated narration");
    expect(result.subject).toBe("sales_invoice");

    su = await superuserClient();
    const interactions = await su.query<{
      feature: string;
      disposition: string;
      outcome: Record<string, unknown>;
      prompt_tokens: number;
      completion_tokens: number;
    }>(
      `SELECT feature, disposition, outcome, prompt_tokens, completion_tokens
         FROM ai_interactions WHERE tenant_id = $1 ORDER BY created_at`,
      [TENANT_NA],
    );
    expect(interactions.rows).toHaveLength(1);
    expect(interactions.rows[0]?.feature).toBe("narration");
    expect(interactions.rows[0]?.disposition).toBe("answered");
    expect(interactions.rows[0]?.outcome).toEqual({
      entryId,
      sourceType: "sales_invoice",
    });
    expect(interactions.rows[0]?.prompt_tokens).toBe(180);
    expect(interactions.rows[0]?.completion_tokens).toBe(35);
    const costs = await su.query<{ feature: string; cost_amount: string; currency_code: string }>(
      `SELECT feature, cost_amount::text, currency_code FROM ai_cost_ledgers WHERE tenant_id = $1`,
      [TENANT_NA],
    );
    expect(costs.rows).toHaveLength(1);
    expect(costs.rows[0]?.feature).toBe("narration");
    // (180/1000 × 0.0015) + (35/1000 × 0.006) = 0.000485 → 4dp.
    expect(costs.rows[0]?.cost_amount).toBe("0.0005");
    expect(costs.rows[0]?.currency_code).toBe("USD");
    // THE ADVISORY LAW: the narration wrote NO journal line of its
    // own (the fixture's own 2-line entry is the whole journal).
    const lines = await su.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM journal_lines WHERE tenant_id = $1`,
      [TENANT_NA],
    );
    expect(lines.rows[0]?.n).toBe("2");
    await su.end();
  });

  it("(ii) THE REPORT NARRATION (DF-32): the REAL completed trial-balance run's own envelope feeds the adapter; the interaction carries the reportKey + runId", async () => {
    const result = await withTenant(TENANT_NA, () =>
      narration.narrateReport(
        { actorId: NA_ACTOR, runId, locale: "ar" },
        new ScriptedModelAdapter(
          [
            {
              content:
                "يُظهر ميزان المراجعة للفترة حسابات الذمم والإيراد بأرصدة متوازنة بإجمالي 115.0000 ريال لكل جانب.",
              finishReason: "stop",
              usage: { promptTokens: 150, completionTokens: 30 },
            },
          ],
          "scripted-narration",
        ),
      ),
    );
    expect(result.subject).toBe("financial.trial-balance");
    expect(result.narration).toContain("115.0000");
    expect(result.labelAr).toBe("سرد مولَّد");

    const su = await superuserClient();
    const interactions = await su.query<{
      feature: string;
      outcome: Record<string, unknown>;
    }>(
      `SELECT feature, outcome FROM ai_interactions WHERE tenant_id = $1 ORDER BY created_at`,
      [TENANT_NA],
    );
    // The second audited row (the entry narrative was the first).
    expect(interactions.rows).toHaveLength(2);
    expect(interactions.rows[1]?.feature).toBe("narration");
    expect(interactions.rows[1]?.outcome).toEqual({
      reportKey: "financial.trial-balance",
      runId,
    });
    const costs = await su.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM ai_cost_ledgers WHERE tenant_id = $1`,
      [TENANT_NA],
    );
    expect(costs.rows[0]?.n).toBe("2");
    await su.end();
  });

  it("(iii) THE UNSUPPORTED-SOURCE NEGATIVE: an entry outside the closed core-financial set → the typed refusal (never a guessed narrative); ZERO new rows", async () => {
    // An entry posted with a docType outside the closed set (the
    // anomaly spec's own fixture class — an arbitrary engine source).
    let unsupportedEntryId = "";
    await withTenant(TENANT_NA, async () => {
      const posted = await posting.post({
        source: { docType: "na_other_engine", docId: generateUuidV7(), operation: "post" },
        entryDate: "2026-12-06",
        description: { en: "NA unsupported source", ar: "مصدر غير مدعوم" },
        currency: "SAR",
        lines: [
          { accountId: arControlId, direction: "DEBIT", amount: "10.0000", partnerId: NA_CUSTOMER },
          { accountId: revenueGlId, direction: "CREDIT", amount: "10.0000" },
        ],
      });
      unsupportedEntryId = posted.journalEntryId;
    });
    expect(unsupportedEntryId).not.toBe("");

    await expect(
      withTenant(TENANT_NA, () =>
        narration.narrateEntry(
          { actorId: NA_ACTOR, entryId: unsupportedEntryId, locale: "ar" },
          scriptedAdapter,
        ),
      ),
    ).rejects.toBeInstanceOf(AiNarrationSourceUnsupportedError);

    const su = await superuserClient();
    const interactions = await su.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM ai_interactions WHERE tenant_id = $1`,
      [TENANT_NA],
    );
    // Still the two narrated rows — the refusal spent NOTHING.
    expect(interactions.rows[0]?.n).toBe("2");
    await su.end();
  });

  it("(iv) THE SUBJECT FLOOR: an unknown run id → the typed unavailability refusal (only a completed SUCCESS narrates)", async () => {
    await expect(
      withTenant(TENANT_NA, () =>
        narration.narrateReport(
          { actorId: NA_ACTOR, runId: generateUuidV7(), locale: "ar" },
          scriptedAdapter,
        ),
      ),
    ).rejects.toBeInstanceOf(Error);
  });
});
