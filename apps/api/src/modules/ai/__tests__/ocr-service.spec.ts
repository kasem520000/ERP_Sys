import { beforeEach, describe, expect, it, vi } from "vitest";

import { AiSettingsService } from "../application/ai-settings-service";
import { AiUsageService } from "../application/ai-usage-service";
import { AuditService } from "../../audit/application/audit.service";
import { SupplierInvoiceService } from "../../purchasing/application/supplier-invoices";
import {
  OCR_SUGGESTION_TYPE,
  OcrService,
  scoreSupplierMatch,
} from "../application/ocr-service";
import { ScriptedExtractionAdapter } from "../application/model-adapters/scripted-adapter";
import type { InvoiceExtraction } from "../domain/model-adapter";
import { AiSuggestionNotFoundError, AiSuggestionStateError } from "../domain/ai-errors";

/**
 * PHASE-064 (W-253 — T-06) · `ocr-service.spec` — THE OCR PIPELINE over
 * the faked settings/usage/extraction planes (the unit law: no DB, no
 * Nest container; the ScriptedExtractionAdapter IS the provider — the
 * D-03 two-provider law), the store mocked at its single seam:
 *
 * - (i) THE DETERMINISTIC PARTNER-MATCH SCORING (pure — D-05's own
 *   law): the exact name 1.0 (the EN and the AR sides), the tax-id
 *   exact 0.98, the name-token-overlap ratio ≥ 0.5, the sub-0.5 null,
 *   and the tie-break's stable first-candidate order.
 * - (ii) THE GOLDEN INGEST STAGING: the fixture extraction → the
 *   staged ai_suggestions row (type ocr_invoice_draft, status pending,
 *   the grossTotal confidence, the payload = the extraction + the
 *   partner-match PROPOSAL) + ONE recorded call (feature "ocr",
 *   disposition "staged", the extractionPerCall cost floor) + the
 *   two-way provenance link.
 * - (iii) THE CONFIRMATION GATE: the user's edits merged over the
 *   staged extraction → the AP DRAFT through SupplierInvoiceService
 *   under the CONFIRMING user's identity (actorId = the human) → the
 *   suggestion flips accepted (reviewed_by = the human, the note
 *   carries the draft id).
 * - (iv) THE TYPED REFUSALS: the not-pending confirm + the unknown id
 *   (the review-pair law).
 */

// The SINGLE mocked seam: the AI family's store (the suggestion
// register + the supplier-candidate probe — the same law the copilot
// spec applies to the reporting registry).
vi.mock("../infrastructure/ai.store", () => ({
  listSupplierCandidates: vi.fn(),
  insertSuggestion: vi.fn(),
  attachSuggestionInteraction: vi.fn(),
  getSuggestion: vi.fn(),
  reviewSuggestion: vi.fn(),
  listSuggestions: vi.fn(),
}));

import * as store from "../infrastructure/ai.store";

const listSupplierCandidatesMock = vi.mocked(store.listSupplierCandidates);
const insertSuggestionMock = vi.mocked(store.insertSuggestion);
const attachSuggestionInteractionMock = vi.mocked(store.attachSuggestionInteraction);
const getSuggestionMock = vi.mocked(store.getSuggestion);
const reviewSuggestionMock = vi.mocked(store.reviewSuggestion);

const ACTOR = "64050000-0000-4000-8000-000000000064";
const SUGGESTION_ID = "64050000-0000-4000-8000-0000000000f1";
const INTERACTION_ID = "64050000-0000-4000-8000-0000000000f2";
const SUPPLIER_ID = "64050000-0000-4000-8000-0000000000a1";
const BRANCH_ID = "64050000-0000-4000-8000-0000000000e2";
const EXPENSE_ACCOUNT = "64050000-0000-4000-8000-0000000000a2";
const DRAFT_ID = "64050000-0000-4000-8000-0000000000d1";

const DOCUMENT_B64 = "aXRlbS1pbnZvaWNlLXBob3RvLWZpeHR1cmU=";

/** The golden fixture extraction (an Arabic supplier invoice — every
 * numeric a canonical decimal string, the per-field confidences real). */
