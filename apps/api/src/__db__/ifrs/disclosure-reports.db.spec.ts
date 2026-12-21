import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  ACTOR,
  APPROVER,
  ensureApprover,
  setupAccountingFixture,
  su,
  withTenant,
} from "../accounting/fixtures";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { RelatedPartyService } from "../../modules/ifrs/application/related-party-service";
import { TaxStatementsService } from "../../modules/tax/application/tax-statements-service";
import { EclService } from "../../modules/ifrs/application/ecl-service";
import { ImpairmentService } from "../../modules/ifrs/application/impairment-service";
import { GoingConcernService } from "../../modules/ifrs/application/going-concern-service";
import { ProvisionsService } from "../../modules/ifrs/application/provisions-service";
import { AssetService } from "../../modules/fixed_assets/application/asset-service";
import { CategoryService } from "../../modules/fixed_assets/application/category-service";
import { IMPAIRMENT_INDICATOR_CODES } from "../../modules/ifrs/application/impairment-service";
import { GOING_CONCERN_INDICATOR_CODES } from "../../modules/ifrs/application/going-concern-service";
import { fullContext, newRunService, ALL_KNOWN_PERMISSIONS } from "../reporting/fixtures";
import { REPORT_CONTRACTS } from "../../modules/reporting/registry";
import { validateRegistry } from "../../modules/reporting/registry/runtime";

/**
 * PHASE-066 (W-295 — T-09, D-11, CR-42) · `disclosure-reports.db.spec` —
 * THE FIVE DISCLOSURE CONTRACTS' OWN ACCEPTANCE on real PostgreSQL 16
 * (the master plan's D-11 letter, proven through the REAL report engine
 * on the ifrs module's own registers): the FIVE contracts —
 * `ifrs.related-party-disclosure` · `ifrs.provision-movements` ·
 * `ifrs.impairment-summary` · `ifrs.going-concern` · `ifrs.ecl-matrix` —
 * ALL tenant-plane, ALL on ifrs.disclosures.read (the 0253-seeded key),
 * the registry 164 → 169 + the §13 window 65 → 70 (the FIVE ifrs
 * data-source modules registering at their own consecutive slots
 * 66…70).
 *
 * The world (built through the REAL services — the demo-of-record
 * discipline): the W-287 relation graph + the partner-stamped CONTROL
 * lines (the 054 TP extract's own feed) · one recognized IAS 37
 * provision with its use movement (the W-292 engine's own journals) ·
 * one posted IAS 36 asset test (the W-290 engine's own loss journal) ·
 * the two going-concern assessments (GOING_CONCERN completed + a
 * MATERIAL_UNCERTAINTY with its authored draft, the W-293 register) ·
 * the three-bucket ECL world with its COMPLETED run + the post-run
 * unrated 61_90 invoice (the W-294 engine + the BR-113 worksheet's own
 * honest missing-evidence arm).
 *
 * - S1 THE REGISTRATION: the FIVE contracts validate against the boot
 *   rule's known-permission catalog (registry 164 → 169; the window
 *   65 → 70 — the five ifrs data-source modules register at 66…70; all
 *   five tenant-plane on ifrs.disclosures.read);
 * - S2 THE RELATED-PARTY DISCLOSURE: the derivation's own shape — the
 *   related counterparty's per-year fold + standing balance + the
 *   non-partner KMP relation; the DRAFT-relation partner appears
 *   nowhere (the scoping law);
 * - S3 THE PROVISION MOVEMENTS: the append-only walk with the
 *   engine's journal entry nos BESIDE the ECL charge line (the §2.10
 *   linkage) + the kind↔sign + walk-tie assertions PASS;
 * - S4 THE IMPAIRMENT SUMMARY: the posted test's own row (the target
 *   brief + the loss 4,000) + the vocabulary + nonnegative assertions;
 * - S5 THE GOING-CONCERN SUMMARY: both assessments render with the
 *   period brief + the D-16 disclosure-shape law PASS;
 * - S6 THE ECL MATRIX: the BR-113 worksheet (three rated buckets ×
 *   their citations) + the honest MISSING_RATE row (the post-run
 *   unrated 61_90 exposure) + the run's matrix snapshot group + the
 *   standing/delta totals + the citation law PASS;
 * - S7 THE PERMISSION FLOOR: a session without ifrs.disclosures.read
 *   is refused at the run seam (all five ride the one key);
 * - S8 THE TENANT-ISOLATION FLOOR: the empty neighbor tenant renders
 *   the honest empty registers on every contract (RLS by construction).
 */

/** The DEDICATED tenant (the W-287…W-294 precedent — never pollute shared goldens). */
const TENANT_W295 = "29502950-0295-4295-8295-295029502950";
/** The isolation floor's own tenant — an EMPTY register by construction. */
const FOREIGN_TENANT = "29502950-0295-4295-8295-2950295029ff";
/** The KMP arm's own party ref (the employee-plane uuid carries no FK). */
const EMPLOYEE_KMP_ID = "29502950-0295-4295-8295-2950295029e1";

