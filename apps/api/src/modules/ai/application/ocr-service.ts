/**
 * PHASE-064 (W-253 — T-06, dated 2026-12-17) — THE OCR PIPELINE (the
 * master plan's D-05 THE STAGING LAW, the phase doc §2 item 2's own
 * letter): supplier-invoice photo/PDF → the structured extraction with
 * PER-FIELD confidences → the partner-match PROPOSAL → the staged
 * `ai_suggestions` row (type `ocr_invoice_draft`) → the HUMAN
 * CONFIRMATION GATE that creates the AP DRAFT through the EXISTING
 * SupplierInvoiceService.create() under the CONFIRMING user's
 * identity — INV-045 clauses (1)+(2):
 *
 * 1. NO AUTO-WRITE: the extraction stages a draft suggestion ONLY —
 *    the ingest NEVER touches a financial record (the draft itself is
 *    created at the confirm, by the human, and is a DRAFT: the posting
 *    ladder stays a separate act this phase never automates).
 * 2. THE HUMAN CONFIRMATION GATE: the confirm merges the user's edits
 *    over the staged extraction (partner matching PROPOSES, the user
 *    disposes — the supplier is NEVER auto-assigned) and executes
 *    create() with actorId = the confirming user (the HUMAN principal,
 *    never an AI one); the suggestion flips accepted with
 *    reviewed_by = the same human (the review-pair law).
 * 3. THE AUDIT + COST LAW: every ingest lands an ai_interactions row
 *    (feature "ocr", disposition "staged", the two-way provenance link)
 *    + an ai_cost_ledgers row (the extractionPerCall floor — D-19: the
 *    accounting is real even under the scripted provider).
 */
import { Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/application/audit.service";
import { SupplierInvoiceService } from "../../purchasing/application/supplier-invoices";
import type { ExtractionAdapterPort, InvoiceExtraction } from "../domain/model-adapter";
import { AiSettingsService } from "./ai-settings-service";
import { AiUsageService } from "./ai-usage-service";
import { AiSuggestionNotFoundError, AiSuggestionStateError } from "../domain/ai-errors";
import * as store from "../infrastructure/ai.store";

/** The staged-suggestion type this pipeline owns (the 0233 CHECK's own
 * closed member set). */
export const OCR_SUGGESTION_TYPE = "ocr_invoice_draft";

/** The partner-match probe's candidate ceiling (deterministic over the
 * code-ordered ACTIVE supplier register; the first 500 by code). */
export const OCR_SUPPLIER_CANDIDATE_LIMIT = 500;

/** The queue page size (the review board's own read). */
const QUEUE_LIMIT = 100;

/** One supplier candidate the deterministic match scores (the store's
 * probe shape — the tenant's own ACTIVE suppliers). */
export interface OcrSupplierCandidate {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly nameAr: string | null;
  readonly taxNumber: string | null;
}

/** The partner-match PROPOSAL (D-05: proposes only — never assigned; the
 * review surface pre-fills its supplier picker from it, the user
 * disposes). */
export interface OcrPartnerMatch {
  readonly supplierId: string;
  readonly supplierName: string;
  readonly score: number;
}

/** The name-token axis (case-folded word tokens; the Arabic and Latin
 * scripts share the whitespace/comma split — deterministic). */
function nameTokens(value: string): ReadonlySet<string> {
  return new Set(
    value
      .toLowerCase()
      .split(/[\s,]+/)
      .filter((token) => token.length > 0),
  );
}

/**
 * THE DETERMINISTIC PARTNER-MATCH SCORING (pure — the unit spec's own
 * arm; D-05's own law: a deterministic score over the tenant's own
 * suppliers, never a model guess):
 *
 * - exact name (case-insensitive, trimmed — against the supplier's EN
 *   name OR its AR name) = 1.0;
 * - else tax-id exact match (case-insensitive) = 0.98;
 * - else the best name-token-overlap ratio (Jaccard over the extracted
 *   name's tokens vs each candidate name's tokens) when ≥ 0.5;
 * - else null (no proposal — the user picks the supplier manually).
 *
 * Ties keep the FIRST candidate in the caller's stable order (the
 * store's code-ordered probe) — deterministic by construction.
 */
export function scoreSupplierMatch(input: {
  readonly supplierName: string;
  readonly supplierTaxId: string | null;
  readonly candidates: readonly OcrSupplierCandidate[];
}): OcrPartnerMatch | null {
  const extractedName = input.supplierName.trim().toLowerCase();
  const extractedTax = input.supplierTaxId?.trim().toUpperCase() ?? null;
  const extractedTokens = nameTokens(input.supplierName);
  let best: { candidate: OcrSupplierCandidate; score: number } | null = null;
  for (const candidate of input.candidates) {
    const names = [candidate.name, candidate.nameAr ?? ""]
      .map((value) => value.trim().toLowerCase())
      .filter((value) => value !== "");
    // (1) exact name — the strongest deterministic signal.
    if (extractedName !== "" && names.some((name) => name === extractedName)) {
      return { supplierId: candidate.id, supplierName: candidate.name, score: 1 };
    }
    // (2) tax-id exact.
    const taxMatched =
      extractedTax !== null &&
      candidate.taxNumber !== null &&
      candidate.taxNumber.trim().toUpperCase() === extractedTax;
    if (taxMatched && best === null) {
      best = { candidate, score: 0.98 };
      continue;
    }
    // (3) the best name-token-overlap ratio.
    if (extractedName !== "" && !taxMatched) {
      let ratio = 0;
      for (const name of names) {
        const tokens = nameTokens(name);
        if (tokens.size === 0) {
          continue;
        }
        let intersection = 0;
        for (const token of tokens) {
          if (extractedTokens.has(token)) {
            intersection += 1;
          }
        }
        const union = new Set([...extractedTokens, ...tokens]).size;
        if (union > 0) {
          ratio = Math.max(ratio, intersection / union);
        }
      }
      if (ratio >= 0.5 && (best === null || best.score < ratio)) {
        best = { candidate, score: ratio };
      }
    }
  }
  if (best === null) {
    return null;
  }
  return { supplierId: best.candidate.id, supplierName: best.candidate.name, score: best.score };
}

/** One staged draft line (the confirm's editable shape — the accountId
 * is the HUMAN's own completion of what the extraction cannot know). */
export interface OcrConfirmLineEdit {
  readonly description: string;
  readonly qty: string;
  readonly unitPrice: string;
  readonly accountId?: string;
}

/** The human-confirmation edits (INV-045 clause (2): the user disposes
 * — the branch + the supplier are the user's OWN inputs, never the
 * extraction's guesses; the optional members override the staged
 * extraction's values). */
export interface OcrConfirmEdits {
  readonly branchId: string;
  readonly supplierId: string;
  readonly invoiceNo?: string;
  readonly invoiceDate?: string;
  readonly dueDate?: string | null;
  readonly currencyCode?: string;
  readonly exchangeRate?: string | null;
  readonly lines?: readonly OcrConfirmLineEdit[];
}

/** The staged payload's own shape (D-05: the extraction + the proposal
 * + the confidence record — the review surface renders it verbatim). */
export interface OcrStagedPayload {
  readonly extraction: InvoiceExtraction;
  readonly partnerMatch: OcrPartnerMatch | null;
}

@Injectable()
export class OcrService {
  constructor(
    private readonly settings: AiSettingsService,
    private readonly usage: AiUsageService,
    private readonly invoices: SupplierInvoiceService,
    private readonly audit: AuditService,
  ) {}

  /**
   * THE INGEST: the guardrails → the adapter → the extraction → the
   * partner-match PROPOSAL → the staged suggestion → ONE audited +
   * cost-accounted record (the two-way provenance link: the staged row
   * carries the interaction id; the interaction's outcome carries the
   * suggestion id).
   *
   * The optional `adapterOverride` is the TESTS' injection seam (the
   * DB spec drives the REAL services over a scripted fixture adapter —
   * the D-03 two-provider law: the provider is data); production calls
   * resolve the tenant's adapter family through the settings plane.
   */
  async ingest(
    input: {
      readonly actorUserId: string | null;
      readonly mimeType: "image/png" | "image/jpeg" | "application/pdf";
      readonly dataBase64: string;
      readonly source: "inline" | "email_intake";
    },
    adapterOverride?: ExtractionAdapterPort,
  ): Promise<{
    readonly suggestionId: string;
    readonly extraction: InvoiceExtraction;
    readonly partnerMatch: OcrPartnerMatch | null;
  }> {
    const startedAt = Date.now();
    // (a) THE PRE-CALL GATE: the opt-in floor + the cost hard stop (the
    // typed refusals propagate — INV-045's floors, never a silent skip).
    const guardrails = await this.settings.guardrails();
    await this.usage.assertCanSpend();
    // (b) THE ADAPTER (the port law — the scripted default fails CLOSED
    // with the typed unavailability, never a guessed draft).
    const adapter =
      adapterOverride !== undefined ? adapterOverride : (await this.settings.resolveAdapters()).extraction;
    // (c) THE EXTRACTION (per-field confidences; every numeric a
    // canonical decimal string — the money-decimals law).
    const extraction = await adapter.extractInvoice({
      mimeType: input.mimeType,
      dataBase64: input.dataBase64,
    });
    // (d) THE PARTNER-MATCH PROPOSAL (deterministic over the tenant's
    // own ACTIVE suppliers — proposes only, the confirm disposes).
    const candidates = await store.listSupplierCandidates(OCR_SUPPLIER_CANDIDATE_LIMIT);
    const partnerMatch = scoreSupplierMatch({
      supplierName: extraction.supplierName,
      supplierTaxId: extraction.supplierTaxId,
      candidates,
    });
    // (e) THE STAGING (D-05: the draft suggestion, status pending —
    // never a financial write; the overall confidence is the
    // grossTotalConfidence, the payload carries the per-field record).
    const suggestion = await store.insertSuggestion({
      type: OCR_SUGGESTION_TYPE,
      payload: { extraction, partnerMatch } satisfies OcrStagedPayload,
      status: "pending",
      confidence: extraction.grossTotalConfidence,
      targetEntityType: null,
      targetEntityId: null,
      aiInteractionId: null,
      source: input.source,
    });
    // (f) ONE RECORDED CALL: the audit row + the cost row (the D-19
    // extractionPerCall floor — the accounting is real even under the
    // scripted provider) + the provenance link both ways.
    const floors = await this.settings.costFloors();
    const interactionId = await this.usage.recordCall({
      actorUserId: input.actorUserId,
      feature: "ocr",
      providerId: adapter.id,
      model: adapter.model,
      promptTokens: null,
      completionTokens: extraction.usageTokens,
      outcome: { suggestionId: suggestion.id, supplierName: extraction.supplierName },
      disposition: "staged",
      durationMs: Date.now() - startedAt,
      costAmount: floors.extractionPerCall,
      currencyCode: guardrails.currency,
    });
    await store.attachSuggestionInteraction(suggestion.id, interactionId);
    // (g) the staged result (the review surface's own input).
    return { suggestionId: suggestion.id, extraction, partnerMatch };
  }

  /** Load the staged payload with the typed refusals (unknown id; a
   * non-pending or non-OCR row can never confirm/discard/reject). */
  private async loadPending(suggestionId: string): Promise<{
    readonly id: string;
    readonly payload: OcrStagedPayload;
  }> {
    const suggestion = await store.getSuggestion(suggestionId);
    if (suggestion === undefined) {
      throw new AiSuggestionNotFoundError(suggestionId);
    }
    if (suggestion.status !== "pending") {
      throw new AiSuggestionStateError(suggestionId, suggestion.status);
    }
    if (suggestion.type !== OCR_SUGGESTION_TYPE) {
      throw new AiSuggestionStateError(
        suggestionId,
        suggestion.status,
        `The staged suggestion '${suggestionId}' is of type '${suggestion.type}', not an OCR invoice draft — this gate reviews OCR drafts only / هذا البوابة تراجع مسودات الفواتير المقروءة ضوئياً فقط`,
      );
    }
    const payload = suggestion.payload as Partial<OcrStagedPayload>;
    if (payload.extraction === undefined) {
      throw new AiSuggestionStateError(
        suggestionId,
        suggestion.status,
        `The staged suggestion '${suggestionId}' carries no extraction payload — it cannot be confirmed / الاقتراح لا يحمل حمولة استخراج صالحة`,
      );
    }
    return { id: suggestion.id, payload: payload as OcrStagedPayload };
  }

  /**
   * THE HUMAN CONFIRMATION GATE (INV-045 clauses (1)+(2) — acceptance
   * #5 + #3): merge the user's edits over the staged extraction, then
   * create the AP DRAFT through the EXISTING SupplierInvoiceService
   * under the CONFIRMING user's identity (actorId = the human — never
   * an AI principal). The created draft is a DRAFT — never posted (the
   * existing AP ladder owns posting). The suggestion then flips
   * accepted (reviewed_by = the human; the review pair records the
   * draft id in its note).
   */
  async confirm(input: {
    readonly actorUserId: string;
    readonly suggestionId: string;
    readonly edits: OcrConfirmEdits;
  }): Promise<{ readonly draftId: string }> {
    const staged = await this.loadPending(input.suggestionId);
    const extraction = staged.payload.extraction;
    const lines =
      input.edits.lines ??
      extraction.lines.map((line) => ({
        description: line.description,
        qty: line.qty,
        unitPrice: line.unitPrice,
        accountId: undefined,
      }));
    const draft = await this.invoices.create({
      branchId: input.edits.branchId,
      supplierId: input.edits.supplierId,
      invoiceNo: input.edits.invoiceNo ?? extraction.invoiceNo,
      invoiceDate: input.edits.invoiceDate ?? extraction.invoiceDate,
      dueDate: input.edits.dueDate !== undefined ? input.edits.dueDate : extraction.dueDate,
      currencyCode: input.edits.currencyCode ?? extraction.currencyCode,
      exchangeRate: input.edits.exchangeRate ?? null,
      poId: null,
      note: `OCR (suggestion ${staged.id})`,
      noteAr: `قراءة ضوئية (اقتراح ${staged.id})`,
      actorId: input.actorUserId,
      lines: lines.map((line) => ({
        grnLineId: null,
        itemId: null,
        accountId: line.accountId ?? null,
        description: line.description,
        descriptionAr: null,
        qty: line.qty,
        unitPrice: line.unitPrice,
        taxCodeId: null,
        vatRecoverable: null,
        note: null,
      })),
    });
    const reviewed = await store.reviewSuggestion(staged.id, {
      status: "accepted",
      reviewedBy: input.actorUserId,
      note: draft.id,
    });
    if (reviewed === undefined) {
      // The concurrent-transition race (another reviewer flipped the
      // row between the load and this act) — the typed refusal; the
      // draft stays a DRAFT (the human resolves it through the AP flow).
      throw new AiSuggestionStateError(staged.id, "pending");
    }
    await this.audit.record({
      action: "ai.ocr.confirmed",
      entityType: "supplier_invoice",
      entityId: draft.id,
      actorId: input.actorUserId,
      after: {
        suggestionId: staged.id,
        invoiceNo: draft.invoiceNo,
        draftStatus: draft.status,
        supplierId: draft.supplierId,
        totalGross: draft.totalGross,
      },
    });
    return { draftId: draft.id };
  }

  /** The discard act (status dismissed — the review-pair law). */
  async discard(input: {
    readonly actorUserId: string;
    readonly suggestionId: string;
    readonly reason?: string;
  }): Promise<void> {
    await this.review(input.suggestionId, "dismissed", input.actorUserId, input.reason ?? null);
  }

  /** The reject act (status rejected — the review-pair law). */
  async rejectSuggestion(input: {
    readonly actorUserId: string;
    readonly suggestionId: string;
    readonly reason?: string;
  }): Promise<void> {
    await this.review(input.suggestionId, "rejected", input.actorUserId, input.reason ?? null);
  }

  private async review(
    suggestionId: string,
    status: "dismissed" | "rejected",
    reviewedBy: string,
    note: string | null,
  ): Promise<void> {
    const staged = await store.getSuggestion(suggestionId);
    if (staged === undefined) {
      throw new AiSuggestionNotFoundError(suggestionId);
    }
    if (staged.status !== "pending") {
      throw new AiSuggestionStateError(suggestionId, staged.status);
    }
    const reviewed = await store.reviewSuggestion(suggestionId, { status, reviewedBy, note });
    if (reviewed === undefined) {
      throw new AiSuggestionStateError(suggestionId, staged.status);
    }
  }

  /** The review board's queue (the staged extractions by status/type). */
  async queue(filter: { readonly status?: string; readonly type?: string }) {
    return store.listSuggestions({
      status: filter.status,
      type: filter.type,
      limit: QUEUE_LIMIT,
    });
  }

  /** One suggestion's own read (the review drawer's fetch). */
  async suggestion(id: string): Promise<store.AiSuggestionRow> {
    const suggestion = await store.getSuggestion(id);
    if (suggestion === undefined) {
      throw new AiSuggestionNotFoundError(id);
    }
    return suggestion;
  }
}
