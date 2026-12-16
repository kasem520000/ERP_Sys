/**
 * PHASE-064 (W-261 — T-13, dated 2026-12-18) — THE NARRATION FAMILY
 * (the master plan's D-08 THE NARRATION LAW; the phase doc §2 item 4 +
 * DF-32 + PP-16 + acceptance #9):
 *
 * 1. THE REPORT NARRATION (DF-32): one model call over a completed
 *    report run's OWN stored envelope — the bounded deterministic
 *    excerpt (the report's own columns/totals/first rows) feeds the
 *    adapter, and the returned paragraph renders BENEATH the numbers
 *    with the bilingual generated-narration label «سرد مولَّد / Generated
 *    narration». THE NUMBERS ARE THE CONTRACT (the phase doc's own
 *    letter): the narration never edits, recomputes, or augments a
 *    figure — it is the prose companion, never the payload.
 * 2. THE PP-16 ENTRY NARRATIVE: «why this entry exists» composed from
 *    the SOURCE DOCUMENTS — the entry's own sourceType/sourceId
 *    resolved to the doc's OWN fields through the read arms over the
 *    core financial documents (the sales invoice · the supplier
 *    invoice · the receipt · the payment · the cash transfer · the
 *    manual journal itself); the 062 PP-08 DETERMINISTIC NARRATIVE
 *    STAYS THE FLOOR BENEATH (the AI-assisted EXTENSION, never a
 *    replacement). An unsupported source type is the typed refusal —
 *    never a guessed narrative.
 * 3. THE CALL LAW (INV-045 clauses (3)+(4)): every narration is a
 *    MODEL CALL — the pre-call gate (the opt-in floor + the cost hard
 *    stop) then ONE audited ai_interactions row (feature "narration",
 *    the disposition, the outcome's subject) + ONE ai_cost_ledgers
 *    row (the estimated tokens × the provider config's unit costs —
 *    D-19). FAIL CLOSED: an un opted-in tenant gets the typed
 *    refusal; an adapter that returns no text is the typed
 *    empty-refusal — never an empty paragraph wearing the label.
 *
 * READ-ONLY BY CONSTRUCTION: the narration writes nothing but its own
 * audit + cost rows — never a GL row, never a suggestion, never a
 * staged draft (the advisory floor the whole family rides).
 */
import { Injectable } from "@nestjs/common";

import type { ModelAdapterPort } from "../domain/model-adapter";
import type { NarrationSourceFacts } from "../domain/narration";
import {
  NARRATION_LABEL_AR,
  NARRATION_LABEL_EN,
  entryNarrationSystemPrompt,
  entryNarrationUserPrompt,
  isNarratableSourceType,
  narrationMessages,
  reportNarrationSystemPrompt,
  reportNarrationUserPrompt,
} from "../domain/narration";
import {
  AiNarrationEmptyError,
  AiNarrationRunUnavailableError,
  AiNarrationSourceUnsupportedError,
} from "../domain/ai-errors";
import { AiSettingsService } from "./ai-settings-service";
import { AiUsageService } from "./ai-usage-service";
// The PP-16 entry + lines read through the EXISTING journal store arms
// (D-08: the doc's own facts through the existing document substrate —
// never a parallel path).
import * as journalStore from "../../accounting/infrastructure/journal.store";
// The report run read through the EXISTING reporting store arm (the
// stored envelope IS the export source of truth — you narrate what
// you saw).
import * as reportingStore from "../../reporting/infrastructure/reporting.store";
import * as store from "../infrastructure/ai.store";

/** The narration's own ledger feature key (ai_interactions.feature +
 * ai_cost_ledgers.feature — the audit plane's own axis). */
export const NARRATION_FEATURE = "narration";

/** The narration result — the paragraph + the bilingual label (the
 * web seam renders the label ABOVE the paragraph's block; the AR form
 * is the phase doc's own letter). */