const WINDOW = { dateFrom: "2026-01-01", dateTo: "2026-12-31" };
const AS_OF = "2026-06-30";

/** Fixed INV-013 source docIds — idempotent across every re-entry. */
const DOC = {
  apA: "29502950-0000-4295-8295-0000000000a1",
  apA2: "29502950-0000-4295-8295-0000000000a2",
  arB: "29502950-0000-4295-8295-0000000000a3",
} as const;

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());
const relatedParties = new RelatedPartyService(audit, new TaxStatementsService());
const ecl = new EclService(audit, posting);
const impairment = new ImpairmentService(audit, posting);
const goingConcern = new GoingConcernService(audit);
const provisions = new ProvisionsService(audit, posting);
const assets = new AssetService(audit);
const categories = new CategoryService(audit);

const runs = newRunService();

let arControlAccountId = "";
let apControlAccountId = "";
let rentAccountId = "";
let cashGlId = "";
let eclAllowanceAccountId = "";
let partnerAId = "";
let partnerBId = "";
let arCustomerId = "";
let provisionId = "";
let assetId = "";
let eclRunCode = "";

/** The four-invoice ECL fixture — three rated buckets at the run + the
 * post-run unrated 61_90 exposure (the missing-evidence arm's own
 * anchor): not_due 60,000 (due 2026-08-15) · 1_30 30,000 (due
 * 2026-06-20, 10 days overdue) · 90_plus 5,000 (due 2026-03-01, 121
 * days) · 61_90 12,000 (due 2026-04-10, 81 days — posted AFTER the
 * run, never rated). */
const INVOICES = [
  { id: "29502950-0000-4295-8295-0000000000e1", entry: "2026-03-05", due: "2026-08-15", amount: "60000.0000" },
  { id: "29502950-0000-4295-8295-0000000000e2", entry: "2026-03-05", due: "2026-06-20", amount: "30000.0000" },
  { id: "29502950-0000-4295-8295-0000000000e3", entry: "2026-01-10", due: "2026-03-01", amount: "5000.0000" },
  { id: "29502950-0000-4295-8295-0000000000e4", entry: "2026-03-15", due: "2026-04-10", amount: "12000.0000" },
] as const;

/** The complete IAS 36.12 indicator checklist (two firing, five
 * recorded absent — the W-290 fixture's own shape). */
const IMPAIRMENT_CHECKLIST = {
  items: IMPAIRMENT_INDICATOR_CODES.map((code) => ({
    code,
    present: code === "MARKET_VALUE_DECLINE" || code === "OBSOLESCENCE_OR_DAMAGE",
  })),
};

/** The complete IAS 1.25 indicator checklist (two firing, eight
 * recorded absent). */
const GC_CHECKLIST = {
  items: GOING_CONCERN_INDICATOR_CODES.map((code) => ({
    code,
    present: code === "NET_LIABILITY_POSITION" || code === "CREDITOR_ARREARS",
  })),
};

interface RunOutcome {
  readonly status: string;
  readonly result?: unknown;
}

async function runReport(reportKey: string, params: Record<string, unknown>): Promise<RunOutcome> {
  return withTenant(TENANT_W295, () =>
    runs.run({
      reportKey,
      params,
      ctx: fullContext(TENANT_W295, { userId: ACTOR, baseCurrency: "SAR" }),
    }),
  );
}

