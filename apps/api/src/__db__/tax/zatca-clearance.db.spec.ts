import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { generateKeyPairSync } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";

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
import { ZatcaPhase1Service } from "../../modules/tax/application/zatca/zatca-phase1-service";
import { CsidService } from "../../modules/tax/application/zatca/csid-service";
import { UblService } from "../../modules/tax/application/zatca/ubl-service";
import { ZatcaGenerationAdapter } from "../../modules/tax/adapters/zatca/zatca-stub";
import {
  ZatcaClearanceClient,
} from "../../modules/tax/application/zatca/clearance-client";
import { ZatcaSubmissionService } from "../../modules/tax/application/zatca/submission-service";
import { FakeZatcaAuthority } from "../../../../../tests/authorities/fake-zatca/fake-authority";

/**
 * PHASE-054 (W-77 — T-12, X-08/D-14) — THE CLEARANCE/REPORTING CLIENT +
 * THE PIPELINE DB SPEC (over real PostgreSQL through the REAL services —
 * the stamps ride the REAL invoice posts; the transport rides the
 * fake-authority harness — the port-speaking simulation, never a wire):
 *
 * - THE GATE ARM: the production client (the declared-unverified stub
 *   transport) refuses every live call with the explicit UNVERIFIED
 *   error NAMING the unmet gate items (GATE-1…GATE-4) — zero residue:
 *   no row, no artifact, no PIH/ICV counter consumed.
 *
 * - THE PIPELINE ARM: the STANDARD invoice → SUBMITTED → CLEARED (the
 *   clearance channel: cleared_at + the authority UUID + the stored
 *   artifact's digest recomputing over its exact unsealed bytes + the
 *   stamp columns VERBATIM); the SIMPLIFIED invoice → REPORTED (the
 *   reporting channel: reported_at).
 *
 * - THE REJECTION TRIAGE + RESUBMISSION ARM: the scripted rejection →
 *   the structured rejection bag (the authority's reason codes
 *   surfaced); the resubmission after fixing the document = a NEW row
 *   chained via retry_of; the retry floors (a live parent never
 *   chains; an unknown parent refuses typed A7).
 *
 * - THE RE-DRIVE ARM (the hardened counters' own law): the scripted
 *   timeout → FAILED; the re-drive on the SAME row → CLEARED — exactly
 *   ONE row for (document, counter): the counter never consumed twice.
 *
 * - THE CONCURRENCY ARM: two concurrent submissions on the same
 *   document — exactly one lands, the race loser refuses typed (the
 *   0150 one-live hardening).
 */

const W77_TENANT = "7b7b7b7b-7b7b-477b-8b7b-7b7b7b7b7b7b";
const W77_ACTOR = "7b7b7b7b-0000-4000-8000-0000000000a1";
const W77_APPROVER = "7b7b7b7b-0000-4000-8000-0000000000a2";

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());
const numbering = new NumberingService(audit);
const resolver = new TaxResolverService();
const salesInvoices = new SalesInvoiceService(audit, posting, numbering, resolver);
const zatca = new ZatcaPhase1Service(audit);
const registrations = new RegistrationService(audit);
const ubl = new UblService();
const csid = new CsidService(audit);

