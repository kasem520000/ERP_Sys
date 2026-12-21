import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import {
  S_ACTOR,
  S_SALES,
  TENANT_S,
  salesInvoices,
  setupSalesFixture,
  su,
  type SalesFixture,
} from "../sales/fixtures";
import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
// PHASE-068 (W-328 — T-10, CR-44): the W-320 standing authoring + the
// period-run (the REAL posting engine — D-04, the derivation's
// recognized side's own writer, consumed read-only here) + the W-328
// derivation service itself (direct construction, no full-AppModule
// boot — the standing-orders.db.spec precedent).
import { AllocationScheduleService } from "../../modules/accounting/application/allocation-schedule-service";
import { AllocationPeriodRunService } from "../../modules/accounting/application/allocation-period-run-service";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { PostingBudgetGuard } from "../../modules/budgeting/application/posting-guard";
import * as accountingStore from "../../modules/accounting/infrastructure/accounting.store";
import { ContractBalancesService } from "../../modules/crm/application/contract-balances-service";
import * as crmStore from "../../modules/crm/infrastructure/crm.store";

/**
 * PHASE-068 (W-328 — T-10, CR-44) — THE IFRS-15 CONTRACT-BALANCE
 * DERIVATION'S DB SPEC (§6.8's own acceptance over real PostgreSQL 16:
 * «the derivation produces the asset/liability register and the RPO
 * disclosure», store-level — no full-AppModule boot, the W-326
 * standing-orders.db.spec precedent):
 *
 * - **THE ASSET CASE (L2-14)** — a service contract with a
 *   REVENUE_RECOGNITION schedule (12,000 ratably Jan–Jun): two slices
 *   posted through the REAL period-run (the standing engine) →
 *   recognized 4,000; a POSTED 3,000 invoice through the REAL standard
 *   sales chain → billed 3,000; the derivation stamps CONTRACT_ASSET
 *   1,000 (satisfied-but-unbilled);
 * - **THE LIABILITY CASE (L2-17 — the deferred substrate)** — a second
 *   contract whose POSTED 12,000 invoice line carries a
 *   DEFERRED_REVENUE release schedule (12,000 ratably Jan–Dec): two
 *   release slices posted → released 2,000; the derivation stamps
 *   CONTRACT_LIABILITY 10,000 = the schedule's outstanding balance
 *   EXACTLY (billed − released — the direct substrate tie);
 * - **THE APPEND-ONLY HISTORY + THE READS** — the re-computation for
 *   the same as-of appends a FRESH stamp (never an edit — D-03; the
 *   history walk as_of-ordered; the board's latest stamp
 *   deterministically winning) + the RPO disclosure read (the pending
 *   grid + the expected timing over the live registers).
 */

let suClient: Client;
let fixture: SalesFixture;
let schedules: AllocationScheduleService;
let periodRun: AllocationPeriodRunService;
let balances: ContractBalancesService;
let deferredLiabilityAccount = "";

/** The recognition-model contract (the L2-14 asset case). */
let contractA = "";
/** The deferred-substrate contract (the L2-17 liability case). */
let contractB = "";
let deferredScheduleId = "";

