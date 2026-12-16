import { beforeAll, describe, expect, it } from "vitest";
import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, superuserClient } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { AuditService } from "../../modules/audit/application/audit.service";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { NumberingService } from "../../modules/accounting/application/numbering-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { TaxResolverService } from "../../modules/tax/application/tax-resolver-service";
import { WithholdingService } from "../../modules/tax/application/withholding-service";
import { MatchingService } from "../../modules/purchasing/application/matching";
import { SupplierInvoiceService } from "../../modules/purchasing/application/supplier-invoices";
import { ProviderConfigService } from "../../modules/communication/application/provider-config.service";
import { InboxService } from "../../modules/notifications/application/inbox-service";
import { OutboxService } from "../../modules/communication/application/outbox/outbox-service";
import { TemplateService } from "../../modules/communication/application/template-service";
import { AiSettingsService } from "../../modules/ai/application/ai-settings-service";
import { AiUsageService } from "../../modules/ai/application/ai-usage-service";
import { OcrService } from "../../modules/ai/application/ocr-service";
import { ScriptedExtractionAdapter } from "../../modules/ai/application/model-adapters/scripted-adapter";
import type { InvoiceExtraction } from "../../modules/ai/domain/model-adapter";
import { AiSuggestionStateError } from "../../modules/ai/domain/ai-errors";

/**
 * PHASE-064 (W-253 — T-06) · `ocr-pipeline.db.spec` — THE OCR PIPELINE
 * over the REAL services + the REAL data (D-05 THE STAGING LAW; the
 * phase doc §2 item 2 + acceptance #5 + INV-045 clauses (1)+(2)):
 *
 * - (i) THE GOLDEN INGEST: the fixture invoice (an Arabic supplier
 *   photo) extracts with per-field confidences → the STAGED
 *   ai_suggestions row (type ocr_invoice_draft, status pending, the
 *   grossTotal confidence, the payload = the extraction + the
 *   partner-match PROPOSAL — the seeded supplier proposed at 1.0, the
 *   exact AR-name match) + the ai_interactions row (feature "ocr",
 *   disposition "staged", the two-way provenance link) + the cost row
 *   (the extractionPerCall floor — the accounting is real even under
 *   the scripted provider).
 * - (ii) THE CONFIRMATION GATE (acceptance #5 + INV-045 clauses (1)+(2)):
 *   the confirm with the user's edits (the branch + the supplier + the
 *   per-line expense account — what the extraction cannot know) → the
 *   AP DRAFT created through the REAL SupplierInvoiceService under the
 *   CONFIRMING user's identity (the draft's created_by is the HUMAN)
 *   + the suggestion flips accepted (reviewed_by = the same human).
 * - (iii) THE NO-AUTO-WRITE PROOF: the created draft's status is DRAFT
 *   — NEVER POSTED (the posting ladder is a separate act this phase
 *   never automates; no journal entry exists for the draft).
 * - (iv) THE DISCARD PATH: a second staged suggestion (no partner
 *   proposal — the user picks) discards → status dismissed + the review
 *   pair (reviewed_by + reviewed_at together, the 0233 CHECK's own
 *   law).
 * - (v) THE TYPED REFUSAL: a confirm on the dismissed row refuses with
 *   the typed state error (the review-pair law: only pending rows
 *   transition).
 *
 * The fixture tenant: a FRESH 6405 id block (the W-252 6404 precedent)
 * — the SUPPLIER partner (with its tax number), a branch, the postable
 * EXPENSE account the invoice lines target, the fiscal year + periods,
 * and the AI settings row (opted-in, the scripted provider, the
 * extraction cost floor — W-250's own floor: the scripted provider
 * needs no no-training ack).
 */

const TENANT_OCR = "64050000-0000-4000-8000-000000000001";
const OCR_ACTOR = "64050000-0000-4000-8000-000000000064";
const OCR_SUPPLIER = "64050000-0000-4000-8000-0000000000a1";
const OCR_BRANCH = "64050000-0000-4000-8000-0000000000e2";
const OCR_EXPENSE_ACCOUNT = "64050000-0000-4000-8000-0000000000a2";

const DOC_B64 = "aXRlbS1pbnZvaWNlLXBob3RvLWZpeHR1cmU="; // the golden photo fixture
const DOC_B64_UNKNOWN = "dW5rbm93bi12ZW5kb3ItcGhvdG8="; // the no-proposal fixture

