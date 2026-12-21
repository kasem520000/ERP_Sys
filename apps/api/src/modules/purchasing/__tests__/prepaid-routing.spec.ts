import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * PHASE-068 (W-323 — T-05, CR-44) · `prepaid-routing` — THE PREPAID
 * EXPENSE battery's purchasing-side arms (the unit law: no DB, no Nest
 * container — the W-321 deferral-routing.spec precedent's supplier-side
 * mirror: the store planes + the settings + the ambient-tenant probe
 * faked, the services constructed direct with the audit + posting
 * mocks):
 *
 * - (i) **THE POSTING INTEGRATION** — a prepaid line posts DR the
 *   PREPAID-ASSET account (NOT the expense account) through the
 *   standing PostingService (the mock/spy — the invoice's own
 *   `supplier_invoice:post` entry, never a forked path, D-04); a
 *   non-prepaid line on the same invoice posts exactly as before; the
 *   linked schedule ACTIVATES in the same act (the amortization plane
 *   opens);
 * - (ii) **THE SCHEDULE LINKAGE** — the create act authors the linked
 *   PREPAID_EXPENSE schedule through the standing
 *   AllocationScheduleService (amount = THE LINE'S NET, the rule + the
 *   coverage window from the line's prepaid terms, the account pair =
 *   the line's expense account → the terms' prepaid-asset account) and
 *   stamps the 0267 §4 pair (`is_prepaid` + `prepaid_schedule_id`) in
 *   the same write; the prepaid LINE FLOORS (an ITEM line flagged
 *   prepaid, a GRN-linked line flagged prepaid, terms without the
 *   prepaid-asset account);
 * - (iii) **THE AUTHORING SERVICE** — the family-entitlement gate, the
 *   base-currency law, the fail-closed account resolution;
 * - (iv) **THE POST-TIME FLOORS** — the linkage invariant (a prepaid
 *   line without its stamped link), the terminal-schedule refusal, the
 *   already-ACTIVE belt; the prepaid-asset LEG FOLD (per-account
 *   aggregation off the linked schedule's credit side);
 * - (v) **THE RELEASE SHAPE THROUGH THE STANDING ENGINE** — the W-320
 *   period-run's own slice journal for a PREPAID_EXPENSE schedule
 *   posts DR the expense account / CR the prepaid-asset account (the
 *   account-resolution verification — the engine RE-USED, never
 *   re-implemented, never re-proven beyond this shape);
 * - (vi) THE ROUTE REGISTRATION + the standing count pin.
 */

// The mocked store + settings planes (the deferral-routing.spec shape):
// every function faked; the services' module-level imports bind here
// (the dynamic imports in the posting path resolve to the same module
// ids).
vi.mock("../infrastructure/purchasing.store", () => ({
  findSupplierInvoiceById: vi.fn(),
  listSupplierInvoiceLines: vi.fn(),
  updateSupplierInvoiceStatus: vi.fn(),
  insertSupplierInvoice: vi.fn(),
  readSetting: vi.fn(),
  grnLineInvoicedQty: vi.fn(),
  findGrnLinesByIds: vi.fn(),
  findPoLinesByIds: vi.fn(),
  findInvoiceDuplicate: vi.fn(),
  listGoodsReceipts: vi.fn(),
  listGoodsReceiptLines: vi.fn(),
  findActiveGrniAccount: vi.fn(),
  listSupplierInvoices: vi.fn(),
}));
vi.mock("../application/orders", () => ({
  requireSupplier: vi.fn(),
}));
vi.mock("../application/tax-lines", () => ({
  resolveInputTaxLines: vi.fn(),
}));
vi.mock("../../../infra/settings/setting-reader", () => ({
  ownTenantBaseCurrency: vi.fn().mockResolvedValue("SAR"),
  ownTenantName: vi.fn().mockResolvedValue({ name: "Fixture Tenant", nameAr: null }),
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
vi.mock("../../tenancy/infrastructure/tenancy.store", () => ({
  findBranchById: vi.fn(),
  tenantActiveEntitlements: vi.fn(),
}));
vi.mock("../../tax/application/posting-adapter", () => ({
  recordDocumentTaxSummary: vi.fn(),
}));
vi.mock("../../accounting/infrastructure/allocation.store", () => ({
  insertSchedule: vi.fn(),
  findScheduleById: vi.fn(),
  findScheduleByCode: vi.fn(),
  listSchedules: vi.fn(),
  activateSchedule: vi.fn(),
  retireSchedule: vi.fn(),
  stampScheduleProgress: vi.fn(),
  insertLine: vi.fn(),
  listLines: vi.fn(),
  findLineByPeriod: vi.fn(),
  updatePendingLine: vi.fn(),
  markLinePosted: vi.fn(),
  listDuePendingSlices: vi.fn(),
}));

import { ROUTE_PERMISSIONS } from "../../../infra/auth/route-permissions";
import * as purchasingStore from "../infrastructure/purchasing.store";
import * as allocationStore from "../../accounting/infrastructure/allocation.store";
import * as tenancyStore from "../../tenancy/infrastructure/tenancy.store";
import { resolveInputTaxLines } from "../application/tax-lines";
import { requireSupplier } from "../application/orders";
import { SupplierInvoiceService } from "../application/supplier-invoices";
import {
  SupplierPrepaidRoutingService,
  ACCOUNTING_ACCRUAL_ENGINE_FLAG,
} from "../application/prepaid-routing";
import { AllocationPeriodRunService } from "../../accounting/application/allocation-period-run-service";
import { FeatureNotEntitledError } from "../../tenancy/domain/tenancy-errors";
import { InvoiceLineTargetInvalidError } from "../domain/purchasing-errors";
import {
  ScheduleNotFoundError,
  ScheduleStatusInvalidError,
} from "../../accounting/domain/allocation/allocation-errors";

const AUTHOR = "68000000-0000-4000-8000-0000000000aa";
const INVOICE_ID = "68000000-0000-4000-8000-00000000inv1";
const BRANCH_ID = "68000000-0000-4000-8000-00000000br01";
const SUPPLIER_ID = "68000000-0000-4000-8000-00000000sup1";
const LINE_1 = "68000000-0000-4000-8000-0000000000l1";
const LINE_2 = "68000000-0000-4000-8000-0000000000l2";
const SCHEDULE_ID = "68000000-0000-4000-8000-0000000000s1";
const EXPENSE_ACCOUNT = "68000000-0000-4000-8000-0000000000521";
const PREPAID_ACCOUNT = "68000000-0000-4000-8000-0000000001150";
const JOURNAL_ID = "68000000-0000-4000-8000-0000000000j1";

const findInvoiceMock = vi.mocked(purchasingStore.findSupplierInvoiceById);
const listLinesMock = vi.mocked(purchasingStore.listSupplierInvoiceLines);
const updateStatusMock = vi.mocked(purchasingStore.updateSupplierInvoiceStatus);
const insertInvoiceMock = vi.mocked(purchasingStore.insertSupplierInvoice);
const findGrnLinesMock = vi.mocked(purchasingStore.findGrnLinesByIds);
const grnInvoicedMock = vi.mocked(purchasingStore.grnLineInvoicedQty);
const duplicateMock = vi.mocked(purchasingStore.findInvoiceDuplicate);
const readSettingMock = vi.mocked(purchasingStore.readSetting);
const listReceiptsMock = vi.mocked(purchasingStore.listGoodsReceipts);
const listReceiptLinesMock = vi.mocked(purchasingStore.listGoodsReceiptLines);
const grniAccountMock = vi.mocked(purchasingStore.findActiveGrniAccount);
const requireSupplierMock = vi.mocked(requireSupplier);
const resolveTaxMock = vi.mocked(resolveInputTaxLines);
const entitlementsMock = vi.mocked(tenancyStore.tenantActiveEntitlements);

function invoiceRow(overrides?: Partial<purchasingStore.SupplierInvoiceRow>): purchasingStore.SupplierInvoiceRow {
  return {
    id: INVOICE_ID,
    branchId: BRANCH_ID,
    supplierId: SUPPLIER_ID,
    invoiceNo: "SUP-2026-000042",
    internalNo: null,
    invoiceDate: "2026-01-15",
    dueDate: "2026-02-14",
    currencyCode: "SAR",
    exchangeRate: null,
    poId: null,
    status: "APPROVED",
    matchStatus: "MATCHED",
    matchResult: null,
    duplicateWarning: null,
    totalNet: "12000.0000",
    totalTax: "0.0000",
    totalGross: "12000.0000",
    taxSummary: null,
    note: null,
    noteAr: null,
    createdBy: AUTHOR,
    createdAt: "2026-01-15T00:00:00.000Z",
    postingDate: null,
    postedJournalId: null,
    cancelReason: null,
    ...overrides,
  };
}

function invoiceLineRow(overrides?: Partial<purchasingStore.SupplierInvoiceLineRow>): purchasingStore.SupplierInvoiceLineRow {
  return {
    id: LINE_1,
    invoiceId: INVOICE_ID,
    lineNo: 1,
    grnLineId: null,
    poLineId: null,
    itemId: null,
    accountId: EXPENSE_ACCOUNT,
    description: "the annual insurance premium",
    descriptionAr: null,
    qty: "1",
    unitPrice: "10000.000000",
    taxCodeId: null,
    vatRecoverable: true,
    netAmount: "10000.0000",
    taxAmount: "0.0000",
    taxSnapshot: null,
    grniClearedValue: "0.0000",
    stockRevalueValue: "0.0000",
    note: null,
    isPrepaid: false,
    prepaidScheduleId: null,
    ...overrides,
  };
}

/** The fresh invoice service with the posting spy + the routing mock
 * (the direct-construction shape; the matching + withholding arms
 * stubbed). */
function newInvoiceService() {
  const audit = { record: vi.fn() };
  const post = vi.fn();
  const posting = { post };
  const numbering = { reserve: vi.fn().mockResolvedValue({ number: "SIN-2026-000042" }), bind: vi.fn() };
  const resolver = { resolveOne: vi.fn() };
  const matching = { computeMatch: vi.fn(), recordMatch: vi.fn(), assertApprovable: vi.fn() };
  const withholding = { resolveForPayment: vi.fn().mockResolvedValue(null), listCertificates: vi.fn().mockResolvedValue([]), issueCertificate: vi.fn() };
  const prepaidRouting = {
    authorForLine: vi.fn(),
    activateLinkedSchedules: vi.fn(),
    prepaidAssetLegs: vi.fn(),
    prepaidDebitLeg: vi.fn(),
  };
  const service = new SupplierInvoiceService(
    audit as never,
    posting as never,
    numbering as never,
    resolver as never,
    matching as never,
    withholding as never,
    prepaidRouting as never,
  );
  return { audit, post, numbering, prepaidRouting, service };
}

beforeEach(() => {
  vi.clearAllMocks();
  // The standing defaults: a base-currency tenant, an entitled tenant,
  // no duplicate, no settings overrides, no GRN context, no tax lines,
  // no GRNI mapping needed (nothing cleared).
  readSettingMock.mockResolvedValue(undefined);
  grnInvoicedMock.mockResolvedValue(new Map());
  findGrnLinesMock.mockResolvedValue([]);
  duplicateMock.mockResolvedValue(undefined);
  listReceiptsMock.mockResolvedValue([]);
  listReceiptLinesMock.mockResolvedValue([]);
  grniAccountMock.mockResolvedValue(undefined);
  requireSupplierMock.mockResolvedValue({
    id: SUPPLIER_ID,
    code: "SUP-001",
    name: "Fixture Supplier",
    nameAr: null,
    kind: "SUPPLIER",
    creditTermId: null,
    priceListId: null,
    status: "ACTIVE",
  });
  resolveTaxMock.mockResolvedValue({ lines: [], totalTax: "0.0000", summaryGroups: [] });
  entitlementsMock.mockResolvedValue([
    { id: "e1", tenantId: "68000000-0000-4000-8000-0000000000t1", featureKey: ACCOUNTING_ACCRUAL_ENGINE_FLAG, source: "plan", expiresAt: null },
  ]);
});

// -- (i) THE POSTING INTEGRATION (D-04: the standing engine, never a forked path) --

describe("PHASE-068 W-323 (i) — the posting integration (DR prepaid-asset, not expense)", () => {
  it("a prepaid line's net posts DR the PREPAID-ASSET account — never the expense account — and the linked schedule ACTIVATES in the same act", async () => {
    const { service, post, prepaidRouting } = newInvoiceService();
    prepaidRouting.prepaidAssetLegs.mockResolvedValue([
      {
        accountId: PREPAID_ACCOUNT,
        direction: "DEBIT",
        amount: "10000.0000",
        memo: { en: "Prepaid asset — supplier invoice SUP-2026-000042", ar: "مصروفات مقدمة — فاتورة مورد SUP-2026-000042" },
      },
    ]);
    let posted = false;
    findInvoiceMock.mockImplementation(async () =>
      invoiceRow(posted ? { status: "POSTED", internalNo: "SIN-2026-000042", postingDate: "2026-01-15", postedJournalId: JOURNAL_ID } : {}),
    );
    updateStatusMock.mockImplementation(async () => {
      posted = true;
    });
    listLinesMock.mockResolvedValue([
      invoiceLineRow({ isPrepaid: true, prepaidScheduleId: SCHEDULE_ID }),
      invoiceLineRow({ id: LINE_2, lineNo: 2, netAmount: "2000.0000", unitPrice: "2000.000000" }),
    ]);
    post.mockResolvedValue({ journalEntryId: JOURNAL_ID, entryNo: "JE-2026-000103", idempotentReplay: false, status: "POSTED" });

    const result = await service.post(INVOICE_ID, AUTHOR);

    // ONE post through the standing engine (D-04): the invoice's own
    // supplier_invoice:post entry.
    expect(post).toHaveBeenCalledTimes(1);
    const spec = post.mock.calls[0]![0] as {
      source: { docType: string; operation: string };
      lines: { purpose?: string; accountId?: string; direction: string; amount: string; partnerId?: string }[];
    };
    expect(spec.source).toEqual({ docType: "supplier_invoice", docId: INVOICE_ID, operation: "post" });

    // The AP credit carries the FULL gross (the payable is unchanged).
    const ap = spec.lines.find((line) => line.purpose === "AP_CONTROL");
    expect(ap).toMatchObject({ direction: "CREDIT", amount: "12000.0000", partnerId: SUPPLIER_ID });

    // THE PREPAID ROUTING: the asset leg carries the prepaid line's net
    // — the J-PRE shape (neither partner nor project rides it).
    const prepaid = spec.lines.find((line) => line.accountId === PREPAID_ACCOUNT);
    expect(prepaid).toMatchObject({ direction: "DEBIT", amount: "10000.0000" });
    expect(prepaid!.partnerId).toBeUndefined();

    // The expense leg carries ONLY the non-prepaid line's net (2,000 —
    // the prepaid 10,000 NEVER reaches the expense account, even though
    // both lines target the SAME account).
    const expense = spec.lines.filter(
      (line) => line.accountId === EXPENSE_ACCOUNT && line.direction === "DEBIT",
    );
    expect(expense).toHaveLength(1);
    expect(expense[0]!.amount).toBe("2000.0000");

    // The journal balances: Σ debits = Σ credits (the G-08 partition).
    const debits = spec.lines
      .filter((line) => line.direction === "DEBIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    const credits = spec.lines
      .filter((line) => line.direction === "CREDIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    expect(debits).toBe(12000);
    expect(credits).toBe(12000);

    // THE AMORTIZATION PLANE OPENS: the linked schedule activates in
    // the same UoW (the standing engine's period-run owns the release
    // journals from here — never re-proven here).
    expect(prepaidRouting.prepaidAssetLegs).toHaveBeenCalledTimes(1);
    expect(prepaidRouting.activateLinkedSchedules).toHaveBeenCalledTimes(1);
    expect(prepaidRouting.activateLinkedSchedules).toHaveBeenCalledWith(AUTHOR, [
      expect.objectContaining({ lineNo: 1, isPrepaid: true, prepaidScheduleId: SCHEDULE_ID }),
    ]);

    expect(result.invoice.status).toBe("POSTED");
    expect(result.journalEntryId).toBe(JOURNAL_ID);
  });

  it("a non-prepaid invoice posts EXACTLY as before — no prepaid leg, no activation, no routing calls", async () => {
    const { service, post, prepaidRouting } = newInvoiceService();
    let posted = false;
    findInvoiceMock.mockImplementation(async () =>
      invoiceRow(posted ? { status: "POSTED", internalNo: "SIN-2026-000043", postingDate: "2026-01-15", postedJournalId: JOURNAL_ID } : {}),
    );
    updateStatusMock.mockImplementation(async () => {
      posted = true;
    });
    listLinesMock.mockResolvedValue([
      invoiceLineRow({}),
      invoiceLineRow({ id: LINE_2, lineNo: 2, netAmount: "2000.0000", unitPrice: "2000.000000" }),
    ]);
    post.mockResolvedValue({ journalEntryId: JOURNAL_ID, entryNo: "JE-2026-000104", idempotentReplay: false, status: "POSTED" });

    await service.post(INVOICE_ID, AUTHOR);

    const spec = post.mock.calls[0]![0] as {
      lines: { accountId?: string; direction: string; amount: string }[];
    };
    // The expense leg carries BOTH nets (the ordinary fold, unchanged).
    const expense = spec.lines.filter(
      (line) => line.accountId === EXPENSE_ACCOUNT && line.direction === "DEBIT",
    );
    expect(expense).toHaveLength(1);
    expect(expense[0]!.amount).toBe("12000.0000");
    expect(spec.lines.find((line) => line.accountId === PREPAID_ACCOUNT)).toBeUndefined();
    expect(prepaidRouting.prepaidAssetLegs).not.toHaveBeenCalled();
    expect(prepaidRouting.activateLinkedSchedules).not.toHaveBeenCalled();
  });

  it("an unwired routing seam refuses a prepaid line typed (never a silent expense posting)", async () => {
    const audit = { record: vi.fn() };
    const post = vi.fn();
    const service = new SupplierInvoiceService(
      audit as never,
      { post } as never,
      { reserve: vi.fn().mockResolvedValue({ number: "SIN-1" }), bind: vi.fn() } as never,
      { resolveOne: vi.fn() } as never,
      { computeMatch: vi.fn(), recordMatch: vi.fn(), assertApprovable: vi.fn() } as never,
      { resolveForPayment: vi.fn().mockResolvedValue(null), listCertificates: vi.fn(), issueCertificate: vi.fn() } as never,
    );
    findInvoiceMock.mockResolvedValue(invoiceRow());
    listLinesMock.mockResolvedValue([invoiceLineRow({ isPrepaid: true, prepaidScheduleId: SCHEDULE_ID })]);
    await expect(service.post(INVOICE_ID, AUTHOR)).rejects.toThrow(InvoiceLineTargetInvalidError);
    expect(post).not.toHaveBeenCalled();
  });
});

// -- (ii) THE SCHEDULE LINKAGE (the create act stamps the 0267 §4 pair) ------------------

describe("PHASE-068 W-323 (ii) — the schedule linkage + the prepaid line floors (the create act)", () => {
  function prepaidCreateInput() {
    return {
      branchId: BRANCH_ID,
      supplierId: SUPPLIER_ID,
      invoiceNo: "SUP-2026-000042",
      invoiceDate: "2026-01-15",
      dueDate: null as string | null,
      currencyCode: "SAR",
      exchangeRate: null as string | null,
      poId: null as string | null,
      note: null as string | null,
      noteAr: null as string | null,
      actorId: AUTHOR,
      lines: [
        {
          grnLineId: null as string | null,
          itemId: null as string | null,
          accountId: EXPENSE_ACCOUNT,
          description: "the annual insurance premium",
          descriptionAr: null as string | null,
          qty: "1",
          unitPrice: "10000.000000",
          taxCodeId: null as string | null,
          vatRecoverable: null as boolean | null,
          note: null as string | null,
          isPrepaid: true,
          prepaid: {
            rule: "RATABLY_OVER_PERIODS",
            startDate: "2026-01-01",
            endDate: "2026-12-31",
            prepaidAccountId: PREPAID_ACCOUNT,
          },
        },
        {
          grnLineId: null as string | null,
          itemId: null as string | null,
          accountId: EXPENSE_ACCOUNT,
          description: "the broker fee",
          descriptionAr: null as string | null,
          qty: "1",
          unitPrice: "2000.000000",
          taxCodeId: null as string | null,
          vatRecoverable: null as boolean | null,
          note: null as string | null,
        },
      ],
    };
  }

  it("the flagged line authors its linked PREPAID_EXPENSE schedule (amount = THE LINE'S NET, the terms, the account pair) and stamps the 0267 §4 pair in the same write", async () => {
    const { service, prepaidRouting } = newInvoiceService();
    prepaidRouting.authorForLine.mockResolvedValue({ scheduleId: SCHEDULE_ID });
    insertInvoiceMock.mockImplementation(async (input: { id?: string }) =>
      invoiceRow({ id: input.id ?? INVOICE_ID, status: "DRAFT" }),
    );

    await service.create(prepaidCreateInput());

    // The authoring call: amount = the line's NET (10,000 — qty ×
    // price), the terms + the invoice's currency + the base, the
    // pre-generated line id the schedule's source link binds to.
    expect(prepaidRouting.authorForLine).toHaveBeenCalledTimes(1);
    const call = prepaidRouting.authorForLine.mock.calls[0]![0];
    expect(call.netAmount).toBe("10000.0000");
    expect(call.lineNo).toBe(1);
    expect(call.currencyCode).toBe("SAR");
    expect(call.baseCurrency).toBe("SAR");
    expect(call.expenseAccountId).toBe(EXPENSE_ACCOUNT);
    expect(call.invoiceId).toBe(insertInvoiceMock.mock.calls[0]![0].id);

    // THE STAMP: the line lands with the pre-generated id + the flag +
    // the linked schedule; the ordinary line lands untouched.
    const payload = insertInvoiceMock.mock.calls[0]![0];
    expect(payload.lines[0]).toMatchObject({
      isPrepaid: true,
      prepaidScheduleId: SCHEDULE_ID,
    });
    expect(payload.lines[0]!.id).toBe(call.lineId);
    expect(payload.lines[1]).not.toHaveProperty("isPrepaid");
    expect(payload.lines[1]).not.toHaveProperty("prepaidScheduleId");
  });

  it("the flag without terms refuses typed with ZERO residue (no schedule authored, no invoice inserted)", async () => {
    const { service, prepaidRouting } = newInvoiceService();
    const input = prepaidCreateInput();
    (input.lines[0] as { prepaid?: unknown }).prepaid = undefined;
    await expect(service.create(input)).rejects.toThrow(InvoiceLineTargetInvalidError);
    expect(prepaidRouting.authorForLine).not.toHaveBeenCalled();
    expect(insertInvoiceMock).not.toHaveBeenCalled();
  });

  it("an ITEM line flagged prepaid refuses typed (the stock revalue + GRNI journal is a different shape)", async () => {
    const { service, prepaidRouting } = newInvoiceService();
    const input = prepaidCreateInput();
    (input.lines[0] as { itemId?: string | null; accountId?: string | null }).itemId = "68000000-0000-4000-8000-00000000it01";
    (input.lines[0] as { itemId?: string | null; accountId?: string | null }).accountId = null;
    await expect(service.create(input)).rejects.toThrow(InvoiceLineTargetInvalidError);
    expect(prepaidRouting.authorForLine).not.toHaveBeenCalled();
    expect(insertInvoiceMock).not.toHaveBeenCalled();
  });

  it("a GRN-linked line flagged prepaid refuses typed (a prepaid expense never clears a stock receipt)", async () => {
    const { service, prepaidRouting } = newInvoiceService();
    const input = prepaidCreateInput();
    (input.lines[0] as { grnLineId?: string | null }).grnLineId = "68000000-0000-4000-8000-00000000g01";
    findGrnLinesMock.mockResolvedValue([]);
    await expect(service.create(input)).rejects.toThrow(InvoiceLineTargetInvalidError);
    expect(prepaidRouting.authorForLine).not.toHaveBeenCalled();
    expect(insertInvoiceMock).not.toHaveBeenCalled();
  });

  it("the terms without the prepaid-asset account refuse typed (the caller binds the position — never a guessed fallback near money)", async () => {
    const { service, prepaidRouting } = newInvoiceService();
    const input = prepaidCreateInput();
    (input.lines[0] as { prepaid?: { prepaidAccountId?: string } }).prepaid!.prepaidAccountId = "";
    await expect(service.create(input)).rejects.toThrow(InvoiceLineTargetInvalidError);
    expect(prepaidRouting.authorForLine).not.toHaveBeenCalled();
    expect(insertInvoiceMock).not.toHaveBeenCalled();
  });
});

// -- (iii) THE AUTHORING SERVICE (the routing floors) ------------------------------------

describe("PHASE-068 W-323 (iii) — the routing service's authoring floors", () => {
  function newRouting() {
    const create = vi.fn().mockResolvedValue({
      schedule: {
        id: SCHEDULE_ID,
        code: `PRE-${LINE_1}`,
        status: "DRAFT",
      },
    });
    const get = vi.fn();
    const activate = vi.fn();
    const routing = new SupplierPrepaidRoutingService({ create, get, activate } as never);
    return { routing, create, get, activate };
  }

  function authorInput(overrides?: Record<string, unknown>) {
    return {
      actorId: AUTHOR,
      invoiceId: INVOICE_ID,
      lineId: LINE_1,
      lineNo: 1,
      expenseAccountId: EXPENSE_ACCOUNT,
      netAmount: "10000.0000",
      currencyCode: "SAR",
      baseCurrency: "SAR",
      terms: {
        rule: "RATABLY_OVER_PERIODS",
        startDate: "2026-01-01",
        endDate: "2026-12-31",
        prepaidAccountId: PREPAID_ACCOUNT,
      },
      ...overrides,
    };
  }

  it("authors the schedule through the STANDING AllocationScheduleService — kind PREPAID_EXPENSE, amount = the line's net, the line-id source link, the expense → prepaid-asset account pair", async () => {
    const { routing, create } = newRouting();
    const { scheduleId } = await routing.authorForLine(authorInput());
    expect(scheduleId).toBe(SCHEDULE_ID);
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0]![0]).toBe(AUTHOR);
    expect(create.mock.calls[0]![1]).toMatchObject({
      code: `PRE-${LINE_1}`,
      sourceDocType: "SUPPLIER_INVOICE_LINE",
      sourceDocId: LINE_1,
      scheduleKind: "PREPAID_EXPENSE",
      rule: "RATABLY_OVER_PERIODS",
      amount: "10000.0000",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
      currencyCode: "SAR",
      debitAccountId: EXPENSE_ACCOUNT,
      creditAccountId: PREPAID_ACCOUNT,
    });
  });

  it("THE FAMILY ENTITLEMENT GATE: a tenant without accounting.accrual_engine never authors a prepaid", async () => {
    const { routing, create } = newRouting();
    entitlementsMock.mockResolvedValue([
      { id: "e1", tenantId: "68000000-0000-4000-8000-0000000000t1", featureKey: "some.other_feature", source: "plan", expiresAt: null },
    ]);
    await expect(routing.authorForLine(authorInput())).rejects.toThrow(FeatureNotEntitledError);
    expect(create).not.toHaveBeenCalled();
  });

  it("THE BASE-CURRENCY LAW: a foreign-currency prepaid line refuses typed at authoring (never a stranded unamortizable asset)", async () => {
    const { routing, create } = newRouting();
    await expect(
      routing.authorForLine(authorInput({ currencyCode: "USD" })),
    ).rejects.toThrow(InvoiceLineTargetInvalidError);
    expect(create).not.toHaveBeenCalled();
  });
});

// -- (iv) THE POST-TIME FLOORS (the activation + the leg fold) ---------------------------

describe("PHASE-068 W-323 (iv) — the post-time activation floors + the prepaid-asset leg fold", () => {
  function newRouting() {
    const create = vi.fn();
    const get = vi.fn();
    const activate = vi.fn();
    const routing = new SupplierPrepaidRoutingService({ create, get, activate } as never);
    return { routing, create, get, activate };
  }

  const linkedLines = [
    { lineNo: 1, isPrepaid: true, prepaidScheduleId: SCHEDULE_ID },
    { lineNo: 2, isPrepaid: false, prepaidScheduleId: null },
  ];

  it("activates the DRAFT linked schedule (the amortization plane opens); an already-ACTIVE schedule is the idempotent belt (no double activation)", async () => {
    const { routing, get, activate } = newRouting();
    get.mockResolvedValue({ schedule: { id: SCHEDULE_ID, status: "DRAFT" }, lines: [] });
    const activated = await routing.activateLinkedSchedules(AUTHOR, linkedLines);
    expect(activated).toEqual([SCHEDULE_ID]);
    expect(activate).toHaveBeenCalledWith(AUTHOR, SCHEDULE_ID);

    const belt = newRouting();
    belt.get.mockResolvedValue({ schedule: { id: SCHEDULE_ID, status: "ACTIVE" }, lines: [] });
    const again = await belt.routing.activateLinkedSchedules(AUTHOR, linkedLines);
    expect(again).toEqual([SCHEDULE_ID]);
    expect(belt.activate).not.toHaveBeenCalled();
  });

  it("a terminal linked schedule refuses the post typed (an unamortizable asset never lands) + THE LINKAGE INVARIANT (a prepaid line without its stamped link)", async () => {
    const { routing, get, activate } = newRouting();
    get.mockResolvedValue({ schedule: { id: SCHEDULE_ID, status: "RETIRED" }, lines: [] });
    await expect(routing.activateLinkedSchedules(AUTHOR, linkedLines)).rejects.toThrow(
      ScheduleStatusInvalidError,
    );
    expect(activate).not.toHaveBeenCalled();

    await expect(
      routing.activateLinkedSchedules(AUTHOR, [
        { lineNo: 1, isPrepaid: true, prepaidScheduleId: null },
      ]),
    ).rejects.toThrow(InvoiceLineTargetInvalidError);
  });

  it("the prepaid-asset leg fold: two flagged lines on ONE asset account aggregate into ONE debit leg; the account rides the linked schedule's credit side; an unlinked line refuses", async () => {
    const { routing, get } = newRouting();
    get.mockResolvedValue({
      schedule: { id: SCHEDULE_ID, status: "ACTIVE", creditAccountId: PREPAID_ACCOUNT },
      lines: [],
    });
    const legs = await routing.prepaidAssetLegs({
      invoiceNo: "SUP-2026-000042",
      invoiceId: INVOICE_ID,
      lines: [
        { lineNo: 1, netAmount: "10000.0000", isPrepaid: true, prepaidScheduleId: SCHEDULE_ID },
        { lineNo: 2, netAmount: "2000.0000", isPrepaid: true, prepaidScheduleId: SCHEDULE_ID },
        { lineNo: 3, netAmount: "500.0000", isPrepaid: false, prepaidScheduleId: null },
      ],
    });
    expect(get).toHaveBeenCalledTimes(1); // the per-schedule dedupe
    expect(legs).toHaveLength(1);
    expect(legs[0]).toEqual({
      accountId: PREPAID_ACCOUNT,
      direction: "DEBIT",
      amount: "12000.0000",
      memo: {
        en: "Prepaid asset — supplier invoice SUP-2026-000042",
        ar: "مصروفات مقدمة — فاتورة مورد SUP-2026-000042",
      },
    });

    // THE LINKAGE INVARIANT: a stamped flag without the link refuses
    // the fold typed (never a guessed asset leg).
    await expect(
      routing.prepaidAssetLegs({
        invoiceNo: null,
        invoiceId: INVOICE_ID,
        lines: [{ lineNo: 1, netAmount: "1.0000", isPrepaid: true, prepaidScheduleId: null }],
      }),
    ).rejects.toThrow(InvoiceLineTargetInvalidError);
  });

  it("the prepaid debit leg's own shape (the J-PRE law: neither partner nor project rides the prepaid leg)", () => {
    const { routing } = newRouting();
    const leg = routing.prepaidDebitLeg({
      invoiceNo: "SUP-2026-000042",
      invoiceId: INVOICE_ID,
      accountId: PREPAID_ACCOUNT,
      amount: "10000.0000",
    });
    expect(leg).toEqual({
      accountId: PREPAID_ACCOUNT,
      direction: "DEBIT",
      amount: "10000.0000",
      memo: { en: "Prepaid asset — supplier invoice SUP-2026-000042", ar: "مصروفات مقدمة — فاتورة مورد SUP-2026-000042" },
    });
    expect((leg as { partnerId?: unknown }).partnerId).toBeUndefined();
    expect((leg as { projectId?: unknown }).projectId).toBeUndefined();
    // The numberless shape (a DRAFT posting window) degrades to the
    // id, never a blank memo.
    const bare = routing.prepaidDebitLeg({ invoiceNo: null, invoiceId: INVOICE_ID, accountId: PREPAID_ACCOUNT, amount: "1.0000" });
    expect(bare.memo!.en).toContain(INVOICE_ID);
  });
});

// -- (v) THE RELEASE SHAPE THROUGH THE STANDING ENGINE (the W-323 verification arm) ------

describe("PHASE-068 W-323 (v) — the amortization release shape through the standing W-320 engine (DR expense / CR prepaid-asset per slice)", () => {
  const findScheduleByIdMock = vi.mocked(allocationStore.findScheduleById);
  const findLineByPeriodMock = vi.mocked(allocationStore.findLineByPeriod);
  const markLinePostedMock = vi.mocked(allocationStore.markLinePosted);
  const listLinesMock = vi.mocked(allocationStore.listLines);

  function prepaidScheduleRow() {
    return {
      id: SCHEDULE_ID,
      code: `PRE-${LINE_1}`,
      name: "Prepaid expense — invoice line 1",
      nameAr: "مصروفات مقدمة — فاتورة سطر 1",
      description: "the annual insurance premium amortized over its coverage window",
      sourceDocType: "SUPPLIER_INVOICE_LINE",
      sourceDocId: LINE_1,
      scheduleKind: "PREPAID_EXPENSE",
      rule: "RATABLY_OVER_PERIODS",
      amount: "12000.0000",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
      currencyCode: "SAR",
      // THE ACCOUNT PAIR the authoring act bound: DR the line's expense
      // account / CR the terms' prepaid-asset account (the register's
      // own routing — the engine reads them, never a second column).
      debitAccountId: EXPENSE_ACCOUNT,
      creditAccountId: PREPAID_ACCOUNT,
      postedThrough: null,
      status: "ACTIVE",
      createdAt: "2026-12-21T00:00:00.000Z",
      updatedAt: "2026-12-21T00:00:00.000Z",
      version: 1,
    };
  }

  function prepaidSliceRow(overrides?: Record<string, unknown>) {
    return {
      id: "68000000-0000-4000-8000-00000000g01",
      scheduleId: SCHEDULE_ID,
      periodKey: "2026-01",
      periodStart: "2026-01-01",
      periodEnd: "2026-01-31",
      sequence: 1,
      amount: "1000.0000",
      weight: null,
      units: null,
      label: null,
      labelAr: null,
      status: "PENDING",
      journalId: null,
      reversalJournalId: null,
      postedAt: null,
      ...overrides,
    };
  }

  it("the standing period-run posts the slice DR the EXPENSE account / CR the PREPAID-ASSET account — the engine's own release, the accounts resolved off the register", async () => {
    const audit = { record: vi.fn() };
    const post = vi.fn();
    const posting = { post };
    const runs = new AllocationPeriodRunService(audit as never, posting as never);
    findScheduleByIdMock.mockResolvedValue(prepaidScheduleRow() as never);
    findLineByPeriodMock.mockResolvedValueOnce(prepaidSliceRow() as never).mockResolvedValue(
      prepaidSliceRow({ status: "POSTED", journalId: JOURNAL_ID, postedAt: "2026-01-31T00:00:00.000Z" }) as never,
    );
    markLinePostedMock.mockImplementation(async (input: { lineId: string; journalId: string }) =>
      prepaidSliceRow({ id: input.lineId, status: "POSTED", journalId: input.journalId, postedAt: "2026-01-31T00:00:00.000Z" }) as never,
    );
    listLinesMock.mockResolvedValue([
      prepaidSliceRow({ status: "POSTED", journalId: JOURNAL_ID }) as never,
      prepaidSliceRow({ id: "68000000-0000-4000-8000-00000000g02", periodKey: "2026-02", periodStart: "2026-02-01", periodEnd: "2026-02-28", sequence: 2 }) as never,
    ]);
    post.mockResolvedValue({ journalEntryId: JOURNAL_ID, entryNo: "JE-2026-000105", idempotentReplay: false, status: "POSTED" });

    const result = await runs.runSchedulePeriod(AUTHOR, SCHEDULE_ID, "2026-01");

    expect(post).toHaveBeenCalledTimes(1);
    const spec = post.mock.calls[0]![0] as {
      source: { docType: string; docId: string; operation: string };
      currency: string;
      lines: { accountId: string; direction: string; amount: string }[];
    };
    expect(spec.source).toEqual({
      docType: "allocation_schedule",
      docId: "68000000-0000-4000-8000-00000000g01",
      operation: "release",
    });
    expect(spec.currency).toBe("SAR");
    // **THE PREPAID RELEASE SHAPE** — DR the expense / CR the
    // prepaid-asset per slice (the register's own account pair the
    // W-323 authoring act bound — the engine RE-USED, never
    // re-implemented).
    expect(spec.lines).toHaveLength(2);
    expect(spec.lines[0]).toMatchObject({ accountId: EXPENSE_ACCOUNT, direction: "DEBIT", amount: "1000.0000" });
    expect(spec.lines[1]).toMatchObject({ accountId: PREPAID_ACCOUNT, direction: "CREDIT", amount: "1000.0000" });
    expect(result.journalEntryId).toBe(JOURNAL_ID);
    expect(markLinePostedMock).toHaveBeenCalledWith({
      lineId: "68000000-0000-4000-8000-00000000g01",
      journalId: JOURNAL_ID,
    });
  });

  it("a foreign schedule id is the honest not-found (A7) — the engine's own floor, unchanged", async () => {
    const audit = { record: vi.fn() };
    const runs = new AllocationPeriodRunService(audit as never, { post: vi.fn() } as never);
    findScheduleByIdMock.mockResolvedValue(undefined);
    await expect(runs.runSchedulePeriod(AUTHOR, SCHEDULE_ID, "2026-01")).rejects.toThrow(
      ScheduleNotFoundError,
    );
  });
});

// -- (vi) THE ROUTE REGISTRATION + THE STANDING COUNT PIN --------------------------------

describe("PHASE-068 W-323 (vi) — the route registration + the standing count pin", () => {
  it("the coverage balances read rides accounting.allocation.read (the 0270-seeded key consumed, never re-registered); the W-320/W-321/W-322 families are untouched", () => {
    const prepaid = ROUTE_PERMISSIONS.filter((rule) => rule.path === "/api/v1/accounting/prepaid-balances");
    expect(prepaid).toHaveLength(1);
    expect(prepaid[0]).toEqual({
      method: "GET",
      path: "/api/v1/accounting/prepaid-balances",
      permission: "accounting.allocation.read",
    });
    expect(ROUTE_PERMISSIONS.filter((rule) => rule.path.startsWith("/api/v1/accounting/allocation-"))).toHaveLength(9);
    expect(ROUTE_PERMISSIONS.filter((rule) => rule.path === "/api/v1/accounting/deferred-balances")).toHaveLength(1);
    expect(ROUTE_PERMISSIONS.filter((rule) => rule.path === "/api/v1/accounting/revenue-recognition" || rule.path === "/api/v1/accounting/revenue-recognition/:id")).toHaveLength(3);
  });

  it("ROUTE_PERMISSIONS 1,987 (this wave's band)", () => {
    expect(ROUTE_PERMISSIONS).toHaveLength(2_024); // PHASE-068 (W-328 — T-10, dated 2026-12-21): 2,020 → 2,024 — the IFRS-15 contract-balances family's FOUR routes (POST /api/v1/sales/contract-balance-runs — THE DERIVATION RUN [the bounded per-tenant computation at an as-of date: recognized = Σ the obligation schedules' POSTED slices through the as-of period {the W-322 REVENUE_RECOGNITION grids + the W-321 DEFERRED_REVENUE release grids — the L2-17 liability class's direct substrate} · billed = Σ the contract's POSTED invoices' net through the as-of date {the crm cluster's own billed fold, consumed read-only} · CONTRACT_ASSET recognized > billed {L2-14} · CONTRACT_LIABILITY billed > recognized {L2-17} · the zero case stamps NOTHING; the append-only computation stamps D-03 — the register IS the history, the reads idempotent per (contract, as-of); the D-15 048 progress certificates honored through the W-322 reconcileProgressCertificate hook — the output-method consistency L2-15, a disagreement the typed fail-closed refusal] on accounting.schedules.post + GET /api/v1/sales/contract-balances — THE BALANCE REGISTER BOARD + GET /contract-balances/:contractId — THE DERIVATION HISTORY WALK + GET /api/v1/sales/rpo-disclosure — THE RPO DISCLOSURE READ [the transaction price allocated to unsatisfied obligations with expected timing] on sales.contract-balances.read; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-327 — T-09, dated 2026-12-21): 2,014 → 2,020 — the subscription-depth family's SIX routes (POST /api/v1/sales/usage-events — THE METERED-USAGE INGESTION ACT [an UNRATED event lands: contract + the metered fee item + the event timestamp + the quantity/unit pair; NO price ever rides the event — an event can never self-rate] + GET /api/v1/sales/usage-events — THE REGISTER BOARD + THE UNRATED QUEUE [every UNRATED row its honest reason: awaiting the covering period's billing run · the covering plan line UNPRICED {the HOURLY amount-NULL shape} · no plan line covers the event · the covering line already INVOICED — late usage never re-rates a posted period] + GET /usage-events/:id — THE EVENT READ [the rated shape — the rated-line link + rated_at — or its queue reason] on sales.usage.manage · POST /api/v1/sales/contracts/:id/escalation — THE ESCALATION AUTHORING [one effective-dated clause per contract — FIXED_STEP a % or absolute step at each ANNUAL anniversary or PERIOD boundary · INDEXED the sourced user-supplied factor, never a fabricated index number; the act re-prices the PLANNED tail future-only, posted INVOICED history never rewritten — the D-05 law] + GET /contracts/:id/escalation — THE CLAUSE READ [the stored clause + the priced tail fold] + POST /api/v1/sales/contracts/:id/renew-with-repricing — THE RENEWAL WITH REPRICING [the shipped RENEWED contract-copy flow EXTENDED: the copy's prices = the old term's × the escalation ladder at the new term's start; the original's posted history untouched; the reprice-without-clause the TYPED refusal — never a guessed factor] on sales.subscriptions.manage; every route on the family flag sales.subscriptions_depth; THE RATING ACT itself rides the scheduled invoice's billing run [the plan's own binding: the run's due PLANNED schedule entry IS the priced plan line, its amount the unit price, the rated amount = quantity × the line's unit price; unrated usage queues, never a guess — D-07/BR-120; the audit events on every rating act]) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-326 — T-08, dated 2026-12-21): 2,004 → 2,014 — the customer standing-order family's TEN routes (POST /api/v1/sales/standing-orders — THE AUTHORING ACT [the register lands DRAFT: customer + the order template lines + cycle + the validity window + THE MAX-COMMITMENT CAP + price_locked + currency; the next-release cursor through the house clipped-calendar law — the W-325 recurring-cycle domain REUSED, never duplicated; the standing number STO- through the numbering reserve, the blanket BLK- mirror] + GET /api/v1/sales/standing-orders — THE REGISTER BOARD [the commitment-cap console walk] + GET /standing-orders/:id — the standing-order read [the register row + the commitment fold: the released + the remaining headroom] + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE [the suspend act] + POST /:id/resume + POST /:id/close — THE CLOSED TERMINAL [the expire act — the blanket close mirror, an UPDATE never a delete, D-03] + POST /:id/retire — THE RETIRED TERMINAL [D-03] + POST /:id/release — THE SINGLE-ORDER RELEASE RUN [the due periods fired THROUGH THE STANDARD ORDER AUTHORING SERVICE — SalesOrderService.create, a DRAFT that then follows the normal submit/approve/issue chain {the official SOR- number mints at issue, BR-029}; the replay's standing cursor the graceful SKIPPED verdict naming the released commitment; the over-release the TYPED rejection with the remaining headroom] + POST /api/v1/sales/standing-order-releases — THE TENANT SWEEP [the catch-up fires every missed period in order, each exactly once — the (standing order, period_key) idempotency via the register's OWN cursor binding {last_release_period_key + the GUARDED RELEASE CLAIM, the blanket releaseBlanketCommitment race-floor mirror}; the concurrent double-fire the loser's graceful skip {its draft discarded by the per-period SAVEPOINT, zero residue}; one order's over-release refusal never aborts the sweep — the headroom lands on that order's verdict board]) — every route on the family key sales.standing-orders.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-325 — T-07, dated 2026-12-21): 1,994 → 2,004 — the recurring-invoice family's TEN routes (POST /api/v1/sales/recurring-invoices — THE AUTHORING ACT [the register lands DRAFT: customer + lines payload {the same line shape the invoice authoring consumes, minus the one-shot links} + cycle + validity + currency; the next_run cursor through the house clipped-calendar law] + GET /api/v1/sales/recurring-invoices — THE REGISTER BOARD + GET /:id — the template read + its run history + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE + POST /:id/resume + POST /:id/retire — THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + POST /:id/run — THE SINGLE-TEMPLATE RUN [the due periods fired THROUGH THE STANDARD AUTHORING SERVICE — a DRAFT that then follows the normal posting/approval chain; the replay's standing rows the graceful SKIPPED verdicts naming their invoices] + POST /api/v1/sales/recurring-invoice-runs — THE TENANT SWEEP [the catch-up loop fires every missed period in order, each exactly once — the (template, period_key) idempotency via the runs-table partial unique uq_recurring_invoice_runs_tenant_period, one row per (template, period) EVER, the contract_invoices precedent generalized; the concurrent double-fire the constraint violation → the graceful skip; FAILED runs record the typed error + the cursor advances] + GET /api/v1/sales/recurring-invoice-runs — THE RUNS BOARD [the append-only ledger walk]) — every route on the family key sales.recurring.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-324 — T-06, dated 2026-12-21): 1,987 → 1,994 — the accrual auto-reversal family's SEVEN routes (POST /api/v1/accounting/accruals — THE ACCRUAL-TEMPLATE AUTHORING ACT [a standing recurring_journals row carrying the 0267 §3 pair columns: reversal_mode AT_CLOSE + accrual_kind + the MONTHLY cadence + the balanced template lines — Σ DR = Σ CR, the mirror law's own floor] on accounting.accruals.manage + GET /api/v1/accounting/accruals — THE ACCRUAL REGISTER BOARD [the AT_CLOSE template walk + the pair state] + GET /api/v1/accounting/accruals/close-checklist — THE CLOSE-CHECKLIST SECTION READ [§2.9's «what released, what remains, what reverses tomorrow» fold: the pending templates · the generated accruals {DRAFT · awaiting approval · posted} · the reversals scheduled for tomorrow's period + the overdue catch-up] on accounting.allocation.read + POST /api/v1/accounting/accruals/:id/generate — THE PER-TEMPLATE ACCRUE-AT-CLOSE ACT [the accrual DRAFT through the standing recurring machinery; it then rides the EXISTING approval path from DRAFT — the standing submit → approve → post lifecycle, never re-implemented; the replay the typed BR-119 rejection] + POST /api/v1/accounting/accrual-runs — THE CLOSE-RUN SWEEP [every ACTIVE AT_CLOSE template due in the period generates its accrual DRAFT exactly once — the {template, period} idempotence scan + the next-run claim; the concurrent double-fire the graceful skip, the contract_invoices pattern] + POST /api/v1/accounting/accruals/:id/reverse — THE PER-TEMPLATE PERIOD-START REVERSAL ACT [the exact mirror of the prior-period accrual — debits ↔ credits, Σ DR = Σ CR — posted at the first day of the run period through the standing engine, D-04; the replay + the orphan the typed BR-119 rejections] + POST /api/v1/accounting/accrual-reversal-runs — THE PERIOD-START REVERSAL RUN [every owed reversal posts exactly once paired with its POSTED accrual — the engine's INV-013 source key `recurring_journal:{template}:reverse_{period}` the leg's own exactly-once record; the missed pairs stay caught by the through-history scan, never stranded; the fresh orphans listed blocked] on accounting.schedules.post; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-323 — T-05, dated 2026-12-21): 1,986 → 1,987 — the prepaid-expense family's ONE route (GET /api/v1/accounting/prepaid-balances — THE PER-SUPPLIER COVERAGE BALANCE FOLD: the prepaid balance Σ scheduled − Σ amortized + the amortized-to-date + the remaining grid, the tie Σ amortized + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law], on accounting.allocation.read + the family flag accounting.accrual_engine; the prepaid authoring rides the standing supplier-invoice line fields — no new authoring route; the posting routing DR prepaid-asset through the standing engine at supplier-invoice post + the amortization slices DR expense / CR prepaid per period through the W-320 period-run — D-04, no route of their own) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-322 — T-04, dated 2026-12-21): 1,983 → 1,986 — the IFRS-15 five-step recognition family's THREE routes (POST /api/v1/accounting/revenue-recognition — THE FIVE-STEP AUTHORING ACT [step 1 the contract link floored real · step 2 the obligation-labeled grid lines, the over-time window itself the single obligation on the ratably rule · step 3 the transaction price · step 4 the weights — Σ the slices = the price EXACTLY the completeness law · step 5 the standing period-run posts DR the contract-asset/unearned clearing position / CR revenue, D-04 — the act computes and never posts] on accounting.schedules.manage + GET /api/v1/accounting/revenue-recognition — THE RECOGNITION BOARD [the REVENUE_RECOGNITION register rows + the per-schedule step-5 fold, the tie re-proven per row] + GET /api/v1/accounting/revenue-recognition/:id — THE FIVE-STEP READ with the D-15 048 progress-certificate reconciliation hook [the L2-15 output-method consistency, parallel-safe] on accounting.allocation.read; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-321 — T-03, dated 2026-12-21): 1,982 → 1,983 — the deferred-revenue family's ONE route (GET /api/v1/accounting/deferred-balances — THE PER-CUSTOMER/CONTRACT LIABILITY BALANCE FOLD: the deferred balance Σ scheduled − Σ released + the released-to-date + the remaining grid, the tie Σ released + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law]; the §2.2 liability balance report's + the W-330 board's + the W-331 deferred-prepaid-balances contract's own data plane, on accounting.allocation.read + the family flag accounting.accrual_engine; the deferral authoring rides the standing invoice-line fields — no new authoring route; the posting routing CR deferred-liability through the standing engine, D-04) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-320 — T-02, dated 2026-12-21): 1,973 → 1,982 — the allocation-schedule engine family's nine routes (THE AUTHORING ACT [the register row + the generated period grid — the completeness law Σ grid = amount EXACTLY] + THE SCHEDULE BOARD + the row read + the folded progress read on accounting.allocation.read · THE ACTIVATION GATE + THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + THE FUTURE-ONLY AMENDMENT [BR-118/D-05 — the effective period strictly after the posted-through cursor; the posted grid immutable; the amendment posts nothing itself] on accounting.schedules.manage · THE PER-SCHEDULE PERIOD ACT [the release slice through the standing PostingService, D-04; the replay the BR-117 typed rejection] + THE PERIOD-RUN TRIGGER [the tenant + period sweep, each due slice exactly once, the concurrent double-fire the graceful skip] on accounting.schedules.post; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows
  });
});
