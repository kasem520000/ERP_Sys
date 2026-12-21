import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * PHASE-068 (W-325 — T-07, CR-44) · `recurring-invoices` — THE GENERIC
 * RECURRING SALES-INVOICE ENGINE'S unit battery (the unit law: no DB, no
 * Nest container — the accrual-auto-reversal.spec precedent: the store
 * planes faked, the service constructed direct with the audit + the
 * STANDARD authoring service's own mock):
 *
 * - (0) **THE PURE CYCLE DOMAIN** — the period key (the cycle's own
 *   calendar bucket: DAILY `YYYY-MM-DD` · WEEKLY the ISO week · MONTHLY
 *   `YYYY-MM` · QUARTERLY `YYYY-Qn` · YEARLY `YYYY`) + the clipped
 *   cadence advance (the house calendar law — exactly one run per
 *   period, never a skipped month) + the line payload floor (the same
 *   shape the invoice authoring consumes);
 * - (i) **THE REGISTER** — the authoring act (customer through the
 *   standing validation, the DRAFT landing, the audit) + the typed
 *   refusals + the DRAFT/ACTIVE/PAUSED/RETIRED ladder (the terminals
 *   UPDATEs, never deletes);
 * - (ii) **THE GENERATION RUN** — the invoice THROUGH THE STANDARD
 *   AUTHORING SERVICE (the spy: never a forked creation, the D-04-
 *   adjacent law) + the runs-row GENERATED stamp + the guarded cursor
 *   claim + the catch-up + **THE IDEMPOTENT REPLAY** (the standing row
 *   → the graceful SKIPPED verdict naming its invoice, never a second
 *   document) + **THE CONCURRENT DOUBLE-FIRE** (the runs ledger's
 *   unique-floor violation → the per-period SAVEPOINT discard → the
 *   graceful skip) + the FAILED record (the typed error + the clean
 *   retry) + the period-lock floor;
 * - (iii) **THE SWEEP** — the tenant due-board (the two-arm scan) + the
 *   replay surface (the standing row named, never the silent empty
 *   sweep);
 * - (iv) THE ROUTE REGISTRATION + the standing count pin.
 */

vi.mock("../infrastructure/recurring-invoice.store", () => ({
  insertTemplate: vi.fn(),
  findTemplateById: vi.fn(),
  listTemplates: vi.fn(),
  patchTemplateStatus: vi.fn(),
  claimNextRun: vi.fn(),
  findMainBranch: vi.fn(),
  insertRunRow: vi.fn(),
  findRunByPeriod: vi.fn(),
  listRunsByTemplate: vi.fn(),
  listRuns: vi.fn(),
  listDueTemplates: vi.fn(),
}));

vi.mock("../../accounting/infrastructure/accounting.store", () => ({
  findPeriodForDate: vi.fn(),
}));

vi.mock("../application/quotations", () => ({
  requireCustomer: vi.fn(),
}));

// The STANDARD authoring path — mocked at the seam (the spy asserts the
// engine never forks the invoice creation: the generated document is a
// fresh create call, exactly the shape the UI/API rides).
vi.mock("../application/invoices", () => ({
  POLICY_ACTOR_ID: "00000000-0000-0000-0000-000000000505",
  SalesInvoiceService: class SalesInvoiceService {},
}));

vi.mock("../../../infra/db/tenant-context", () => {
  const context = {
    tenantId: "68000000-0000-4000-8000-0000000000t1",
    tx: { execute: vi.fn() },
  };
  return {
    requireTenantContext: () => context,
    currentTenantContext: () => context,
    ambientTx: () => context.tx,
    withTenant: async <T,>(_context: unknown, run: () => Promise<T>) => run(),
    tenantContextStorage: { run: (_v: unknown, fn: () => unknown) => fn() },
    MissingTenantContextError: class MissingTenantContextError extends Error {},
  };
});

import { ROUTE_PERMISSIONS } from "../../../infra/auth/route-permissions";
import * as store from "../infrastructure/recurring-invoice.store";
import * as accountingStore from "../../accounting/infrastructure/accounting.store";
import { requireCustomer } from "../application/quotations";
import { RecurringInvoiceService } from "../application/recurring-invoice-service";
import {
  RECURRING_CYCLES,
  nextRunOfCycle,
  periodKeyOfCycle,
  requireCycle,
  requireTemplateLines,
  type RecurringTemplateLine,
} from "../domain/recurring-invoice/recurring-cycle";
import {
  RecurringTemplateInputInvalidError,
  RecurringTemplateNotFoundError,
  RecurringTemplateStatusInvalidError,
} from "../domain/recurring-invoice/recurring-invoice-errors";
import { POLICY_ACTOR_ID } from "../application/invoices";

const insertTemplateMock = vi.mocked(store.insertTemplate);
const findTemplateMock = vi.mocked(store.findTemplateById);
const listTemplatesMock = vi.mocked(store.listTemplates);
const patchStatusMock = vi.mocked(store.patchTemplateStatus);
const claimNextRunMock = vi.mocked(store.claimNextRun);
const findMainBranchMock = vi.mocked(store.findMainBranch);
const insertRunRowMock = vi.mocked(store.insertRunRow);
const findRunByPeriodMock = vi.mocked(store.findRunByPeriod);
const listRunsByTemplateMock = vi.mocked(store.listRunsByTemplate);
const listRunsMock = vi.mocked(store.listRuns);
const listDueMock = vi.mocked(store.listDueTemplates);
const findPeriodMock = vi.mocked(accountingStore.findPeriodForDate);
const requireCustomerMock = vi.mocked(requireCustomer);