beforeAll(async () => {
  fixture = await setupSalesFixture();
  suClient = await su();
  const audit = new AuditService(new DrizzleAuditStore());
  const posting = new PostingService(
    audit,
    new PartnerSubledgerService(),
    new PostingBudgetGuard(audit),
  );
  schedules = new AllocationScheduleService(audit);
  periodRun = new AllocationPeriodRunService(audit, posting);
  balances = new ContractBalancesService(audit);

  const accounts = await withTenant(TENANT_S, async () => {
    const accrued = await accountingStore.findAccountByCode("2130");
    if (accrued === undefined) throw new Error("the fixture CoA is missing 2130 (accrued)");
    return { accrued: accrued.id };
  });
  deferredLiabilityAccount = accounts.accrued;

  // -- THE CONTRACTS (the crm cluster's own register, the standard insert) --
  const inserted = await withTenant(TENANT_S, async () => {
    const a = await crmStore.insertContract({
      partnerId: fixture.customerId,
      projectId: null,
      title: "The platform delivery contract",
      titleAr: "عقد تسليم المنصة",
      scope: null,
      feeModel: "MILESTONES",
      startDate: "2026-01-01",
      endDate: "2026-06-30",
      monthlyAmount: "2000.0000",
      currencyCode: "SAR",
      note: "the W-328 DB fixture — the recognition model",
      noteAr: null,
      actorId: S_ACTOR,
      escalation: null,
    });
    const b = await crmStore.insertContract({
      partnerId: fixture.customerId,
      projectId: null,
      title: "The annual support retainer",
      titleAr: "عقد الدعم السنوي",
      scope: null,
      feeModel: "RETAINER",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
      monthlyAmount: "1000.0000",
      currencyCode: "SAR",
      note: "the W-328 DB fixture — the deferred substrate",
      noteAr: null,
      actorId: S_ACTOR,
      escalation: null,
    });
    return { a: a.id, b: b.id };
  });
  contractA = inserted.a;
  contractB = inserted.b;

  // -- THE OBLIGATION SCHEDULES (the standing authoring act, the W-320
  //    engine's own floors + grid generation) --
  const authored = await withTenant(TENANT_S, async () => {
    const recognition = await schedules.create(S_ACTOR, {
      code: "REC-W328-A",
      name: "The platform delivery recognition",
      nameAr: null,
      description: "the W-328 DB fixture — the obligation model over contract A",
      sourceDocType: "SERVICE_CONTRACT",
      sourceDocId: contractA,
      scheduleKind: "REVENUE_RECOGNITION",
      rule: "RATABLY_OVER_PERIODS",
      amount: "12000.0000",
      startDate: "2026-01-01",
      endDate: "2026-06-30",
      currencyCode: "SAR",
      // The W-328 DB-SPEC CATCH, REPAIRED IN-INCREMENT: the fixture first
      // debited the AR_CONTROL account — the posting engine's INV-009 law
      // refuses a control-account journal line without a partner (the
      // release journal never carries one), so the period-run posted
      // NOTHING (the run's honest errors[] board carried the refusal).
      // The recognition schedule releases into the 2130 accrued account
      // (the contract-asset face), exactly the deferred schedule's own
      // debit shape.
      debitAccountId: deferredLiabilityAccount,
      creditAccountId: fixture.gl.serviceRevenue,
      lines: [],
    });
    const deferred = await schedules.create(S_ACTOR, {
      code: "DEF-W328-B",
      name: "The annual support release",
      nameAr: null,
      description: "the W-328 DB fixture — the deferred release grid on contract B",
      sourceDocType: "SALES_INVOICE_LINE",
      sourceDocId: "00000000-0000-4000-8000-00000000dead", // rebound to the real line below.
      scheduleKind: "DEFERRED_REVENUE",
      rule: "RATABLY_OVER_PERIODS",
      amount: "12000.0000",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
      currencyCode: "SAR",
      debitAccountId: deferredLiabilityAccount,
      creditAccountId: fixture.gl.serviceRevenue,
      lines: [],
    });
    await schedules.activate(S_ACTOR, recognition.schedule.id);
    await schedules.activate(S_ACTOR, deferred.schedule.id);
    return { recognition: recognition.schedule.id, deferred: deferred.schedule.id };
  });
  deferredScheduleId = authored.deferred;

  // -- THE POSTED INVOICES (the standard sales chain, the crm billed
  //    reality the derivation consumes read-only) --
  await withTenant(TENANT_S, async () => {
    const invoiceA = await salesInvoices.create({
      branchId: fixture.branchId,
      customerId: fixture.customerId,
      salesRepId: null,
      kind: "CREDIT",
      invoiceDate: "2026-02-10",
      dueDate: null,
      currencyCode: "SAR",
      exchangeRate: null,
      orderId: null,
      deliveryId: null,
      warehouseId: null,
      cashAccountId: null,
      contractId: contractA,
      projectId: null,
      note: "the W-328 billed fixture — contract A",
      noteAr: null,
      actorId: S_SALES,
      lines: [
        {
          itemId: null,
          accountId: fixture.gl.serviceAccount,
          deliveryLineId: null,
          description: "the milestone billing",
          descriptionAr: null,
          qty: "1",
          unitPrice: "3000.0000",
          discountAmount: null,
          taxCodeId: fixture.taxCodeIds.notSubject,
          batchId: null,
          serialIds: null,
          note: null,
        },
      ],
    });
    await salesInvoices.submit(invoiceA.id, S_SALES);
    await salesInvoices.approve(invoiceA.id, S_ACTOR, false);
    await salesInvoices.post(invoiceA.id, S_ACTOR);

    const invoiceB = await salesInvoices.create({
      branchId: fixture.branchId,
      customerId: fixture.customerId,
      salesRepId: null,
      kind: "CREDIT",
      invoiceDate: "2026-01-15",
      dueDate: null,
      currencyCode: "SAR",
      exchangeRate: null,
      orderId: null,
      deliveryId: null,
      warehouseId: null,
      cashAccountId: null,
      contractId: contractB,
      projectId: null,
      note: "the W-328 billed fixture — contract B (the deferred substrate)",
      noteAr: null,
      actorId: S_SALES,
      lines: [
        {
          itemId: null,
          accountId: fixture.gl.serviceAccount,
          deliveryLineId: null,
          description: "the annual support advance",
          descriptionAr: null,
          qty: "1",
          unitPrice: "12000.0000",
          discountAmount: null,
          taxCodeId: fixture.taxCodeIds.notSubject,
          batchId: null,
          serialIds: null,
          note: null,
        },
      ],
    });
    await salesInvoices.submit(invoiceB.id, S_SALES);
    await salesInvoices.approve(invoiceB.id, S_ACTOR, false);
    await salesInvoices.post(invoiceB.id, S_ACTOR);
    return undefined;
  });

  // -- THE DEFERRAL LINK (the 0267 §4 invoice-line link — the standard
  //    W-321 deferral-routing authoring's own binding, bound here as the
  //    fixture seam: the linked schedule + the line's
  //    deferral_schedule_id together, exactly the shipped invariant) --
  await suClient.query(
    `UPDATE sales_invoice_lines sil
       SET deferral_schedule_id = $1, is_deferred = true
       FROM sales_invoices si
      WHERE si.id = sil.invoice_id
        AND si.contract_id = $2
        AND si.status = 'POSTED'`,
    [deferredScheduleId, contractB],
  );
  // The schedule's source link rebinds to the real line (the register's
  // own sourceDocId — the shipped authoring binds the line at create).
  await suClient.query(
    `UPDATE allocation_schedules
        SET source_doc_id = (SELECT sil.id FROM sales_invoice_lines sil
                              JOIN sales_invoices si ON si.id = sil.invoice_id
                               AND si.contract_id = $1 AND sil.deferral_schedule_id = $2
                              LIMIT 1)
      WHERE id = $2`,
    [contractB, deferredScheduleId],
  );

  // -- THE PERIOD-RUN (the REAL posting engine — two slices per schedule
  //    through January + February) --
  await withTenant(TENANT_S, async () => {
    await periodRun.runPeriod({ periodKey: "2026-01", actorId: S_ACTOR });
    await periodRun.runPeriod({ periodKey: "2026-02", actorId: S_ACTOR });
  });
});