const GOLDEN_EXTRACTION: InvoiceExtraction = {
  supplierName: "شركة التوريدات الحديثة",
  supplierNameConfidence: 0.97,
  supplierTaxId: "310000000000003",
  supplierTaxIdConfidence: 0.95,
  invoiceNo: "INV-2026-0042",
  invoiceNoConfidence: 0.99,
  invoiceDate: "2026-12-05",
  invoiceDateConfidence: 0.98,
  dueDate: "2027-01-04",
  dueDateConfidence: 0.88,
  currencyCode: "SAR",
  currencyCodeConfidence: 0.99,
  lines: [
    {
      description: "استشارات فنية",
      descriptionConfidence: 0.92,
      qty: "1",
      qtyConfidence: 0.95,
      unitPrice: "1000",
      unitPriceConfidence: 0.93,
    },
    {
      description: "صيانة سنوية",
      descriptionConfidence: 0.91,
      qty: "2",
      qtyConfidence: 0.94,
      unitPrice: "150",
      unitPriceConfidence: 0.92,
    },
  ],
  vatTotal: "195.0000",
  vatTotalConfidence: 0.94,
  netTotal: "1300.0000",
  netTotalConfidence: 0.95,
  grossTotal: "1495.0000",
  grossTotalConfidence: 0.96,
  usageTokens: 850,
};

interface RecordedCall {
  actorUserId: string | null;
  feature: string;
  providerId: string;
  model: string;
  promptTokens: number | null;
  completionTokens: number | null;
  outcome: Record<string, unknown>;
  disposition: string;
  costAmount: string;
  currencyCode: string;
}

/** The fakes: plain objects with the needed methods (the copilot spec's
 * own builder law). */
function buildService(extraction: InvoiceExtraction = GOLDEN_EXTRACTION) {
  const recorded: RecordedCall[] = [];
  const createdDrafts: unknown[] = [];
  const audits: { action: string; entityId: string }[] = [];
  const adapter = new ScriptedExtractionAdapter({ [DOCUMENT_B64]: extraction }, "scripted-ocr");
  const settings = {
    guardrails: async () => ({ optIn: true, cap: "100.0000", thresholdPct: "80.00", currency: "USD" }),
    resolveAdapters: async () => ({
      chat: adapter,
      extraction: adapter,
      speech: adapter,
    }),
    costFloors: async () => ({
      inputPer1k: "0.0015",
      outputPer1k: "0.006",
      extractionPerCall: "0.0125",
      transcriptionPerCall: "0",
    }),
  } as unknown as AiSettingsService;
  const usage = {
    assertCanSpend: async () => ({ allowed: true as const }),
    recordCall: async (input: RecordedCall) => {
      recorded.push(input);
      return INTERACTION_ID;
    },
  } as unknown as AiUsageService;
  const invoices = {
    create: async (input: unknown) => {
      createdDrafts.push(input);
      return {
        id: DRAFT_ID,
        invoiceNo: "INV-2026-0042",
        status: "DRAFT",
        supplierId: SUPPLIER_ID,
        totalGross: "1300.0000",
      };
    },
  } as unknown as SupplierInvoiceService;
  const audit = {
    record: async (input: { action: string; entityId: string }) => {
      audits.push({ action: input.action, entityId: input.entityId });
    },
  } as unknown as AuditService;
  return {
    service: new OcrService(settings, usage, invoices, audit),
    recorded,
    createdDrafts,
    audits,
    adapter,
  };
}