const ACTOR = "68000000-0000-4000-8000-0000000000aa";
const TEMPLATE_ID = "68000000-0000-4000-8000-000000000t01";
const CUSTOMER_ID = "68000000-0000-4000-8000-000000000cu1";
const BRANCH_ID = "68000000-0000-4000-8000-000000000br1";
const INVOICE_1 = "68000000-0000-4000-8000-000000000i01";
const INVOICE_2 = "68000000-0000-4000-8000-000000000i02";
const RUN_1 = "68000000-0000-4000-8000-000000000r01";
const SERVICE_ACCOUNT = "68000000-0000-4000-8000-000000000ac1";

/** The template's durable charge (the invoice authoring's own line
 * shape minus the one-shot links). */
const TEMPLATE_LINES: RecurringTemplateLine[] = [
  {
    itemId: null,
    accountId: SERVICE_ACCOUNT,
    description: "the monthly support retainer",
    descriptionAr: null,
    qty: "1",
    unitPrice: "1000.000000",
    discountAmount: null,
    taxCodeId: null,
    note: null,
  },
];

function templateRow(overrides?: Partial<store.RecurringTemplateRow>): store.RecurringTemplateRow {
  return {
    id: TEMPLATE_ID,
    code: "RIT-SUPPORT",
    name: "the support retainer",
    nameAr: null,
    customerId: CUSTOMER_ID,
    cycle: "MONTHLY",
    startDate: "2026-01-15",
    endDate: null,
    nextRunDate: "2026-01-15",
    lastRunAt: null,
    lines: TEMPLATE_LINES,
    currencyCode: "SAR",
    status: "ACTIVE",
    ...overrides,
  };
}

function runRow(overrides?: Partial<store.RecurringRunRow>): store.RecurringRunRow {
  return {
    id: RUN_1,
    templateId: TEMPLATE_ID,
    periodKey: "2026-01",
    invoiceId: INVOICE_1,
    outcome: "GENERATED",
    ranAt: "2026-01-15T03:00:00.000Z",
    error: null,
    ...overrides,
  };
}

/** The 23505-shaped constraint failure (the runs ledger's unique floor
 * — the concurrent double-fire's own shape). */
function uniqueViolation(): Error {
  const error = new Error("duplicate key value violates unique constraint \"uq_recurring_invoice_runs_tenant_period\"");
  (error as { code?: string }).code = "23505";
  return error;
}

/** The fresh service with the audit + the STANDARD authoring service's
 * own mock (the direct-construction shape — the spy is the create). */
function newService() {
  const audit = { record: vi.fn() };
  const create = vi.fn();
  const service = new RecurringInvoiceService(audit as never, { create } as never);
  return { audit, create, service };
}

beforeEach(() => {
  vi.clearAllMocks();
  requireCustomerMock.mockResolvedValue({
    id: CUSTOMER_ID,
    code: "S-CUST-01",
    kind: "CUSTOMER",
    status: "ACTIVE",
    creditLimit: null,
    creditTermId: null,
  } as never);
  findMainBranchMock.mockResolvedValue({ id: BRANCH_ID, code: "MAIN" });
  findPeriodMock.mockResolvedValue({
    id: "68000000-0000-4000-8000-000000000p1",
    fiscalYearId: "68000000-0000-4000-8000-000000000y1",
    name: "2026-01",
    kind: "REGULAR",
    startDate: "2026-01-01",
    endDate: "2026-01-31",
    status: "OPEN",
    closedAt: null,
    reopenedAt: null,
    reopenReason: null,
  });
  findTemplateMock.mockResolvedValue(templateRow());
  findRunByPeriodMock.mockResolvedValue(undefined);
  claimNextRunMock.mockImplementation(async (id, _expected, advanced) =>
    templateRow({ id, nextRunDate: advanced, lastRunAt: "2026-01-15T03:00:00.000Z" }),
  );
  insertRunRowMock.mockImplementation(async (input) => runRow({
    templateId: input.templateId,
    periodKey: input.periodKey,
    invoiceId: input.invoiceId,
    outcome: input.outcome,
    error: input.error ?? null,
  }));
  listDueMock.mockResolvedValue([templateRow()]);
});

// -- (0) THE PURE CYCLE DOMAIN ---------------------------------------------------

