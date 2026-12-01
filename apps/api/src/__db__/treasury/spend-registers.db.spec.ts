import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { ACTOR, APPROVER, setupAccountingFixture, su, withTenant } from "../accounting/fixtures";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { NumberingService } from "../../modules/accounting/application/numbering-service";
import { TaxResolverService } from "../../modules/tax/application/tax-resolver-service";
import { AccountService } from "../../modules/treasury/application/account-service";
import { PettyCashGuard } from "../../modules/treasury/application/petty-cash-service";
import { ExpenseService } from "../../modules/treasury/application/expense-service";
import { CustodyService } from "../../modules/treasury/application/custody-service";
import { SpendService } from "../../modules/treasury/application/spend-service";
import { SelfApprovalBlockedError } from "../../modules/accounting/domain/accounting-errors";
import {
  SpendRateUnresolvedError,
  TravelRequestInputInvalidError,
  TravelRequestStateError,
  TreasuryDocumentStateError,
} from "../../modules/treasury/domain/treasury-errors";
import * as treasuryStore from "../../modules/treasury/infrastructure/treasury.store";

/**
 * PHASE-053 (W-61 — T-11 + items 13–15, D-13) — THE SPEND REGISTERS DB
 * SPEC (the acceptance #8 spend arms' travel/register half over real
 * PostgreSQL 16 through the REAL services):
 *
 * - THE BR-023 BRIDGED LIFECYCLE (the 052 compatibility law): submit with
 *   NO policy row routes PENDING_APPROVAL (the fail-closed default); a
 *   'none' policy approves at submit; the SoD gate (the creator never
 *   approves); the reject/cancel/complete acts with their wrong-side
 *   refusals typed;
 * - THE RATE REGISTERS (BR-055): the per-diem upsert with the MANDATORY
 *   documented source + the effective-dated lookup (the window law); the
 *   mileage register's default/kind axis pair;
 * - THE NO-FABRICATED-RATE LAW: an unresolvable per-diem rate is the
 *   typed SPEND_RATE_UNRESOLVED refusal;
 * - THE SETTLEMENT RECONCILIATION READ (the 038 variance law): the
 *   entitlement = the trip's calendar days × the resolved rate; the
 *   advance ↔ claims ↔ variance figures (refund due / additional payout);
 * - THE COMPLETION GATE: a request never completes over an open advance —
 *   the settled custody unlocks the completion stamp.
 */

const TENANT_W61S = "53535372-5372-4572-8572-535353545372";

let suClient: Client;
let spend: SpendService;
let custody: CustodyService;
let expenses: ExpenseService;
let treasuryAccounts: AccountService;
let cashAccountId = "";
let cashGlId = "";
let controlGlId = "";
let employeeId = "";

async function setTenantSetting(key: string, value: unknown): Promise<void> {
  await suClient.query(
    `INSERT INTO tenant_settings (id, tenant_id, key, value) VALUES (gen_random_uuid(), $1, $2, $3::jsonb)
     ON CONFLICT (tenant_id, key) DO UPDATE SET value = EXCLUDED.value`,
    [TENANT_W61S, key, JSON.stringify(value)],
  );
}

/** A POSTED expense claim through the REAL claims engine, linked to the
 * trip through the 0145 join (the fixture's own prep — the claims'
 * travel-link write path is the wave's step 3). THE COMMIT-VISIBILITY
 * LAW: the link lands AFTER the tenant transaction commits — the
 * superuser connection cannot see the in-flight rows (the W-61 catch,
 * the cross-connection discipline). */
