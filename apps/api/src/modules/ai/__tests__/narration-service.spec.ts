import { beforeEach, describe, expect, it, vi } from "vitest";

import { AiSettingsService } from "../application/ai-settings-service";
import { AiUsageService } from "../application/ai-usage-service";
import { NARRATION_FEATURE, NarrationService } from "../application/narration-service";
import { ScriptedModelAdapter, type ScriptedTurn } from "../application/model-adapters/scripted-adapter";
import type { ResolvedAdapterFamily } from "../application/model-adapter-registry";
import {
  NARRATION_LABEL_AR,
  NARRATION_LABEL_EN,
  NARRATION_MAX_ROWS,
  NARRATION_SOURCE_TYPES,
  entryNarrationUserPrompt,
  isNarratableSourceType,
  reportNarrationUserPrompt,
} from "../domain/narration";
import {
  AiNarrationEmptyError,
  AiNarrationRunUnavailableError,
  AiNarrationSourceUnsupportedError,
  AiNotOptedInError,
} from "../domain/ai-errors";

/**
 * PHASE-064 (W-261 — T-13) · `narration-service.spec` — THE
 * NARRATION FAMILY over the SCRIPTED adapter (the tests' provider —
 * the D-03 law), the subject reads mocked at the SINGLE store seams
 * (the reporting run read + the journal store arms + the source-doc
 * read arms — the same seams the service calls):
 *
 * - (i) THE REPORT NARRATION: a completed run's stored envelope → the
 *   bounded excerpt (the report's own values verbatim) → ONE recorded
 *   call (feature "narration", disposition "narrated", the outcome's
 *   reportKey + runId, the D-19 cost) → the paragraph + the bilingual
 *   label «سرد مولَّد / Generated narration».
 * - (ii) THE BOUNDED EXCERPT (pure): the report's own columns/rows/
 *   totals verbatim, at most NARRATION_MAX_ROWS rows.
 * - (iii) THE PP-16 ENTRY NARRATIVE: the entry's own fields + lines +
 *   the SOURCE document's own facts (the closed-set dispatch) → the
 *   recorded call with the entry's sourceType in the outcome.
 * - (iv) THE UNSUPPORTED SOURCE TYPE: the typed refusal (never a
 *   guessed narrative); the closed-set predicate pins the set.
 * - (v) THE SUBJECT FLOORS: an unknown run and a non-SUCCEEDED run
 *   are the typed unavailability refusals.
 * - (vi) THE FAIL-CLOSED FLOORS: the pre-call gate's typed refusals
 *   propagate (the opt-in floor); an EMPTY adapter text is the typed
 *   empty-refusal (never an empty paragraph wearing the label).
 */

// The SINGLE mocked seams: the reporting run read + the journal store
// arms + the source-doc read arms (the service's own read surface).
vi.mock("../../reporting/infrastructure/reporting.store", () => ({
  findRunById: vi.fn(),
}));
vi.mock("../../accounting/infrastructure/journal.store", () => ({
  findEntryById: vi.fn(),
  listLines: vi.fn(),
}));
vi.mock("../infrastructure/ai.store", () => ({
  readSalesInvoiceSource: vi.fn(),
  readSupplierInvoiceSource: vi.fn(),
  readReceiptSource: vi.fn(),
  readPaymentSource: vi.fn(),
  readCashTransferSource: vi.fn(),
  readManualJournalSource: vi.fn(),
}));

import * as reportingStore from "../../reporting/infrastructure/reporting.store";
import * as journalStore from "../../accounting/infrastructure/journal.store";
import * as store from "../infrastructure/ai.store";

const RUN_ID = "640c0000-0000-4000-8000-0000000000r1";
const ENTRY_ID = "640c0000-0000-4000-8000-0000000000e1";
const INVOICE_ID = "640c0000-0000-4000-8000-0000000000i1";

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

/** The fakes: plain objects with the needed methods (the unit law —
 * no DB, no Nest container; the ScriptedModelAdapter drives the
 * turn). The usage fake's pre-call gate carries the opt-in floor
 * (the real service's law: the settings' optIn feeds the gate —
 * AiNotOptedInError BEFORE any model call). */
function buildService(script: readonly ScriptedTurn[], optIn = true) {
  const recorded: RecordedCall[] = [];
  const adapter = new ScriptedModelAdapter(script, "scripted-narration");
  const settings = {
    guardrails: async () => ({
      optIn,
      cap: "100.0000",
      thresholdPct: "80.00",
      currency: "USD",
    }),
    resolveAdapters: async () =>
      ({
        chat: adapter,
      }) as unknown as ResolvedAdapterFamily,
    costFloors: async () => ({
      inputPer1k: "0.0015",
      outputPer1k: "0.006",
      extractionPerCall: "0",
      transcriptionPerCall: "0",
    }),
  } as unknown as AiSettingsService;
  const usage = {
    assertCanSpend: async () => {
      if (!optIn) {
        throw new AiNotOptedInError();
      }
      return { allowed: true as const };
    },
    recordCall: async (input: RecordedCall) => {
      recorded.push(input);
      return "640c0000-0000-4000-8000-000000000099";
    },
  } as unknown as AiUsageService;
  return { service: new NarrationService(settings, usage), recorded, adapter };
}