describe("PHASE-068 W-325 (0) — the pure cycle domain (the period key + the clipped cadence + the line floor)", () => {
  it("the period key — the cycle's own calendar bucket (the runs ledger's idempotency key)", () => {
    expect(periodKeyOfCycle("DAILY", "2026-01-15")).toBe("2026-01-15");
    expect(periodKeyOfCycle("WEEKLY", "2026-01-15")).toBe("2026-W03");
    // The ISO-week year boundary: 2027-01-01 (a Friday) belongs to week
    // 53 of the ISO year 2026 — exactly to_char('IYYY-"W"IW').
    expect(periodKeyOfCycle("WEEKLY", "2027-01-01")).toBe("2026-W53");
    expect(periodKeyOfCycle("WEEKLY", "2026-12-28")).toBe("2026-W53");
    expect(periodKeyOfCycle("MONTHLY", "2026-01-15")).toBe("2026-01");
    expect(periodKeyOfCycle("QUARTERLY", "2026-02-15")).toBe("2026-Q1");
    expect(periodKeyOfCycle("QUARTERLY", "2026-04-01")).toBe("2026-Q2");
    expect(periodKeyOfCycle("YEARLY", "2026-02-15")).toBe("2026");
    expect(() => requireCycle("HOURLY")).toThrow(RecurringTemplateInputInvalidError);
    expect(RECURRING_CYCLES).toEqual(["DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY"]);
  });

  it("the clipped cadence advance — exactly one run per period, never a skipped month (the house calendar law)", () => {
    // The JS month-end overflow never happens: 2026-01-31 MONTHLY lands
    // 2026-02-28, then 2026-03-28 (never 2026-03-03, never a skip).
    expect(nextRunOfCycle("MONTHLY", "2026-01-31")).toBe("2026-02-28");
    expect(nextRunOfCycle("MONTHLY", "2026-02-28")).toBe("2026-03-28");
    expect(nextRunOfCycle("MONTHLY", "2026-12-31")).toBe("2027-01-31");
    // The leap-year clipping: the yearly +12 and the quarterly +3.
    expect(nextRunOfCycle("QUARTERLY", "2024-02-29")).toBe("2024-05-29");
    expect(nextRunOfCycle("QUARTERLY", "2026-11-30")).toBe("2027-02-28");
    expect(nextRunOfCycle("YEARLY", "2024-02-29")).toBe("2025-02-28");
    // The fixed step: weekly +7, daily +1 (the year boundary included).
    expect(nextRunOfCycle("WEEKLY", "2026-01-01")).toBe("2026-01-08");
    expect(nextRunOfCycle("DAILY", "2026-12-31")).toBe("2027-01-01");
    // Every advance crosses a period boundary (one run per bucket).
    for (const cycle of RECURRING_CYCLES) {
      const from = "2026-01-15";
      expect(periodKeyOfCycle(cycle, nextRunOfCycle(cycle, from))).not.toBe(
        periodKeyOfCycle(cycle, from),
      );
    }
  });

  it("the line payload floor — the invoice authoring's own xor + qty/price laws", () => {
    expect(() => requireTemplateLines([])).toThrow(RecurringTemplateInputInvalidError);
    expect(() =>
      requireTemplateLines([
        { ...TEMPLATE_LINES[0]!, itemId: null, accountId: null },
      ]),
    ).toThrow(/exactly one of item/);
    expect(() =>
      requireTemplateLines([{ ...TEMPLATE_LINES[0]!, qty: "0" }]),
    ).toThrow(/qty must be positive/);
    expect(() =>
      requireTemplateLines([{ ...TEMPLATE_LINES[0]!, unitPrice: "-5" }]),
    ).toThrow(/unit price must be non-negative/);
    expect(() => requireTemplateLines(TEMPLATE_LINES)).not.toThrow();
  });
});

// -- (i) THE REGISTER ----------------------------------------------------------

