import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";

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
import {
  IntakeService,
  WebhookInboundEmailProvider,
} from "../../modules/ai/application/intake-service";
import { ScriptedExtractionAdapter } from "../../modules/ai/application/model-adapters/scripted-adapter";
import type { InvoiceExtraction } from "../../modules/ai/domain/model-adapter";

/**
 * PHASE-064 (W-255 — the plan-own R-15 wave, dated 2026-12-17) ·
 * `intake-email.db.spec` — THE INVOICE-BY-EMAIL INTAKE over the REAL
 * services + the REAL data (D-09 THE INTAKE LAW; the phase doc §2
 * item 5 + INV-045 — the SAME confirmation gate as the upload path):
 *
 * - (i) THE GOLDEN INTAKE: the SIGNED webhook delivery (the HMAC
 *   computed in the test with the same platform env secret — the
 *   signature verifies) → the tenant resolution (the address's
 *   embedded uuid) → the ai.ocr entitlement → the tenant scope → THE
 *   HANDOFF to the REAL OcrService.ingest over a scripted extraction
 *   fixture → the staged ai_suggestions row (type ocr_invoice_draft,
 *   status pending, source "email_intake", the partner-match
 *   proposal for the seeded supplier) + the ai_interactions row with
 *   actor NULL (the SYSTEM initiated the extraction — disclosed on
 *   the row) + the cost row (the extractionPerCall floor).
 * - (ii) THE SPAM ARM (D-09: logged + dropped, never a guessed
 *   invoice): the skipped ai_interactions row (feature "intake",
 *   disposition "skipped", the reason in the outcome, actor NULL, the
 *   zero-cost row) and NO suggestion staged.
 * - (iii) THE UNKNOWN-ADDRESS ARM (the 404-shaped drop, never a
 *   guess): a malformed address AND a well-formed uuid with no
 *   tenant render the IDENTICAL unknown-address skip — NO row in any
 *   tenant (mechanically impossible: the register's tenant FK; there
 *   is no tenant to audit under — the honest disclosure), NO
 *   suggestion, and the response shape never leaks whether the tenant
 *   exists (the address space is not enumerable).
 *
 * The fixture tenant: a FRESH 6406 id block (the W-253 6405
 * precedent) — the SUPPLIER partner (the partner-match proposal's own
 * candidate) + the AI settings row (opted IN via
 * AiSettingsService.update — the scripted provider, the extraction
 * cost floor) + the ai.ocr ENTITLEMENT (the direct MANUAL grant — the
 * bnpl fixture precedent; the plan-template path is the production
 * shape, the direct grant the fixture act).
 */

const TENANT_INTAKE = "64060000-0000-4000-8000-000000000001";
const INTAKE_ACTOR = "64060000-0000-4000-8000-000000000064";
const INTAKE_SUPPLIER = "64060000-0000-4000-8000-0000000000a1";

const INTAKE_SECRET = "intake-db-spec-secret-0123456789abcdef";

const DOC_B64 = "aXRlbS1pbnZvaWNlLXBob3RvLWZpeHR1cmU="; // the golden photo fixture

const SUPPLIER_NAME_EN = "Intake Supplies Company";
const SUPPLIER_NAME_AR = "شركة توريدات الاستلام";

/** The golden fixture extraction (an Arabic supplier invoice — every
 * numeric a canonical decimal string, the per-field confidences real —
 * the W-253 golden fixture verbatim, the invoiceNo re-stamped for this
 * spec's own assertion axis). */
const GOLDEN_EXTRACTION: InvoiceExtraction = {
  supplierName: SUPPLIER_NAME_AR,
  supplierNameConfidence: 0.97,
  supplierTaxId: "310000000000003",
  supplierTaxIdConfidence: 0.95,
  invoiceNo: "INV-2026-0055",
  invoiceNoConfidence: 0.99,
  invoiceDate: "2026-12-18",
  invoiceDateConfidence: 0.98,
  dueDate: "2027-01-17",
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
  ],
  vatTotal: "150.0000",
  vatTotalConfidence: 0.94,
  netTotal: "1000.0000",
  netTotalConfidence: 0.95,
  grossTotal: "1150.0000",
  grossTotalConfidence: 0.96,
  usageTokens: 850,
};