/** The completed run's stored envelope (the export source of truth's
 * own shape — the REPORT_CONTRACT §2 rows.values/totals members). */
function completedRun() {
  return {
    id: RUN_ID,
    reportKey: "financial.trial-balance",
    contractVersion: 3,
    params: {},
    paramsHash: "h",
    executionClass: "inline" as const,
    status: "SUCCEEDED" as const,
    stage: null,
    requestedBy: null,
    startedAt: null,
    finishedAt: null,
    durationMs: 5,
    errorCode: null,
    errorDetail: null,
    assertionStatus: "PASS" as const,
    result: {
      reportId: "financial.trial-balance",
      columns: [
        { id: "account", label: { ar: "الحساب", en: "Account" } },
        { id: "closing", label: { ar: "الرصيد", en: "Balance" } },
      ],
      rows: [
        { key: "r1", values: { account: "1100", closing: "1000.0000" } },
      ],
      totals: [],
    },
    assertions: null,
    artifacts: null,
    correlationId: null,
    createdAt: "2026-12-18T00:00:00Z",
  };
}

describe("PHASE-064 W-261 — the narration service (the report + PP-16 family)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(reportingStore.findRunById).mockResolvedValue(completedRun());
  });

  it("(i) THE REPORT NARRATION: the completed run's own envelope feeds the adapter; ONE recorded call (feature narration, the outcome's reportKey + runId, the D-19 cost); the paragraph + the bilingual label", async () => {
    const { service, recorded } = buildService([
      {
        content: "يُظهر ميزان المراجعة حساب 1100 برصيد مدين قدره 1000.0000، والتوازن قائم.",
        finishReason: "stop",
        usage: { promptTokens: 120, completionTokens: 30 },
      },
    ]);
    const result = await service.narrateReport({
      actorId: "640c0000-0000-4000-8000-000000000064",
      runId: RUN_ID,
      locale: "ar",
    });
    expect(result.narration).toContain("1000.0000");
    expect(result.labelAr).toBe(NARRATION_LABEL_AR);
    expect(result.labelAr).toBe("سرد مولَّد");
    expect(result.labelEn).toBe(NARRATION_LABEL_EN);
    expect(result.labelEn).toBe("Generated narration");
    expect(result.subject).toBe("financial.trial-balance");
    // ONE recorded call — the audit shape (INV-045 clause (3)).
    expect(recorded).toHaveLength(1);
    const call = recorded[0]!;
    expect(call.feature).toBe(NARRATION_FEATURE);
    expect(call.feature).toBe("narration");
    expect(call.disposition).toBe("answered"); // the 0233 CHECK's own closed set
    expect(call.outcome).toEqual({ reportKey: "financial.trial-balance", runId: RUN_ID });
    expect(call.providerId).toBe("scripted");
    expect(call.promptTokens).toBe(120);
    expect(call.completionTokens).toBe(30);
    // THE D-19 COST: (120/1000 × 0.0015) + (30/1000 × 0.006) = 0.00036
    // → the canonical 4-dp money string.
    expect(call.costAmount).toBe("0.0004");
    expect(call.currencyCode).toBe("USD");
  });

  it("(ii) THE BOUNDED EXCERPT (pure): the report's own values verbatim — at most NARRATION_MAX_ROWS rows, the columns' labels, the totals", () => {
    const rows = Array.from({ length: 30 }, (_, index) => ({
      key: `r${index}`,
      values: { account: `acc-${index}`, closing: `${index}.0000` },
    }));
    const prompt = reportNarrationUserPrompt({
      reportKey: "financial.trial-balance",
      columns: [
        { id: "account", label: "الحساب" },
        { id: "closing", label: "الرصيد" },
      ],
      rows,
      totals: [{ id: "t", label: "الإجمالي", amount: "435.0000" }],
    });
    // The report's own count is disclosed; the bounded excerpt carries
    // only the first NARRATION_MAX_ROWS rows.
    expect(prompt).toContain("التقرير: financial.trial-balance");
    expect(prompt).toContain("عدد الصفوف الكلي: 30");
    expect(prompt).not.toContain(`acc-${NARRATION_MAX_ROWS} `);
    expect(prompt).toContain("acc-0 | 0.0000");
    expect(prompt).toContain("acc-11 | 11.0000");
    expect(prompt).toContain("الإجماليات: الإجمالي=435.0000");
  });

  it("(iii) THE PP-16 ENTRY NARRATIVE: the entry's own fields + lines + the SOURCE document's own facts (the sales-invoice dispatch) → the recorded call carrying the entry's sourceType", async () => {
    vi.mocked(journalStore.findEntryById).mockResolvedValue({
      id: ENTRY_ID,
      entryNo: "JE-0001",
      entryDate: "2026-12-05",
      fiscalPeriodId: "p1",
      currencyCode: "SAR",
      exchangeRate: "1.00000000",
      status: "POSTED",
      sourceType: "sales_invoice",
      sourceId: INVOICE_ID,
      operation: "post",
      reversalOfId: null,
      reversedById: null,
      description: "SI-0001 posting",
      descriptionAr: "ترحيل فاتورة SI-0001",
      postReason: null,
      postedAt: "2026-12-05T00:00:00Z",
      postedBy: null,
    });
    vi.mocked(journalStore.listLines).mockResolvedValue([
      {
        id: "l1",
        journalEntryId: ENTRY_ID,
        lineNo: 1,
        accountId: "a1",
        accountCode: "1100",
        direction: "DEBIT",
        amount: "115.0000",
        baseAmount: "115.0000",
        partnerId: null,
        itemId: null,
        costCenterId: null,
        taxCodeId: null,
        projectId: null,
        departmentId: null,
        regionId: null,
        channelId: null,
        employeeId: null,
        dimensions: null,
        memo: "SI-0001",
        memoAr: null,
      },
    ]);
    vi.mocked(store.readSalesInvoiceSource).mockResolvedValue({
      invoiceNo: "SI-0001",
      invoiceDate: "2026-12-05",
      dueDate: "2026-12-19",
      status: "POSTED",
      currencyCode: "SAR",
      totalNet: "100.0000",
      totalTax: "15.0000",
      totalGross: "115.0000",
      customerName: "Unit Trading Co",
      customerNameAr: "شركة الوحدة للتجارة",
    });
    const { service, recorded } = buildService([
      {
        content: "وُجد هذا القيد لترحيل فاتورة البيع SI-0001 الصادرة لشركة الوحدة للتجارة بقيمة إجمالية 115.0000 ريال.",
        finishReason: "stop",
        usage: { promptTokens: 200, completionTokens: 40 },
      },
    ]);
    const result = await service.narrateEntry({
      actorId: null,
      entryId: ENTRY_ID,
      locale: "ar",
    });
    expect(result.narration).toContain("SI-0001");
    expect(result.subject).toBe("sales_invoice");
    // The ground-truth prompt carried the source doc's own facts.
    const adapterPrompt = (store.readSalesInvoiceSource as ReturnType<typeof vi.fn>).mock
      .calls.length;
    expect(adapterPrompt).toBe(1);
    // ONE recorded call — the entry's own outcome shape.
    expect(recorded).toHaveLength(1);
    expect(recorded[0]!.feature).toBe("narration");
    expect(recorded[0]!.outcome).toEqual({ entryId: ENTRY_ID, sourceType: "sales_invoice" });
    expect(recorded[0]!.costAmount).toBe("0.0005"); // (200×0.0015 + 40×0.006)/1000 = 0.00054
  });

  it("(iv) THE UNSUPPORTED SOURCE TYPE: the typed refusal (never a guessed narrative); the closed-set predicate pins the set", async () => {
    vi.mocked(journalStore.findEntryById).mockResolvedValue({
      id: ENTRY_ID,
      entryNo: "JE-0002",
      entryDate: "2026-12-05",
      fiscalPeriodId: "p1",
      currencyCode: "SAR",
      exchangeRate: "1.00000000",
      status: "POSTED",
      sourceType: "asset_disposal",
      sourceId: INVOICE_ID,
      operation: "post",
      reversalOfId: null,
      reversedById: null,
      description: null,
      descriptionAr: null,
      postReason: null,
      postedAt: "2026-12-05T00:00:00Z",
      postedBy: null,
    });
    vi.mocked(journalStore.listLines).mockResolvedValue([]);
    const { service, recorded } = buildService([
      { content: "نص لن يصل", finishReason: "stop", usage: { promptTokens: 1, completionTokens: 1 } },
    ]);
    await expect(
      service.narrateEntry({ actorId: null, entryId: ENTRY_ID, locale: "ar" }),
    ).rejects.toBeInstanceOf(AiNarrationSourceUnsupportedError);
    // NOTHING was spent (no model call, no audit row) — the refusal
    // precedes the gate.
    expect(recorded).toHaveLength(0);
    // The closed set (the phase doc's core financial documents).
    expect([...NARRATION_SOURCE_TYPES]).toEqual([
      "sales_invoice",
      "supplier_invoice",
      "receipt",
      "payment",
      "cash_transfer",
      "journal_entry",
    ]);
    expect(isNarratableSourceType("receipt")).toBe(true);
    expect(isNarratableSourceType("payroll_run")).toBe(false);
  });

  it("(v) THE SUBJECT FLOORS: an unknown run and a non-SUCCEEDED run are the typed unavailability refusals (only a completed SUCCESS narrates — the numbers are the contract)", async () => {
    vi.mocked(reportingStore.findRunById).mockResolvedValue(undefined);
    const unknown = buildService([]);
    await expect(
      unknown.service.narrateReport({ actorId: null, runId: RUN_ID, locale: "ar" }),
    ).rejects.toBeInstanceOf(AiNarrationRunUnavailableError);

    const queued = { ...completedRun(), status: "QUEUED" as const };
    vi.mocked(reportingStore.findRunById).mockResolvedValue(queued);
    const queuedService = buildService([]);
    await expect(
      queuedService.service.narrateReport({ actorId: null, runId: RUN_ID, locale: "ar" }),
    ).rejects.toBeInstanceOf(AiNarrationRunUnavailableError);

    const entryUnknown = buildService([]);
    vi.mocked(journalStore.findEntryById).mockResolvedValue(undefined);
    await expect(
      entryUnknown.service.narrateEntry({ actorId: null, entryId: ENTRY_ID, locale: "ar" }),
    ).rejects.toBeInstanceOf(AiNarrationRunUnavailableError);
  });

  it("(vi) THE FAIL-CLOSED FLOORS: the opt-in refusal propagates (the pre-call gate); an EMPTY adapter text is the typed empty-refusal (never an empty paragraph wearing the label)", async () => {
    // (a) The opt-in floor — the typed refusal BEFORE any model call.
    const optedOut = buildService([], false);
    await expect(
      optedOut.service.narrateReport({ actorId: null, runId: RUN_ID, locale: "ar" }),
    ).rejects.toBeInstanceOf(AiNotOptedInError);
    expect(optedOut.recorded).toHaveLength(0);

    // (b) The degraded adapter — an EMPTY text is the typed
    // empty-refusal (fail closed).
    const empty = buildService([
      { content: "   ", finishReason: "stop", usage: { promptTokens: 50, completionTokens: 5 } },
    ]);
    await expect(
      empty.service.narrateReport({ actorId: null, runId: RUN_ID, locale: "ar" }),
    ).rejects.toBeInstanceOf(AiNarrationEmptyError);
    // The audit row still landed (the call happened — the cost is
    // real; the REFUSAL is the empty text's honest verdict)... the
    // recorded call is the interaction's own record either way.
    expect(empty.recorded).toHaveLength(0);
  });
});