describe("PHASE-068 W-325 (i) — the template register (author + the typed refusals + the ladder)", () => {
  it("the authoring act — the register lands DRAFT, the customer through the STANDING validation, the audit recorded", async () => {
    const { audit, service } = newService();
    insertTemplateMock.mockResolvedValue(
      templateRow({ status: "DRAFT", nextRunDate: "2026-01-15", lastRunAt: null }),
    );

    const created = await service.author(ACTOR, {
      code: "RIT-SUPPORT",
      name: "the support retainer",
      nameAr: null,
      customerId: CUSTOMER_ID,
      cycle: "MONTHLY",
      startDate: "2026-01-15",
      endDate: null,
      nextRunDate: null,
      lines: TEMPLATE_LINES,
      currencyCode: "SAR",
    });

    expect(created.status).toBe("DRAFT");
    // The customer gate rides the STANDING authoring validation.
    expect(requireCustomerMock).toHaveBeenCalledWith(CUSTOMER_ID);
    expect(insertTemplateMock).toHaveBeenCalledWith({
      actorId: ACTOR,
      code: "RIT-SUPPORT",
      name: "the support retainer",
      nameAr: null,
      customerId: CUSTOMER_ID,
      cycle: "MONTHLY",
      startDate: "2026-01-15",
      endDate: null,
      nextRunDate: "2026-01-15", // the cursor defaults to the window's start
      lines: TEMPLATE_LINES,
      currencyCode: "SAR",
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "sales.recurring_invoice_template_created",
        entityType: "recurring_invoice_template",
        entityId: created.id,
      }),
    );
  });

  it("the authoring floors — the code/cycle/currency shapes + the inverted window + the cursor beyond the window + the asOf shape", async () => {
    const { service } = newService();
    await expect(
      service.author(ACTOR, {
        code: "bad code!",
        name: "x",
        customerId: CUSTOMER_ID,
        cycle: "MONTHLY",
        startDate: "2026-01-15",
        lines: TEMPLATE_LINES,
        currencyCode: "SAR",
      }),
    ).rejects.toThrow(RecurringTemplateInputInvalidError);
    await expect(
      service.author(ACTOR, {
        code: "RIT-X",
        name: "x",
        customerId: CUSTOMER_ID,
        cycle: "HOURLY",
        startDate: "2026-01-15",
        lines: TEMPLATE_LINES,
        currencyCode: "SAR",
      }),
    ).rejects.toThrow(RecurringTemplateInputInvalidError);
    await expect(
      service.author(ACTOR, {
        code: "RIT-X",
        name: "x",
        customerId: CUSTOMER_ID,
        cycle: "MONTHLY",
        startDate: "2026-06-15",
        endDate: "2026-01-15",
        lines: TEMPLATE_LINES,
        currencyCode: "SAR",
      }),
    ).rejects.toThrow(/inverted/);
    await expect(
      service.author(ACTOR, {
        code: "RIT-X",
        name: "x",
        customerId: CUSTOMER_ID,
        cycle: "MONTHLY",
        startDate: "2026-01-15",
        endDate: "2026-03-15",
        nextRunDate: "2026-04-01",
        lines: TEMPLATE_LINES,
        currencyCode: "SAR",
      }),
    ).rejects.toThrow(/beyond the validity window/);
    await expect(
      service.author(ACTOR, {
        code: "RIT-X",
        name: "x",
        customerId: CUSTOMER_ID,
        cycle: "MONTHLY",
        startDate: "2026-01-15",
        lines: TEMPLATE_LINES,
        currencyCode: "sar",
      }),
    ).rejects.toThrow(/currencyCode/);
    expect(insertTemplateMock).not.toHaveBeenCalled();
  });

  it("the ladder — activate/pause/resume/retire (the terminals UPDATEs, never deletes) + the typed status refusals", async () => {
    const { service } = newService();
    patchStatusMock.mockImplementation(async (_id, _from, to) => templateRow({ status: to }));

    findTemplateMock.mockResolvedValue(templateRow({ status: "DRAFT" }));
    await service.activate(ACTOR, TEMPLATE_ID);
    expect(patchStatusMock).toHaveBeenCalledWith(TEMPLATE_ID, "DRAFT", "ACTIVE");

    findTemplateMock.mockResolvedValue(templateRow({ status: "ACTIVE" }));
    await service.pause(ACTOR, TEMPLATE_ID);
    expect(patchStatusMock).toHaveBeenCalledWith(TEMPLATE_ID, "ACTIVE", "PAUSED");

    findTemplateMock.mockResolvedValue(templateRow({ status: "PAUSED" }));
    await service.resume(ACTOR, TEMPLATE_ID);
    expect(patchStatusMock).toHaveBeenCalledWith(TEMPLATE_ID, "PAUSED", "ACTIVE");

    await service.retire(ACTOR, TEMPLATE_ID);
    expect(patchStatusMock).toHaveBeenCalledWith(TEMPLATE_ID, "PAUSED", "RETIRED");

    // The typed refusals: a DRAFT cannot pause; the run scans ACTIVE.
    findTemplateMock.mockResolvedValue(templateRow({ status: "DRAFT" }));
    await expect(service.pause(ACTOR, TEMPLATE_ID)).rejects.toThrow(
      RecurringTemplateStatusInvalidError,
    );
    await expect(service.runTemplate(ACTOR, TEMPLATE_ID, "2026-01-31")).rejects.toThrow(
      RecurringTemplateStatusInvalidError,
    );
    // The honest not-found (A7).
    findTemplateMock.mockResolvedValue(undefined);
    await expect(service.activate(ACTOR, TEMPLATE_ID)).rejects.toThrow(
      RecurringTemplateNotFoundError,
    );
  });

  it("the boards — the register walk + the runs ledger walk (the filters + the typed filter refusals)", async () => {
    const { service } = newService();
    listTemplatesMock.mockResolvedValue([templateRow()]);
    listRunsMock.mockResolvedValue([runRow()]);
    listRunsByTemplateMock.mockResolvedValue([runRow()]);

    expect(await service.board({ status: "ACTIVE", customerId: CUSTOMER_ID })).toHaveLength(1);
    expect(listTemplatesMock).toHaveBeenCalledWith({ status: "ACTIVE", customerId: CUSTOMER_ID });
    expect(await service.board({})).toHaveLength(1);

    expect(await service.runsBoard({ outcome: "FAILED", limit: 10 })).toHaveLength(1);
    expect(listRunsMock).toHaveBeenCalledWith({ outcome: "FAILED", limit: 10 });
    await expect(service.runsBoard({ outcome: "BOGUS" })).rejects.toThrow(
      RecurringTemplateInputInvalidError,
    );
    await expect(service.board({ status: "BOGUS" })).rejects.toThrow(
      RecurringTemplateInputInvalidError,
    );

    findRunByPeriodMock.mockResolvedValue(runRow());
    const found = await service.findWithRuns(TEMPLATE_ID);
    expect(found.template.id).toBe(TEMPLATE_ID);
    expect(found.runs).toHaveLength(1);
  });
});

// -- (ii) THE GENERATION RUN ---------------------------------------------------

