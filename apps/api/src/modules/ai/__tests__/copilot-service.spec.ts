import { beforeEach, describe, expect, it, vi } from "vitest";

import { AiSettingsService } from "../application/ai-settings-service";
import { AiUsageService } from "../application/ai-usage-service";
import {
  COPILOT_MAX_TOOL_ITERATIONS,
  CopilotService,
  composeSourceLinks,
} from "../application/copilot-service";
import { ScriptedModelAdapter, type ScriptedTurn } from "../application/model-adapters/scripted-adapter";
import type { ResolvedAdapterFamily } from "../application/model-adapter-registry";
import { ScriptedExtractionAdapter, ScriptedSttAdapter } from "../application/model-adapters/scripted-adapter";
import {
  AiNotOptedInError,
  AiProviderUnavailableError,
} from "../domain/ai-errors";

/**
 * PHASE-064 (W-252 — T-04) · `copilot-service.spec` — THE CONVERSATION
 * over the SCRIPTED adapter (the tests' provider — the D-03 law), the
 * read surfaces mocked at the SINGLE reporting seam (the tools call the
 * same `reportingServices()` the report contracts call — the mocked
 * seam is the registry, never the tool):
 *
 * - (i) THE GOLDEN TOOL-BACKED ANSWER: a tool-call turn then a text
 *   turn → the answer + the trial-balance source link + disposition
 *   "answered" + ONE recorded call (feature "copilot", the tools
 *   array, the outcome's question + used tools, the D-19 cost).
 * - (ii) THE OUT-OF-COVERAGE REFUSAL (acceptance #4's refusal law): a
 *   text-only turn with ZERO tools executed is NEVER relayed as an
 *   answer — the copilot composes its own deterministic refusal,
 *   disposition "refused".
 * - (iii) THE PERMISSION REFUSAL (acceptance #2's answer-path arm): a
 *   tool call on customer_statement for an identity WITHOUT
 *   sales.statements.read → the answer REFUSES naming the tool + the
 *   permission, and the answer text contains NO customer name and NO
 *   balance (nothing leaked).
 * - (iv) THE SOURCE-LINK COMPOSITION (pure).
 * - the pre-call gate's typed refusals propagate + the degraded
 *   scripted adapter fails CLOSED.
 */

// The SINGLE mocked seam: the reporting registry (the tool executors'
// own query surface — the same services the report contracts call).
vi.mock("../../reporting/registry/services", () => ({
  reportingServices: () => ({
    statements: {
      trialBalance: async () => ({
        rows: [
          { accountType: "ASSET", closingDebit: "1000.0000", closingCredit: "0" },
          { accountType: "REVENUE", closingDebit: "0", closingCredit: "1000.0000" },
        ],
      }),
    },
    ar: {
      statement: async () => ({
        customerName: "شركة الوحدة للتجارة",
        currencyCode: "SAR",
        openingBalance: "0",
        closingBalance: "1000.0000",
        entries: [{ id: "e1" }],
        subledgerTie: { ok: true },
      }),
      aging: async () => [{ baseTotal: "1000.0000" }],
    },
    inventory: {
      onHand: async () => [{ qty: "10.0000" }],
    },
    salesAnalytics: {
      itemRevenue: async () => [],
    },
  }),
}));

const CUSTOMER_ID = "64040000-0000-4000-8000-0000000000c1";

interface RecordedCall {
  actorUserId: string | null;
  feature: string;
  providerId: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  toolCalls: unknown;
  outcome: Record<string, unknown>;
  disposition: string;
  durationMs?: number;
  costAmount: string;
  currencyCode: string;
}

/** The fakes: plain objects with the needed methods (the unit law — no
 * DB, no Nest container; the ScriptedModelAdapter drives the turns). */
function buildService(script: readonly ScriptedTurn[]) {
  const recorded: RecordedCall[] = [];
  const adapter = new ScriptedModelAdapter(script, "scripted-a");
  const family: ResolvedAdapterFamily = {
    chat: adapter,
    extraction: new ScriptedExtractionAdapter({}),
    speech: new ScriptedSttAdapter({}),
  };
  const settings = {
    guardrails: async () => ({ optIn: true, cap: "100.0000", thresholdPct: "80.00", currency: "USD" }),
    resolveAdapters: async () => family,
    costFloors: async () => ({
      inputPer1k: "0.0015",
      outputPer1k: "0.006",
      extractionPerCall: "0",
      transcriptionPerCall: "0",
    }),
  } as unknown as AiSettingsService;
  const usage = {
    assertCanSpend: async () => ({ allowed: true as const }),
    recordCall: async (input: RecordedCall) => {
      recorded.push(input);
      return "64040000-0000-4000-8000-000000000099";
    },
  } as unknown as AiUsageService;
  return { service: new CopilotService(settings, usage), recorded, adapter };
}