function suggestionRow(overrides: Partial<store.AiSuggestionRow> = {}): store.AiSuggestionRow {
  return {
    id: SUGGESTION_ID,
    tenant_id: "64050000-0000-4000-8000-000000000001",
    created_at: "2026-12-17T00:00:00Z",
    updated_at: "2026-12-17T00:00:00Z",
    version: 1,
    type: OCR_SUGGESTION_TYPE,
    payload: { extraction: GOLDEN_EXTRACTION, partnerMatch: null },
    status: "pending",
    confidence: "0.9600",
    target_entity_type: null,
    target_entity_id: null,
    ai_interaction_id: null,
    source: "inline",
    reviewed_by: null,
    reviewed_at: null,
    review_note: null,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("PHASE-064 W-253 — (i) the deterministic partner-match scoring (pure — D-05: proposes only)", () => {
  const CANDIDATES = [
    {
      id: SUPPLIER_ID,
      code: "SUP-01",
      name: "Modern Supplies Company",
      nameAr: "شركة التوريدات الحديثة",
      taxNumber: "310000000000003",
    },
    {
      id: "64050000-0000-4000-8000-0000000000b2",
      code: "SUP-02",
      name: "Gulf Hardware LLC",
      nameAr: "شركة الخليج للأدوات",
      taxNumber: "310000000000004",
    },
  ];

  it("the EXACT NAME (case-insensitive) scores 1.0 — the EN side and the AR side both", () => {
    expect(
      scoreSupplierMatch({
        supplierName: "modern supplies company",
        supplierTaxId: null,
        candidates: CANDIDATES,
      }),
    ).toEqual({ supplierId: SUPPLIER_ID, supplierName: "Modern Supplies Company", score: 1 });
    expect(
      scoreSupplierMatch({
        supplierName: "شركة التوريدات الحديثة",
        supplierTaxId: null,
        candidates: CANDIDATES,
      }),
    ).toEqual({ supplierId: SUPPLIER_ID, supplierName: "Modern Supplies Company", score: 1 });
  });

  it("the TAX-ID exact match scores 0.98 when no name matches exactly", () => {
    expect(
      scoreSupplierMatch({
        supplierName: "مؤسسة مختلفة تماماً للتجارة",
        supplierTaxId: "310000000000003",
        candidates: CANDIDATES,
      }),
    ).toEqual({ supplierId: SUPPLIER_ID, supplierName: "Modern Supplies Company", score: 0.98 });
  });

  it("the exact NAME wins over the tax id (1.0 > 0.98 — the strongest deterministic signal first)", () => {
    expect(
      scoreSupplierMatch({
        supplierName: "Gulf Hardware LLC",
        supplierTaxId: "310000000000003",
        candidates: CANDIDATES,
      }),
    ).toEqual({ supplierId: "64050000-0000-4000-8000-0000000000b2", supplierName: "Gulf Hardware LLC", score: 1 });
  });

  it("the best name-token-overlap ratio ≥ 0.5 proposes; below 0.5 proposes NOTHING", () => {
    // 2 shared tokens of 4 in the union → 0.5 (exactly at the floor).
    expect(
      scoreSupplierMatch({
        supplierName: "Gulf Hardware Trading",
        supplierTaxId: null,
        candidates: CANDIDATES,
      }),
    ).toEqual({ supplierId: "64050000-0000-4000-8000-0000000000b2", supplierName: "Gulf Hardware LLC", score: 0.5 });
    // 1 shared token of 5 in the union → 0.2 < 0.5: NO proposal (the user picks).
    expect(
      scoreSupplierMatch({
        supplierName: "Gulf Software House Group",
        supplierTaxId: null,
        candidates: CANDIDATES,
      }),
    ).toBeNull();
  });

  it("an empty candidate set proposes nothing (deterministic, never a guess)", () => {
    expect(
      scoreSupplierMatch({ supplierName: "Modern Supplies Company", supplierTaxId: null, candidates: [] }),
    ).toBeNull();
  });

  it("ties keep the FIRST candidate in the caller's stable order (deterministic by construction)", () => {
    const twinA = { id: "64050000-0000-4000-8000-0000000000aa", code: "SUP-A", name: "Alpha Trading", nameAr: null, taxNumber: null };
    const twinB = { id: "64050000-0000-4000-8000-0000000000ab", code: "SUP-B", name: "Alpha Trading", nameAr: null, taxNumber: null };
    expect(
      scoreSupplierMatch({ supplierName: "alpha trading", supplierTaxId: null, candidates: [twinA, twinB] }),
    ).toEqual({ supplierId: twinA.id, supplierName: "Alpha Trading", score: 1 });
  });
});

describe("PHASE-064 W-253 — (ii) the golden ingest: the staged suggestion + the recorded call (the two-way provenance)", () => {
  it("stages the ocr_invoice_draft row (pending, the grossTotal confidence, the payload = the extraction + the proposal) and records ONE ocr call", async () => {
    const { service, recorded } = buildService();
    listSupplierCandidatesMock.mockResolvedValue([
      {
        id: SUPPLIER_ID,
        code: "SUP-01",
        name: "Modern Supplies Company",
        nameAr: "شركة التوريدات الحديثة",
        taxNumber: "310000000000003",
      },
    ]);
    insertSuggestionMock.mockResolvedValue(suggestionRow());
    attachSuggestionInteractionMock.mockResolvedValue(undefined);

    const result = await service.ingest({
      actorUserId: ACTOR,
      mimeType: "image/png",
      dataBase64: DOCUMENT_B64,
      source: "inline",
    });

    // The staged row: type ocr_invoice_draft, status pending, the
    // grossTotalConfidence as the overall confidence, source inline.
    expect(insertSuggestionMock).toHaveBeenCalledWith({
      type: OCR_SUGGESTION_TYPE,
      payload: {
        extraction: GOLDEN_EXTRACTION,
        partnerMatch: { supplierId: SUPPLIER_ID, supplierName: "Modern Supplies Company", score: 1 },
      },
      status: "pending",
      confidence: GOLDEN_EXTRACTION.grossTotalConfidence,
      targetEntityType: null,
      targetEntityId: null,
      aiInteractionId: null,
      source: "inline",
    });
    // ONE recorded call: feature "ocr", disposition "staged", the
    // extraction tokens + the extractionPerCall cost floor.
    expect(recorded).toHaveLength(1);
    expect(recorded[0]).toMatchObject({
      actorUserId: ACTOR,
      feature: "ocr",
      providerId: "scripted",
      promptTokens: null,
      completionTokens: 850,
      disposition: "staged",
      costAmount: "0.0125",
      currencyCode: "USD",
    });
    expect(recorded[0]!.outcome).toEqual({
      suggestionId: SUGGESTION_ID,
      supplierName: GOLDEN_EXTRACTION.supplierName,
    });
    // The two-way provenance link: the staged row carries the
    // interaction id it was extracted under.
    expect(attachSuggestionInteractionMock).toHaveBeenCalledWith(SUGGESTION_ID, INTERACTION_ID);
    expect(result).toEqual({
      suggestionId: SUGGESTION_ID,
      extraction: GOLDEN_EXTRACTION,
      partnerMatch: { supplierId: SUPPLIER_ID, supplierName: "Modern Supplies Company", score: 1 },
    });
  });

  it("no supplier candidate → NO proposal (the user picks the supplier manually — never a guess)", async () => {
    const { service, recorded } = buildService({
      ...GOLDEN_EXTRACTION,
      supplierName: "Unknown Vendor GmbH",
    });
    listSupplierCandidatesMock.mockResolvedValue([]);
    insertSuggestionMock.mockResolvedValue(suggestionRow());
    attachSuggestionInteractionMock.mockResolvedValue(undefined);

    const result = await service.ingest({
      actorUserId: ACTOR,
      mimeType: "application/pdf",
      dataBase64: DOCUMENT_B64,
      source: "email_intake",
    });
    expect(result.partnerMatch).toBeNull();
    expect(insertSuggestionMock).toHaveBeenCalledWith(
      expect.objectContaining({ source: "email_intake" }),
    );
    expect(recorded).toHaveLength(1);
  });
});

describe("PHASE-064 W-253 — (iii) the confirmation gate: the AP DRAFT under the CONFIRMING user's identity", () => {
  it("merges the edits over the staged extraction → create() with actorId = the HUMAN, then the accepted flip + the audit", async () => {
    const { service, createdDrafts, audits } = buildService();
    getSuggestionMock.mockResolvedValue(suggestionRow());
    reviewSuggestionMock.mockResolvedValue(
      suggestionRow({ status: "accepted", reviewed_by: ACTOR, review_note: DRAFT_ID }),
    );

    const result = await service.confirm({
      actorUserId: ACTOR,
      suggestionId: SUGGESTION_ID,
      edits: {
        branchId: BRANCH_ID,
        supplierId: SUPPLIER_ID,
        lines: [
          { description: "استشارات فنية", qty: "1", unitPrice: "1000", accountId: EXPENSE_ACCOUNT },
          { description: "صيانة سنوية", qty: "2", unitPrice: "150", accountId: EXPENSE_ACCOUNT },
        ],
      },
    });

    expect(result).toEqual({ draftId: DRAFT_ID });
    // THE EXISTING SERVICE'S OWN SHAPE: the staged extraction's
    // invoiceNo/date/due/currency ride through (the edits did not
    // override them), the lines carry the user's accountIds, and the
    // actor is the CONFIRMING human — never an AI principal.
    expect(createdDrafts).toHaveLength(1);
    expect(createdDrafts[0]).toMatchObject({
      branchId: BRANCH_ID,
      supplierId: SUPPLIER_ID,
      invoiceNo: "INV-2026-0042",
      invoiceDate: "2026-12-05",
      dueDate: "2027-01-04",
      currencyCode: "SAR",
      exchangeRate: null,
      poId: null,
      actorId: ACTOR,
      lines: [
        {
          grnLineId: null,
          itemId: null,
          accountId: EXPENSE_ACCOUNT,
          description: "استشارات فنية",
          qty: "1",
          unitPrice: "1000",
          taxCodeId: null,
        },
        {
          grnLineId: null,
          itemId: null,
          accountId: EXPENSE_ACCOUNT,
          description: "صيانة سنوية",
          qty: "2",
          unitPrice: "150",
          taxCodeId: null,
        },
      ],
    });
    // The accepted flip: the review pair records the HUMAN reviewer +
    // the draft id in the note (the review-pair law).
    expect(reviewSuggestionMock).toHaveBeenCalledWith(SUGGESTION_ID, {
      status: "accepted",
      reviewedBy: ACTOR,
      note: DRAFT_ID,
    });
    expect(audits).toEqual([
      { action: "ai.ocr.confirmed", entityId: DRAFT_ID },
    ]);
  });

  it("the edits OVERRIDE the staged extraction (the user disposes — partner matching proposes)", async () => {
    const { service, createdDrafts } = buildService();
    getSuggestionMock.mockResolvedValue(suggestionRow());
    reviewSuggestionMock.mockResolvedValue(suggestionRow({ status: "accepted" }));

    await service.confirm({
      actorUserId: ACTOR,
      suggestionId: SUGGESTION_ID,
      edits: {
        branchId: BRANCH_ID,
        supplierId: "64050000-0000-4000-8000-0000000000b2",
        invoiceNo: "CORRECTED-0042",
        invoiceDate: "2026-12-06",
        dueDate: null,
        currencyCode: "USD",
        exchangeRate: "3.75000000",
      },
    });
    expect(createdDrafts[0]).toMatchObject({
      supplierId: "64050000-0000-4000-8000-0000000000b2",
      invoiceNo: "CORRECTED-0042",
      invoiceDate: "2026-12-06",
      dueDate: null,
      currencyCode: "USD",
      exchangeRate: "3.75000000",
    });
  });
});

describe("PHASE-064 W-253 — (iv) the typed refusals (the review-pair law)", () => {
  it("a NOT-PENDING suggestion refuses the confirm with the typed state error — nothing is created", async () => {
    const { service, createdDrafts } = buildService();
    getSuggestionMock.mockResolvedValue(suggestionRow({ status: "dismissed" }));

    await expect(
      service.confirm({
        actorUserId: ACTOR,
        suggestionId: SUGGESTION_ID,
        edits: { branchId: BRANCH_ID, supplierId: SUPPLIER_ID },
      }),
    ).rejects.toBeInstanceOf(AiSuggestionStateError);
    expect(createdDrafts).toHaveLength(0);
    expect(reviewSuggestionMock).not.toHaveBeenCalled();
  });

  it("an UNKNOWN suggestion id refuses the confirm with the typed not-found error", async () => {
    const { service } = buildService();
    getSuggestionMock.mockResolvedValue(undefined);

    await expect(
      service.confirm({
        actorUserId: ACTOR,
        suggestionId: SUGGESTION_ID,
        edits: { branchId: BRANCH_ID, supplierId: SUPPLIER_ID },
      }),
    ).rejects.toBeInstanceOf(AiSuggestionNotFoundError);
  });

  it("the discard act flips the row dismissed with the reviewer pair + the reason note", async () => {
    const { service } = buildService();
    getSuggestionMock.mockResolvedValue(suggestionRow());
    reviewSuggestionMock.mockResolvedValue(suggestionRow({ status: "dismissed", review_note: "نسخة مكررة" }));

    await service.discard({
      actorUserId: ACTOR,
      suggestionId: SUGGESTION_ID,
      reason: "نسخة مكررة",
    });
    expect(reviewSuggestionMock).toHaveBeenCalledWith(SUGGESTION_ID, {
      status: "dismissed",
      reviewedBy: ACTOR,
      note: "نسخة مكررة",
    });
  });

  it("the reject act refuses on a not-pending row (the review pair transitions once)", async () => {
    const { service } = buildService();
    getSuggestionMock.mockResolvedValue(suggestionRow({ status: "accepted" }));

    await expect(
      service.rejectSuggestion({ actorUserId: ACTOR, suggestionId: SUGGESTION_ID }),
    ).rejects.toBeInstanceOf(AiSuggestionStateError);
    expect(reviewSuggestionMock).not.toHaveBeenCalled();
  });
});