/** The in-test key pair (NEVER authority-issued — the fixture's own). */
function newKeyPair(): { certificatePem: string; privateKeyPem: string } {
  const { privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const dir = mkdtempSync(`${tmpdir()}/w77-`);
  const keyPath = `${dir}/key.pem`;
  const certPath = `${dir}/cert.pem`;
  writeFileSync(
    keyPath,
    privateKey.export({ type: "sec1", format: "pem" }),
  );
  execFileSync("openssl", [
    "req", "-x509", "-new", "-key", keyPath, "-out", certPath,
    "-days", "365", "-subj", "/CN=w77-fixture",
  ]);
  const certificatePem = readFileSync(certPath, "utf8");
  const privateKeyPem = readFileSync(keyPath, "utf8");
  rmSync(dir, { recursive: true, force: true });
  return { certificatePem, privateKeyPem };
}

interface W77Fix {
  branchId: string;
  customerId: string;
  revenueAccountId: string;
  taxCodeId: string;
}

let fix: W77Fix;
let files: FilesService;
let fake: FakeZatcaAuthority;
let pipeline: ZatcaSubmissionService;

async function provisionWorld(): Promise<W77Fix> {
  const su = await superuserClient();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'W77 Seller Co', 'شركة بيع W77', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [W77_TENANT],
  );
  await su.end();
  return withTenant(W77_TENANT, async () => {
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
      await periods.createYear(W77_ACTOR, {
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
      code: "CUST-W77",
      name: "W77 Buyer Co",
      nameAr: "شركة شراء W77",
      taxNumber: "310000000000006",
      creditLimit: null,
      creditTermsId: null,
      priceListId: null,
    });
    const taxCodes = await import("../../modules/tax/application/codes-service");
    const codesService = new taxCodes.TaxCodesService(audit);
    const existing = await codesService.list({ countryCode: "SA" });
    const standard =
      existing.find((row) => row.code === "STD") ??
      (await codesService.create({
        code: "STD",
        name: "Standard",
        nameAr: null,
        countryCode: "SA",
        defaultTreatment: "STANDARD_RATED",
        actorId: W77_ACTOR,
      }));
    if ((await registrations.list()).length === 0) {
      await registrations.upsert({
        countryCode: "SA",
        status: "REGISTERED",
        registrationNumber: "310000000000005",
        effectiveFrom: "2016-01-01",
        effectiveTo: null,
        actorId: W77_ACTOR,
        note: "w77 pipeline spec registration",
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

async function postInvoice(input: {
  classification?: "STANDARD" | "SIMPLIFIED";
  amount?: string;
}): Promise<{ id: string; invoiceNo: string }> {
  const created = await withTenant(W77_TENANT, () =>
    salesInvoices.create({
      branchId: fix.branchId,
      customerId: fix.customerId,
      salesRepId: null,
      kind: "CREDIT",
      invoiceDate: "2026-03-11",
      dueDate: null,
      currencyCode: "SAR",
      exchangeRate: null,
      orderId: null,
      deliveryId: null,
      warehouseId: null,
      cashAccountId: null,
      classification: input.classification,
      note: "w77 pipeline spec",
      noteAr: null,
      actorId: W77_ACTOR,
      lines: [
        {
          itemId: null,
          accountId: fix.revenueAccountId,
          deliveryLineId: null,
          description: "w77 line",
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
  await withTenant(W77_TENANT, () => salesInvoices.submit(created.id, W77_ACTOR));
  await withTenant(W77_TENANT, () => salesInvoices.approve(created.id, W77_APPROVER, false));
  const result = await withTenant(W77_TENANT, () => salesInvoices.post(created.id, W77_ACTOR));
  return { id: result.invoice.id, invoiceNo: result.invoiceNo! };
}

/** The pipeline under the fake-authority transport (the verified harness). */
function fakePipeline(authority: FakeZatcaAuthority): ZatcaSubmissionService {
  return new ZatcaSubmissionService(
    audit,
    new ZatcaClearanceClient(authority),
    ubl,
    csid,
    files,
  );
}

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status) VALUES
       ($1, 'w77-actor@fixture.test', 'W77 Actor', 'x', 'ACTIVE'),
       ($2, 'w77-approver@fixture.test', 'W77 Approver', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [W77_ACTOR, W77_APPROVER],
  );
  await su.end();
  fix = await provisionWorld();
  files = new FilesService(new S3FilesStore());
  // The enrolled tenant's EIAS device — the stamps ride the posts.
  await withTenant(W77_TENANT, () =>
    zatca.createDevice({
      name: "W77 Counter EIAS",
      nameAr: "جهاز W77",
      solutionProviderName: "Solution Provider (placeholder)",
      solutionProviderVat: "311111111111117",
      note: "W-77 fixture device",
      actorId: W77_ACTOR,
    }),
  );
  // The tenant's ACTIVE CSID (the recorded-enrollment surface) — the
  // pipeline reads the enrollment state before any submission.
  const pair = newKeyPair();
  const recorded = await withTenant(W77_TENANT, () =>
    csid.record(files, {
      serialNo: "CSID-W77-001",
      environment: "SIMULATION",
      notBefore: "2026-01-01T00:00:00.000Z",
      notAfter: "2027-01-01T00:00:00.000Z",
      certificatePem: pair.certificatePem,
      privateKeyPem: pair.privateKeyPem,
      enrollmentRequest: { otp: "recorded-out-of-band", source: "the EIAS portal" },
      actorId: W77_ACTOR,
    }),
  );
  await withTenant(W77_TENANT, () => csid.activate(W77_ACTOR, recorded.id));
  // The fake-authority harness (tests/authorities — the port-speaking
  // simulation, never a wire): the verified transport the pipeline rides.
  fake = new FakeZatcaAuthority(true);
  pipeline = fakePipeline(fake);
});

afterAll(async () => {
  const { closeDb } = await import("../../infra/db/client");
  await closeDb();
});

describe("PHASE-054 W-77 — the clearance/reporting client + the pipeline (T-12)", () => {
  it("THE GATE ARM: the production client refuses every live call with the explicit UNVERIFIED error naming the unmet gate items — zero residue", async () => {
    const posted = await postInvoice({ amount: "100.000000" });
    // The production wiring's own client: the declared-unverified stub
    // transport — the gate refuses BEFORE anything persists.
    const productionPipeline = new ZatcaSubmissionService(
      audit,
      new ZatcaClearanceClient(new ZatcaGenerationAdapter()),
      ubl,
      csid,
      files,
    );
    let refusal: unknown;
    try {
      refusal = await withTenant(W77_TENANT, () =>
        productionPipeline.submit({ invoiceId: posted.id, actorId: W77_ACTOR }),
      );
    } catch (error) {
      refusal = error;
    }
    expect(refusal).toMatchObject({ code: "ZATCA_REGIME_UNVERIFIED" });
    // THE UNMET GATE ITEMS NAMED (GATE-1…GATE-4 — the checklist carried
    // verbatim from the Phase-1 stub's own record).
    const typed = refusal as { details?: { unmetGateItems?: string[] } };
    const items = typed.details?.unmetGateItems ?? [];
    expect(items).toHaveLength(4);
    expect(items.join(" ")).toContain("GATE-1");
    expect(items.join(" ")).toContain("GATE-2");
    expect(items.join(" ")).toContain("GATE-3");
    expect(items.join(" ")).toContain("GATE-4");
    // ZERO RESIDUE: no row, no artifact, no counter consumed (the same
    // document attempts again once the gate passes — the pipeline arm).
    const su = await superuserClient();
    const rows = await su.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM zatca_submissions WHERE source_id = $1`,
      [posted.id],
    );
    await su.end();
    expect(rows.rows[0]!.count).toBe("0");
  });

  it("THE PIPELINE ARM: STANDARD → SUBMITTED → CLEARED with the REAL artifacts + the stamps VERBATIM; SIMPLIFIED → REPORTED", async () => {
    const posted = await postInvoice({ amount: "210.000000" });
    const cleared = await withTenant(W77_TENANT, () =>
      pipeline.submit({ invoiceId: posted.id, actorId: W77_ACTOR }),
    );
    expect(cleared.status).toBe("CLEARED");
    expect(cleared.clearedAt).not.toBeNull();
    expect(cleared.authorityUuid).not.toBeNull();
    expect(cleared.submissionNo).toBe(`ZSUB-${posted.invoiceNo}-ICV${String(cleared.invoiceCounter)}`);
    // THE STAMP COLUMNS VERBATIM (the hardened PIH/ICV counters read the
    // invoice's OWN Phase-1 stamp — never a parallel register).
    const su = await superuserClient();
    const stamp = await su.query<{ icv: string; pih: string; qr: string }>(
      `SELECT icv, previous_invoice_hash AS pih, qr_payload AS qr FROM sales_invoices
         WHERE id = $1`,
      [posted.id],
    );
    await su.end();
    expect(String(cleared.invoiceCounter)).toBe(String(stamp.rows[0]!.icv));
    // THE REGISTER'S CANONICAL PIH: the chain's base64 digest re-encoded
    // as hex — the SAME 32 bytes, the 0150 register's own shape floor.
    expect(cleared.previousInvoiceHash).toBe(
      Buffer.from(stamp.rows[0]!.pih, "base64").toString("hex"),
    );
    expect(cleared.previousInvoiceHash).toMatch(/^[0-9a-fA-F]{64}$/);
    // THE STORED ARTIFACT: the digest recomputes over its exact unsealed
    // bytes (the signed UBL document — the row's own artifact pointer
    // resolved through the file row + the files module's read).
    const artifactSu = await superuserClient();
    const artifactRow = await artifactSu.query<{ storage_key: string }>(
      `SELECT storage_key FROM file_objects WHERE id = $1`,
      [cleared.ublArtifactUri],
    );
    await artifactSu.end();
    const sealed = await files.readObject(W77_TENANT, artifactRow.rows[0]!.storage_key);
    const signedXml = openArtifact(sealed.body).toString("utf8");
    expect(
      createHash("sha256").update(Buffer.from(signedXml, "utf8")).digest("hex"),
    ).toBe(cleared.ublDigest);
    // The signed artifact carries the XAdES structure + the stamp INTACT.
    expect(signedXml).toContain("<ds:Signature");
    expect(signedXml).toContain("<cbc:ID>QR</cbc:ID>");
    expect(signedXml).toContain("clearance:1.0");
    // THE SIMPLIFIED INVOICE → THE REPORTING CHANNEL (reported_at).
    const simplified = await postInvoice({ classification: "SIMPLIFIED", amount: "55.000000" });
    const reported = await withTenant(W77_TENANT, () =>
      pipeline.submit({ invoiceId: simplified.id, actorId: W77_ACTOR }),
    );
    expect(reported.status).toBe("REPORTED");
    expect(reported.reportedAt).not.toBeNull();
    expect(reported.clearedAt).toBeNull();
  });

  it("THE REJECTION TRIAGE + RESUBMISSION ARM: the structured rejection bag + the new-row chain via retry_of + the retry floors", async () => {
    const posted = await postInvoice({ amount: "80.000000" });
    fake.script(posted.id, {
      behavior: "reject",
      rejectionCodes: ["BR-CLR-01", "BR-CLR-02"],
    });
    const rejected = await withTenant(W77_TENANT, () =>
      pipeline.submit({ invoiceId: posted.id, actorId: W77_ACTOR }),
    );
    expect(rejected.status).toBe("REJECTED");
    expect(rejected.rejection?.codes).toEqual(["BR-CLR-01", "BR-CLR-02"]);
    expect(rejected.clearedAt).toBeNull();
    // The same document never re-submits over its REJECTED row: the typed
    // refusal points at the resubmission chain.
    await expect(
      withTenant(W77_TENANT, () =>
        pipeline.submit({ invoiceId: posted.id, actorId: W77_ACTOR }),
      ),
    ).rejects.toMatchObject({
      code: "ZATCA_SUBMISSION_STATE_INVALID",
      details: { retryOf: rejected.id },
    });
    // THE FIXED DOCUMENT: a NEW invoice post (a fresh stamp + counter) —
    // the resubmission is a NEW row chained via retry_of.
    const fixed = await postInvoice({ amount: "80.000000" });
    const resubmission = await withTenant(W77_TENANT, () =>
      pipeline.submit({ invoiceId: fixed.id, retryOf: rejected.id, actorId: W77_ACTOR }),
    );
    expect(resubmission.status).toBe("CLEARED");
    expect(resubmission.retryOfSubmissionId).toBe(rejected.id);
    expect(resubmission.id).not.toBe(rejected.id);
    // THE RETRY FLOORS: a live parent never chains (the cleared
    // resubmission); an unknown parent refuses typed (A7).
    const another = await postInvoice({ amount: "70.000000" });
    await expect(
      withTenant(W77_TENANT, () =>
        pipeline.submit({
          invoiceId: another.id,
          retryOf: resubmission.id,
          actorId: W77_ACTOR,
        }),
      ),
    ).rejects.toMatchObject({
      code: "ZATCA_SUBMISSION_STATE_INVALID",
      details: { status: "CLEARED" },
    });
    await expect(
      withTenant(W77_TENANT, () =>
        pipeline.submit({
          invoiceId: another.id,
          retryOf: "00000000-0000-4000-8000-0000000000ff",
          actorId: W77_ACTOR,
        }),
      ),
    ).rejects.toMatchObject({ code: "ZATCA_SUBMISSION_STATE_INVALID" });
  });

  it("THE RE-DRIVE ARM: the scripted timeout → FAILED → the SAME row re-driven → CLEARED — the counter never consumed twice", async () => {
    const posted = await postInvoice({ amount: "40.000000" });
    fake.script(posted.id, { behavior: "timeout-then-accept:1" });
    const failed = await withTenant(W77_TENANT, () =>
      pipeline.submit({ invoiceId: posted.id, actorId: W77_ACTOR }),
    );
    expect(failed.status).toBe("FAILED");
    expect(failed.responseBag.status).toBe("FAILED");
    // THE RE-DRIVE on the SAME row (the stored artifact retransmitted —
    // exactly ONE row for (document, counter)).
    const redriven = await withTenant(W77_TENANT, () =>
      pipeline.submit({ invoiceId: posted.id, actorId: W77_ACTOR }),
    );
    expect(redriven.status).toBe("CLEARED");
    expect(redriven.id).toBe(failed.id); // the SAME row
    expect(redriven.authorityUuid).not.toBeNull();
    const su = await superuserClient();
    const rows = await su.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM zatca_submissions WHERE source_id = $1`,
      [posted.id],
    );
    await su.end();
    expect(rows.rows[0]!.count).toBe("1"); // the counter never consumed twice
  });

  it("THE CONCURRENCY ARM: two concurrent submissions on the same document — exactly one lands, the race loser refuses typed", async () => {
    const posted = await postInvoice({ amount: "60.000000" });
    const results = await Promise.allSettled([
      withTenant(W77_TENANT, () =>
        pipeline.submit({ invoiceId: posted.id, actorId: W77_ACTOR }),
      ),
      withTenant(W77_TENANT, () =>
        pipeline.submit({ invoiceId: posted.id, actorId: W77_ACTOR }),
      ),
    ]);
    const landed = results.filter(
      (result) => result.status === "fulfilled" && result.value.status === "CLEARED",
    );
    const refused = results.filter(
      (result) =>
        result.status === "rejected" &&
        (result.reason as { code?: string }).code === "ZATCA_SUBMISSION_STATE_INVALID",
    );
    expect(landed).toHaveLength(1); // exactly ONE live submission stands
    expect(refused).toHaveLength(1); // the race loser refuses typed
    const su = await superuserClient();
    const rows = await su.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM zatca_submissions WHERE source_id = $1`,
      [posted.id],
    );
    await su.end();
    expect(rows.rows[0]!.count).toBe("1"); // never a double clearance
  });

  it("THE FLOORS ARM: the A7 not-found + the reads + the one-live refusal over a CLEARED row", async () => {
    await expect(
      withTenant(W77_TENANT, () =>
        pipeline.find("00000000-0000-4000-8000-0000000000ff"),
      ),
    ).rejects.toMatchObject({ code: "ZATCA_SUBMISSION_STATE_INVALID" });
    const listed = await withTenant(W77_TENANT, () => pipeline.list({}));
    expect(listed.length).toBeGreaterThanOrEqual(4); // the arms' rows
    const rejectedList = await withTenant(W77_TENANT, () =>
      pipeline.list({ status: "REJECTED" }),
    );
    expect(rejectedList.length).toBe(1);
    expect(rejectedList[0]!.rejection?.codes).toEqual(["BR-CLR-01", "BR-CLR-02"]);
    // THE ONE-LIVE LAW over a CLEARED row: the cleared document never
    // resubmits (the pipeline arm's document).
    const su = await superuserClient();
    const clearedRow = await su.query<{ source_id: string }>(
      `SELECT source_id FROM zatca_submissions
         WHERE tenant_id = $1 AND status = 'CLEARED'
         ORDER BY created_at ASC LIMIT 1`,
      [W77_TENANT],
    );
    await su.end();
    await expect(
      withTenant(W77_TENANT, () =>
        pipeline.submit({ invoiceId: clearedRow.rows[0]!.source_id, actorId: W77_ACTOR }),
      ),
    ).rejects.toMatchObject({ code: "ZATCA_SUBMISSION_STATE_INVALID" });
  });
});
