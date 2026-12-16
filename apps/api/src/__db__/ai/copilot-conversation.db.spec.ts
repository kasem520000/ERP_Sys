import { beforeAll, describe, expect, it } from "vitest";
import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, superuserClient } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { AuditService } from "../../modules/audit/application/audit.service";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { ProviderConfigService } from "../../modules/communication/application/provider-config.service";
import { InboxService } from "../../modules/notifications/application/inbox-service";
import { OutboxService } from "../../modules/communication/application/outbox/outbox-service";
import { TemplateService } from "../../modules/communication/application/template-service";
import { AiSettingsService } from "../../modules/ai/application/ai-settings-service";
import { AiUsageService } from "../../modules/ai/application/ai-usage-service";
import { CopilotService } from "../../modules/ai/application/copilot-service";
import { ScriptedModelAdapter, type ScriptedTurn } from "../../modules/ai/application/model-adapters/scripted-adapter";

/**
 * PHASE-064 (W-252 — T-04) · `copilot-conversation.db.spec` — THE COPILOT
 * CONVERSATION over the REAL services + the REAL data (the single-authority
 * law: the tool loop executes the whitelisted tools over the SAME query
 * surfaces the report contracts ride), the model adapter INJECTED as a
 * scripted fixture (the adapterOverride seam — the D-03 two-provider law:
 * the provider is data; the scripted adapter IS the tenant's configured
 * provider here):
 *
 * - (i) THE GOLDEN ARABIC QUESTION «ما رصيد الأستاذ العام؟» — the scripted
 *   first turn requests gl_balance → the tool executes over the REAL
 *   posted journal entry → the scripted second turn composes the answer →
 *   the sources carry the trial-balance drill-down link + the
 *   ai_interactions row recorded (disposition "answered", the tools
 *   array, the question outcome) + the ai_cost_ledgers row landed.
 * - (ii) THE OUT-OF-COVERAGE REFUSAL — a text-only scripted turn →
 *   disposition "refused", NO data in the answer (acceptance #4's
 *   refusal law: every answer is tool-backed).
 * - (iii) THE PERMISSION NEGATIVE (acceptance #2's answer-path arm) — an
 *   identity WITHOUT sales.statements.read asks for a customer statement
 *   → the scripted turn requests customer_statement → the answer REFUSES
 *   and the answer text contains NO customer name and NO balance string;
 *   the interaction recorded with disposition "refused".
 *
 * The fixture tenant: a FRESH tenant (the 063 TENANT_SP / W-251
 * TENANT_AI precedent) in the 6404 id block — the fiscal year + periods +
 * the AR_CONTROL purpose link + two accounts + a customer + a posted
 * journal entry through the REAL PostingService (the partner leg writes
 * the subledger) + an item/warehouse/stock move + the AI settings row
 * (opted-in, the scripted provider, the cap + the cost floors — the
 * scripted provider needs no no-training ack, W-250's own floor).
 */

const TENANT_CP = "64040000-0000-4000-8000-000000000001";
const CP_ACTOR = "64040000-0000-4000-8000-000000000064";
const CP_ASSET_ACCOUNT = "64040000-0000-4000-8000-0000000000a1";
const CP_REVENUE_ACCOUNT = "64040000-0000-4000-8000-0000000000a2";
const CP_CUSTOMER = "64040000-0000-4000-8000-0000000000c1";
const CP_ITEM = "64040000-0000-4000-8000-0000000000d1";
const CP_WAREHOUSE = "64040000-0000-4000-8000-0000000000e1";
const CP_BRANCH = "64040000-0000-4000-8000-0000000000e2";
const CP_UOM = "64040000-0000-4000-8000-0000000000f1";
const CP_CATEGORY = "64040000-0000-4000-8000-0000000000f2";