beforeAll(async () => {
  await setupAccountingFixture();
  await ensureApprover();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W295 (the disclosure contracts)', 'مستأجر عقود الإفصاح', 'SAR', 'SA', 'Asia/Riyadh'),
       ($2, 'Tenant W295-foreign (empty)', 'مستأجر أجنبي فارغ', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W295, FOREIGN_TENANT],
  );
  await su0.end();

  await withTenant(TENANT_W295, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics, insertBranch } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    const accounting = await import("../../modules/accounting/infrastructure/accounting.store");
    const rent = await accounting.findAccountByCode("5210");
    const cash = await accounting.findAccountByCode("1111");
    const arControl = await accounting.findActivePurpose("AR_CONTROL");
    const apControl = await accounting.findActivePurpose("AP_CONTROL");
    const eclAllowance = await accounting.findActivePurpose("ECL_ALLOWANCE");
    if (
      rent === undefined ||
      cash === undefined ||
      arControl === undefined ||
      apControl === undefined ||
      eclAllowance === undefined
    ) {
      throw new Error("the W-295 fixture accounts/purposes are missing");
    }
    rentAccountId = rent.id;
    cashGlId = cash.id;
    arControlAccountId = arControl.accountId;
    apControlAccountId = apControl.accountId;
    eclAllowanceAccountId = eclAllowance.accountId;

    // THE FISCAL YEAR (the TP fold's year axis + the periods the
    // going-concern assessments close + the engines' posting periods).
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(audit);
    await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });

    await insertBranch({
      code: "W295-HQ",
      name: "W295 Headquarters",
      nameAr: "المركز الرئيسي",
      address: null,
    });

    // The partners: A (the related-party supplier) · B (the regular
    // customer — the DRAFT-relation arm) · the AR customer (the aging
    // fold's own counterparty).
    const partnersStore = await import("../../modules/partners/infrastructure/partners.store");
    const ensurePartner = async (code: string, name: string, kind: "SUPPLIER" | "CUSTOMER") => {
      const found = await partnersStore.findPartnerByCode(code);
      if (found !== undefined) return found.id;
      const created = await partnersStore.insertPartner({
        kind,
        code,
        name,
        nameAr: null,
        taxNumber: null,
        creditLimit: null,
        creditTermsId: null,
        priceListId: null,
      });
      return created.id;
    };
    partnerAId = await ensurePartner("W295-RELATED-A", "W295 Related Party A", "SUPPLIER");
    partnerBId = await ensurePartner("W295-CUSTOMER-B", "W295 Customer B", "CUSTOMER");
    arCustomerId = await ensurePartner("W295-AR-CUST", "W295 Aging Customer", "CUSTOMER");

    // -------------------------------------------------------------------
    // THE RELATED-PARTY GL WORLD — the partner-stamped AP CONTROL lines
    // (the same lines feed the 054 TP extract fold AND the standing
    // partner_balances read model; the W-287 idiom): A carries
    // CREDIT 1000 + 250 = 1250 over 2 lines.
    // -------------------------------------------------------------------
    for (const [amount, entryDate, docId] of [
      ["1000.0000", "2026-08-15", DOC.apA],
      ["250.0000", "2026-08-16", DOC.apA2],
    ] as const) {
      await posting.post(
        {
          source: { docType: "journal_entry", docId, operation: "post" },
          entryDate,
          description: { en: "W295 related-party spec", ar: "مواصفة الأطراف ذات العلاقة" },
          currency: "SAR",
          lines: [
            { accountId: rentAccountId, direction: "DEBIT" as const, amount },
            {
              accountId: apControlAccountId,
              direction: "CREDIT" as const,
              amount,
              partnerId: partnerAId,
            },
          ],
        },
        { postedBy: ACTOR },
      );
    }
    // The AR-side entry for B (the DRAFT-relation arm — the stamped
    // lines exist, the relation is never approved).
    await posting.post(
      {
        source: { docType: "journal_entry", docId: DOC.arB, operation: "post" },
        entryDate: "2026-08-17",
        description: { en: "W295 regular customer sale", ar: "بيع عميل عادي" },
        currency: "SAR",
        lines: [
          {
            accountId: arControlAccountId,
            direction: "DEBIT" as const,
            amount: "400.0000",
            partnerId: partnerBId,
          },
          { accountId: cashGlId, direction: "CREDIT" as const, amount: "400.0000" },
        ],
      },
      { postedBy: ACTOR },
    );

    // The relation graph: A's OWNERSHIP (approved by a DIFFERENT
    // actor — the SoD law) + the employee KMP arm; B stays DRAFT.
    const ownA = await relatedParties.createRelation(
      {
        code: "W295-RP-OWN-A",
        partyType: "PARTNER",
        partyRef: partnerAId,
        relatedType: "OWNERSHIP",
        relatedPartyRef: null,
        relationDetails: "the majority shareholder's supply entity",
        sharePct: "55.00",
        evidence: "the W-295 fixture: the shareholders register extract",
      },
      ACTOR,
    );
    await relatedParties.approveRelation(ownA.id, APPROVER);
    const kmp = await relatedParties.createRelation(
      {
        code: "W295-RP-KMP-E",
        partyType: "EMPLOYEE",
        partyRef: EMPLOYEE_KMP_ID,
        relatedType: "KMP",
        relatedPartyRef: null,
        relationDetails: "the chief financial officer",
        sharePct: null,
        evidence: "the W-295 fixture: the board resolution appointing the CFO",
      },
      ACTOR,
    );
    await relatedParties.approveRelation(kmp.id, APPROVER);
    await relatedParties.createRelation(
      {
        code: "W295-RP-CTRL-B",
        partyType: "PARTNER",
        partyRef: partnerBId,
        relatedType: "CONTROL",
        relatedPartyRef: null,
        relationDetails: null,
        sharePct: null,
        evidence: "the W-295 fixture: the control register extract",
      },
      ACTOR,
    );

    // -------------------------------------------------------------------
    // THE PROVISION WORLD — one recognized litigation provision with a
    // use movement (the W-292 engine's own journals riding the 0258
    // purpose pair).
    // -------------------------------------------------------------------
    const provision = await provisions.createProvision(
      {
        code: "W295-PROV-LIT",
        type: "LITIGATION",
        description: "the product-liability claim (the W-295 disclosure fixture)",
        measurementBasis: "the counsel's expected-value assessment over the open claim",
        amount: "5000.0000",
        currencyCode: "SAR",
        recognitionChecklist: {
          presentObligation: true,
          probableOutflow: true,
          reliableEstimate: true,
        },
        evidence: "the W-295 fixture: the counsel's opinion 2026/88",
      },
      ACTOR,
    );
    provisionId = provision.id;
    await provisions.recognizeProvision(provisionId, { recognitionDate: "2026-07-01" }, ACTOR);
    await provisions.postProvisionMovement(
      provisionId,
      { kind: "USE", amount: "-1500.0000", movedAt: "2026-07-10", note: "the settlement payment" },
      ACTOR,
    );

    // -------------------------------------------------------------------
    // THE IMPAIRMENT WORLD — one asset (register-carrying 10,000) with
    // a posted ASSET test at recoverable 6,000 → the 4,000 loss (the
    // W-290 engine's own journal on the 0256 purpose pair).
    // -------------------------------------------------------------------
    const category = await categories.create({
      code: "W295-PLT",
      name: "Plant assets (W295)",
      nameAr: "أصول المصنع (W295)",
      usefulLifeMonthsDefault: 60,
      depreciationMethodDefault: "STRAIGHT_LINE",
      assetPurposeKey: "FIXED_ASSET",
      accumDepreciationPurposeKey: "ACCUM_DEPRECIATION",
      expensePurposeKey: "DEPRECIATION_EXPENSE",
      note: null,
      noteAr: null,
      actorId: ACTOR,
    });
    const { listBranches } = await import("../../modules/tenancy/infrastructure/tenancy.store");
    const mainBranch = (await listBranches(null)).find((row) => row.code === "W295-HQ");
    if (mainBranch === undefined) {
      throw new Error("the W-295 fixture branch is missing");
    }
    const asset = await assets.create({
      code: "W295-ASSET-01",
      name: "The plant press",
      nameAr: "مكبس المصنع",
      categoryId: category.id,
      branchId: mainBranch.id,
      acquisitionDate: "2025-06-01",
      cost: "12000.0000",
      openingAccumulated: "2000.0000",
      actorId: ACTOR,
    });
    assetId = asset.id;
    const worksheet = await impairment.createTest(
      {
        code: "W295-IMP-01",
        testType: "ASSET",
        assetId,
        checklist: IMPAIRMENT_CHECKLIST,
        fvlcts: { amount: "6000.0000", evidence: "the W-295 fixture: the broker's fair-value letter 2026/07" },
        viu: null,
      },
      ACTOR,
    );
    await impairment.postTest(worksheet.id, APPROVER);

    // -------------------------------------------------------------------
    // THE GOING-CONCERN WORLD — the completed GOING_CONCERN assessment
    // (December) + the MATERIAL_UNCERTAINTY with its authored draft
    // (November) — the D-16 shape's both arms.
    // -------------------------------------------------------------------
    const accountingStore = await import("../../modules/accounting/infrastructure/accounting.store");
    const allPeriods = await accountingStore.listPeriods();
    const periodByName = new Map(allPeriods.map((row) => [row.name, row.id]));
    const periodDecember = periodByName.get("FY2026-12");
    const periodNovember = periodByName.get("FY2026-11");
    if (periodDecember === undefined || periodNovember === undefined) {
      throw new Error("the W-295 fixture periods are missing (FY2026-12/FY2026-11)");
    }
    const gcDec = await goingConcern.createAssessment(ACTOR, {
      code: "W295-GC-DEC",
      periodId: periodDecember,
      conclusion: "GOING_CONCERN",
      managementEvaluation:
        "Management evaluated the IAS 1 indicators, the cash-flow forecast, and the mitigation plan; the going-concern basis holds.",
      indicatorChecklist: GC_CHECKLIST,
      evidence: {
        attachments: [
          { kind: "BOARD_MINUTE", ref: "board minute 2026/41 — the facility renewal term sheet" },
          { kind: "MANAGEMENT_REPORT", ref: "the monthly management report 2026/11" },
        ],
      },
      disclosureDraft: null,
      riskRegisterLink: null,
    });
    await goingConcern.completeAssessment(ACTOR, gcDec.id);
    const gcNov = await goingConcern.createAssessment(ACTOR, {
      code: "W295-GC-MU",
      periodId: periodNovember,
      conclusion: "MATERIAL_UNCERTAINTY",
      managementEvaluation:
        "The covenant breach is unresolved and the facility renewal is not secured; the material uncertainty stands.",
      indicatorChecklist: GC_CHECKLIST,
      evidence: {
        attachments: [
          { kind: "EXTERNAL_DOCUMENT", ref: "the lender's covenant-breach notice 2026/38" },
        ],
      },
      disclosureDraft:
        "The group's borrowings breached their covenants at 30 November 2026 and the renewal is not yet secured; a material uncertainty exists over the going-concern basis.",
      riskRegisterLink: null,
    });
    await goingConcern.completeAssessment(ACTOR, gcNov.id);
  });

  // -------------------------------------------------------------------
  // THE ECL WORLD (the W-294 idiom) — the three rated buckets' open
  // items + the evidenced rates + the COMPLETED run (the 1,000 charge),
  // THEN the post-run unrated 61_90 invoice (the worksheet's own
  // honest missing-evidence arm).
  // -------------------------------------------------------------------
  const postInvoice = async (invoice: (typeof INVOICES)[number]): Promise<string> =>
    withTenant(TENANT_W295, () =>
      posting
        .post({
          source: { docType: "sales_invoice", docId: invoice.id, operation: "post" },
          entryDate: invoice.entry,
          description: { en: `W295 AR item ${invoice.id}`, ar: "بند مدين" },
          currency: "SAR",
          lines: [
            { accountId: arControlAccountId, direction: "DEBIT", amount: invoice.amount, partnerId: arCustomerId },
            { accountId: cashGlId, direction: "CREDIT", amount: invoice.amount },
          ],
        })
        .then((result) => result.journalEntryId),
    );
  const insertInvoiceRow = async (
    invoice: (typeof INVOICES)[number],
    journalId: string,
  ): Promise<void> => {
    const client = await su();
    await client.query(
      `INSERT INTO sales_invoices (id, tenant_id, branch_id, customer_id, kind,
                                    invoice_no, invoice_date, due_date, currency_code, status,
                                    posting_date, posted_by, posted_at, posted_journal_id,
                                    total_net, total_tax, total_gross)
       VALUES ($1, $2, (SELECT id FROM branches WHERE tenant_id = $2 AND code = 'W295-HQ'),
               $3, 'CREDIT', $4, $5::date, $6::date, 'SAR', 'POSTED',
               $5::date, $7::uuid, now(), $8::uuid, $9::numeric, 0, $9::numeric)
       ON CONFLICT (id, tenant_id) DO NOTHING`,
      [
        invoice.id,
        TENANT_W295,
        arCustomerId,
        `W295-${invoice.id.slice(-12)}`,
        invoice.entry,
        invoice.due,
        ACTOR,
        journalId,
        invoice.amount,
      ],
    );
    await client.end();
  };

  // The three rated buckets' open items (posted before the run).
  for (const invoice of INVOICES.slice(0, 3)) {
    await insertInvoiceRow(invoice, await postInvoice(invoice));
  }

  await withTenant(TENANT_W295, async () => {
    // THE EVIDENCED RATES (the three rated buckets — 0.5% · 1% · 8%).
    const evidence = "the W-295 fixture: the historical AR loss study 2026/09";
    for (const [bucket, lossRate] of [
      ["not_due", "0.5"],
      ["1_30", "1.0"],
      ["90_plus", "8.0"],
    ] as const) {
      await ecl.createRate(ACTOR, { bucket, lossRate, sourceEvidence: evidence, effectiveFrom: "2026-01-01" });
    }
    // THE RUN — the charge 300 + 300 + 400 = 1,000 (ONE journal, the
    // G-84 shape on the 0259 purpose pair).
    eclRunCode = "W295-ECL-R1";
    await ecl.runEcl(ACTOR, { code: eclRunCode, asOf: AS_OF });
    void eclAllowanceAccountId;
  });

  // THE POST-RUN UNRATED 61_90 EXPOSURE — the fourth invoice lands
  // AFTER the run (never rated): the worksheet's own honest
  // missing-evidence arm at the same as-of anchor.
  await insertInvoiceRow(INVOICES[3]!, await postInvoice(INVOICES[3]!));
}, 240_000);