export interface NarrationResult {
  readonly narration: string;
  readonly labelAr: string;
  readonly labelEn: string;
  /** The narrated subject's own key (the report key or the source
   * type — the audit outcome's mirror). */
  readonly subject: string;
}

/** The stored report envelope's own members the excerpt composes from
 * (the REPORT_CONTRACT §2 shape — only the members the bounded
 * excerpt reads; the full envelope stays the export source of truth). */
interface StoredReportResult {
  readonly reportId?: string;
  readonly columns?: readonly {
    readonly id: string;
    readonly label?: { readonly ar?: string; readonly en?: string } | string;
  }[];
  readonly rows?: readonly { readonly key: string; readonly values?: Readonly<Record<string, unknown>> }[];
  readonly totals?: readonly { readonly id: string; readonly label?: { readonly ar?: string; readonly en?: string } | string; readonly amount?: string }[];
}

@Injectable()
export class NarrationService {
  constructor(
    private readonly settings: AiSettingsService,
    private readonly usage: AiUsageService,
  ) {}

  /**
   * THE REPORT NARRATION (DF-32): one call over a completed run's own
   * stored envelope. The optional `adapterOverride` is the TESTS'
   * injection seam (the DB spec drives the REAL services over a
   * scripted fixture adapter — the D-03 two-provider law: the provider
   * is data); production calls resolve the tenant's adapter family
   * through the settings plane.
   */
  async narrateReport(
    input: {
      readonly actorId: string | null;
      readonly runId: string;
      readonly locale: "ar" | "en";
    },
    adapterOverride?: ModelAdapterPort,
  ): Promise<NarrationResult> {
    const startedAt = Date.now();
    // (a) THE SUBJECT READ: the stored run (you narrate what you saw —
    // the stored envelope is the export source of truth). Only a
    // completed SUCCESS narrates: a queued/running/failed run carries
    // no contract numbers (the honest typed refusal).
    const run = await reportingStore.findRunById(input.runId);
    if (run === undefined) {
      throw new AiNarrationRunUnavailableError(`run '${input.runId}' not found in this tenant`);
    }
    if (run.status !== "SUCCEEDED" || run.result === null) {
      throw new AiNarrationRunUnavailableError(`run status '${run.status}'`);
    }
    const result = run.result as StoredReportResult;
    const labelOf = (
      label: { readonly ar?: string; readonly en?: string } | string | undefined,
      fallback: string,
    ): string =>
      typeof label === "string"
        ? label
        : input.locale === "ar"
          ? (label?.ar ?? fallback)
          : (label?.en ?? fallback);
    const columns = (result.columns ?? []).map((column) => ({
      id: column.id,
      label: labelOf(column.label, column.id),
    }));
    const rows = (result.rows ?? []).map((row) => ({
      key: row.key,
      values: (row.values ?? {}) as Readonly<Record<string, string | number | null>>,
    }));
    const totals = (result.totals ?? []).map((total) => ({
      id: total.id,
      label: labelOf(total.label, total.id),
      amount: total.amount ?? "0",
    }));
    // (b) THE PRE-CALL GATE: the opt-in floor + the cost hard stop
    // (the typed refusals propagate — INV-045's floors).
    const guardrails = await this.settings.guardrails();
    await this.usage.assertCanSpend();
    // (c) THE ADAPTER (the port law — the scripted default degrades to
    // the typed unavailability, never a fabricated paragraph).
    const adapter =
      adapterOverride !== undefined ? adapterOverride : (await this.settings.resolveAdapters()).chat;
    // (d) THE BOUNDED EXCERPT + the one call (no tool loop — a
    // narration is a single completion over the bounded excerpt).
    const userPrompt = reportNarrationUserPrompt({
      reportKey: run.reportKey,
      columns,
      rows,
      totals,
    });
    const response = await adapter.complete({
      messages: narrationMessages(
        reportNarrationSystemPrompt(input.locale),
        userPrompt,
      ),
      toolChoice: "none",
    });
    const narration = response.content.trim();
    if (narration === "") {
      // FAIL CLOSED: never an empty paragraph wearing the label.
      throw new AiNarrationEmptyError();
    }
    // (e) ONE RECORDED CALL (INV-045 clauses (3)+(4)): the audit row +
    // the cost row in one act (D-19 — the estimated tokens × the
    // provider config's unit costs).
    const floors = await this.settings.costFloors();
    const costAmount = (
      (response.usage.promptTokens / 1000) * Number.parseFloat(floors.inputPer1k) +
      (response.usage.completionTokens / 1000) * Number.parseFloat(floors.outputPer1k)
    ).toFixed(4);
    await this.usage.recordCall({
      actorUserId: input.actorId,
      feature: NARRATION_FEATURE,
      providerId: adapter.id,
      model: adapter.model,
      promptTokens: response.usage.promptTokens,
      completionTokens: response.usage.completionTokens,
      outcome: { reportKey: run.reportKey, runId: input.runId },
      disposition: "answered", // the 0233 CHECK's own closed set — a narration IS an answer
      durationMs: Date.now() - startedAt,
      costAmount,
      currencyCode: guardrails.currency,
    });
    return {
      narration,
      labelAr: NARRATION_LABEL_AR,
      labelEn: NARRATION_LABEL_EN,
      subject: run.reportKey,
    };
  }