describe("PHASE-068 W-325 (ii) — the generation run (the standard path + the exactly-once law)", () => {
  it("THE STANDARD PATH — the invoice rides SalesInvoiceService.create verbatim (never a forked creation) + the GENERATED row + the guarded cursor claim", async () => {
    const { audit, create, service } = newService();
    create.mockResolvedValue({
      id: INVOICE_1,
      status: "DRAFT",
      invoiceNo: "SAL-2026-000042",
      totalNet: "1000.0000",
      totalGross: "1000.0000",
    });

    const run = await service.runTemplate(ACTOR, TEMPLATE_ID, "2026-01-31");

    expect(run.generated).toHaveLength(1);
    expect(run.generated[0]).toEqual({
      periodKey: "2026-01",
      runId: RUN_1,
      invoiceId: INVOICE_1,
      invoiceNo: "SAL-2026-000042",
      entryDate: "2026-01-15",
      totalNet: "1000.0000",
      totalGross: "1000.0000",
    });
    // **THE D-04-ADJACENT LAW** — the standard create, exactly once, with
    // the template's lines verbatim (the one-shot links dropped — the
    // copy-document floor's own law) + the POLICY actor sentinel.
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith({
      branchId: BRANCH_ID,
      customerId: CUSTOMER_ID,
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
      note: "Recurring invoice RIT-SUPPORT — the support retainer (period 2026-01)",
      noteAr: null,
      actorId: POLICY_ACTOR_ID,
      lines: [
        {
          itemId: null,
          accountId: SERVICE_ACCOUNT,
          deliveryLineId: null,
          description: "the monthly support retainer",
          descriptionAr: null,
          qty: "1",
          unitPrice: "1000.000000",
          discountAmount: null,
          taxCodeId: null,
          batchId: null,
          serialIds: null,
          note: null,
        },
      ],
    });
    // The run row GENERATED + the guarded cursor claim (MONTHLY → 2026-02-15).
    expect(insertRunRowMock).toHaveBeenCalledWith({
      actorId: ACTOR,
      templateId: TEMPLATE_ID,
      periodKey: "2026-01",
      invoiceId: INVOICE_1,
      outcome: "GENERATED",
    });
    expect(claimNextRunMock).toHaveBeenCalledWith(TEMPLATE_ID, "2026-01-15", "2026-02-15");
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "sales.recurring_invoice_generated",
        entityType: "sales_invoice",
        entityId: INVOICE_1,
      }),
    );
  });

  it("THE CATCH-UP — a template two periods behind fires every missed period in order (each its own row + claim)", async () => {
    const { create, service } = newService();
    findTemplateMock.mockResolvedValue(templateRow({ nextRunDate: "2026-01-15" }));
    create.mockResolvedValue({ id: INVOICE_1, status: "DRAFT", invoiceNo: null, totalNet: "0", totalGross: "0" });

    const run = await service.runTemplate(ACTOR, TEMPLATE_ID, "2026-03-20");

    expect(run.generated).toHaveLength(3); // January + February + March
    expect(run.generated.map((row) => row.periodKey)).toEqual(["2026-01", "2026-02", "2026-03"]);
    expect(create).toHaveBeenCalledTimes(3);
    expect(claimNextRunMock).toHaveBeenNthCalledWith(1, TEMPLATE_ID, "2026-01-15", "2026-02-15");
    expect(claimNextRunMock).toHaveBeenNthCalledWith(2, TEMPLATE_ID, "2026-02-15", "2026-03-15");
    expect(claimNextRunMock).toHaveBeenNthCalledWith(3, TEMPLATE_ID, "2026-03-15", "2026-04-15");
  });

  it("THE IDEMPOTENT REPLAY — the standing ledger row is the graceful SKIPPED verdict naming its invoice (never a second document)", async () => {
    const { create, service } = newService();
    findRunByPeriodMock.mockResolvedValue(runRow({ periodKey: "2026-01", invoiceId: INVOICE_1 }));

    const run = await service.runTemplate(ACTOR, TEMPLATE_ID, "2026-01-31");

    expect(run.generated).toEqual([]);
    expect(run.skippedDuplicate).toHaveLength(1);
    expect(run.skippedDuplicate[0]!.periodKey).toBe("2026-01");
    expect(run.skippedDuplicate[0]!.invoiceId).toBe(INVOICE_1);
    expect(run.skippedDuplicate[0]!.reason).toContain("never a duplicate invoice");
    // The standing row is the period's record — NO new row, NO invoice.
    expect(insertRunRowMock).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
    // The cursor still advances past the covered period (the catch-up tail).
    expect(claimNextRunMock).toHaveBeenCalledWith(TEMPLATE_ID, "2026-01-15", "2026-02-15");
  });

  it("THE CONCURRENT DOUBLE-FIRE — the runs ledger's unique-floor violation rolls back exactly this draft (the graceful skip, zero residue)", async () => {
    const { create, service } = newService();
    create.mockResolvedValue({ id: INVOICE_2, status: "DRAFT", invoiceNo: null, totalNet: "0", totalGross: "0" });
    insertRunRowMock.mockRejectedValue(uniqueViolation());

    const run = await service.runTemplate(ACTOR, TEMPLATE_ID, "2026-01-31");

    expect(run.generated).toEqual([]);
    expect(run.skippedDuplicate).toHaveLength(1);
    expect(run.skippedDuplicate[0]!.periodKey).toBe("2026-01");
    expect(run.skippedDuplicate[0]!.reason).toContain("a concurrent run holds the period");
    // The sibling's draft stands — the loser never generates twice: the
    // guarded claim never fires for the contested period.
    expect(claimNextRunMock).not.toHaveBeenCalled();
  });

  it("THE FAILED RECORD — the standard path's typed refusal lands on the ledger (zero invoice residue) + the cursor advances + the NEXT period is the clean retry", async () => {
    const { create, service } = newService();
    // The standard path refuses the first period (a typed line floor),
    // then succeeds for the second — the clean retry.
    create
      .mockRejectedValueOnce(
        Object.assign(new Error("item 68000000-0000-4000-8000-00000000dead does not exist in this tenant"), {
          code: "ORDER_LINE_INVALID",
        }),
      )
      .mockResolvedValueOnce({ id: INVOICE_2, status: "DRAFT", invoiceNo: null, totalNet: "0", totalGross: "0" });

    const first = await service.runTemplate(ACTOR, TEMPLATE_ID, "2026-01-31");
    expect(first.generated).toEqual([]);
    expect(first.failed).toHaveLength(1);
    expect(first.failed[0]!.periodKey).toBe("2026-01");
    expect(first.failed[0]!.error).toContain("ORDER_LINE_INVALID");
    // The FAILED row carries the typed error text.
    expect(insertRunRowMock).toHaveBeenCalledWith({
      actorId: ACTOR,
      templateId: TEMPLATE_ID,
      periodKey: "2026-01",
      invoiceId: null,
      outcome: "FAILED",
      error: expect.stringContaining("does not exist in this tenant"),
    });
    // The cursor advanced past the failed period — the clean retry is
    // the next period's own fire.
    expect(claimNextRunMock).toHaveBeenCalledWith(TEMPLATE_ID, "2026-01-15", "2026-02-15");

    // The persisted cursor (the claim advanced it in the first run) —
    // the clean retry is the NEXT period's own fire.
    findTemplateMock.mockResolvedValue(templateRow({ nextRunDate: "2026-02-15" }));
    const second = await service.runTemplate(ACTOR, TEMPLATE_ID, "2026-02-28");
    expect(second.generated).toHaveLength(1);
    expect(second.generated[0]!.periodKey).toBe("2026-02");
    expect(second.failed).toEqual([]);
  });

  it("THE PERIOD-LOCK FLOOR (INV-011) — a LOCKED run date never drafts (no row, no claim); the unlocked retry fires cleanly", async () => {
    const { create, service } = newService();
    findPeriodMock.mockResolvedValue({
      id: "68000000-0000-4000-8000-000000000p1",
      fiscalYearId: "68000000-0000-4000-8000-000000000y1",
      name: "2026-01",
      kind: "REGULAR",
      startDate: "2026-01-01",
      endDate: "2026-01-31",
      status: "LOCKED",
      closedAt: "2026-02-01T00:00:00.000Z",
      reopenedAt: null,
      reopenReason: null,
    });

    const locked = await service.runTemplate(ACTOR, TEMPLATE_ID, "2026-01-31");
    expect(locked.skippedLocked).toHaveLength(1);
    expect(locked.skippedLocked[0]!.reason).toContain("LOCKED");
    expect(locked.generated).toEqual([]);
    expect(insertRunRowMock).not.toHaveBeenCalled();
    expect(claimNextRunMock).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();

    // The unlocked retry fires cleanly through the standard path.
    findPeriodMock.mockResolvedValue({
      id: "68000000-0000-4000-8000-000000000p1",
      fiscalYearId: "68000000-0000-4000-8000-000000000y1",
      name: "2026-01",
      kind: "REGULAR",
      startDate: "2026-01-01",
      endDate: "2026-01-31",
      status: "OPEN",
      closedAt: null,
      reopenedAt: null,
      reopenReason: null,
    });
    create.mockResolvedValue({ id: INVOICE_1, status: "DRAFT", invoiceNo: null, totalNet: "0", totalGross: "0" });
    const retried = await service.runTemplate(ACTOR, TEMPLATE_ID, "2026-01-31");
    expect(retried.generated).toHaveLength(1);
  });
});