afterAll(async () => {
  const { closeDb } = await import("../../infra/db/client");
  await closeDb();
});

describe("PHASE-066 W-295 — the FIVE disclosure contracts: the registration", () => {
  it("S1 — the registry 164 → 169: the FIVE contracts validate against the boot rule's known-permission catalog (all tenant-plane on ifrs.disclosures.read; the window 65 → 70 — the five ifrs data-source modules register at 66…70)", () => {
    const result = validateRegistry([...REPORT_CONTRACTS], {
      knownPermissions: ALL_KNOWN_PERMISSIONS,
    });
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.count).toBe(177); // PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21): 174 → 177 (+3 accrual & recurring-commerce: accounting.deferred-prepaid-balances · sales.recurring-billing-register · sales.rpo-disclosure — the THREE 068 data-source modules register at their own consecutive slots 76…78, the window 75 → 78 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-067 (W-312 — T-11, dated 2026-12-20): 169 → 174 (+5 ifrs ownership disclosure: ifrs.combination-note · ifrs.sbp.expense · ifrs.db-plan-position · ifrs.nci.statement · ifrs.xbrl.validation — the FIVE 067 ifrs data-source modules register at their own consecutive slots 71…75, the window 70 → 75 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-066 (W-295 — T-09, dated 2026-12-19): 164 → 169 (+5 ifrs disclosure: ifrs.related-party-disclosure · ifrs.provision-movements · ifrs.impairment-summary · ifrs.going-concern · ifrs.ecl-matrix — the FIVE ifrs data-source modules register at 66…70, the window 65 → 70; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment)
    const expected: readonly [string, string][] = [
      ["ifrs.related-party-disclosure", "ifrs_related_party"],
      ["ifrs.provision-movements", "ifrs_provisions"],
      ["ifrs.impairment-summary", "ifrs_impairment"],
      ["ifrs.going-concern", "ifrs_going_concern"],
      ["ifrs.ecl-matrix", "ifrs_ecl"],
    ];
    for (const [id, module] of expected) {
      const contract = REPORT_CONTRACTS.find((row) => row.id === id);
      expect(contract, id).toBeDefined();
      expect(contract!.requiredPermission).toBe("ifrs.disclosures.read");
      expect(contract!.category).toBe("ifrs");
      expect(contract!.plane).toBe("tenant");
      expect(contract!.dataSources[0]!.module).toBe(module);
    }
    // The boot check's phase-readiness arm accepted the five modules
    // (MODULE_DATA_PHASE 66…70 ≤ the window 70) — the validation above
    // would have refused the contracts otherwise.
  });
});

