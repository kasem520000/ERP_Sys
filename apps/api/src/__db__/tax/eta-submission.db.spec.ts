import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";

import { ensureTestDb, superuserClient } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { FilesService } from "../../modules/files/application/files.service";
import { S3FilesStore } from "../../modules/files/infrastructure/s3-files.store";
import { openArtifact } from "../../modules/tax/submissions/secret-artifact";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PeriodService } from "../../modules/accounting/application/period-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { NumberingService } from "../../modules/accounting/application/numbering-service";
import { SalesInvoiceService } from "../../modules/sales/application/invoices";
import { TaxResolverService } from "../../modules/tax/application/tax-resolver-service";
import { RegistrationService } from "../../modules/tax/application/registration-service";
import { EtaStubAdapter } from "../../modules/tax/adapters/eta/eta-stub";
import { EtaSubmissionClient } from "../../modules/tax/application/eta/eta-client";
import { EtaSubmissionService } from "../../modules/tax/application/eta/eta-submission-service";
import { FakeEtaAuthority } from "../../../../../tests/authorities/fake-eta/fake-authority";

/**
 * PHASE-054 (W-78 — T-13, X-09/D-15) — THE EGYPT ETA SUBMISSION PIPELINE
 * DB SPEC (over real PostgreSQL through the REAL services — the posted
 * invoices are the REAL sales machinery's own rows; the transport rides
 * the fake-eta harness with the gate flag flipped — the port-speaking
 * simulation, never a wire):
 *
 * - THE GATE ARM: the production wiring (the DOCUMENTED STUB transport —
 *   regimeVerified false, DR-003 standing) refuses every live submission
 *   with the explicit UNVERIFIED error NAMING the unmet gate items
 *   (GATE-1…GATE-4) — zero residue: no row, no artifact.
 *
 * - THE PIPELINE ARM: the posted EG invoice → SUBMITTED → ACCEPTED (the
 *   register's single acceptance channel — the mirror has NO
 *   clearance/reporting split: the e-invoice vs e-receipt scope is
 *   DR-003's own DEFERRED record) with accepted_at + the authority UUID +
 *   the stored artifact's digest recomputing over its exact unsealed
 *   ADAPTER-NEUTRAL bytes (NO ETA wire format is fabricated — the
 *   canonical submission document carries the invoice's own facts + the
 *   seller's EG registration, never a guessed identification).
 *
 * - THE REJECTION TRIAGE + RESUBMISSION ARM: the scripted rejection →
 *   the structured rejection bag (the authority's reason codes
 *   surfaced); the resubmission after fixing the document = a NEW row
 *   chained via retry_of; the retry floors (a live parent never chains;
 *   an unknown parent refuses typed A7).
 *
 * - THE RE-DRIVE ARM: the scripted timeout → FAILED; the re-drive on the
 *   SAME row → ACCEPTED — exactly ONE row for the document: the stored
 *   artifact retransmitted, never a second row.
 *
 * - THE CONCURRENCY ARM: two concurrent submissions on the same
 *   document — exactly one lands, the race loser refuses typed (the
 *   0150 one-live hardening).
 *
 * - THE FLOORS ARM: the A7 not-found + the reads + the one-live refusal
 *   over an ACCEPTED row + the document floor (a non-POSTED invoice
 *   refuses typed — the authority sees issued documents only).
 */

const W78_TENANT = "8a8a8a8a-8a8a-48a8-8a8a-8a8a8a8a8a8a";
const W78_ACTOR = "8a8a8a8a-0000-4000-8000-0000000000a1";
const W78_APPROVER = "8a8a8a8a-0000-4000-8000-0000000000a2";

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());
const numbering = new NumberingService(audit);
const resolver = new TaxResolverService();
const salesInvoices = new SalesInvoiceService(audit, posting, numbering, resolver);
const registrations = new RegistrationService(audit);

interface W78Fix {
  branchId: string;
  customerId: string;
  revenueAccountId: string;
  taxCodeId: string;
}

let fix: W78Fix;
let files: FilesService;
let fake: FakeEtaAuthority;
let pipeline: EtaSubmissionService;

