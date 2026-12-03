import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ACTOR, newDocId, setupAccountingFixture, su, withTenant } from "../accounting/fixtures";
import * as accounting from "../../modules/accounting/infrastructure/accounting.store";
import * as journal from "../../modules/accounting/infrastructure/journal.store";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { TaxProvisionService } from "../../modules/tax/application/tax-provision-service";
import { provisionCoaTemplate } from "../../modules/tenancy/infrastructure/tenancy.store";

/**
 * PHASE-054 (W-68 — T-03) — THE CIT PROVISION DB SPEC (the acceptance #2
 * arms over real PostgreSQL 16 through the REAL services):
 *
 * - THE WORKSHEET MODE GREEN ARM: the GL-derived base over the posting
 *   engine's OWN trial-balance read (1000.0000 revenue − 300.0000
 *   expense + a −50.0000 deduction adjustment = 650.0000 base) + the
 *   provision at the tenant-entered rate (20% → 130.0000 — the money
 *   rounds ONCE);
 * - THE ONE-LIVE-RUN FLOOR: a second un-posted run on the same
 *   (period, jurisdiction) refuses typed;
 * - THE RATE-HONESTY RED ARM: the G-71 posting REFUSES typed
 *   RATE_UNVERIFIED naming the jurisdiction (the profile ships
 *   REQUIRES_VERIFICATION — the matrices' own state on the delivered
 *   tree), ZERO residue at the source key;
 * - THE VERIFIED-PROFILE G-71 GOLDEN (the RED/GREEN pair's GREEN
 *   side): the verification-protocol act flips the profile VERIFIED IN
 *   THE TEST ONLY (the test IS the protocol — never a seed, never a
 *   shipped fact) → the post lands the balanced accrual pair (DR
 *   TAX_PROVISION_EXPENSE / CR TAX_PROVISION_LIABILITY — ΣDR = ΣCR
 *   exactly, the posting engine's own verification loop) + the POSTED
 *   stamps together;
 * - THE POSTED IMMUTABILITY + THE ONE-SHOT WORKSHEET LAW: a second
 *   compute on the COMPUTED run refuses typed (the 0147 evidence
 *   discipline — the append-only ordered evidence, never silently
 *   replaced; the amend path is the DRAFT window); a compute on the
 *   POSTED run refuses typed; the unseeded jurisdiction refuses typed
 *   (never a silent default).
 */

/** The DEDICATED tenant (the W-54 precedent — never pollute shared goldens). */
const TENANT_W68 = "68686868-6868-4868-8868-686868686868";

let service: TaxProvisionService;
let posting: PostingService;
let yearId = "";
let augustPeriodId = "";
let salesAccountId = "";
let rentAccountId = "";
let cashAccountId = "";

beforeAll(async () => {
  await setupAccountingFixture();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W68 (CIT provisions)', 'المستأجر احتياطي الضرائب', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W68],
  );
  await su0.end();
  await withTenant(TENANT_W68, async () => {
    // The onboarding-shaped CoA substrate — the 0153 marker rows
    // instantiate the G-71 purpose pair (2155/5970) with the template.
    await provisionCoaTemplate();
    const sales = await accounting.findAccountByCode("4100");
    const rent = await accounting.findAccountByCode("5210");
    const cash = await accounting.findAccountByCode("1111");
    if (sales === undefined || rent === undefined || cash === undefined) {
      throw new Error("the CoA template fixture accounts are missing");
    }
    salesAccountId = sales.id;
    rentAccountId = rent.id;
    cashAccountId = cash.id;
    // The G-71 purpose pair resolves from the 0153 template markers
    // (fresh tenants resolve from day one — the 0043 payroll law).
    for (const purposeKey of ["TAX_PROVISION_EXPENSE", "TAX_PROVISION_LIABILITY"]) {
      const mapping = await accounting.findActivePurpose(purposeKey);
      if (mapping === undefined) {
        throw new Error(`the ${purposeKey} purpose is unmapped after the template provisioning`);
      }
    }
    // The fiscal year through the REAL period service (the engine's own reads).
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(new AuditService(new DrizzleAuditStore()));
    const created = await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });
    yearId = created.id;
  });
  const su1 = await su();
  const august = await su1.query<{ id: string }>(
    `SELECT id FROM fiscal_periods
      WHERE tenant_id = $1 AND fiscal_year_id = $2 AND name = 'FY2026-08' LIMIT 1`,
    [TENANT_W68, yearId],
  );
  await su1.end();
  augustPeriodId = august.rows[0]!.id;
  const audit = new AuditService(new DrizzleAuditStore());
  posting = new PostingService(audit, new PartnerSubledgerService());
  service = new TaxProvisionService(audit, posting);
  // THE SEEDED GL WORLD — posted through the REAL engine inside August.
  await withTenant(TENANT_W68, async () => {
    await posting.post(
      {
        source: { docType: "journal_entry", docId: newDocId(), operation: "post" },
        entryDate: "2026-08-10",
        fiscalPeriodId: augustPeriodId,
        description: { en: "W68 sales", ar: "مبيعات W68" },
        currency: "SAR",
        lines: [
          { accountId: cashAccountId, direction: "DEBIT", amount: "1000.0000" },
          { accountId: salesAccountId, direction: "CREDIT", amount: "1000.0000" },
        ],
      },
      { postedBy: ACTOR },
    );
    await posting.post(
      {
        source: { docType: "journal_entry", docId: newDocId(), operation: "post" },
        entryDate: "2026-08-11",
        fiscalPeriodId: augustPeriodId,
        description: { en: "W68 rent", ar: "إيجار W68" },
        currency: "SAR",
        lines: [
          { accountId: rentAccountId, direction: "DEBIT", amount: "300.0000" },
          { accountId: cashAccountId, direction: "CREDIT", amount: "300.0000" },
        ],
      },
      { postedBy: ACTOR },
    );
  });
});