describe("PHASE-066 W-295 — the related-party disclosure contract", () => {
  it("S2 — the derivation's own shape: the related counterparty's per-year fold + standing balance + the non-partner KMP relation; the DRAFT-relation partner appears nowhere", async () => {
    const outcome = await runReport("ifrs.related-party-disclosure", { ...WINDOW, locale: "en" });
    expect(outcome.status).toBe("SUCCEEDED");
    const result = outcome.result as unknown as {
      rows: { groupKey: string; values: Record<string, string | number | null> }[];
      totals: { id: string; amount: string }[];
      assertions: { id: string; status: string }[];
    };
    // The related counterparty (A): one row per year — the TP fold's
    // own figures + the standing balance.
    const aRows = result.rows.filter((row) => row.values.partnerCode === "W295-RELATED-A");
    expect(aRows).toHaveLength(1);
    expect(aRows[0]!.values).toMatchObject({
      partnerName: "W295 Related Party A",
      relationTypes: "OWNERSHIP",
      sharePct: "55.00",
      yearName: "FY2026",
      lineCount: 2,
      debitTotal: "0.0000",
      creditTotal: "1250.0000",
      balance: "-1250.0000",
    });
    // The non-partner KMP relation renders on the graph's own plane.
    const kmp = result.rows.find((row) => row.groupKey === "non-partner");
    expect(kmp).toBeDefined();
    expect(kmp!.values.partnerCode).toBe("EMPLOYEE");
    expect(kmp!.values.relationTypes).toBe("KMP");
    // THE SCOPING LAW — B (stamped lines + a DRAFT relation only)
    // appears nowhere.
    expect(result.rows.map((row) => row.values.partnerCode)).not.toContain("W295-CUSTOMER-B");
    // The totals + the vocabulary assertion.
    expect(result.totals.find((t) => t.id === "counterparties-total")!.amount).toBe("1");
    expect(result.totals.find((t) => t.id === "non-partner-total")!.amount).toBe("1");
    expect(result.totals.find((t) => t.id === "credit-grand-total")!.amount).toBe("1250.0000");
    expect(result.assertions.every((a) => a.status === "PASS")).toBe(true);
  });
});