async function provisionWorld(): Promise<W78Fix> {
  const su = await superuserClient();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'W78 Seller Co', 'شركة بيع W78', 'EGP', 'EG', 'Africa/Cairo')
     ON CONFLICT (id) DO NOTHING`,
    [W78_TENANT],
  );
  await su.end();
  return withTenant(W78_TENANT, async () => {
    const tenancyStore = await import("../../modules/tenancy/infrastructure/tenancy.store");
    const accountingStore = await import("../../modules/accounting/infrastructure/accounting.store");
    const { insertAccountPurpose } = tenancyStore;
    const partnersStore = await import("../../modules/partners/infrastructure/partners.store");
    await tenancyStore.seedMasterDataBasics();
    await tenancyStore.provisionCoaTemplate();
    const mapPurpose = async (purposeKey: string, code: string) => {
      const existing = await accountingStore.findActivePurpose(purposeKey);
      if (existing !== undefined) return existing.accountId;
      const account = await accountingStore.findAccountByCode(code);
      if (account === undefined) throw new Error(`fixture account ${code} missing`);
      await insertAccountPurpose({ purposeKey, accountId: account.id, activeFrom: "2025-12-01" });
      return account.id;
    };
    const revenue = await mapPurpose("SALES_REVENUE", "4100");
    await mapPurpose("AR_CONTROL", "1130");
    await mapPurpose("VAT_PAYABLE", "2120");
    const periods = new PeriodService(audit);
    const year = await accountingStore.findFiscalYearByName("FY2026");
    if (year === undefined) {
      await periods.createYear(W78_ACTOR, {
        name: "FY2026",
        startDate: "2026-01-01",
        endDate: "2026-12-31",
      });
    }
    const branch =
      (await tenancyStore.listBranches(null)).find((b) => b.code === "MAIN") ??
      (await tenancyStore.insertBranch({
        code: "MAIN",
        name: "Main branch",
        nameAr: "الفرع الرئيسي",
        address: null,
      }));
    const customer = await partnersStore.insertPartner({
      kind: "CUSTOMER",
      code: "CUST-W78",
      name: "W78 Buyer Co",
      nameAr: "شركة شراء W78",
      taxNumber: "100-200-304",
      creditLimit: null,
      creditTermsId: null,
      priceListId: null,
    });
    const taxCodes = await import("../../modules/tax/application/codes-service");
    const codesService = new taxCodes.TaxCodesService(audit);
    const existing = await codesService.list({ countryCode: "EG" });
    const standard =
      existing.find((row) => row.code === "STD") ??
      (await codesService.create({
        code: "STD",
        name: "Standard",
        nameAr: null,
        countryCode: "EG",
        defaultTreatment: "STANDARD_RATED",
        actorId: W78_ACTOR,
      }));
    if ((await registrations.list()).length === 0) {
      await registrations.upsert({
        countryCode: "EG",
        status: "REGISTERED",
        registrationNumber: "200-300-405",
        effectiveFrom: "2017-01-01",
        effectiveTo: null,
        actorId: W78_ACTOR,
        note: "w78 pipeline spec registration",
      });
    }
    return {
      branchId: branch.id,
      customerId: customer.id,
      revenueAccountId: revenue,
      taxCodeId: standard.id,
    };
  });
}

async function createInvoice(input: {
  amount?: string;
}): Promise<{ id: string; invoiceNo: string }> {
  const created = await withTenant(W78_TENANT, () =>
    salesInvoices.create({
      branchId: fix.branchId,
      customerId: fix.customerId,
      salesRepId: null,
      kind: "CREDIT",
      invoiceDate: "2026-03-11",
      dueDate: null,
      currencyCode: "EGP",
      exchangeRate: null,
      orderId: null,
      deliveryId: null,
      warehouseId: null,
      cashAccountId: null,
      classification: "STANDARD",
      note: "w78 pipeline spec",
      noteAr: null,
      actorId: W78_ACTOR,
      lines: [
        {
          itemId: null,
          accountId: fix.revenueAccountId,
          deliveryLineId: null,
          description: "w78 line",
          descriptionAr: null,
          qty: "1",
          unitPrice: input.amount ?? "200.000000",
          discountAmount: null,
          taxCodeId: fix.taxCodeId,
          batchId: null,
          serialIds: null,
          note: null,
        },
      ],
    }),
  );
  return { id: created.id, invoiceNo: created.invoiceNo ?? "" };
}

async function postInvoice(input: {
  amount?: string;
}): Promise<{ id: string; invoiceNo: string }> {
  const created = await createInvoice(input);
  await withTenant(W78_TENANT, () => salesInvoices.submit(created.id, W78_ACTOR));
  await withTenant(W78_TENANT, () => salesInvoices.approve(created.id, W78_APPROVER, false));
  const result = await withTenant(W78_TENANT, () => salesInvoices.post(created.id, W78_ACTOR));
  return { id: result.invoice.id, invoiceNo: result.invoiceNo! };
}

/** The pipeline under the fake-eta transport (the verified harness —
 * the same seam, the gate flag flipped: never a wire call). */
function fakePipeline(authority: FakeEtaAuthority): EtaSubmissionService {
  return new EtaSubmissionService(audit, new EtaSubmissionClient(authority), files);
}

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status) VALUES
       ($1, 'w78-actor@fixture.test', 'W78 Actor', 'x', 'ACTIVE'),
       ($2, 'w78-approver@fixture.test', 'W78 Approver', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [W78_ACTOR, W78_APPROVER],
  );
  await su.end();
  fix = await provisionWorld();
  files = new FilesService(new S3FilesStore());
  // The fake-eta harness (tests/authorities — the port-speaking
  // simulation, never a wire): the verified transport the pipeline rides
  // (the evaluation-track default refusal stands in its own spec).
  fake = new FakeEtaAuthority(true);
  pipeline = fakePipeline(fake);
});

afterAll(async () => {
  const { closeDb } = await import("../../infra/db/client");
  await closeDb();
});

describe("PHASE-054 W-78 — the Egypt ETA submission pipeline (T-13)", () => {
  it("THE GATE ARM: the production wiring's documented stub refuses every live submission with the explicit UNVERIFIED error naming DR-003's unmet gate items — zero residue", async () => {
    const posted = await postInvoice({ amount: "100.000000" });
    // The production wiring's own client: the DOCUMENTED STUB transport
    // (regimeVerified = false — DR-003 standing) — the gate refuses
    // BEFORE anything persists.
    const productionPipeline = new EtaSubmissionService(
      audit,
      new EtaSubmissionClient(new EtaStubAdapter()),
      files,
    );
    let refusal: unknown;
    try {
      refusal = await withTenant(W78_TENANT, () =>
        productionPipeline.submit({ invoiceId: posted.id, actorId: W78_ACTOR }),
      );
    } catch (error) {
      refusal = error;
    }
    expect(refusal).toMatchObject({ code: "ETA_REGIME_UNVERIFIED" });
    // THE UNMET GATE ITEMS NAMED (GATE-1…GATE-4 — DR-003's own
    // evaluation-pack checklist carried verbatim).
    const typed = refusal as { details?: { unmetGateItems?: string[] } };
    const items = typed.details?.unmetGateItems ?? [];
    expect(items).toHaveLength(4);
    expect(items.join(" ")).toContain("GATE-1");
    expect(items.join(" ")).toContain("GATE-2");
    expect(items.join(" ")).toContain("GATE-3");
    expect(items.join(" ")).toContain("GATE-4");
    // ZERO RESIDUE: no row, no artifact (the same document attempts
    // again once the gate passes — the pipeline arm below).
    const su = await superuserClient();
    const rows = await su.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM eta_submissions WHERE source_id = $1`,
      [posted.id],
    );
    await su.end();
    expect(rows.rows[0]!.count).toBe("0");
  });

  it("THE PIPELINE ARM: SUBMITTED → ACCEPTED with the ADAPTER-NEUTRAL artifact (no ETA wire format fabricated) + the seller's EG registration rendered", async () => {
    const posted = await postInvoice({ amount: "210.000000" });
    const accepted = await withTenant(W78_TENANT, () =>
      pipeline.submit({ invoiceId: posted.id, actorId: W78_ACTOR }),
    );
    expect(accepted.status).toBe("ACCEPTED");
    expect(accepted.acceptedAt).not.toBeNull();
    expect(accepted.authorityUuid).not.toBeNull();
    expect(accepted.submissionNo).toBe(`ESUB-${posted.invoiceNo}`);
    // THE STORED ARTIFACT: the digest recomputes over its exact
    // unsealed canonical bytes (the adapter-neutral submission document
    // — the row's own artifact pointer resolved through the file row +
    // the files module's read).
    const su = await superuserClient();
    const artifactRow = await su.query<{ storage_key: string }>(
      `SELECT storage_key FROM file_objects WHERE id = $1`,
      [accepted.documentArtifactUri],
    );
    await su.end();
    const sealed = await files.readObject(W78_TENANT, artifactRow.rows[0]!.storage_key);
    const canonicalJson = openArtifact(sealed.body).toString("utf8");
    expect(
      createHash("sha256").update(Buffer.from(canonicalJson, "utf8")).digest("hex"),
    ).toBe(accepted.documentDigest);
    // THE ADAPTER-NEUTRAL KIND (NO-FABRICATION: the artifact is the
    // platform's own canonical document — never a claimed ETA wire
    // format) + the seller's EG VAT registration rendered VERBATIM
    // (never a guessed identification — the BR-060 honesty).
    const document = JSON.parse(canonicalJson) as {
      kind: string;
      authoritative: boolean;
      seller: { vatRegistrationNumber: string };
      buyer: { taxNumber: string | null };
    };
    expect(document.kind).toBe("erp.eta-submission-document.v1");
    expect(document.authoritative).toBe(false);
    expect(document.seller.vatRegistrationNumber).toBe("200-300-405");
    expect(document.buyer.taxNumber).toBe("100-200-304");
  });

  it("THE REJECTION TRIAGE + RESUBMISSION ARM: the structured rejection bag + the new-row chain via retry_of + the retry floors", async () => {
    const posted = await postInvoice({ amount: "80.000000" });
    fake.script(posted.id, {
      behavior: "reject",
      rejectionCodes: ["ETA-BR-01", "ETA-BR-02"],
    });
    const rejected = await withTenant(W78_TENANT, () =>
      pipeline.submit({ invoiceId: posted.id, actorId: W78_ACTOR }),
    );
    expect(rejected.status).toBe("REJECTED");
    expect(rejected.rejection?.codes).toEqual(["ETA-BR-01", "ETA-BR-02"]);
    expect(rejected.acceptedAt).toBeNull();
    // The same document never re-submits over its REJECTED row: the typed
    // refusal points at the resubmission chain.
    await expect(
      withTenant(W78_TENANT, () =>
        pipeline.submit({ invoiceId: posted.id, actorId: W78_ACTOR }),
      ),
    ).rejects.toMatchObject({
      code: "ETA_SUBMISSION_STATE_INVALID",
      details: { retryOf: rejected.id },
    });
    // THE FIXED DOCUMENT: a NEW invoice post — the resubmission is a
    // NEW row chained via retry_of.
    const fixed = await postInvoice({ amount: "80.000000" });
    const resubmission = await withTenant(W78_TENANT, () =>
      pipeline.submit({ invoiceId: fixed.id, retryOf: rejected.id, actorId: W78_ACTOR }),
    );
    expect(resubmission.status).toBe("ACCEPTED");
    expect(resubmission.retryOfSubmissionId).toBe(rejected.id);
    expect(resubmission.id).not.toBe(rejected.id);
    // THE RETRY FLOORS: a live parent never chains (the accepted
    // resubmission); an unknown parent refuses typed (A7).
    const another = await postInvoice({ amount: "70.000000" });
    await expect(
      withTenant(W78_TENANT, () =>
        pipeline.submit({
          invoiceId: another.id,
          retryOf: resubmission.id,
          actorId: W78_ACTOR,
        }),
      ),
    ).rejects.toMatchObject({
      code: "ETA_SUBMISSION_STATE_INVALID",
      details: { status: "ACCEPTED" },
    });
    await expect(
      withTenant(W78_TENANT, () =>
        pipeline.submit({
          invoiceId: another.id,
          retryOf: "00000000-0000-4000-8000-0000000000ff",
          actorId: W78_ACTOR,
        }),
      ),
    ).rejects.toMatchObject({ code: "ETA_SUBMISSION_STATE_INVALID" });
  });

  it("THE RE-DRIVE ARM: the scripted timeout → FAILED → the SAME row re-driven → ACCEPTED — never a second row for the document", async () => {
    const posted = await postInvoice({ amount: "40.000000" });
    fake.script(posted.id, { behavior: "timeout-then-accept:1" });
    const failed = await withTenant(W78_TENANT, () =>
      pipeline.submit({ invoiceId: posted.id, actorId: W78_ACTOR }),
    );
    expect(failed.status).toBe("FAILED");
    expect(failed.responseBag.status).toBe("FAILED");
    // THE RE-DRIVE on the SAME row (the stored artifact retransmitted —
    // exactly ONE row for the document).
    const redriven = await withTenant(W78_TENANT, () =>
      pipeline.submit({ invoiceId: posted.id, actorId: W78_ACTOR }),
    );
    expect(redriven.status).toBe("ACCEPTED");
    expect(redriven.id).toBe(failed.id); // the SAME row
    expect(redriven.authorityUuid).not.toBeNull();
    const su = await superuserClient();
    const rows = await su.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM eta_submissions WHERE source_id = $1`,
      [posted.id],
    );
    await su.end();
    expect(rows.rows[0]!.count).toBe("1"); // never a second row
  });

  it("THE CONCURRENCY ARM: two concurrent submissions on the same document — exactly one lands, the race loser refuses typed", async () => {
    const posted = await postInvoice({ amount: "60.000000" });
    const results = await Promise.allSettled([
      withTenant(W78_TENANT, () =>
        pipeline.submit({ invoiceId: posted.id, actorId: W78_ACTOR }),
      ),
      withTenant(W78_TENANT, () =>
        pipeline.submit({ invoiceId: posted.id, actorId: W78_ACTOR }),
      ),
    ]);
    const landed = results.filter(
      (result) => result.status === "fulfilled" && result.value.status === "ACCEPTED",
    );
    const refused = results.filter(
      (result) =>
        result.status === "rejected" &&
        (result.reason as { code?: string }).code === "ETA_SUBMISSION_STATE_INVALID",
    );
    expect(landed).toHaveLength(1); // exactly ONE live submission stands
    expect(refused).toHaveLength(1); // the race loser refuses typed
    const su = await superuserClient();
    const rows = await su.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM eta_submissions WHERE source_id = $1`,
      [posted.id],
    );
    await su.end();
    expect(rows.rows[0]!.count).toBe("1"); // never a double acceptance
  });

  it("THE FLOORS ARM: the A7 not-found + the reads + the one-live refusal over an ACCEPTED row + the document floor (a non-POSTED invoice refuses typed)", async () => {
    await expect(
      withTenant(W78_TENANT, () =>
        pipeline.find("00000000-0000-4000-8000-0000000000ff"),
      ),
    ).rejects.toMatchObject({ code: "ETA_SUBMISSION_STATE_INVALID" });
    const listed = await withTenant(W78_TENANT, () => pipeline.list({}));
    expect(listed.length).toBeGreaterThanOrEqual(3); // the arms' rows
    const rejectedList = await withTenant(W78_TENANT, () =>
      pipeline.list({ status: "REJECTED" }),
    );
    expect(rejectedList.length).toBe(1);
    expect(rejectedList[0]!.rejection?.codes).toEqual(["ETA-BR-01", "ETA-BR-02"]);
    // THE ONE-LIVE LAW over an ACCEPTED row: the accepted document never
    // resubmits.
    const su = await superuserClient();
    const acceptedRow = await su.query<{ source_id: string }>(
      `SELECT source_id FROM eta_submissions
         WHERE tenant_id = $1 AND status = 'ACCEPTED'
         ORDER BY created_at ASC LIMIT 1`,
      [W78_TENANT],
    );
    await su.end();
    await expect(
      withTenant(W78_TENANT, () =>
        pipeline.submit({ invoiceId: acceptedRow.rows[0]!.source_id, actorId: W78_ACTOR }),
      ),
    ).rejects.toMatchObject({ code: "ETA_SUBMISSION_STATE_INVALID" });
    // THE DOCUMENT FLOOR: a non-POSTED invoice refuses typed (the
    // authority sees issued documents only — the document floor fires
    // independently of the harness's verified flag).
    const draft = await createInvoice({ amount: "30.000000" });
    await expect(
      withTenant(W78_TENANT, () =>
        pipeline.submit({ invoiceId: draft.id, actorId: W78_ACTOR }),
      ),
    ).rejects.toMatchObject({
      code: "ETA_SUBMISSION_STATE_INVALID",
      details: { invoiceId: draft.id },
    });
  });
});