const ENTRY_DATE = "2026-12-05";
const CP_CUSTOMER_NAME = "مؤسسة النور للتجارة";

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());
const settings = new AiSettingsService(audit);
const usage = new AiUsageService(
  settings,
  new OutboxService(new ProviderConfigService(), new InboxService()),
  new TemplateService(),
);
const copilot = new CopilotService(settings, usage);

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'AI Copilot (test)', 'مساعد الذكاء (فحص)', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_CP],
  );
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, 'ai-copilot-a@testerp.local', 'AI Copilot A', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [CP_ACTOR],
  );
  // The chart pair + the customer (the W-251 seeding pattern; the pair is
  // deliberately postable for the PostingService).
  await su.query(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable)
     VALUES
       ($1, $2, '1100', 'AR Control (copilot probe)', 'ذمم العملاء (فحص المساعد)', 'ASSET', true),
       ($3, $2, '4100', 'Sales Revenue (copilot probe)', 'إيراد المبيعات (فحص المساعد)', 'REVENUE', true)
     ON CONFLICT (id) DO NOTHING`,
    [CP_ASSET_ACCOUNT, TENANT_CP, CP_REVENUE_ACCOUNT],
  );
  await su.query(
    `INSERT INTO account_purposes (id, tenant_id, purpose_key, account_id, active_from)
     VALUES ($1, $2, 'AR_CONTROL', $3, '2026-01-01')
     ON CONFLICT DO NOTHING`,
    [generateUuidV7(), TENANT_CP, CP_ASSET_ACCOUNT],
  );
  await su.query(
    `INSERT INTO partners (id, tenant_id, kind, code, name)
     VALUES ($1, $2, 'CUSTOMER', 'CP-CUST-01', $3)
     ON CONFLICT (id) DO NOTHING`,
    [CP_CUSTOMER, TENANT_CP, CP_CUSTOMER_NAME],
  );
  const fiscalYearId = generateUuidV7();
  await su.query(
    `INSERT INTO fiscal_years (id, tenant_id, name, start_date, end_date)
     VALUES ($1, $2, 'FY2026 (copilot probe)', '2026-01-01', '2026-12-31')
     ON CONFLICT (id) DO NOTHING`,
    [fiscalYearId, TENANT_CP],
  );
  for (let month = 1; month <= 12; month += 1) {
    const start = new Date(Date.UTC(2026, month - 1, 1)).toISOString().slice(0, 10);
    const end = new Date(Date.UTC(2026, month, 0)).toISOString().slice(0, 10);
    await su.query(
      `INSERT INTO fiscal_periods (id, tenant_id, fiscal_year_id, name, kind, start_date, end_date, status)
       VALUES ($1, $2, $3, $4, 'REGULAR', $5, $6, 'OPEN')`,
      [generateUuidV7(), TENANT_CP, fiscalYearId, `2026-${String(month).padStart(2, "0")}`, start, end],
    );
  }
  await su.query(
    `INSERT INTO branches (id, tenant_id, code, name, name_ar)
     VALUES ($1, $2, 'MAIN', 'Copilot Branch', 'فرع المساعد') ON CONFLICT (id) DO NOTHING`,
    [CP_BRANCH, TENANT_CP],
  );
  await su.query(
    `INSERT INTO uoms (id, tenant_id, code, name, name_ar, is_system)
     VALUES ($1, $2, 'PCS', 'Pieces', 'حبة', true) ON CONFLICT (id) DO NOTHING`,
    [CP_UOM, TENANT_CP],
  );
  await su.query(
    `INSERT INTO item_categories (id, tenant_id, code, name, name_ar)
     VALUES ($1, $2, 'CP-CAT', 'Copilot Category', 'فئة المساعد') ON CONFLICT (id) DO NOTHING`,
    [CP_CATEGORY, TENANT_CP],
  );
  await su.query(
    `INSERT INTO items (id, tenant_id, sku, name, name_ar, kind, uom_id, category_id)
     VALUES ($1, $2, 'CP-ITEM-01', 'Probe Item', 'صنف المساعد', 'STOCK', $3, $4)
     ON CONFLICT (id) DO NOTHING`,
    [CP_ITEM, TENANT_CP, CP_UOM, CP_CATEGORY],
  );
  await su.query(
    `INSERT INTO warehouses (id, tenant_id, branch_id, code, name, name_ar)
     VALUES ($1, $2, $3, 'CP-WH', 'Copilot Warehouse', 'مخزن المساعد') ON CONFLICT (id) DO NOTHING`,
    [CP_WAREHOUSE, TENANT_CP, CP_BRANCH],
  );
  await su.query(
    `INSERT INTO stock_moves (id, tenant_id, item_id, warehouse_id, direction, move_kind,
        qty, unit_cost, value_amount, source_type, source_id, moved_at)
     VALUES ($1, $2, $3, $4, 'IN', 'adjust', 10, 25, 250, 'stock_adjustment', $5, '2026-11-01')`,
    [generateUuidV7(), TENANT_CP, CP_ITEM, CP_WAREHOUSE, generateUuidV7()],
  );
  // The posted journal entry through the REAL PostingService: DR the AR
  // partner leg / CR the revenue leg (the subledger rows ride the same
  // act — the statement + the aging data the copilot's tools read).
  await withTenant(TENANT_CP, async () => {
    await posting.post(
      {
        source: { docType: "ai_copilot_probe", docId: "64040000-0000-4000-8000-0000000000b1", operation: "post" },
        entryDate: ENTRY_DATE,
        description: { en: "AI copilot probe entry", ar: "قيد فحص محادثة المساعد" },
        currency: "SAR",
        lines: [
          {
            accountId: CP_ASSET_ACCOUNT,
            direction: "DEBIT",
            amount: "1000.0000",
            partnerId: CP_CUSTOMER,
          },
          {
            accountId: CP_REVENUE_ACCOUNT,
            direction: "CREDIT",
            amount: "1000.0000",
          },
        ],
      },
      { postedBy: CP_ACTOR },
    );
    // THE TENANT OPT-IN (INV-045's own floor): the scripted provider +
    // opt_in TRUE + the cap + the cost floors (the scripted provider
    // needs no no-training ack — W-250's own descriptor floor).
    await settings.update(CP_ACTOR, {
      optIn: true,
      providerId: "scripted",
      providerConfig: {
        model: "scripted-copilot",
        inputCostPer1kTokens: "0.0015",
        outputCostPer1kTokens: "0.006",
      },
      monthlyCostCap: "100.0000",
      alertThresholdPct: "80.00",
      costCurrency: "USD",
      noTrainingAck: false,
    });
  });
  await su.end();
});

/** The copilot's interaction row for a question (the outcome's question
 * member identifies the ask — the audit row's own provenance). */
async function interactionRow(su: { query: <T>(q: string, p: unknown[]) => Promise<{ rows: T[] }> }, question: string) {
  const rows = await su.query<{
    id: string;
    disposition: string;
    tool_calls: { name: string; outcome: string }[];
    outcome: { question: string; tools: string[] };
    prompt_tokens: number;
    completion_tokens: number;
  }>(
    `SELECT id, disposition, tool_calls, outcome, prompt_tokens, completion_tokens
       FROM ai_interactions
      WHERE tenant_id = $1 AND feature = 'copilot' AND outcome->>'question' = $2`,
    [TENANT_CP, question],
  );
  return rows.rows[0];
}

describe("PHASE-064 W-252 — the copilot conversation over the REAL services + the REAL data", () => {
  it("(i) THE GOLDEN ARABIC QUESTION: gl_balance executes over the REAL posted entry → the tool-backed answer + the trial-balance source link + the interaction + the cost rows", async () => {
    const GOLDEN: readonly ScriptedTurn[] = [
      {
        toolCalls: [
          {
            id: "call-1",
            name: "gl_balance",
            argumentsJson: '{"dateFrom":"2026-01-01","dateTo":"2026-12-31"}',
          },
        ],
        finishReason: "tool_calls",
        usage: { promptTokens: 120, completionTokens: 12 },
      },
      {
        content:
          "ميزان المراجعة لعام 2026 متوازن: إجمالي المدين 1000.0000 والدائن 1000.0000 عبر نوعي الحسابات (المصدر: ميزان المراجعة).",
        finishReason: "stop",
        usage: { promptTokens: 210, completionTokens: 24 },
      },
    ];
    let result: Awaited<ReturnType<CopilotService["ask"]>> | undefined;
    await withTenant(TENANT_CP, async () => {
      result = await copilot.ask(
        {
          actorId: CP_ACTOR,
          identity: { permissions: new Set(["ai.copilot.use", "reports.financial.tb.read"]), locale: "ar" },
          question: "ما رصيد الأستاذ العام؟",
        },
        new ScriptedModelAdapter(GOLDEN, "scripted-copilot"),
      );
    });
    expect(result?.disposition).toBe("answered");
    expect(result?.answer).toContain("متوازن");
    // THE SOURCE LINK: the trial-balance report anchor + the exact
    // window the executor ran (the drill-down target).
    expect(result?.sources).toEqual([
      {
        label: "financial.trial-balance",
        href: "/ar/reports?report=financial.trial-balance&dateFrom=2026-01-01&dateTo=2026-12-31",
      },
    ]);
    const su = await superuserClient();
    const row = await interactionRow(su, "ما رصيد الأستاذ العام؟");
    expect(row?.disposition).toBe("answered");
    expect(row?.tool_calls).toEqual([{ name: "gl_balance", outcome: "executed" }]);
    expect(row?.outcome.tools).toEqual(["gl_balance"]);
    expect(row?.prompt_tokens).toBe(330);
    expect(row?.completion_tokens).toBe(36);
    // THE COST ROW (D-19 — the accounting is real even under the
    // scripted provider): (330/1000 × 0.0015) + (36/1000 × 0.006).
    const cost = await su.query<{ cost_amount: string; currency_code: string; period_start: Date | string }>(
      `SELECT cost_amount, currency_code, period_start FROM ai_cost_ledgers
        WHERE tenant_id = $1 AND ai_interaction_id = $2`,
      [TENANT_CP, row!.id],
    );
    expect(cost.rows[0]?.cost_amount).toBe("0.0007");
    expect(cost.rows[0]?.currency_code).toBe("USD");
    const periodStart = cost.rows[0]?.period_start;
    const periodText = periodStart instanceof Date ? periodStart.toISOString().slice(0, 10) : String(periodStart);
    expect(periodText).toMatch(/^\d{4}-\d{2}-01$/);
    await su.end();
  });

  it("(ii) THE OUT-OF-COVERAGE REFUSAL: a text-only turn refuses — NO data in the answer, the interaction recorded refused", async () => {
    const REFUSAL: readonly ScriptedTurn[] = [
      {
        content: "لا يمكنني الإجابة على هذا السؤال.",
        finishReason: "stop",
        usage: { promptTokens: 40, completionTokens: 9 },
      },
    ];
    let result: Awaited<ReturnType<CopilotService["ask"]>> | undefined;
    await withTenant(TENANT_CP, async () => {
      result = await copilot.ask(
        {
          actorId: CP_ACTOR,
          identity: { permissions: new Set(["ai.copilot.use", "reports.financial.tb.read"]), locale: "ar" },
          question: "ما توقعات أسعار النفط للربع القادم؟",
        },
        new ScriptedModelAdapter(REFUSAL, "scripted-copilot"),
      );
    });
    expect(result?.disposition).toBe("refused");
    // NO data in the answer (acceptance #4: every answer is tool-backed
    // — a text with zero executed tools is the deterministic refusal).
    expect(result?.answer).toContain("لا يمكنني الإجابة");
    expect(result?.answer).not.toContain("1000");
    expect(result?.answer).not.toContain(CP_CUSTOMER_NAME);
    expect(result?.sources).toEqual([]);
    const su = await superuserClient();
    const row = await interactionRow(su, "ما توقعات أسعار النفط للربع القادم؟");
    expect(row?.disposition).toBe("refused");
    expect(row?.tool_calls).toEqual([]);
    expect(row?.outcome.tools).toEqual([]);
    await su.end();
  });

  it("(iii) THE PERMISSION NEGATIVE (acceptance #2's answer-path arm): customer_statement WITHOUT sales.statements.read REFUSES — NO customer name, NO balance in the answer", async () => {
    const STATEMENT: readonly ScriptedTurn[] = [
      {
        toolCalls: [
          {
            id: "call-2",
            name: "customer_statement",
            argumentsJson: `{"partnerId":"${CP_CUSTOMER}","asOf":"2026-12-31"}`,
          },
        ],
        finishReason: "tool_calls",
        usage: { promptTokens: 90, completionTokens: 8 },
      },
    ];
    let result: Awaited<ReturnType<CopilotService["ask"]>> | undefined;
    await withTenant(TENANT_CP, async () => {
      result = await copilot.ask(
        {
          actorId: CP_ACTOR,
          // The identity holds the SURFACE key but NOT the data
          // permission — the dual-scoping law's own negative.
          identity: { permissions: new Set(["ai.copilot.use", "reports.financial.tb.read"]), locale: "ar" },
          question: `ما كشف حساب ${CP_CUSTOMER_NAME}؟`,
        },
        new ScriptedModelAdapter(STATEMENT, "scripted-copilot"),
      );
    });
    expect(result?.disposition).toBe("refused");
    // The refusal names the tool + the missing permission…
    expect(result?.answer).toContain("customer_statement");
    expect(result?.answer).toContain("sales.statements.read");
    // …and leaks NO data: neither the customer's name nor any balance
    // string (the tool NEVER executed — nothing could leak).
    expect(result?.answer).not.toContain(CP_CUSTOMER_NAME);
    expect(result?.answer).not.toContain("1000");
    expect(result?.sources).toEqual([]);
    const su = await superuserClient();
    const row = await interactionRow(
      su,
      // The question text embeds the customer's name — the refusal's
      // own record identifies the ask by the question verbatim.
      `ما كشف حساب ${CP_CUSTOMER_NAME}؟`,
    );
    expect(row?.disposition).toBe("refused");
    expect(row?.tool_calls).toEqual([{ name: "customer_statement", outcome: "permission_refused" }]);
    await su.end();
  });
});