describe("PHASE-066 W-295 — the provision movements contract", () => {
  it("S3 — the append-only walk with the engine's journal entry nos BESIDE the ECL charge line (the §2.10 linkage); the kind↔sign + walk-tie assertions PASS", async () => {
    const outcome = await runReport("ifrs.provision-movements", { ...WINDOW, locale: "en" });
    expect(outcome.status).toBe("SUCCEEDED");
    const result = outcome.result as unknown as {
      rows: { groupKey: string; values: Record<string, string | number | null> }[];
      totals: { id: string; amount: string }[];
      assertions: { id: string; status: string; compared?: { left: string; right: string } }[];
    };
    // The provision walk — the recognition ADDITION + the USE, both
    // with the engine's own journal entry nos.
    const provisionRows = result.rows.filter((row) => row.groupKey === "W295-PROV-LIT");
    expect(provisionRows).toHaveLength(2);
    expect(provisionRows[0]!.values).toMatchObject({
      provisionType: "litigation",
      kind: "ADDITION",
      amount: "5000.0000",
    });
    expect(provisionRows[0]!.values.journalEntryNo).not.toBeNull();
    expect(provisionRows[1]!.values).toMatchObject({ kind: "USE", amount: "-1500.0000" });
    expect(provisionRows[1]!.values.journalEntryNo).not.toBeNull();
    // THE §2.10 LINKAGE — the ECL charge line renders BESIDE the walk
    // (the EclService.movementSchedule feed: the run code + the
    // engine's journal + the standing allowance after the run).
    const eclLine = result.rows.find((row) => row.groupKey === "ecl");
    expect(eclLine).toBeDefined();
    expect(eclLine!.values).toMatchObject({
      provisionCode: eclRunCode,
      kind: "ECL_CHARGE",
      amount: "1000.0000",
      movedAt: AS_OF,
    });
    expect(eclLine!.values.journalEntryNo).not.toBeNull();
    // The totals — the rendered fold + the ECL charge/release/standing
    // folds (the balance algebra: 5,000 − 1,500 = 3,500).
    expect(result.totals.find((t) => t.id === "provision-movement-fold")!.amount).toBe("3500.0000");
    expect(result.totals.find((t) => t.id === "ecl-charge-total")!.amount).toBe("1000.0000");
    expect(result.totals.find((t) => t.id === "ecl-release-total")!.amount).toBe("0.0000");
    expect(result.totals.find((t) => t.id === "ecl-standing-allowance")!.amount).toBe("1000.0000");
    // The block-on-fail pair: the kind↔sign law + the ECL walk-tie
    // (Σ charges − Σ releases = the last line's standing 1,000).
    const signLaw = result.assertions.find((a) => a.id === "ifrs.provision-movement-sign-law")!;
    expect(signLaw.status).toBe("PASS");
    const walkTie = result.assertions.find((a) => a.id === "ifrs.ecl-movement-walk-tie")!;
    expect(walkTie.status).toBe("PASS");
    expect(walkTie.compared).toEqual({ left: "1000.0000", right: "1000.0000" });
  });
});