const SUPPLIER_NAME_EN = "Modern Supplies Company";
const SUPPLIER_NAME_AR = "شركة التوريدات الحديثة";

/** The golden fixture extraction (an Arabic supplier invoice — every
 * numeric a canonical decimal string, the per-field confidences real). */
const GOLDEN_EXTRACTION: InvoiceExtraction = {
  supplierName: SUPPLIER_NAME_AR,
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

/** The second fixture: a supplier the tenant does NOT carry — NO
 * proposal (the user picks manually — never a guess). */
const UNKNOWN_EXTRACTION: InvoiceExtraction = {
  ...GOLDEN_EXTRACTION,
  supplierName: "ورشة الأمل للمعدات",
  supplierTaxId: null,
  supplierTaxIdConfidence: 0.4,
  invoiceNo: "INV-2026-0043",
  invoiceNoConfidence: 0.9,
  lines: [
    {
      description: "قطع غيار",
      descriptionConfidence: 0.87,
      qty: "1",
      qtyConfidence: 0.9,
      unitPrice: "300",
      unitPriceConfidence: 0.88,
    },
  ],
  vatTotal: "45.0000",
  vatTotalConfidence: 0.89,
  netTotal: "300.0000",
  netTotalConfidence: 0.9,
  grossTotal: "345.0000",
  grossTotalConfidence: 0.9,
  usageTokens: 700,
};

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());
const numbering = new NumberingService(audit);
const resolver = new TaxResolverService();
const matching = new MatchingService();
const supplierInvoices = new SupplierInvoiceService(
  audit,
  posting,
  numbering,
  resolver,
  matching,
  new WithholdingService(audit),
);
const settings = new AiSettingsService(audit);
const usage = new AiUsageService(
  settings,
  new OutboxService(new ProviderConfigService(), new InboxService()),
  new TemplateService(),
);
const ocr = new OcrService(settings, usage, supplierInvoices, audit);

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'AI OCR (test)', 'القراءة الضوئية (فحص)', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_OCR],
  );
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, 'ai-ocr-a@testerp.local', 'AI OCR A', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [OCR_ACTOR],
  );
  // The SUPPLIER partner with its tax number (the partner-match probe's
  // own candidate — the exact-name arm proposes it at 1.0).
  await su.query(
    `INSERT INTO partners (id, tenant_id, kind, code, name, name_ar, tax_number)
     VALUES ($1, $2, 'SUPPLIER', 'OCR-SUP-01', $3, $4, $5)
     ON CONFLICT (id) DO NOTHING`,
    [OCR_SUPPLIER, TENANT_OCR, SUPPLIER_NAME_EN, SUPPLIER_NAME_AR, GOLDEN_EXTRACTION.supplierTaxId],
  );
  // The postable EXPENSE account the confirmed lines target (what the
  // extraction cannot know — the user completes it at the review).
  await su.query(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable)
     VALUES ($1, $2, '5100', 'Operating Expenses (OCR probe)', 'مصاريف تشغيلية (فحص القراءة)', 'EXPENSE', true)
     ON CONFLICT (id) DO NOTHING`,
    [OCR_EXPENSE_ACCOUNT, TENANT_OCR],
  );
  await su.query(
    `INSERT INTO branches (id, tenant_id, code, name, name_ar)
     VALUES ($1, $2, 'MAIN', 'OCR Branch', 'فرع القراءة الضوئية') ON CONFLICT (id) DO NOTHING`,
    [OCR_BRANCH, TENANT_OCR],
  );
  const fiscalYearId = generateUuidV7();
  await su.query(
    `INSERT INTO fiscal_years (id, tenant_id, name, start_date, end_date)
     VALUES ($1, $2, 'FY2026 (OCR probe)', '2026-01-01', '2026-12-31')
     ON CONFLICT (id) DO NOTHING`,
    [fiscalYearId, TENANT_OCR],
  );
  for (let month = 1; month <= 12; month += 1) {
    const start = new Date(Date.UTC(2026, month - 1, 1)).toISOString().slice(0, 10);
    const end = new Date(Date.UTC(2026, month, 0)).toISOString().slice(0, 10);
    await su.query(
      `INSERT INTO fiscal_periods (id, tenant_id, fiscal_year_id, name, kind, start_date, end_date, status)
       VALUES ($1, $2, $3, $4, 'REGULAR', $5, $6, 'OPEN')`,
      [generateUuidV7(), TENANT_OCR, fiscalYearId, `2026-${String(month).padStart(2, "0")}`, start, end],
    );
  }
  await withTenant(TENANT_OCR, async () => {
    // THE TENANT OPT-IN (INV-045's own floor): the scripted provider +
    // opt_in TRUE + the cap + the extraction cost floor (the scripted
    // provider needs no no-training ack — W-250's own descriptor floor).
    await settings.update(OCR_ACTOR, {
      optIn: true,
      providerId: "scripted",
      providerConfig: {
        model: "scripted-ocr",
        extractionCostPerCall: "0.0125",
      },
      monthlyCostCap: "100.0000",
      alertThresholdPct: "80.00",
      costCurrency: "USD",
      noTrainingAck: false,
    });
  });
  await su.end();
});

describe("PHASE-064 W-253 — the OCR pipeline over the REAL services + the REAL data", () => {
  it("(i) THE GOLDEN INGEST: the staged suggestion + the partner-match proposal at 1.0 + the interaction + the cost rows", async () => {
    let suggestionId = "";
    await withTenant(TENANT_OCR, async () => {
      const result = await ocr.ingest(
        {
          actorUserId: OCR_ACTOR,
          mimeType: "image/png",
          dataBase64: DOC_B64,
          source: "inline",
        },
        new ScriptedExtractionAdapter({ [DOC_B64]: GOLDEN_EXTRACTION }, "scripted-ocr"),
      );
      suggestionId = result.suggestionId;
      // THE PARTNER-MATCH PROPOSAL: the seeded supplier at 1.0 — the
      // exact AR-name match (proposes only; the user disposes).
      expect(result.partnerMatch).toEqual({
        supplierId: OCR_SUPPLIER,
        supplierName: SUPPLIER_NAME_EN,
        score: 1,
      });
      expect(result.extraction.invoiceNo).toBe("INV-2026-0042");
    });
    const su = await superuserClient();
    const suggestion = await su.query<{
      id: string;
      type: string;
      status: string;
      confidence: string;
      source: string;
      ai_interaction_id: string | null;
      payload: {
        extraction: { invoiceNo: string; supplierName: string };
        partnerMatch: { supplierId: string; score: number } | null;
      };
      reviewed_by: string | null;
      reviewed_at: string | null;
    }>(
      `SELECT * FROM ai_suggestions WHERE tenant_id = $1 AND id = $2`,
      [TENANT_OCR, suggestionId],
    );
    const row = suggestion.rows[0];
    // The staged row: type ocr_invoice_draft, status pending, the
    // grossTotal confidence, the extraction + the proposal in the payload.
    expect(row?.type).toBe("ocr_invoice_draft");
    expect(row?.status).toBe("pending");
    expect(row?.confidence).toBe("0.9600");
    expect(row?.source).toBe("inline");
    expect(row?.payload.extraction.invoiceNo).toBe("INV-2026-0042");
    expect(row?.payload.extraction.supplierName).toBe(SUPPLIER_NAME_AR);
    expect(row?.payload.partnerMatch).toEqual({
      supplierId: OCR_SUPPLIER,
      supplierName: SUPPLIER_NAME_EN,
      score: 1,
    });
    expect(row?.reviewed_by).toBeNull();
    expect(row?.reviewed_at).toBeNull();
    // The audited interaction row (feature ocr, disposition staged, the
    // HUMAN actor, the extraction tokens, the suggestion in the
    // outcome) + the two-way provenance link.
    const interaction = await su.query<{
      id: string;
      feature: string;
      disposition: string;
      actor_user_id: string | null;
      completion_tokens: number;
      outcome: { suggestionId: string; supplierName: string };
    }>(
      `SELECT * FROM ai_interactions WHERE tenant_id = $1 AND feature = 'ocr' ORDER BY created_at DESC LIMIT 1`,
      [TENANT_OCR],
    );
    const interactionRow = interaction.rows[0];
    expect(interactionRow?.disposition).toBe("staged");
    expect(interactionRow?.actor_user_id).toBe(OCR_ACTOR);
    expect(interactionRow?.completion_tokens).toBe(850);
    expect(interactionRow?.outcome.suggestionId).toBe(suggestionId);
    expect(interactionRow?.outcome.supplierName).toBe(SUPPLIER_NAME_AR);
    expect(row?.ai_interaction_id).toBe(interactionRow?.id);
    // THE COST ROW (D-19 — the extractionPerCall floor, real even under
    // the scripted provider).
    const cost = await su.query<{ cost_amount: string; currency_code: string; feature: string }>(
      `SELECT cost_amount, currency_code, feature FROM ai_cost_ledgers
        WHERE tenant_id = $1 AND ai_interaction_id = $2`,
      [TENANT_OCR, interactionRow!.id],
    );
    expect(cost.rows[0]?.cost_amount).toBe("0.0125");
    expect(cost.rows[0]?.currency_code).toBe("USD");
    expect(cost.rows[0]?.feature).toBe("ocr");
    await su.end();
  });

  it("(ii)+(iii) THE CONFIRMATION GATE + THE NO-AUTO-WRITE PROOF: the AP DRAFT through the REAL SupplierInvoiceService under the HUMAN's identity — status DRAFT, never POSTED", async () => {
    let suggestionId = "";
    await withTenant(TENANT_OCR, async () => {
      const staged = await ocr.ingest(
        {
          actorUserId: OCR_ACTOR,
          mimeType: "image/png",
          dataBase64: DOC_B64,
          source: "inline",
        },
        new ScriptedExtractionAdapter({ [DOC_B64]: GOLDEN_EXTRACTION }, "scripted-ocr"),
      );
      suggestionId = staged.suggestionId;
      // THE HUMAN CONFIRMATION GATE: the user's edits complete what the
      // extraction cannot know (the branch + the supplier + the
      // per-line expense account).
      const confirmed = await ocr.confirm({
        actorUserId: OCR_ACTOR,
        suggestionId,
        edits: {
          branchId: OCR_BRANCH,
          supplierId: OCR_SUPPLIER,
          lines: [
            { description: "استشارات فنية", qty: "1", unitPrice: "1000", accountId: OCR_EXPENSE_ACCOUNT },
            { description: "صيانة سنوية", qty: "2", unitPrice: "150", accountId: OCR_EXPENSE_ACCOUNT },
          ],
        },
      });
      expect(confirmed.draftId).not.toBe("");
    });
    const su = await superuserClient();
    const draft = await su.query<{
      id: string;
      status: string;
      invoice_no: string;
      supplier_id: string;
      branch_id: string;
      currency_code: string;
      total_net: string;
      total_tax: string;
      total_gross: string;
      created_by: string | null;
      posted_journal_id: string | null;
      note: string | null;
    }>(
      `SELECT * FROM supplier_invoices WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [TENANT_OCR],
    );
    const draftRow = draft.rows[0];
    // THE NO-AUTO-WRITE PROOF (INV-045 clause (1) + acceptance #3): the
    // created draft is a DRAFT — NEVER POSTED; no journal entry exists;
    // the posting ladder is a separate act this phase never automates.
    expect(draftRow?.status).toBe("DRAFT");
    expect(draftRow?.posted_journal_id).toBeNull();
    // The staged extraction's own numbers rode through (the user's
    // edits completed, never overrode): invoiceNo/date/currency + the
    // net 1000 + 2×150.
    expect(draftRow?.invoice_no).toBe("INV-2026-0042");
    expect(draftRow?.supplier_id).toBe(OCR_SUPPLIER);
    expect(draftRow?.branch_id).toBe(OCR_BRANCH);
    expect(draftRow?.currency_code).toBe("SAR");
    expect(draftRow?.total_net).toBe("1300.0000");
    expect(draftRow?.total_gross).toBe("1300.0000");
    // THE HUMAN PRINCIPAL (INV-045 clause (2)): the draft's created_by is
    // the CONFIRMING user — never an AI identity.
    expect(draftRow?.created_by).toBe(OCR_ACTOR);
    expect(draftRow?.note).toContain("OCR");
    // The suggestion flips accepted: reviewed_by = the same human, the
    // review note carries the draft id (the review-pair law).
    const suggestion = await su.query<{
      status: string;
      reviewed_by: string | null;
      reviewed_at: string | null;
      review_note: string | null;
    }>(
      `SELECT status, reviewed_by, reviewed_at, review_note FROM ai_suggestions
        WHERE tenant_id = $1 AND id = $2`,
      [TENANT_OCR, suggestionId],
    );
    expect(suggestion.rows[0]?.status).toBe("accepted");
    expect(suggestion.rows[0]?.reviewed_by).toBe(OCR_ACTOR);
    expect(suggestion.rows[0]?.reviewed_at).not.toBeNull();
    expect(suggestion.rows[0]?.review_note).toBe(draftRow?.id);
    // The audit row: the confirm act recorded under the human principal.
    const audited = await su.query<{ action: string; entity_id: string; actor_id: string | null }>(
      `SELECT action, entity_id, actor_id FROM audit_events
        WHERE tenant_id = $1 AND action = 'ai.ocr.confirmed' ORDER BY at DESC LIMIT 1`,
      [TENANT_OCR],
    );
    expect(audited.rows[0]?.action).toBe("ai.ocr.confirmed");
    expect(audited.rows[0]?.entity_id).toBe(draftRow?.id);
    expect(audited.rows[0]?.actor_id).toBe(OCR_ACTOR);
    await su.end();
  });

  it("(iv) THE DISCARD PATH: a no-proposal suggestion dismisses — the review pair lands together", async () => {
    let suggestionId = "";
    await withTenant(TENANT_OCR, async () => {
      const staged = await ocr.ingest(
        {
          actorUserId: OCR_ACTOR,
          mimeType: "application/pdf",
          dataBase64: DOC_B64_UNKNOWN,
          source: "email_intake",
        },
        new ScriptedExtractionAdapter(
          { [DOC_B64_UNKNOWN]: UNKNOWN_EXTRACTION },
          "scripted-ocr",
        ),
      );
      suggestionId = staged.suggestionId;
      // NO proposal for an unknown supplier (the user picks — never a guess).
      expect(staged.partnerMatch).toBeNull();
      await ocr.discard({
        actorUserId: OCR_ACTOR,
        suggestionId,
        reason: "فاتورة مكررة من بريد غير موثوق",
      });
    });
    const su = await superuserClient();
    const suggestion = await su.query<{
      status: string;
      source: string;
      reviewed_by: string | null;
      reviewed_at: string | null;
      review_note: string | null;
    }>(
      `SELECT status, source, reviewed_by, reviewed_at, review_note FROM ai_suggestions
        WHERE tenant_id = $1 AND id = $2`,
      [TENANT_OCR, suggestionId],
    );
    const row = suggestion.rows[0];
    expect(row?.status).toBe("dismissed");
    expect(row?.source).toBe("email_intake");
    // THE REVIEW PAIR (the 0233 CHECK's own law): the reviewer + the
    // moment land TOGETHER.
    expect(row?.reviewed_by).toBe(OCR_ACTOR);
    expect(row?.reviewed_at).not.toBeNull();
    expect(row?.review_note).toBe("فاتورة مكررة من بريد غير موثوق");
    await su.end();
  });

  it("(v) THE TYPED REFUSAL: a confirm on a non-pending suggestion refuses (the review-pair law)", async () => {
    let suggestionId = "";
    await withTenant(TENANT_OCR, async () => {
      const staged = await ocr.ingest(
        {
          actorUserId: OCR_ACTOR,
          mimeType: "application/pdf",
          dataBase64: DOC_B64_UNKNOWN,
          source: "email_intake",
        },
        new ScriptedExtractionAdapter(
          { [DOC_B64_UNKNOWN]: UNKNOWN_EXTRACTION },
          "scripted-ocr",
        ),
      );
      suggestionId = staged.suggestionId;
      await ocr.rejectSuggestion({ actorUserId: OCR_ACTOR, suggestionId });
    });
    await expect(
      withTenant(TENANT_OCR, async () => {
        await ocr.confirm({
          actorUserId: OCR_ACTOR,
          suggestionId,
          edits: {
            branchId: OCR_BRANCH,
            supplierId: OCR_SUPPLIER,
            lines: [
              { description: "قطع غيار", qty: "1", unitPrice: "300", accountId: OCR_EXPENSE_ACCOUNT },
            ],
          },
        });
      }),
    ).rejects.toBeInstanceOf(AiSuggestionStateError);
    // NO draft was created for the refused confirm.
    const su = await superuserClient();
    const count = await su.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM supplier_invoices WHERE tenant_id = $1`,
      [TENANT_OCR],
    );
    expect(count.rows[0]?.n).toBe("1");
    await su.end();
  });
});