describe("PHASE-064 W-252 — the copilot service (the conversation orchestration)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("(i) THE GOLDEN TOOL-BACKED ANSWER: the tool-call turn executes the whitelisted tool, the text turn composes the answer, the sources cite the trial-balance report window", async () => {
    const { service, recorded } = buildService([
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
        content: "ميزان المراجعة متوازن: المدين 1000.0000 والدائن 1000.0000 (المصدر: ميزان المراجعة).",
        finishReason: "stop",
        usage: { promptTokens: 210, completionTokens: 24 },
      },
    ]);
    const result = await service.ask({
      actorId: "64040000-0000-4000-8000-000000000064",
      identity: { permissions: new Set(["reports.financial.tb.read"]), locale: "ar" },
      question: "ما رصيد الأستاذ العام؟",
    });
    expect(result.disposition).toBe("answered");
    expect(result.answer).toContain("متوازن");
    // THE SOURCE LINK: the report anchor + the exact window the
    // executor ran (the drill-down target, never a generic root).
    expect(result.sources).toEqual([
      {
        label: "financial.trial-balance",
        href: "/ar/reports?report=financial.trial-balance&dateFrom=2026-01-01&dateTo=2026-12-31",
      },
    ]);
    // ONE recorded call — the audit shape (INV-045 clause (3)).
    expect(recorded).toHaveLength(1);
    const call = recorded[0]!;
    expect(call.feature).toBe("copilot");
    expect(call.providerId).toBe("scripted"); // the registry id — the recorded provider column
    expect(call.model).toBe("scripted-a"); // the scripted family's own model id
    expect(call.promptTokens).toBe(330); // 120 + 210 (the loop's sum)
    expect(call.completionTokens).toBe(36); // 12 + 24
    expect(call.toolCalls).toEqual([{ name: "gl_balance", outcome: "executed" }]);
    expect(call.outcome).toEqual({
      question: "ما رصيد الأستاذ العام؟",
      tools: ["gl_balance"],
    });
    expect(call.disposition).toBe("answered");
    expect(call.currencyCode).toBe("USD");
    // THE D-19 COST: (330/1000 × 0.0015) + (36/1000 × 0.006) = 0.000711
    // → the canonical 4-dp money string.
    expect(call.costAmount).toBe("0.0007");
  });

  it("(ii) THE OUT-OF-COVERAGE REFUSAL (acceptance #4): a text-only turn with ZERO tools executed is NEVER relayed as an answer — the copilot refuses rather than improvises", async () => {
    const { service, recorded } = buildService([
      {
        content: "سؤال خارج نطاق أدواتي تماماً وإليك نص طويل مفصل.",
        finishReason: "stop",
        usage: { promptTokens: 50, completionTokens: 10 },
      },
    ]);
    const result = await service.ask({
      actorId: null,
      identity: { permissions: new Set(["ai.copilot.use"]), locale: "ar" },
      question: "ما أفضل استثمار لمبالغ الشركة هذا العام؟",
    });
    expect(result.disposition).toBe("refused");
    // The service's OWN deterministic refusal — the model's un-grounded
    // text is never relayed (never improvised advice).
    expect(result.answer).toContain("لا يمكنني الإجابة");
    expect(result.answer).not.toContain("استثمار لمبالغ الشركة");
    expect(result.sources).toEqual([]);
    expect(recorded[0]?.disposition).toBe("refused");
    expect(recorded[0]?.outcome).toEqual({
      question: "ما أفضل استثمار لمبالغ الشركة هذا العام؟",
      tools: [],
      refusalReason: "out_of_coverage",
    });
    expect(recorded[0]?.toolCalls).toEqual([]);
  });

  it("(iii) THE PERMISSION REFUSAL (acceptance #2's answer-path arm): customer_statement WITHOUT sales.statements.read refuses — the answer names the tool + the permission and leaks NO data", async () => {
    const { service, recorded } = buildService([
      {
        toolCalls: [
          { id: "call-2", name: "customer_statement", argumentsJson: `{"partnerId":"${CUSTOMER_ID}","asOf":"2026-12-31"}` },
        ],
        finishReason: "tool_calls",
        usage: { promptTokens: 90, completionTokens: 8 },
      },
    ]);
    const result = await service.ask({
      actorId: "64040000-0000-4000-8000-000000000064",
      // The identity holds the SURFACE key but NOT the data permission —
      // the dual-scoping law's own negative.
      identity: { permissions: new Set(["ai.copilot.use", "reports.financial.tb.read"]), locale: "ar" },
      question: "ما كشف حساب هذا العميل؟",
    });
    expect(result.disposition).toBe("refused");
    // The refusal names the tool + the missing permission (actionable,
    // never the raw error)…
    expect(result.answer).toContain("customer_statement");
    expect(result.answer).toContain("sales.statements.read");
    // …and leaks NO data: neither the customer's name nor the balance.
    expect(result.answer).not.toContain("شركة الوحدة للتجارة");
    expect(result.answer).not.toContain("1000");
    expect(result.sources).toEqual([]);
    expect(recorded[0]?.disposition).toBe("refused");
    expect(recorded[0]?.toolCalls).toEqual([
      { name: "customer_statement", outcome: "permission_refused" },
    ]);
    expect(recorded[0]?.outcome).toMatchObject({
      tools: [],
      refusalReason: "tool_permission",
    });
  });

  it("the unknown-tool + the malformed-arguments turns each compose the typed refusal — NEVER a guessed execution", async () => {
    const unknown = buildService([
      {
        toolCalls: [{ id: "call-3", name: "run_arbitrary_sql", argumentsJson: "{}" }],
        finishReason: "tool_calls",
      },
    ]);
    const unknownResult = await unknown.service.ask({
      actorId: null,
      identity: { permissions: new Set(["reports.financial.tb.read"]), locale: "ar" },
      question: "كل بيانات المستأجر",
    });
    expect(unknownResult.disposition).toBe("refused");
    expect(unknownResult.answer).toContain("run_arbitrary_sql");
    expect(unknownResult.answer).toContain("خارج القائمة المسموح بها");
    expect(unknownResult.sources).toEqual([]);

    const malformed = buildService([
      {
        toolCalls: [
          { id: "call-4", name: "gl_balance", argumentsJson: "not-json-at-all" },
        ],
        finishReason: "tool_calls",
      },
    ]);
    const malformedResult = await malformed.service.ask({
      actorId: null,
      identity: { permissions: new Set(["reports.financial.tb.read"]), locale: "ar" },
      question: "رصيد الأستاذ",
    });
    expect(malformedResult.disposition).toBe("refused");
    expect(malformedResult.answer).toContain("غير صالحة");
    expect(malformedResult.sources).toEqual([]);
    expect(malformedResult.answer).not.toContain("متوازن");

    // A schema-valid JSON but the WRONG shape (the zod floor — the
    // executor never sees it).
    const wrongShape = buildService([
      {
        toolCalls: [
          { id: "call-5", name: "gl_balance", argumentsJson: '{"dateFrom":"yesterday"}' },
        ],
        finishReason: "tool_calls",
      },
    ]);
    const wrongShapeResult = await wrongShape.service.ask({
      actorId: null,
      identity: { permissions: new Set(["reports.financial.tb.read"]), locale: "en" },
      question: "GL balance",
    });
    expect(wrongShapeResult.disposition).toBe("refused");
    expect(wrongShapeResult.answer).toContain("invalid parameters");
  });

  it("THE LOOP BUDGET: a script that never composes a final text stops at the honest loop-budget refusal (max 4 iterations — the runaway guard)", async () => {
    const looping: ScriptedTurn[] = Array.from({ length: COPILOT_MAX_TOOL_ITERATIONS + 2 }, (_, i) => ({
      toolCalls: [
        {
          id: `call-${i}`,
          name: "gl_balance",
          argumentsJson: '{"dateFrom":"2026-01-01","dateTo":"2026-12-31"}',
        },
      ],
      finishReason: "tool_calls" as const,
      usage: { promptTokens: 10, completionTokens: 4 },
    }));
    const { service, recorded } = buildService(looping);
    const result = await service.ask({
      actorId: null,
      identity: { permissions: new Set(["reports.financial.tb.read"]), locale: "ar" },
      question: "رصيد الأستاذ",
    });
    expect(result.disposition).toBe("refused");
    expect(result.answer).toContain("حد الأدوات");
    expect(result.sources).toEqual([]);
    // Exactly the budget's tool executions were recorded — never a
    // runaway loop.
    const executed = (recorded[0]?.toolCalls as { name: string; outcome: string }[]).filter(
      (entry) => entry.outcome === "executed",
    );
    expect(executed).toHaveLength(COPILOT_MAX_TOOL_ITERATIONS);
    expect(recorded[0]?.outcome).toMatchObject({ refusalReason: "loop_budget" });
  });

  it("(iv) composeSourceLinks: the report anchor + the params as query args (arrays joined, undefined skipped, duplicate windows deduped, both locales)", () => {
    const ar = composeSourceLinks("ar", [
      { reportKey: "financial.trial-balance", params: { dateFrom: "2026-01-01", dateTo: "2026-12-31" } },
      { reportKey: "partner.statement", params: { partnerId: CUSTOMER_ID, asOf: "2026-12-31" } },
    ]);
    expect(ar).toEqual([
      {
        label: "financial.trial-balance",
        href: "/ar/reports?report=financial.trial-balance&dateFrom=2026-01-01&dateTo=2026-12-31",
      },
      {
        label: "partner.statement",
        href: `/ar/reports?report=partner.statement&partnerId=${CUSTOMER_ID}&asOf=2026-12-31`,
      },
    ]);
    // The EN locale prefix + an array param joined + an undefined param
    // skipped + the SAME window cited once.
    const en = composeSourceLinks("en", [
      { reportKey: "inventory.stock-on-hand", params: { warehouseIds: ["w-1", "w-2"], warehouseIds2: undefined } },
      { reportKey: "inventory.stock-on-hand", params: { warehouseIds: ["w-1", "w-2"] } },
    ]);
    expect(en).toEqual([
      {
        label: "inventory.stock-on-hand",
        href: "/en/reports?report=inventory.stock-on-hand&warehouseIds=w-1%2Cw-2",
      },
    ]);
    expect(composeSourceLinks("ar", [])).toEqual([]);
  });

  it("the pre-call gate's typed refusals propagate (the opt-in floor) + the DEGRADED scripted adapter fails CLOSED (never a fabricated answer)", async () => {
    const adapter = new ScriptedModelAdapter([], "scripted-default");
    const family: ResolvedAdapterFamily = {
      chat: adapter,
      extraction: new ScriptedExtractionAdapter({}),
      speech: new ScriptedSttAdapter({}),
    };
    const settings = {
      guardrails: async () => ({ optIn: false, cap: "0", thresholdPct: "80.00", currency: "USD" }),
      resolveAdapters: async () => family,
      costFloors: async () => ({ inputPer1k: "0", outputPer1k: "0", extractionPerCall: "0", transcriptionPerCall: "0" }),
    } as unknown as AiSettingsService;
    const usage = {
      assertCanSpend: async () => {
        throw new AiNotOptedInError();
      },
      recordCall: async () => "x",
    } as unknown as AiUsageService;
    const gated = new CopilotService(settings, usage);
    await expect(
      gated.ask({
        actorId: null,
        identity: { permissions: new Set(["ai.copilot.use"]), locale: "ar" },
        question: "أي سؤال",
      }),
    ).rejects.toBeInstanceOf(AiNotOptedInError);

    // The degraded default (no script): the adapter's own typed refusal.
    const failing = new CopilotService(
      {
        guardrails: async () => ({ optIn: true, cap: "100.0000", thresholdPct: "80.00", currency: "USD" }),
        resolveAdapters: async () => family,
        costFloors: async () => ({ inputPer1k: "0", outputPer1k: "0", extractionPerCall: "0", transcriptionPerCall: "0" }),
      } as unknown as AiSettingsService,
      {
        assertCanSpend: async () => ({ allowed: true as const }),
        recordCall: async () => "x",
      } as unknown as AiUsageService,
    );
    await expect(
      failing.ask({
        actorId: null,
        identity: { permissions: new Set(["ai.copilot.use"]), locale: "ar" },
        question: "أي سؤال",
      }),
    ).rejects.toBeInstanceOf(AiProviderUnavailableError);
  });
});