async function postedTravelClaim(input: {
  amount: string;
  payee: string;
  travelRequestId: string;
}): Promise<string> {
  const claimId = await withTenant(TENANT_W61S, async () => {
    const category = (await treasuryStore.listExpenseCategories(true)).find(
      (row) => row.code === "W61S",
    );
    if (category === undefined) throw new Error("W61s fixture category missing");
    const created = await expenses.create({
      categoryId: category.id,
      cashAccountId,
      payeeName: input.payee,
      currencyCode: "SAR",
      amount: input.amount,
      exchangeRate: null,
      taxCodeId: null,
      receiptFileId: null,
      valueDate: "2026-07-10",
      description: null,
      descriptionAr: null,
      actorId: ACTOR,
    });
    const file = await suClient.query<{ id: string }>(
      `INSERT INTO file_objects (id, tenant_id, owner_type, owner_id, storage_key, name, size_bytes, content_type)
       VALUES (gen_random_uuid(), $1, 'EXPENSE', $2, $3, $4, 10, 'application/pdf')
       RETURNING id`,
      [
        TENANT_W61S,
        created.id,
        `treasury/w61s-${created.id.slice(0, 8)}.pdf`,
        `${input.payee}-receipt.pdf`,
      ],
    );
    const withReceipt = await expenses.create({
      categoryId: category.id,
      cashAccountId,
      payeeName: input.payee,
      currencyCode: "SAR",
      amount: input.amount,
      exchangeRate: null,
      taxCodeId: null,
      receiptFileId: file.rows[0]!.id,
      valueDate: "2026-07-10",
      description: null,
      descriptionAr: null,
      actorId: ACTOR,
    });
    await expenses.submit(withReceipt.id, ACTOR);
    await expenses.post(withReceipt.id, ACTOR);
    return withReceipt.id;
  });
  // THE TRAVEL LINK (the 0145 join — the settlement's own read): the
  // superuser update lands AFTER the claim's transaction committed.
  await suClient.query(`UPDATE expenses SET travel_request_id = $1 WHERE id = $2`, [
    input.travelRequestId,
    claimId,
  ]);
  return claimId;
}