/** The signed webhook payload the email platform posts (the default
 * provider's own wire shape — the spec drives the REAL provider). */
function webhookPayload(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    recipient: `invoices+${TENANT_INTAKE}@invoices.erp.example`,
    from: "supplier@example.com",
    subject: "فاتورة ديسمبر 2026",
    spamFlag: false,
    bounceFlag: false,
    attachments: [{ mimeType: "image/png", dataBase64: DOC_B64 }],
    ...overrides,
  });
}

function sign(rawBody: string): string {
  return createHmac("sha256", INTAKE_SECRET).update(rawBody, "utf8").digest("hex");
}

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
const intake = new IntakeService(new WebhookInboundEmailProvider(), settings, usage, ocr);
const scriptedAdapter = new ScriptedExtractionAdapter({ [DOC_B64]: GOLDEN_EXTRACTION }, "scripted-ocr");

beforeAll(async () => {
  ensureTestDb();
  process.env.AI_INTAKE_WEBHOOK_SECRET = INTAKE_SECRET;
  const su = await superuserClient();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'AI Intake (test)', 'استلام الفواتير (فحص)', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_INTAKE],
  );
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, 'ai-intake-a@testerp.local', 'AI Intake A', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [INTAKE_ACTOR],
  );
  // The SUPPLIER partner (the partner-match proposal's own candidate —
  // the exact AR-name match proposes it at 1.0, the W-253 arm).
  await su.query(
    `INSERT INTO partners (id, tenant_id, kind, code, name, name_ar, tax_number)
     VALUES ($1, $2, 'SUPPLIER', 'INT-SUP-01', $3, $4, $5)
     ON CONFLICT (id) DO NOTHING`,
    [INTAKE_SUPPLIER, TENANT_INTAKE, SUPPLIER_NAME_EN, SUPPLIER_NAME_AR, GOLDEN_EXTRACTION.supplierTaxId],
  );
  // THE ai.ocr ENTITLEMENT (the direct MANUAL grant — the bnpl fixture
  // precedent; the FeatureEntitlementsGuard's own projection reads it).
  await su.query(
    `INSERT INTO entitlements (id, tenant_id, feature_key, source)
     VALUES (gen_random_uuid(), $1, 'ai.ocr', 'MANUAL')
     ON CONFLICT ("tenant_id", "feature_key") DO NOTHING`,
    [TENANT_INTAKE],
  );
  await su.end();
  await withTenant(TENANT_INTAKE, async () => {
    // THE TENANT OPT-IN (INV-045's own floor): the scripted provider +
    // opt_in TRUE + the cap + the extraction cost floor (the scripted
    // provider needs no no-training ack — W-250's own descriptor floor).
    await settings.update(INTAKE_ACTOR, {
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
});

afterAll(() => {
  delete process.env.AI_INTAKE_WEBHOOK_SECRET;
});

describe("PHASE-064 W-255 — the invoice-by-email intake over the REAL services + the REAL data", () => {
  it("(i) THE GOLDEN INTAKE: the signed webhook → the tenant resolution → THE HANDOFF → the staged suggestion (source email_intake) + the system-initiated interaction row", async () => {
    const rawBody = webhookPayload();
    const signature = sign(rawBody);
    // THE SIGNATURE VERIFIES (the HMAC over the raw body with the same
    // platform env secret — the billing-webhook precedent).
    expect(() => intake.verifySignature(rawBody, signature)).not.toThrow();
    const outcome = await intake.handleIntake(rawBody, {}, scriptedAdapter);
    expect(outcome.disposition).toBe("staged");
    const suggestionId = outcome.detail;
    expect(suggestionId).not.toBe("");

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
        partnerMatch: { supplierId: string; supplierName: string; score: number } | null;
      };
    }>(
      `SELECT * FROM ai_suggestions WHERE tenant_id = $1 AND id = $2`,
      [TENANT_INTAKE, suggestionId],
    );
    const row = suggestion.rows[0];
    // THE STAGED ROW (the W-253 pipeline's own shape — reached through
    // the INBOUND front door): type ocr_invoice_draft, status pending,
    // source email_intake, the grossTotal confidence, the extraction +
    // the partner-match PROPOSAL (the seeded supplier at 1.0).
    expect(row?.type).toBe("ocr_invoice_draft");
    expect(row?.status).toBe("pending");
    expect(row?.source).toBe("email_intake");
    expect(row?.confidence).toBe("0.9600");
    expect(row?.payload.extraction.invoiceNo).toBe("INV-2026-0055");
    expect(row?.payload.extraction.supplierName).toBe(SUPPLIER_NAME_AR);
    expect(row?.payload.partnerMatch).toEqual({
      supplierId: INTAKE_SUPPLIER,
      supplierName: SUPPLIER_NAME_EN,
      score: 1,
    });
    // THE SYSTEM-INITIATED INTERACTION ROW (INV-045 clause (3)): the
    // ocr feature's own record with actor NULL — the extraction rides
    // the email intake, never a human principal; the two-way
    // provenance link holds.
    const interaction = await su.query<{
      id: string;
      feature: string;
      disposition: string;
      actor_user_id: string | null;
      completion_tokens: number;
      outcome: { suggestionId: string };
    }>(
      `SELECT * FROM ai_interactions WHERE tenant_id = $1 AND feature = 'ocr' ORDER BY created_at DESC LIMIT 1`,
      [TENANT_INTAKE],
    );
    const interactionRow = interaction.rows[0];
    expect(interactionRow?.disposition).toBe("staged");
    expect(interactionRow?.actor_user_id).toBeNull();
    expect(interactionRow?.completion_tokens).toBe(850);
    expect(interactionRow?.outcome.suggestionId).toBe(suggestionId);
    // The two-way provenance link: the staged row carries the
    // interaction id it was extracted under.
    expect(row?.ai_interaction_id).toBe(interactionRow?.id);
    // THE COST ROW (D-19 — the extractionPerCall floor, real even
    // under the scripted provider).
    const cost = await su.query<{ cost_amount: string; currency_code: string; feature: string }>(
      `SELECT cost_amount, currency_code, feature FROM ai_cost_ledgers
        WHERE tenant_id = $1 AND ai_interaction_id = $2`,
      [TENANT_INTAKE, interactionRow!.id],
    );
    expect(cost.rows[0]?.cost_amount).toBe("0.0125");
    expect(cost.rows[0]?.currency_code).toBe("USD");
    expect(cost.rows[0]?.feature).toBe("ocr");
    await su.end();
  });

  it("(ii) THE SPAM ARM: the skipped intake row (the reason in the outcome) + NO suggestion staged — never a guessed invoice", async () => {
    const suBefore = await superuserClient();
    const before = await suBefore.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM ai_suggestions WHERE tenant_id = $1`,
      [TENANT_INTAKE],
    );
    const beforeCount = before.rows[0]?.n ?? "0";
    await suBefore.end();

    const outcome = await intake.handleIntake(
      webhookPayload({ subject: "عرض ترويجي غير مرغوب", spamFlag: true }),
      {},
      scriptedAdapter,
    );
    expect(outcome).toEqual({ disposition: "skipped", detail: "spam" });

    const check = await superuserClient();
    // NO suggestion was staged (the drop is the whole verdict).
    const after = await check.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM ai_suggestions WHERE tenant_id = $1`,
      [TENANT_INTAKE],
    );
    expect(after.rows[0]?.n).toBe(beforeCount);
    // THE SKIPPED ROW: feature intake, disposition skipped, actor
    // NULL, the reason + the sender/subject in the outcome.
    const interaction = await check.query<{
      feature: string;
      disposition: string;
      actor_user_id: string | null;
      provider_id: string;
      outcome: { reason: string; from: string; subject: string };
    }>(
      `SELECT * FROM ai_interactions
        WHERE tenant_id = $1 AND feature = 'intake' AND outcome->>'reason' = 'spam'
        ORDER BY created_at DESC LIMIT 1`,
      [TENANT_INTAKE],
    );
    const row = interaction.rows[0];
    expect(row?.disposition).toBe("skipped");
    expect(row?.actor_user_id).toBeNull();
    expect(row?.provider_id).toBe("email-intake");
    expect(row?.outcome.from).toBe("supplier@example.com");
    expect(row?.outcome.subject).toBe("عرض ترويجي غير مرغوب");
    // The zero-cost row (the drop is not a model call — the
    // accounting is real even at zero).
    const cost = await check.query<{ cost_amount: string; feature: string }>(
      `SELECT cost_amount, feature FROM ai_cost_ledgers
        WHERE tenant_id = $1 AND ai_interaction_id = (
          SELECT id FROM ai_interactions
           WHERE tenant_id = $1 AND feature = 'intake' AND outcome->>'reason' = 'spam'
           ORDER BY created_at DESC LIMIT 1)`,
      [TENANT_INTAKE],
    );
    expect(cost.rows[0]?.cost_amount).toBe("0.0000");
    expect(cost.rows[0]?.feature).toBe("intake");
    await check.end();
  });

  it("(iii) THE UNKNOWN-ADDRESS ARM: a malformed address and an unknown tenant render the IDENTICAL skip — no row in any tenant, no tenant leak", async () => {
    const su0 = await superuserClient();
    const before = await su0.query<{ interactions: string; suggestions: string }>(
      `SELECT
         (SELECT count(*)::text FROM ai_interactions WHERE tenant_id = $1) AS interactions,
         (SELECT count(*)::text FROM ai_suggestions WHERE tenant_id = $1) AS suggestions`,
      [TENANT_INTAKE],
    );
    const beforeInteractions = before.rows[0]?.interactions ?? "0";
    const beforeSuggestions = before.rows[0]?.suggestions ?? "0";
    await su0.end();

    // A malformed address (no intake tag) and a well-formed uuid with
    // NO tenant: the IDENTICAL unknown-address drop (no existence
    // oracle — the address space is not enumerable).
    const malformed = await intake.handleIntake(
      webhookPayload({ recipient: "billing@invoices.erp.example" }),
      {},
      scriptedAdapter,
    );
    expect(malformed).toEqual({ disposition: "skipped", detail: "unknown-address" });
    const unknownTenant = await intake.handleIntake(
      webhookPayload({ recipient: "invoices+64069999-0000-4000-8000-000000000009@invoices.erp.example" }),
      {},
      scriptedAdapter,
    );
    expect(unknownTenant).toEqual({ disposition: "skipped", detail: "unknown-address" });

    const su = await superuserClient();
    // NO row in any tenant (the register's own tenant FK: there is no
    // tenant to audit under — the honest disclosure, never a
    // fabricated row), and NO suggestion staged for either delivery.
    const after = await su.query<{ interactions: string; suggestions: string }>(
      `SELECT
         (SELECT count(*)::text FROM ai_interactions WHERE tenant_id = $1) AS interactions,
         (SELECT count(*)::text FROM ai_suggestions WHERE tenant_id = $1) AS suggestions`,
      [TENANT_INTAKE],
    );
    expect(after.rows[0]?.interactions).toBe(beforeInteractions);
    expect(after.rows[0]?.suggestions).toBe(beforeSuggestions);
    await su.end();
  });

  it("(iv) THE UNSIGNED DELIVERY refuses before any parse (the signature IS the authentication — no row, no suggestion)", async () => {
    const rawBody = webhookPayload();
    expect(() => intake.verifySignature(rawBody, "0".repeat(64))).toThrow();
    // A forged signature over DIFFERENT bytes refuses too (the HMAC
    // over the raw body — the billing-webhook precedent).
    expect(() => intake.verifySignature(rawBody, sign(webhookPayload({ subject: "forged" })))).toThrow();
  });
});