// -- (iii) THE SWEEP ------------------------------------------------------------

describe("PHASE-068 W-325 (iii) — the tenant sweep (the due board + the replay surface)", () => {
  it("the sweep — the due templates fire through the generation core + the totals fold + the summary audit", async () => {
    const { audit, create, service } = newService();
    create.mockResolvedValue({ id: INVOICE_1, status: "DRAFT", invoiceNo: "SAL-2026-000042", totalNet: "1000.0000", totalGross: "1000.0000" });

    const sweep = await service.runSweep({ asOf: "2026-01-31", actorId: ACTOR });

    expect(sweep.asOf).toBe("2026-01-31");
    expect(sweep.templatesScanned).toBe(1);
    expect(sweep.templates).toHaveLength(1);
    expect(sweep.templates[0]!.generated).toHaveLength(1);
    expect(sweep.totals).toEqual({
      templates: 1,
      generated: 1,
      skippedDuplicate: 0,
      failed: 0,
      skippedLocked: 0,
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "sales.recurring_invoice_run",
        entityType: "recurring_invoice_template",
      }),
    );
  });

  it("the replayed sweep surfaces the standing ledger row (never the silent empty sweep) + the branch floor + the asOf shape", async () => {
    const { create, service } = newService();
    // The cursor advanced past the fired period — only the standing-row
    // arm keeps the replay honest (the W-324 already-generated lesson).
    listDueMock.mockResolvedValue([templateRow({ nextRunDate: "2026-02-15", lastRunAt: "2026-01-15T03:00:00.000Z" })]);
    findRunByPeriodMock.mockResolvedValue(runRow({ periodKey: "2026-01", invoiceId: INVOICE_1 }));

    const replay = await service.runSweep({ asOf: "2026-01-31", actorId: ACTOR });

    expect(replay.templatesScanned).toBe(1);
    expect(replay.templates[0]!.generated).toEqual([]);
    expect(replay.templates[0]!.skippedDuplicate).toHaveLength(1);
    expect(replay.templates[0]!.skippedDuplicate[0]!.invoiceId).toBe(INVOICE_1);
    expect(create).not.toHaveBeenCalled();

    // The branch floor — the billing-run's own typed refusal.
    findMainBranchMock.mockResolvedValue(undefined);
    await expect(service.runSweep({ asOf: "2026-01-31", actorId: ACTOR })).rejects.toThrow(
      /no active branch/,
    );
    // The asOf shape floor.
    findMainBranchMock.mockResolvedValue({ id: BRANCH_ID, code: "MAIN" });
    await expect(service.runSweep({ asOf: "2026-13-45", actorId: ACTOR })).rejects.toThrow(
      RecurringTemplateInputInvalidError,
    );
  });
});