beforeAll(async () => {
  await setupAccountingFixture();
  await (await import("../accounting/fixtures")).ensureApprover();
  suClient = await su();
  await suClient.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W61s (spend)', 'المستأجر الإنفاق', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W61S],
  );

  const audit = new AuditService(new DrizzleAuditStore());
  const posting = new PostingService(audit, new PartnerSubledgerService());
  const numbering = new NumberingService(audit);
  treasuryAccounts = new AccountService(audit);
  expenses = new ExpenseService(
    audit,
    posting,
    numbering,
    new PettyCashGuard(audit),
    new TaxResolverService(),
  );
  custody = new CustodyService(audit, posting);
  spend = new SpendService(audit);

  await withTenant(TENANT_W61S, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    const { findAccountByCode } = await import(
      "../../modules/accounting/infrastructure/accounting.store"
    );
    const cash = await findAccountByCode("1111");
    const expenseHost = await findAccountByCode("5210");
    if (cash === undefined || expenseHost === undefined) {
      throw new Error("W61s fixture accounts missing");
    }
    cashGlId = cash.id;

    // THE CONTROL ACCOUNT: the dedicated leaf under 1150.
    const { CoaService } = await import("../../modules/accounting/application/coa-service");
    const coa = new CoaService(audit);
    let control = await findAccountByCode("1152");
    if (control === undefined) {
      const parent = await findAccountByCode("1150");
      if (parent === undefined) throw new Error("fixture account 1150 missing");
      control = await coa.create(ACTOR, {
        code: "1152",
        name: "Employee custody & advances",
        nameAr: "عهد وسلف الموظفين",
        type: "ASSET",
        parentId: parent.id,
        currencyCode: null,
        isGroup: false,
      });
    }
    controlGlId = control.id;

    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(audit);
    await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });

    const opened = await treasuryAccounts.open({
      name: "W61s Main Cash",
      nameAr: "الصندوق الرئيسي",
      type: "CASH",
      accountId: cashGlId,
      branchId: null,
      currencyCode: "SAR",
      actorId: ACTOR,
    });
    cashAccountId = opened.id;

    await expenses.createCategory({
      code: "W61S",
      name: "W61s travel spend",
      nameAr: "مصروف سفر",
      accountId: expenseHost.id,
      approvalMode: "none",
      actorId: ACTOR,
    });
  });

  await suClient.query(
    `INSERT INTO employees (id, tenant_id, code, name, hire_date, contract_type, basic_salary, status)
     VALUES ('eeeeeeee-5363-4563-8563-535353545363', $1, 'W61S-EMP-1', 'Traveler Two', '2025-01-01',
             'FULL_TIME', 15000, 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W61S],
  );
  employeeId = "eeeeeeee-5363-4563-8563-535353545363";

  await setTenantSetting("treasury.employee_custody_control_account", controlGlId);
});

describe("PHASE-053 W-61 — THE RATE REGISTERS (BR-055's own law)", () => {
  it("upserts the per-diem policy with the MANDATORY documented source; the effective lookup walks the window", async () => {
    const upserted = await withTenant(TENANT_W61S, () =>
      spend.upsertPerDiem(ACTOR, {
        destinationCountry: "AE",
        grade: "EXECUTIVE",
        dailyRate: "800.0000",
        currencyCode: "SAR",
        effectiveFrom: "2026-01-01",
        effectiveTo: null,
        sourceDocument: "HR Travel Policy v3.2 §4.1 (board-approved 2025-11-30)",
        note: null,
      }),
    );
    expect(upserted.dailyRate).toBe("800.0000");
    expect(upserted.sourceDocument).toContain("HR Travel Policy");

    // The effective lookup at the trip's date.
    const { resolvePerDiemPolicy } = await import(
      "../../modules/treasury/infrastructure/spend.store"
    );
    const resolved = await withTenant(TENANT_W61S, () =>
      resolvePerDiemPolicy({
        destinationCountry: "AE",
        grade: "EXECUTIVE",
        atDate: "2026-07-01",
      }),
    );
    expect(resolved!.dailyRate).toBe("800.0000");

    // The window law: a superseded row with effective_to resolves nothing
    // past its end.
    await withTenant(TENANT_W61S, () =>
      spend.upsertPerDiem(ACTOR, {
        destinationCountry: "AE",
        grade: "MANAGER",
        dailyRate: "500.0000",
        currencyCode: "SAR",
        effectiveFrom: "2026-01-01",
        effectiveTo: "2026-06-30",
        sourceDocument: "HR Travel Policy v3.2 §4.2",
        note: null,
      }),
    );
    const expired = await withTenant(TENANT_W61S, () =>
      resolvePerDiemPolicy({
        destinationCountry: "AE",
        grade: "MANAGER",
        atDate: "2026-07-01",
      }),
    );
    expect(expired).toBeUndefined();
  });

  it("upserts the mileage rates on the axis pair (the default class + the kind rows)", async () => {
    const defaultRate = await withTenant(TENANT_W61S, () =>
      spend.upsertMileage(ACTOR, {
        ratePerKm: "2.5000",
        currencyCode: "SAR",
        effectiveFrom: "2026-01-01",
        effectiveTo: null,
        vehicleKind: null,
        sourceDocument: "Fleet Circular 2026-01 (CEO-approved)",
        note: null,
      }),
    );
    expect(defaultRate.ratePerKm).toBe("2.5000");
    expect(defaultRate.vehicleKind).toBeNull();

    const truckRate = await withTenant(TENANT_W61S, () =>
      spend.upsertMileage(ACTOR, {
        ratePerKm: "3.7500",
        currencyCode: "SAR",
        effectiveFrom: "2026-01-01",
        effectiveTo: null,
        vehicleKind: "HEAVY_TRUCK",
        sourceDocument: "Fleet Circular 2026-01 §2",
        note: null,
      }),
    );
    expect(truckRate.vehicleKind).toBe("HEAVY_TRUCK");

    const { resolveMileageRate } = await import(
      "../../modules/treasury/infrastructure/spend.store"
    );
    const resolvedDefault = await withTenant(TENANT_W61S, () =>
      resolveMileageRate({ atDate: "2026-07-01" }),
    );
    expect(resolvedDefault!.ratePerKm).toBe("2.5000");
    const resolvedTruck = await withTenant(TENANT_W61S, () =>
      resolveMileageRate({ atDate: "2026-07-01", vehicleKind: "HEAVY_TRUCK" }),
    );
    expect(resolvedTruck!.ratePerKm).toBe("3.7500");
  });

  it("THE NO-FABRICATED-RATE LAW: the documented source is mandatory (the typed refusal)", async () => {
    await expect(
      withTenant(TENANT_W61S, () =>
        spend.upsertPerDiem(ACTOR, {
          destinationCountry: "AE",
          grade: "X",
          dailyRate: "1.0000",
          currencyCode: "SAR",
          effectiveFrom: "2026-01-01",
          effectiveTo: null,
          sourceDocument: "  ",
          note: null,
        }),
      ),
    ).rejects.toBeInstanceOf(TravelRequestInputInvalidError);
  });
});

describe("PHASE-053 W-61 — THE BR-023 BRIDGED LIFECYCLE (the 052 compatibility law)", () => {
  let requestId = "";

  it("creates DRAFT; submit with NO policy row routes PENDING_APPROVAL (the fail-closed default)", async () => {
    const created = await withTenant(TENANT_W61S, () =>
      spend.createTravel(ACTOR, {
        requestNo: "W61S-TR-001",
        employeeId,
        destination: "Dubai",
        destinationCountry: "AE",
        purpose: "client workshop",
        departureDate: "2026-07-01",
        returnDate: "2026-07-05",
        estimatedAmount: "5000.0000",
        estimatedCurrency: "SAR",
        note: null,
      }),
    );
    expect(created.status).toBe("DRAFT");
    requestId = created.id;

    const submitted = await withTenant(TENANT_W61S, () =>
      spend.submitTravel(ACTOR, requestId),
    );
    expect(submitted.status).toBe("PENDING_APPROVAL");
  });

  it("THE SoD GATE: the creator never approves; the distinct approver passes", async () => {
    await expect(
      withTenant(TENANT_W61S, () => spend.approveTravel(ACTOR, requestId)),
    ).rejects.toBeInstanceOf(SelfApprovalBlockedError);
    const approved = await withTenant(TENANT_W61S, () =>
      spend.approveTravel(APPROVER, requestId),
    );
    expect(approved.status).toBe("APPROVED");
  });

  it("a 'none' policy approves at submit (the bridged path's own letter)", async () => {
    await suClient.query(
      `INSERT INTO approval_policies (id, tenant_id, doc_type, policy, applies_from, is_active)
       VALUES (gen_random_uuid(), $1, 'travel_request', '{"mode":"none"}'::jsonb, '2026-01-01', true)`,
      [TENANT_W61S],
    );
    try {
      const created = await withTenant(TENANT_W61S, () =>
        spend.createTravel(ACTOR, {
          requestNo: "W61S-TR-002",
          employeeId,
          destination: "Riyadh",
          destinationCountry: "SA",
          purpose: "internal review",
          departureDate: "2026-08-01",
          returnDate: "2026-08-02",
          estimatedAmount: null,
          estimatedCurrency: null,
          note: null,
        }),
      );
      const submitted = await withTenant(TENANT_W61S, () =>
        spend.submitTravel(ACTOR, created.id),
      );
      expect(submitted.status).toBe("APPROVED");
      // The wrong-side acts refuse typed.
      await expect(
        withTenant(TENANT_W61S, () => spend.submitTravel(ACTOR, created.id)),
      ).rejects.toBeInstanceOf(TravelRequestStateError);
    } finally {
      // The fixture's own cleanup: the 'none' policy row leaves with its
      // test (the fail-closed default governs the later describes).
      await suClient.query(
        `DELETE FROM approval_policies WHERE tenant_id = $1 AND doc_type = 'travel_request'`,
        [TENANT_W61S],
      );
    }
  });

  it("THE WINDOW LAW + the estimate pair law refuse typed", async () => {
    await expect(
      withTenant(TENANT_W61S, () =>
        spend.createTravel(ACTOR, {
          requestNo: "W61S-TR-BAD",
          employeeId,
          destination: "Dubai",
          destinationCountry: "AE",
          purpose: "inverted window",
          departureDate: "2026-07-05",
          returnDate: "2026-07-01",
          estimatedAmount: null,
          estimatedCurrency: null,
          note: null,
        }),
      ),
    ).rejects.toBeInstanceOf(TravelRequestInputInvalidError);
    await expect(
      withTenant(TENANT_W61S, () =>
        spend.createTravel(ACTOR, {
          requestNo: "W61S-TR-BAD2",
          employeeId,
          destination: "Dubai",
          destinationCountry: "AE",
          purpose: "half an estimate pair",
          departureDate: "2026-07-01",
          returnDate: "2026-07-05",
          estimatedAmount: "1000.0000",
          estimatedCurrency: null,
          note: null,
        }),
      ),
    ).rejects.toBeInstanceOf(TravelRequestInputInvalidError);
  });
});

describe("PHASE-053 W-61 — THE MILEAGE CLAIM KIND (the claims engine extension)", () => {
  let requestId = "";

  beforeAll(async () => {
    // The domestic per-diem policy (the Jeddah trip's own resolution).
    await withTenant(TENANT_W61S, () =>
      spend.upsertPerDiem(ACTOR, {
        destinationCountry: "SA",
        grade: "EXECUTIVE",
        dailyRate: "600.0000",
        currencyCode: "SAR",
        effectiveFrom: "2026-01-01",
        effectiveTo: null,
        sourceDocument: "HR Travel Policy v3.2 §4.3 (domestic)",
        note: null,
      }),
    );
    const created = await withTenant(TENANT_W61S, () =>
      spend.createTravel(ACTOR, {
        requestNo: "W61S-TR-200",
        employeeId,
        destination: "Jeddah",
        destinationCountry: "SA",
        purpose: "the mileage fixture trip",
        departureDate: "2026-09-01",
        returnDate: "2026-09-03",
        estimatedAmount: null,
        estimatedCurrency: null,
        note: null,
      }),
    );
    await withTenant(TENANT_W61S, () => spend.submitTravel(ACTOR, created.id));
    await withTenant(TENANT_W61S, () => spend.approveTravel(APPROVER, created.id));
    requestId = created.id;
  });

  it("computes the amount = distance × the effective rate; the evidence family rides the claim", async () => {
    const category = await withTenant(TENANT_W61S, async () => {
      const row = (await treasuryStore.listExpenseCategories(true)).find((r) => r.code === "W61S");
      if (row === undefined) throw new Error("W61s fixture category missing");
      return row;
    });
    const created = await withTenant(TENANT_W61S, () =>
      expenses.createMileageClaim({
        categoryId: category.id,
        cashAccountId,
        payeeName: "Site visits",
        exchangeRate: null,
        taxCodeId: null,
        receiptFileId: null,
        valueDate: "2026-09-02",
        description: null,
        descriptionAr: null,
        actorId: ACTOR,
        travelRequestId: requestId,
        distanceKm: "120.5",
        odometerStart: "45000.0",
        odometerEnd: "45120.5",
        routeEvidence: "HQ → Dammam port → HQ",
      }),
    );
    expect(created.claimKind).toBe("MILEAGE");
    // 120.5 km × 2.5000 SAR/km = 301.2500 (the register's step-2 rate).
    expect(created.amount).toBe("301.2500");
    expect(created.currencyCode).toBe("SAR");
    expect(created.distanceKm).toBe("120.5");
    expect(created.mileageRateId).not.toBeNull();
    expect(created.odometerStart).toBe("45000.0");
    expect(created.odometerEnd).toBe("45120.5");
    expect(created.travelRequestId).toBe(requestId);
    expect(created.status).toBe("DRAFT");
  });

  it("THE ODOMETER AGREEMENT LAW: a mismatched pair refuses typed", async () => {
    const category = await withTenant(TENANT_W61S, async () => {
      const row = (await treasuryStore.listExpenseCategories(true)).find((r) => r.code === "W61S");
      if (row === undefined) throw new Error("W61s fixture category missing");
      return row;
    });
    await expect(
      withTenant(TENANT_W61S, () =>
        expenses.createMileageClaim({
          categoryId: category.id,
          cashAccountId,
          payeeName: "Mismatch",
          exchangeRate: null,
          taxCodeId: null,
          receiptFileId: null,
          valueDate: "2026-09-02",
          description: null,
          descriptionAr: null,
          actorId: ACTOR,
          distanceKm: "130.0",
          odometerStart: "45000.0",
          odometerEnd: "45120.5",
        }),
      ),
    ).rejects.toBeInstanceOf(TreasuryDocumentStateError);
    // The half-pair refuses too (the both-or-neither law).
    await expect(
      withTenant(TENANT_W61S, () =>
        expenses.createMileageClaim({
          categoryId: category.id,
          cashAccountId,
          payeeName: "Half pair",
          exchangeRate: null,
          taxCodeId: null,
          receiptFileId: null,
          valueDate: "2026-09-02",
          description: null,
          descriptionAr: null,
          actorId: ACTOR,
          distanceKm: "10.0",
          odometerStart: "1000.0",
        }),
      ),
    ).rejects.toBeInstanceOf(TreasuryDocumentStateError);
  });

  it("THE NO-FABRICATED-RATE REFUSAL: an unresolvable mileage rate refuses typed", async () => {
    const category = await withTenant(TENANT_W61S, async () => {
      const row = (await treasuryStore.listExpenseCategories(true)).find((r) => r.code === "W61S");
      if (row === undefined) throw new Error("W61s fixture category missing");
      return row;
    });
    // The register's rates start 2026-01-01 — a 2025 claim date resolves
    // nothing (the fail-closed walk).
    await expect(
      withTenant(TENANT_W61S, () =>
        expenses.createMileageClaim({
          categoryId: category.id,
          cashAccountId,
          payeeName: "Too early",
          exchangeRate: null,
          taxCodeId: null,
          receiptFileId: null,
          valueDate: "2025-06-01",
          description: null,
          descriptionAr: null,
          actorId: ACTOR,
          distanceKm: "10.0",
        }),
      ),
    ).rejects.toBeInstanceOf(SpendRateUnresolvedError);
  });

  it("posts through the standing G-11 engine (the submit/approve/post acts unchanged); the settlement reads the mileage face", async () => {
    const category = await withTenant(TENANT_W61S, async () => {
      const row = (await treasuryStore.listExpenseCategories(true)).find((r) => r.code === "W61S");
      if (row === undefined) throw new Error("W61s fixture category missing");
      return row;
    });
    const created = await withTenant(TENANT_W61S, () =>
      expenses.createMileageClaim({
        categoryId: category.id,
        cashAccountId,
        payeeName: "Client rounds",
        exchangeRate: null,
        taxCodeId: null,
        receiptFileId: null,
        valueDate: "2026-09-02",
        description: null,
        descriptionAr: null,
        actorId: ACTOR,
        travelRequestId: requestId,
        distanceKm: "80.0",
      }),
    );
    // BR-023: the receipt attaches, then submit (the 'none' category
    // approves) + post through the standing engine.
    const file = await suClient.query<{ id: string }>(
      `INSERT INTO file_objects (id, tenant_id, owner_type, owner_id, storage_key, name, size_bytes, content_type)
       VALUES (gen_random_uuid(), $1, 'EXPENSE', $2, $3, 'r.pdf', 10, 'application/pdf') RETURNING id`,
      [TENANT_W61S, created.id, `treasury/w61s-m-${created.id.slice(0, 8)}.pdf`],
    );
    const withReceipt = await withTenant(TENANT_W61S, () =>
      expenses.createMileageClaim({
        categoryId: category.id,
        cashAccountId,
        payeeName: "Client rounds",
        exchangeRate: null,
        taxCodeId: null,
        receiptFileId: file.rows[0]!.id,
        valueDate: "2026-09-02",
        description: null,
        descriptionAr: null,
        actorId: ACTOR,
        travelRequestId: requestId,
        distanceKm: "80.0",
      }),
    );
    await withTenant(TENANT_W61S, () => expenses.submit(withReceipt.id, ACTOR));
    const posted = await withTenant(TENANT_W61S, () => expenses.post(withReceipt.id, ACTOR));
    expect(posted.expenseNo).toMatch(/^EXP-2026-\d{6}$/);

    // The settlement's claims face separates the mileage total.
    const statement = await withTenant(TENANT_W61S, () =>
      spend.travelSettlement(requestId, { grade: "EXECUTIVE" }),
    );
    expect(statement.claims.posted.mileageTotal).toBe("200.0000");
    expect(statement.claims.posted.expenseTotal).toBe("0.0000");
    expect(statement.claims.posted.count).toBe(1);
  });
});

describe("PHASE-053 W-61 — THE SETTLEMENT RECONCILIATION (the 038 variance law)", () => {
  let requestId = "";
  let custodyId = "";

  beforeAll(async () => {
    const created = await withTenant(TENANT_W61S, () =>
      spend.createTravel(ACTOR, {
        requestNo: "W61S-TR-100",
        employeeId,
        destination: "Dubai",
        destinationCountry: "AE",
        purpose: "the settlement fixture trip",
        departureDate: "2026-07-01",
        returnDate: "2026-07-05",
        estimatedAmount: "5000.0000",
        estimatedCurrency: "SAR",
        note: null,
      }),
    );
    await withTenant(TENANT_W61S, () => spend.submitTravel(ACTOR, created.id));
    await withTenant(TENANT_W61S, () => spend.approveTravel(APPROVER, created.id));
    requestId = created.id;

    // The advance (the step-1 custody machinery).
    const advance = await withTenant(TENANT_W61S, () =>
      custody.issue(ACTOR, {
        docNo: "W61S-ADV-100",
        employeeId,
        custodyKind: "TRAVEL_ADVANCE",
        travelRequestId: requestId,
        cashAccountId,
        issuedDate: "2026-06-25",
        amount: "5000.0000",
      }),
    );
    custodyId = advance.id;
  });

  it("reads the reconciliation: entitlement = the calendar days × the resolved rate; no claims yet", async () => {
    const statement = await withTenant(TENANT_W61S, () =>
      spend.travelSettlement(requestId, { grade: "EXECUTIVE" }),
    );
    expect(statement.entitlement.days).toBe(5);
    expect(statement.entitlement.dailyRate).toBe("800.0000");
    expect(statement.entitlement.amount).toBe("4000.0000");
    expect(statement.advance!.docNo).toBe("W61S-ADV-100");
    expect(statement.advance!.remaining).toBe("5000.0000");
    expect(statement.claims.posted.total).toBe("0.0000");
    expect(statement.variance.refundDue).toBe("5000.0000");
    expect(statement.variance.entitlementVsClaims).toBe("4000.0000");
  });

  it("THE NO-FABRICATED-RATE REFUSAL: an unresolvable policy refuses typed", async () => {
    await expect(
      withTenant(TENANT_W61S, () => spend.travelSettlement(requestId, { grade: "UNKNOWN_GRADE" })),
    ).rejects.toBeInstanceOf(SpendRateUnresolvedError);
  });

  it("THE COMPLETION GATE: an open advance refuses; the settled custody unlocks the stamp", async () => {
    await expect(
      withTenant(TENANT_W61S, () => spend.completeTravel(ACTOR, requestId)),
    ).rejects.toBeInstanceOf(TravelRequestStateError);

    // The claims + the settlement + the refund close the custody.
    const claimId = await postedTravelClaim({
      amount: "3000.0000",
      payee: "Hotel Marina",
      travelRequestId: requestId,
    });
    await withTenant(TENANT_W61S, () =>
      custody.applyClaim(ACTOR, custodyId, { expenseId: claimId }),
    );
    await withTenant(TENANT_W61S, () =>
      custody.recordRefund(ACTOR, custodyId, {
        cashAccountId,
        amount: "2000.0000",
        valueDate: "2026-07-20",
      }),
    );

    // The full reconciliation after the settlement: the claims consumed
    // 3000, the refund returned 2000, the advance is settled in full.
    const statement = await withTenant(TENANT_W61S, () =>
      spend.travelSettlement(requestId, { grade: "EXECUTIVE" }),
    );
    expect(statement.advance!.status).toBe("SETTLED");
    expect(statement.advance!.remaining).toBe("0.0000");
    expect(statement.claims.posted.total).toBe("3000.0000");
    expect(statement.variance.claimsVsAdvance).toBe("-2000.0000");
    expect(statement.variance.entitlementVsClaims).toBe("1000.0000");

    const completed = await withTenant(TENANT_W61S, () =>
      spend.completeTravel(ACTOR, requestId),
    );
    expect(completed.status).toBe("COMPLETED");
    expect(completed.completedAt).not.toBeNull();

    // THE TERMINAL FLOOR: a COMPLETED request never re-acts.
    await expect(
      withTenant(TENANT_W61S, () => spend.cancelTravel(ACTOR, requestId, "too late")),
    ).rejects.toBeInstanceOf(TravelRequestStateError);
  });
});