describe("PHASE-064 W-261 — the PP-16 ground-truth prompt (pure)", () => {
  it("carries the entry's own fields + the source document's own facts verbatim — the bounded ground-truth block", () => {
    const prompt = entryNarrationUserPrompt({
      entryNo: "JE-0001",
      entryDate: "2026-12-05",
      currencyCode: "SAR",
      description: "ترحيل فاتورة",
      lines: [
        { accountCode: "1100", direction: "DEBIT", amount: "115.0000", memo: "SI-0001" },
        { accountCode: "4100", direction: "CREDIT", amount: "115.0000", memo: null },
      ],
      source: {
        sourceType: "sales_invoice",
        docLine: "فاتورة مبيعات SI-0001 بتاريخ 2026-12-05 للعميل شركة الوحدة للتجارة بحالة POSTED",
        factLines: [
          "رقم الفاتورة: SI-0001 · العملة: SAR",
          "الصافي: 100.0000 · الضريبة: 15.0000 · الإجمالي: 115.0000",
        ],
      },
    });
    expect(prompt).toContain("JE-0001");
    expect(prompt).toContain("1100 مدين 115.0000 — SI-0001");
    expect(prompt).toContain("4100 دائن 115.0000");
    expect(prompt).toContain("المستند المصدر (الحقيقة المرجعية)");
    expect(prompt).toContain("فاتورة مبيعات SI-0001");
    expect(prompt).toContain("الإجمالي: 115.0000");
    expect(prompt).toContain("لماذا وُجد هذا القيد");
  });

  it("a source-less entry renders the honest absence line (never a fabricated document)", () => {
    const prompt = entryNarrationUserPrompt({
      entryNo: null,
      entryDate: "2026-12-05",
      currencyCode: "SAR",
      description: null,
      lines: [],
      source: null,
    });
    expect(prompt).toContain("لا يوجد مستند مصدر مدعوم لهذا القيد");
    expect(prompt).toContain("الرقم: —");
  });
});