describe("PHASE-068 W-328 — the IFRS-15 contract-balance derivation over real PostgreSQL", () => {
  it("THE ASSET CASE (L2-14) + THE LIABILITY CASE (L2-17, the deferred substrate) — the run stamps the register append-only with the 4dp classification", async () => {
    const summary = await withTenant(TENANT_S, () =>
      balances.run(S_ACTOR, { asOf: "2026-02-28" }),
    );

    expect(summary.universeCount).toBe(2);
    expect(summary.stampedCount).toBe(2);
    expect(summary.zeroPositionContractIds).toEqual([]);
    expect(summary.skippedCurrencyMix).toEqual([]);

    // THE ASSET — contract A: recognized 4,000 (two posted recognition
    // slices through February) vs billed 3,000 → CONTRACT_ASSET 1,000.
    const asset = summary.stamped.find((row) => row.stamp.contractId === contractA)!;
    expect(asset.stamp.balanceKind).toBe("CONTRACT_ASSET");
    expect(asset.stamp.recognizedAmount).toBe("4000.0000");
    expect(asset.stamp.billedAmount).toBe("3000.0000");
    expect(asset.stamp.balanceAmount).toBe("1000.0000");
    expect(asset.stamp.currencyCode).toBe("SAR");
    expect(asset.stamp.code).toMatch(/^CB-20260228-\d{4}$/);
    const assetComputation = asset.stamp.computation as Record<string, unknown>;
    expect(assetComputation["recognitionPosted"]).toBe("4000.0000");
    expect(assetComputation["deferredReleased"]).toBe("0.0000");

    // THE LIABILITY — contract B: billed 12,000 − released 2,000 (two
    // posted release slices) = 10,000 = the deferred schedule's
    // OUTSTANDING balance EXACTLY (the L2-17 direct substrate tie).
    const liability = summary.stamped.find((row) => row.stamp.contractId === contractB)!;
    expect(liability.stamp.balanceKind).toBe("CONTRACT_LIABILITY");
    expect(liability.stamp.recognizedAmount).toBe("2000.0000");
    expect(liability.stamp.billedAmount).toBe("12000.0000");
    expect(liability.stamp.balanceAmount).toBe("10000.0000");
    const liabilityComputation = liability.stamp.computation as Record<string, unknown>;
    expect(liabilityComputation["deferredReleased"]).toBe("2000.0000");
    expect(liabilityComputation["billedInvoices"]).toBe(1);

    // THE AUDIT — the run act's provenance.
    expect(summary.runId).toBeDefined();
  });

  it("THE APPEND-ONLY HISTORY — the re-computation for the same as-of appends a FRESH stamp (never an edit; the walk as_of-ordered; the board's latest stamp deterministically winning)", async () => {
    const first = await withTenant(TENANT_S, () =>
      balances.run(S_ACTOR, { asOf: "2026-02-28" }),
    );
    expect(first.stampedCount).toBe(2);
    const firstCodes = first.stamped.map((row) => row.stamp.code);

    const second = await withTenant(TENANT_S, () =>
      balances.run(S_ACTOR, { asOf: "2026-02-28" }),
    );
    expect(second.stampedCount).toBe(2);
    // FRESH codes — the ordinal base advanced past the first run's
    // stamps (the register IS the history; no row was ever edited).
    for (const stamp of second.stamped) {
      expect(firstCodes).not.toContain(stamp.stamp.code);
    }
    // The figures are identical (the same schedules + invoices) — the
    // fresh stamp is the same computation re-stamped for the audit.
    const asset = second.stamped.find((row) => row.stamp.contractId === contractA)!;
    expect(asset.stamp.balanceAmount).toBe("1000.0000");

    // THE HISTORY WALK — contract A carries THREE stamps now (the first
    // test's own run + this test's two — the register IS the history,
    // every run ever appended), as_of and computed_at ordered (all at
    // the same as-of — the re-computation history behind the
    // deterministic read).
    const walk = await withTenant(TENANT_S, () => balances.history(contractA));
    expect(walk).toHaveLength(3);
    expect(walk.every((row) => row.asOf === "2026-02-28")).toBe(true);

    // THE BOARD — the latest stamp per contract deterministically wins.
    const board = await withTenant(TENANT_S, () =>
      balances.board({ asOf: "2026-02-28", balanceKind: "CONTRACT_ASSET" }),
    );
    expect(board).toHaveLength(1);
    expect(board[0]!.contractId).toBe(contractA);
    expect(board[0]!.contractTitle).toBe("The platform delivery contract");
    expect(board[0]!.balanceAmount).toBe("1000.0000");
  });

  it("THE RPO DISCLOSURE READ — the transaction price allocated to unsatisfied obligations with the expected timing (the pending grid's own ladder)", async () => {
    const report = await withTenant(TENANT_S, () => balances.rpo({}));
    expect(report.contracts).toHaveLength(2);

    const a = report.contracts.find((row) => row.contractId === contractA)!;
    expect(a.rpoTotal).toBe("8000.0000"); // four pending recognition slices × 2,000.
    expect(a.obligations).toHaveLength(1);
    expect(a.obligations[0]!.obligationShape).toBe("OVER_TIME_WINDOW");
    expect(a.obligations[0]!.expectedTiming.map((slice) => slice.periodKey)).toEqual([
      "2026-03",
      "2026-04",
      "2026-05",
      "2026-06",
    ]);
    expect(a.obligations[0]!.expectedTiming[0]!.amount).toBe("2000.0000");

    const b = report.contracts.find((row) => row.contractId === contractB)!;
    expect(b.rpoTotal).toBe("10000.0000"); // ten pending release slices × 1,000 — the outstanding.
    expect(b.obligations[0]!.expectedTiming).toHaveLength(10);

    expect(report.totals.rpoTotal).toBe("18000.0000");
  });

  it("THE A7 NOT-FOUND — a contract with no stamps is the honest not-found (unknown and foreign ids indistinguishable)", async () => {
    await expect(
      withTenant(TENANT_S, () =>
        balances.history("68000000-0000-4000-8000-00000000dead"),
      ),
    ).rejects.toMatchObject({ code: "CONTRACT_BALANCE_NOT_FOUND" });
  });
});