afterAll(async () => {
  const { closeDb } = await import("../../infra/db/client");
  await closeDb();
});

describe("PHASE-054 W-68 — the CIT provision engine (acceptance #2)", () => {
  it("THE WORKSHEET MODE GREEN ARM: the GL-derived base + the provision at the tenant-entered rate", async () => {
    const created = await withTenant(TENANT_W68, () =>
      service.create(ACTOR, {
        fiscalPeriodId: augustPeriodId,
        jurisdiction: "SA",
        rate: "20.0000",
        rateSource: "W68 in-test jurisdiction profile citation (the tenant's own source evidence row)",
      }),
    );
    expect(created.status).toBe("DRAFT");
    expect(created.verificationStatus).toBe("REQUIRES_VERIFICATION"); // the shipped default — D-05
    expect(created.runNo).toMatch(/^TPR-2026-\d{4}$/);
    const computed = await withTenant(TENANT_W68, () =>
      service.compute(ACTOR, created.id, {
        adjustments: [
          {
            component: "DEDUCTION",
            accountId: salesAccountId,
            amount: "-50.0000",
            description: "W68 worksheet deduction",
          },
        ],
      }),
    );
    // THE GL-DERIVED BASE: revenue 1000 − expense 300 + deduction −50 = 650.
    expect(computed.run.status).toBe("COMPUTED");
    expect(computed.run.computedBase).toBe("650.0000");
    expect(computed.run.provisionAmount).toBe("130.0000"); // 20% × 650 — the money rounds ONCE
    // The ordered evidence of the computed base.
    expect(computed.lines.map((line) => [line.component, line.amount])).toEqual([
      ["REVENUE", "1000.0000"],
      ["EXPENSE", "-300.0000"],
      ["DEDUCTION", "-50.0000"],
    ]);
  });

  it("THE ONE-LIVE-RUN FLOOR: a second un-posted run on the same (period, jurisdiction) refuses typed", async () => {
    await expect(
      withTenant(TENANT_W68, () =>
        service.create(ACTOR, {
          fiscalPeriodId: augustPeriodId,
          jurisdiction: "SA",
          rate: "20.0000",
          rateSource: "W68 in-test duplicate citation",
        }),
      ),
    ).rejects.toMatchObject({ code: "TAX_PROVISION_STATE_INVALID" });
  });

  it("THE RATE-HONESTY RED ARM: the G-71 posting refuses typed RATE_UNVERIFIED — zero residue", async () => {
    const runs = await withTenant(TENANT_W68, () => service.list({ jurisdiction: "SA" }));
    const run = runs.find((candidate) => candidate.status === "COMPUTED")!;
    expect(run.verificationStatus).toBe("REQUIRES_VERIFICATION");
    await expect(withTenant(TENANT_W68, () => service.post(ACTOR, run.id))).rejects.toMatchObject({
      code: "RATE_UNVERIFIED",
      details: { jurisdiction: "SA", verificationStatus: "REQUIRES_VERIFICATION" },
    });
    // ZERO RESIDUE: no journal rows at the source key — the worksheet stays.
    const residue = await withTenant(TENANT_W68, () =>
      journal.findEntryBySourceKey("tax_provision", run.id, "post"),
    );
    expect(residue).toBeUndefined();
    const after = await withTenant(TENANT_W68, () => service.get(run.id));
    expect(after.run.status).toBe("COMPUTED"); // the worksheet mode is its only mode
    expect(after.run.journalEntryId).toBeNull();
  });

  it("THE ONE-SHOT WORKSHEET LAW: a second compute on the COMPUTED run refuses typed (the append-only ordered evidence)", async () => {
    const runs = await withTenant(TENANT_W68, () => service.list({ jurisdiction: "SA" }));
    const run = runs.find((candidate) => candidate.status === "COMPUTED")!;
    expect(run.status).toBe("COMPUTED");
    await expect(
      withTenant(TENANT_W68, () =>
        service.compute(ACTOR, run.id, {
          adjustments: [
            {
              component: "ADJUSTMENT",
              accountId: salesAccountId,
              amount: "-10.0000",
              description: "W68 second-compute attempt",
            },
          ],
        }),
      ),
    ).rejects.toMatchObject({ code: "TAX_PROVISION_STATE_INVALID" });
    // The evidence stands untouched — the ordered lines persist exactly.
    const after = await withTenant(TENANT_W68, () => service.get(run.id));
    expect(after.run.computedBase).toBe("650.0000");
    expect(after.lines.map((line) => [line.component, line.amount])).toEqual([
      ["REVENUE", "1000.0000"],
      ["EXPENSE", "-300.0000"],
      ["DEDUCTION", "-50.0000"],
    ]);
    // The amend path refuses on a COMPUTED run too (the DRAFT window owns it).
    await expect(
      withTenant(TENANT_W68, () =>
        service.update(ACTOR, run.id, { rate: "25.0000", rateSource: "W68 late amend attempt" }),
      ),
    ).rejects.toMatchObject({ code: "TAX_PROVISION_STATE_INVALID" });
  });

  it("THE VERIFIED-PROFILE G-71 GOLDEN: the in-test protocol flip → the balanced accrual journal", async () => {
    const runs = await withTenant(TENANT_W68, () => service.list({ jurisdiction: "SA" }));
    const run = runs.find((candidate) => candidate.status === "COMPUTED")!;
    // THE IN-TEST VERIFICATION PROTOCOL ACT (the test IS the protocol —
    // never a seed, never a shipped fact; the archived evidence row).
    const verified = await withTenant(TENANT_W68, () =>
      service.recordVerification(ACTOR, run.id, {
        evidence: "W68 in-test verification: the official-source evidence citation (README §4 protocol)",
      }),
    );
    expect(verified.verificationStatus).toBe("VERIFIED");
    expect(verified.verifiedAt).not.toBeNull();
    // G-71: the post lands the balanced accrual pair through the REAL engine.
    const posted = await withTenant(TENANT_W68, () => service.post(ACTOR, run.id));
    expect(posted.status).toBe("POSTED");
    expect(posted.journalEntryId).not.toBeNull();
    expect(posted.postedAt).not.toBeNull();
    // The golden: ΣDR = ΣCR exactly, at the 0153 marker rows' own accounts.
    const lines = await withTenant(TENANT_W68, () => journal.listLines(posted.journalEntryId!));
    expect(lines).toHaveLength(2);
    const debit = lines.filter((line) => line.direction === "DEBIT");
    const credit = lines.filter((line) => line.direction === "CREDIT");
    expect(debit).toHaveLength(1);
    expect(credit).toHaveLength(1);
    expect(debit[0]!.amount).toBe("130.0000");
    expect(credit[0]!.amount).toBe("130.0000"); // ΣDR = ΣCR — G-71 exactly
    const expenseMapping = await withTenant(TENANT_W68, () =>
      accounting.findActivePurpose("TAX_PROVISION_EXPENSE"),
    );
    const liabilityMapping = await withTenant(TENANT_W68, () =>
      accounting.findActivePurpose("TAX_PROVISION_LIABILITY"),
    );
    expect(debit[0]!.accountId).toBe(expenseMapping!.accountId); // 5970
    expect(credit[0]!.accountId).toBe(liabilityMapping!.accountId); // 2155
  });

  it("THE POSTED IMMUTABILITY: a compute on the POSTED run refuses typed", async () => {
    const runs = await withTenant(TENANT_W68, () => service.list({ jurisdiction: "SA" }));
    const run = runs.find((candidate) => candidate.status === "POSTED")!;
    await expect(
      withTenant(TENANT_W68, () => service.compute(ACTOR, run.id, {})),
    ).rejects.toMatchObject({ code: "TAX_PROVISION_STATE_INVALID" });
  });

  it("THE UNSEEDED JURISDICTION refuses typed (never a silent default)", async () => {
    await expect(
      withTenant(TENANT_W68, () =>
        service.create(ACTOR, {
          fiscalPeriodId: augustPeriodId,
          jurisdiction: "ZZ",
          rate: "20.0000",
          rateSource: "W68 unseeded jurisdiction citation",
        }),
      ),
    ).rejects.toMatchObject({ code: "JURISDICTION_NOT_FOUND" });
  });
});