describe("PHASE-066 W-295 — the impairment summary contract", () => {
  it("S4 — the posted test's own row (the target brief + the 4,000 loss) with the vocabulary + nonnegative assertions PASS", async () => {
    const outcome = await runReport("ifrs.impairment-summary", { ...WINDOW, locale: "en" });
    expect(outcome.status).toBe("SUCCEEDED");
    const result = outcome.result as unknown as {
      rows: { groupKey: string; values: Record<string, string | number | null> }[];
      totals: { id: string; amount: string }[];
      assertions: { id: string; status: string }[];
    };
    // The append-only ledger renders BOTH rows — the DRAFT worksheet
    // (the proposal, its own computed figures) + the COMPLETED fact
    // (the posted row, the -P1 code the engine's own convention).
    const worksheetRow = result.rows.find((row) => row.values.code === "W295-IMP-01");
    expect(worksheetRow).toBeDefined();
    expect(worksheetRow!.values).toMatchObject({
      testType: "ASSET",
      targetCode: "W295-ASSET-01",
      carryingAmount: "10000.0000",
      recoverableAmount: "6000.0000",
      impairmentAmount: "4000.0000",
      status: "DRAFT",
    });
    const factRow = result.rows.find((row) => row.values.code === "W295-IMP-01-P1");
    expect(factRow).toBeDefined();
    expect(factRow!.groupKey).toBe("ASSET");
    expect(factRow!.values).toMatchObject({
      testType: "ASSET",
      targetCode: "W295-ASSET-01",
      carryingAmount: "10000.0000",
      recoverableAmount: "6000.0000",
      impairmentAmount: "4000.0000",
      reversalAmount: "0.0000",
      status: "COMPLETED",
    });
    // The Σ fold over the rendered rows (the worksheet + the fact, both
    // the register's own figures).
    expect(result.totals.find((t) => t.id === "tests-count")!.amount).toBe("2");
    expect(result.totals.find((t) => t.id === "impairment-loss-total")!.amount).toBe("8000.0000");
    expect(result.totals.find((t) => t.id === "net-impairment-total")!.amount).toBe("8000.0000");
    expect(result.assertions.every((a) => a.status === "PASS")).toBe(true);
  });
});

describe("PHASE-066 W-295 — the going-concern contract", () => {
  it("S5 — both assessments render with the period brief + the indicator/evidence counts; the D-16 disclosure-shape law PASS", async () => {
    const outcome = await runReport("ifrs.going-concern", { ...WINDOW, locale: "en" });
    expect(outcome.status).toBe("SUCCEEDED");
    const result = outcome.result as unknown as {
      rows: { groupKey: string; values: Record<string, string | number | null> }[];
      totals: { id: string; amount: string }[];
      assertions: { id: string; status: string }[];
    };
    expect(result.rows).toHaveLength(2);
    const dec = result.rows.find((row) => row.values.code === "W295-GC-DEC")!;
    expect(dec.groupKey).toBe("GOING_CONCERN");
    expect(dec.values).toMatchObject({
      periodName: "FY2026-12",
      conclusion: "GOING_CONCERN",
      indicatorsPresent: 2,
      indicatorsTotal: 10,
      evidenceCount: 2,
      status: "COMPLETED",
    });
    const mu = result.rows.find((row) => row.values.code === "W295-GC-MU")!;
    expect(mu.groupKey).toBe("MATERIAL_UNCERTAINTY");
    expect(mu.values.periodName).toBe("FY2026-11");
    expect(mu.values.disclosureDraft).toContain("material uncertainty");
    expect(result.totals.find((t) => t.id === "material-uncertainty-count")!.amount).toBe("1");
    const shape = result.assertions.find((a) => a.id === "ifrs.gc-disclosure-shape")!;
    expect(shape.status).toBe("PASS");
    expect(result.assertions.every((a) => a.status === "PASS")).toBe(true);
  });
});