  /**
   * THE PP-16 ENTRY NARRATIVE («why this entry exists»): one call over
   * the entry's own fields + lines + the SOURCE DOCUMENT's own facts
   * (the closed supported set — anything else is the typed refusal;
   * the 062 PP-08 deterministic floor stays beneath on the web seam).
   */
  async narrateEntry(
    input: {
      readonly actorId: string | null;
      readonly entryId: string;
      readonly locale: "ar" | "en";
    },
    adapterOverride?: ModelAdapterPort,
  ): Promise<NarrationResult> {
    const startedAt = Date.now();
    // (a) THE ENTRY READ: the EXISTING journal store arms (the entry +
    // its lines with the accounts' own codes).
    const entry = await journalStore.findEntryById(input.entryId);
    if (entry === undefined) {
      throw new AiNarrationRunUnavailableError(`entry '${input.entryId}' not found in this tenant`);
    }
    const lines = await journalStore.listLines(input.entryId);
    // (b) THE SOURCE FACTS: the closed supported set dispatch — the
    // doc's OWN columns through the read arms (D-08: the ground truth
    // stays the documents).
    const source = await this.readSourceFacts(entry.sourceType, entry.sourceId);
    // (c) THE PRE-CALL GATE + the adapter (the same floors as the
    // report arm — INV-045 clauses (1)+(4)).
    const guardrails = await this.settings.guardrails();
    await this.usage.assertCanSpend();
    const adapter =
      adapterOverride !== undefined ? adapterOverride : (await this.settings.resolveAdapters()).chat;
    // (d) THE GROUND-TRUTH PROMPT + the one call.
    const userPrompt = entryNarrationUserPrompt({
      entryNo: entry.entryNo,
      entryDate: entry.entryDate,
      currencyCode: entry.currencyCode,
      description: entry.descriptionAr ?? entry.description,
      lines: lines.map((line) => ({
        accountCode: line.accountCode ?? line.accountId,
        direction: line.direction,
        amount: line.amount,
        memo: line.memo ?? null,
      })),
      source,
    });
    const response = await adapter.complete({
      messages: narrationMessages(entryNarrationSystemPrompt(input.locale), userPrompt),
      toolChoice: "none",
    });
    const narration = response.content.trim();
    if (narration === "") {
      throw new AiNarrationEmptyError();
    }
    // (e) ONE RECORDED CALL (the same law).
    const floors = await this.settings.costFloors();
    const costAmount = (
      (response.usage.promptTokens / 1000) * Number.parseFloat(floors.inputPer1k) +
      (response.usage.completionTokens / 1000) * Number.parseFloat(floors.outputPer1k)
    ).toFixed(4);
    await this.usage.recordCall({
      actorUserId: input.actorId,
      feature: NARRATION_FEATURE,
      providerId: adapter.id,
      model: adapter.model,
      promptTokens: response.usage.promptTokens,
      completionTokens: response.usage.completionTokens,
      outcome: { entryId: entry.id, sourceType: entry.sourceType },
      disposition: "answered", // the 0233 CHECK's own closed set — a narration IS an answer
      durationMs: Date.now() - startedAt,
      costAmount,
      currencyCode: guardrails.currency,
    });
    return {
      narration,
      labelAr: NARRATION_LABEL_AR,
      labelEn: NARRATION_LABEL_EN,
      subject: entry.sourceType,
    };
  }