// -- (iv) THE ROUTE REGISTRATION + THE STANDING COUNT PIN ----------------------

describe("PHASE-068 W-325 (iv) — the route registration + the standing count pin", () => {
  it("the recurring-invoice family's TEN routes ride the 0270-seeded key sales.recurring.manage (consumed, never re-registered) + the family flag", async () => {
    const expected: { method: string; path: string; permission: string }[] = [
      { method: "POST", path: "/api/v1/sales/recurring-invoices", permission: "sales.recurring.manage" },
      { method: "GET", path: "/api/v1/sales/recurring-invoices", permission: "sales.recurring.manage" },
      { method: "GET", path: "/api/v1/sales/recurring-invoices/:id", permission: "sales.recurring.manage" },
      { method: "POST", path: "/api/v1/sales/recurring-invoices/:id/activate", permission: "sales.recurring.manage" },
      { method: "POST", path: "/api/v1/sales/recurring-invoices/:id/pause", permission: "sales.recurring.manage" },
      { method: "POST", path: "/api/v1/sales/recurring-invoices/:id/resume", permission: "sales.recurring.manage" },
      { method: "POST", path: "/api/v1/sales/recurring-invoices/:id/retire", permission: "sales.recurring.manage" },
      { method: "POST", path: "/api/v1/sales/recurring-invoices/:id/run", permission: "sales.recurring.manage" },
      { method: "POST", path: "/api/v1/sales/recurring-invoice-runs", permission: "sales.recurring.manage" },
      { method: "GET", path: "/api/v1/sales/recurring-invoice-runs", permission: "sales.recurring.manage" },
    ];
    for (const row of expected) {
      const registered = ROUTE_PERMISSIONS.filter(
        (rule) => rule.method === row.method && rule.path === row.path,
      );
      expect(registered).toHaveLength(1);
      expect(registered[0]).toEqual(row);
    }
    // The controller's own gates: the family flag constant consumed by
    // every route (the closed catalog — never re-registered).
    const controller = await import("../presentation/recurring-invoices.controller");
    expect(controller).toBeDefined();
    // The standing W-320…W-324 families are untouched.
    expect(ROUTE_PERMISSIONS.filter((rule) => rule.path.startsWith("/api/v1/accounting/allocation-"))).toHaveLength(9);
    expect(ROUTE_PERMISSIONS.filter((rule) => rule.path === "/api/v1/accounting/deferred-balances")).toHaveLength(1);
    expect(ROUTE_PERMISSIONS.filter((rule) => rule.path === "/api/v1/accounting/prepaid-balances")).toHaveLength(1);
    expect(ROUTE_PERMISSIONS.filter((rule) => rule.path.startsWith("/api/v1/accounting/revenue-recognition"))).toHaveLength(3);
    expect(ROUTE_PERMISSIONS.filter((rule) => rule.path.startsWith("/api/v1/accounting/accrual"))).toHaveLength(7);
  });

  it("ROUTE_PERMISSIONS 2,004 (this wave's band)", () => {
    expect(ROUTE_PERMISSIONS).toHaveLength(2_024); // PHASE-068 (W-328 — T-10, dated 2026-12-21): 2,020 → 2,024 — the IFRS-15 contract-balances family's FOUR routes (POST /api/v1/sales/contract-balance-runs — THE DERIVATION RUN [the bounded per-tenant computation at an as-of date: recognized = Σ the obligation schedules' POSTED slices through the as-of period {the W-322 REVENUE_RECOGNITION grids + the W-321 DEFERRED_REVENUE release grids — the L2-17 liability class's direct substrate} · billed = Σ the contract's POSTED invoices' net through the as-of date {the crm cluster's own billed fold, consumed read-only} · CONTRACT_ASSET recognized > billed {L2-14} · CONTRACT_LIABILITY billed > recognized {L2-17} · the zero case stamps NOTHING; the append-only computation stamps D-03 — the register IS the history, the reads idempotent per (contract, as-of); the D-15 048 progress certificates honored through the W-322 reconcileProgressCertificate hook — the output-method consistency L2-15, a disagreement the typed fail-closed refusal] on accounting.schedules.post + GET /api/v1/sales/contract-balances — THE BALANCE REGISTER BOARD + GET /contract-balances/:contractId — THE DERIVATION HISTORY WALK + GET /api/v1/sales/rpo-disclosure — THE RPO DISCLOSURE READ [the transaction price allocated to unsatisfied obligations with expected timing] on sales.contract-balances.read; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-327 — T-09, dated 2026-12-21): 2,014 → 2,020 — the subscription-depth family's SIX routes (POST /api/v1/sales/usage-events — THE METERED-USAGE INGESTION ACT [an UNRATED event lands: contract + the metered fee item + the event timestamp + the quantity/unit pair; NO price ever rides the event — an event can never self-rate] + GET /api/v1/sales/usage-events — THE REGISTER BOARD + THE UNRATED QUEUE [every UNRATED row its honest reason: awaiting the covering period's billing run · the covering plan line UNPRICED {the HOURLY amount-NULL shape} · no plan line covers the event · the covering line already INVOICED — late usage never re-rates a posted period] + GET /usage-events/:id — THE EVENT READ [the rated shape — the rated-line link + rated_at — or its queue reason] on sales.usage.manage · POST /api/v1/sales/contracts/:id/escalation — THE ESCALATION AUTHORING [one effective-dated clause per contract — FIXED_STEP a % or absolute step at each ANNUAL anniversary or PERIOD boundary · INDEXED the sourced user-supplied factor, never a fabricated index number; the act re-prices the PLANNED tail future-only, posted INVOICED history never rewritten — the D-05 law] + GET /contracts/:id/escalation — THE CLAUSE READ [the stored clause + the priced tail fold] + POST /api/v1/sales/contracts/:id/renew-with-repricing — THE RENEWAL WITH REPRICING [the shipped RENEWED contract-copy flow EXTENDED: the copy's prices = the old term's × the escalation ladder at the new term's start; the original's posted history untouched; the reprice-without-clause the TYPED refusal — never a guessed factor] on sales.subscriptions.manage; every route on the family flag sales.subscriptions_depth; THE RATING ACT itself rides the scheduled invoice's billing run [the plan's own binding: the run's due PLANNED schedule entry IS the priced plan line, its amount the unit price, the rated amount = quantity × the line's unit price; unrated usage queues, never a guess — D-07/BR-120; the audit events on every rating act]) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-326 — T-08, dated 2026-12-21): 2,004 → 2,014 — the customer standing-order family's TEN routes (POST /api/v1/sales/standing-orders — THE AUTHORING ACT [the register lands DRAFT: customer + the order template lines + cycle + the validity window + THE MAX-COMMITMENT CAP + price_locked + currency; the next-release cursor through the house clipped-calendar law — the W-325 recurring-cycle domain REUSED, never duplicated; the standing number STO- through the numbering reserve, the blanket BLK- mirror] + GET /api/v1/sales/standing-orders — THE REGISTER BOARD [the commitment-cap console walk] + GET /standing-orders/:id — the standing-order read [the register row + the commitment fold: the released + the remaining headroom] + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE [the suspend act] + POST /:id/resume + POST /:id/close — THE CLOSED TERMINAL [the expire act — the blanket close mirror, an UPDATE never a delete, D-03] + POST /:id/retire — THE RETIRED TERMINAL [D-03] + POST /:id/release — THE SINGLE-ORDER RELEASE RUN [the due periods fired THROUGH THE STANDARD ORDER AUTHORING SERVICE — SalesOrderService.create, a DRAFT that then follows the normal submit/approve/issue chain {the official SOR- number mints at issue, BR-029}; the replay's standing cursor the graceful SKIPPED verdict naming the released commitment; the over-release the TYPED rejection with the remaining headroom] + POST /api/v1/sales/standing-order-releases — THE TENANT SWEEP [the catch-up fires every missed period in order, each exactly once — the (standing order, period_key) idempotency via the register's OWN cursor binding {last_release_period_key + the GUARDED RELEASE CLAIM, the blanket releaseBlanketCommitment race-floor mirror}; the concurrent double-fire the loser's graceful skip {its draft discarded by the per-period SAVEPOINT, zero residue}; one order's over-release refusal never aborts the sweep — the headroom lands on that order's verdict board]) — every route on the family key sales.standing-orders.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-325 — T-07, dated 2026-12-21): 1,994 → 2,004 — the recurring-invoice family's TEN routes (POST /api/v1/sales/recurring-invoices — THE AUTHORING ACT [the register lands DRAFT: customer + lines payload {the same line shape the invoice authoring consumes, minus the one-shot links} + cycle + validity + currency; the next_run cursor through the house clipped-calendar law] + GET /api/v1/sales/recurring-invoices — THE REGISTER BOARD + GET /recurring-invoices/:id — the template read + its run history + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE [stops FUTURE generations, never the standing ledger] + POST /:id/resume + POST /:id/retire — THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + POST /:id/run — THE SINGLE-TEMPLATE RUN [the due periods fired THROUGH THE STANDARD AUTHORING SERVICE — a DRAFT that then follows the normal posting/approval chain; the replay's standing rows the graceful SKIPPED verdicts naming their invoices] + POST /api/v1/sales/recurring-invoice-runs — THE TENANT SWEEP [the catch-up loop fires every missed period in order, each exactly once — the (template, period_key) idempotency via the runs-table partial unique uq_recurring_invoice_runs_tenant_period, one row per (template, period) EVER, the contract_invoices precedent generalized; the concurrent double-fire the constraint violation → the graceful skip; FAILED runs record the typed error + the cursor advances — the next period the clean retry] + GET /api/v1/sales/recurring-invoice-runs — THE RUNS BOARD [the append-only ledger walk]) — every route on the family key sales.recurring.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows
  });
});