describe("PHASE-066 W-295 — the ECL matrix contract", () => {
  it("S6 — the BR-113 worksheet (three rated buckets × their citations) + the honest MISSING_RATE row (the post-run unrated 61_90 exposure) + the run's snapshot group; the citation law PASS", async () => {
    const outcome = await runReport("ifrs.ecl-matrix", { asOf: AS_OF, locale: "en" });
    expect(outcome.status).toBe("SUCCEEDED");
    const result = outcome.result as unknown as {
      rows: { groupKey: string; values: Record<string, string | number | null> }[];
      totals: { id: string; amount: string }[];
      assertions: { id: string; status: string }[];
    };
    // The worksheet — three rated buckets, every one carrying its
    // citation (the BR-113 trail).
    const worksheetRows = result.rows.filter((row) => row.groupKey === "worksheet");
    const rated = worksheetRows.filter((row) => row.values.kind === "RATED");
    expect(rated).toHaveLength(3);
    expect(rated.every((row) => String(row.values.rateEvidence).length > 0)).toBe(true);
    expect(rated.find((row) => row.values.bucket === "not_due")!.values).toMatchObject({
      exposure: "60000.0000",
      lossRate: "0.500000",
      allowance: "300.0000",
    });
    expect(rated.find((row) => row.values.bucket === "1_30")!.values).toMatchObject({
      exposure: "30000.0000",
      allowance: "300.0000",
    });
    expect(rated.find((row) => row.values.bucket === "90_plus")!.values).toMatchObject({
      exposure: "5000.0000",
      allowance: "400.0000",
    });
    // THE MISSING-EVIDENCE ARM — the post-run unrated 61_90 exposure
    // renders as its own honest MISSING_RATE row (never a fabricated
    // rate).
    const missing = worksheetRows.find((row) => row.values.kind === "MISSING_RATE");
    expect(missing).toBeDefined();
    expect(missing!.values).toMatchObject({
      bucket: "61_90",
      exposure: "12000.0000",
      lossRate: null,
      rateEvidence: null,
    });
    // The run's matrix snapshot group — the COMPLETED run's own
    // buckets, every rate carrying its citation.
    const snapshotRows = result.rows.filter((row) => row.groupKey === "runs");
    expect(snapshotRows).toHaveLength(3);
    expect(snapshotRows.every((row) => row.values.runCode === eclRunCode)).toBe(true);
    expect(snapshotRows.every((row) => String(row.values.rateEvidence).length > 0)).toBe(true);
    // The totals — the projected allowance (the rated buckets only,
    // never the missing one) + the standing + the honest zero delta.
    expect(result.totals.find((t) => t.id === "projected-total-allowance")!.amount).toBe("1000.0000");
    expect(result.totals.find((t) => t.id === "standing-allowance")!.amount).toBe("1000.0000");
    expect(result.totals.find((t) => t.id === "projected-delta")!.amount).toBe("0.0000");
    expect(result.totals.find((t) => t.id === "missing-evidence-count")!.amount).toBe("1");
    expect(result.assertions.every((a) => a.status === "PASS")).toBe(true);
  });
});

describe("PHASE-066 W-295 — the permission + isolation floors", () => {
  it("S7 — the permission floor: a session without ifrs.disclosures.read is refused at the run seam (the contract's own requiredPermission)", async () => {
    await expect(
      withTenant(TENANT_W295, () =>
        runs.run({
          reportKey: "ifrs.ecl-matrix",
          params: { asOf: AS_OF, locale: "en" },
          ctx: fullContext(TENANT_W295, {
            userId: ACTOR,
            baseCurrency: "SAR",
            permissions: new Set(["reporting.reports.run"]),
          }),
        }),
      ),
    ).rejects.toThrow(/ifrs\.disclosures\.read/);
  });

  it("S8 — the tenant-isolation floor: the empty neighbor tenant renders the honest empty registers on every one of the five contracts", async () => {
    for (const [reportKey, params] of [
      ["ifrs.related-party-disclosure", { ...WINDOW, locale: "en" }],
      ["ifrs.provision-movements", { ...WINDOW, locale: "en" }],
      ["ifrs.impairment-summary", { ...WINDOW, locale: "en" }],
      ["ifrs.going-concern", { ...WINDOW, locale: "en" }],
      ["ifrs.ecl-matrix", { asOf: AS_OF, locale: "en" }],
    ] as const) {
      const outcome = await withTenant(FOREIGN_TENANT, () =>
        runs.run({
          reportKey,
          params,
          ctx: fullContext(FOREIGN_TENANT, { userId: ACTOR, baseCurrency: "SAR" }),
        }),
      );
      expect(outcome.status).toBe("SUCCEEDED");
      const result = outcome.result as unknown as { rows: unknown[] };
      expect(result.rows, reportKey).toHaveLength(0);
    }
  });
});