  /**
   * THE CLOSED-SET SOURCE-FACTS DISPATCH (D-08): the entry's own
   * sourceType/sourceId resolved to the doc's OWN fields. An
   * unsupported type (or a missing doc) is the typed refusal — never
   * a guessed narrative; the PP-08 floor stays beneath.
   */
  private async readSourceFacts(
    sourceType: string,
    sourceId: string | null,
  ): Promise<NarrationSourceFacts | null> {
    if (sourceId === null || !isNarratableSourceType(sourceType)) {
      // No source doc, or a type outside the closed set — the PP-16
      // law refuses (the narrative composes FROM the source documents,
      // nothing else); the PP-08 deterministic floor stays beneath.
      throw new AiNarrationSourceUnsupportedError(sourceType);
    }
    switch (sourceType) {
      case "sales_invoice": {
        const doc = await store.readSalesInvoiceSource(sourceId);
        if (doc === undefined) {
          throw new AiNarrationRunUnavailableError(`sales invoice '${sourceId}' not found`);
        }
        return {
          sourceType,
          docLine: `فاتورة مبيعات ${doc.invoiceNo ?? "—"} بتاريخ ${doc.invoiceDate} للعميل ${doc.customerNameAr ?? doc.customerName} بحالة ${doc.status}`,
          factLines: [
            `رقم الفاتورة: ${doc.invoiceNo ?? "—"} · العملة: ${doc.currencyCode}`,
            `تاريخ الفاتورة: ${doc.invoiceDate} · تاريخ الاستحقاق: ${doc.dueDate}`,
            `العميل: ${doc.customerName}${doc.customerNameAr !== null ? ` (${doc.customerNameAr})` : ""}`,
            `الصافي: ${doc.totalNet} · الضريبة: ${doc.totalTax} · الإجمالي: ${doc.totalGross}`,
          ],
        };
      }
      case "supplier_invoice": {
        const doc = await store.readSupplierInvoiceSource(sourceId);
        if (doc === undefined) {
          throw new AiNarrationRunUnavailableError(`supplier invoice '${sourceId}' not found`);
        }
        return {
          sourceType,
          docLine: `فاتورة مشتريات ${doc.invoiceNo} بتاريخ ${doc.invoiceDate} من المورد ${doc.supplierNameAr ?? doc.supplierName} بحالة ${doc.status}`,
          factLines: [
            `رقم الفاتورة: ${doc.invoiceNo} · العملة: ${doc.currencyCode}`,
            `تاريخ الفاتورة: ${doc.invoiceDate} · تاريخ الاستحقاق: ${doc.dueDate}`,
            `المورد: ${doc.supplierName}${doc.supplierNameAr !== null ? ` (${doc.supplierNameAr})` : ""}`,
            `الصافي: ${doc.totalNet} · الضريبة: ${doc.totalTax} · الإجمالي: ${doc.totalGross}`,
          ],
        };
      }
      case "receipt": {
        const doc = await store.readReceiptSource(sourceId);
        if (doc === undefined) {
          throw new AiNarrationRunUnavailableError(`receipt '${sourceId}' not found`);
        }
        return {
          sourceType,
          docLine: `سند قبض ${doc.receiptNo ?? "—"} بتاريخ ${doc.valueDate} من ${doc.partnerNameAr ?? doc.partnerName} بطريقة ${doc.method} بحالة ${doc.status}`,
          factLines: [
            `رقم السند: ${doc.receiptNo ?? "—"} · العملة: ${doc.currencyCode}`,
            `الطريقة: ${doc.method} · المبلغ: ${doc.amount}`,
            `الشريك: ${doc.partnerName}${doc.partnerNameAr !== null ? ` (${doc.partnerNameAr})` : ""}`,
            doc.payerName !== null ? `الساحب/الدافع: ${doc.payerName}` : "",
            doc.description !== null ? `البيان: ${doc.description}` : "",
          ].filter((line) => line !== ""),
        };
      }
      case "payment": {
        const doc = await store.readPaymentSource(sourceId);
        if (doc === undefined) {
          throw new AiNarrationRunUnavailableError(`payment '${sourceId}' not found`);
        }
        return {
          sourceType,
          docLine: `سند صرف ${doc.paymentNo ?? "—"} بتاريخ ${doc.valueDate} إلى ${doc.partnerNameAr ?? doc.partnerName} بطريقة ${doc.method} بحالة ${doc.status}`,
          factLines: [
            `رقم السند: ${doc.paymentNo ?? "—"} · العملة: ${doc.currencyCode}`,
            `الطريقة: ${doc.method} · المبلغ: ${doc.amount}`,
            `الشريك: ${doc.partnerName}${doc.partnerNameAr !== null ? ` (${doc.partnerNameAr})` : ""}`,
            doc.payeeName !== null ? `المستفيد: ${doc.payeeName}` : "",
            doc.description !== null ? `البيان: ${doc.description}` : "",
          ].filter((line) => line !== ""),
        };
      }
      case "cash_transfer": {
        const doc = await store.readCashTransferSource(sourceId);
        if (doc === undefined) {
          throw new AiNarrationRunUnavailableError(`cash transfer '${sourceId}' not found`);
        }
        return {
          sourceType,
          docLine: `تحويل نقدي ${doc.transferNo ?? "—"} بتاريخ ${doc.valueDate} بحالة ${doc.status}`,
          factLines: [
            `رقم التحويل: ${doc.transferNo ?? "—"} · العملة: ${doc.currencyCode}`,
            `من حساب: ${doc.fromAccount}`,
            `إلى حساب: ${doc.toAccount}`,
            `المبلغ: ${doc.amount} · الرسوم: ${doc.feeAmount}`,
            doc.description !== null ? `البيان: ${doc.description}` : "",
          ].filter((line) => line !== ""),
        };
      }
      case "journal_entry": {
        const doc = await store.readManualJournalSource(sourceId);
        if (doc === undefined) {
          throw new AiNarrationRunUnavailableError(`manual journal '${sourceId}' not found`);
        }
        return {
          sourceType,
          docLine: `قيد يدوي بتاريخ ${doc.entryDate} بحالة ${doc.status}`,
          factLines: [
            `تاريخ القيد: ${doc.entryDate} · العملة: ${doc.currencyCode}`,
            doc.reference !== null ? `المرجع: ${doc.reference}` : "",
            doc.description !== "" ? `الوصف: ${doc.description}` : "",
            doc.descriptionAr !== null ? `الوصف بالعربية: ${doc.descriptionAr}` : "",
          ].filter((line) => line !== ""),
        };
      }
      default: {
        // The closed set's own exhaustiveness belt (the type system
        // carries the set; the runtime belt never guesses).
        throw new AiNarrationSourceUnsupportedError(sourceType);
      }
    }
  }
}
