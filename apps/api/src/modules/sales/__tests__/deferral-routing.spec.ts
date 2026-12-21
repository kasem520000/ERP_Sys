import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * PHASE-068 (W-321 — T-03, CR-44) · `deferral-routing` — THE DEFERRED
 * REVENUE battery's sales-side arms (the unit law: no DB, no Nest
 * container — the allocation-schedule.spec precedent: the store planes
 * + the settings + the ambient-tenant probe faked, the services
 * constructed direct with the audit + posting mocks):
 *
 * - (i) **THE POSTING INTEGRATION** — a deferred line posts CR the
 *   DEFERRED_REVENUE liability (NOT the revenue account) through the
 *   standing PostingService (the mock/spy — the invoice's own
 *   `sales_invoice:post` entry, never a forked path, D-04); a
 *   non-deferred line on the same invoice posts exactly as before; the
 *   linked schedule ACTIVATES in the same act (the release plane
 *   opens);
 * - (ii) **THE SCHEDULE LINKAGE** — the create act authors the linked
 *   DEFERRED_REVENUE schedule through the standing
 *   AllocationScheduleService (amount = THE LINE'S NET, the rule + the
 *   window from the line's terms, the account pair = the deferred
 *   liability → the line's natural revenue account) and stamps the
 *   0267 §4 pair (`is_deferred` + `deferral_schedule_id`) in the same
 *   write;
 * - (iii) **THE AUTHORING FLOORS** — the flag without terms, the
 *   family-entitlement gate, the base-currency law, the fail-closed
 *   purpose mappings;
 * - (iv) **THE ACTIVATION FLOORS** — the linkage invariant (a deferred
 *   line without its stamped link), the terminal-schedule refusal, the
 *   already-ACTIVE belt.
 */

// The mocked store + settings planes (the allocation-schedule.spec
// shape): every function faked; the services' module-level imports
// bind here (the dynamic imports in the posting path resolve to the
// same module ids).
vi.mock("../infrastructure/sales.store", () => ({
  findSalesInvoiceById: vi.fn(),
  listSalesInvoiceLines: vi.fn(),
  updateSalesInvoiceStatus: vi.fn(),
  insertSalesInvoice: vi.fn(),
  readSetting: vi.fn(),
  deliveryLineInvoicedQty: vi.fn(),
  findContractExists: vi.fn(),
  findPosInvoiceByOfflineNo: vi.fn(),
  listSalesInvoices: vi.fn(),
  searchSalesInvoices: vi.fn(),
}));
vi.mock("../application/quotations", () => ({
  requireCustomer: vi.fn(),
  requireSellableItem: vi.fn(),
}));
vi.mock("../application/tax-lines", () => ({
  resolveOutputTaxLines: vi.fn(),
}));
vi.mock("../application/credit-limits", () => ({
  enforceAtApproval: vi.fn(),
  runCreditCheck: vi.fn(),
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
vi.mock("../../accounting/infrastructure/accounting.store", () => ({
  findActivePurpose: vi.fn(),
  findProjectById: vi.fn(),
}));
vi.mock("../../items/infrastructure/items.store", () => ({
  findItemById: vi.fn(),
}));
vi.mock("../../tenancy/infrastructure/tenancy.store", () => ({
  findBranchById: vi.fn(),
  tenantActiveEntitlements: vi.fn(),
}));
vi.mock("../../tax/infrastructure/tax.store", () => ({
  findTaxRegistrationByCountry: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../../tax/application/posting-adapter", () => ({
  recordDocumentTaxSummary: vi.fn(),
}));
vi.mock("../../api_platform/application/webhook-engine", () => ({
  emitCdcEvent: vi.fn(),
}));

import { ROUTE_PERMISSIONS } from "../../../infra/auth/route-permissions";
import * as salesStore from "../infrastructure/sales.store";
import * as accountingStore from "../../accounting/infrastructure/accounting.store";
import * as itemsStore from "../../items/infrastructure/items.store";
import * as tenancyStore from "../../tenancy/infrastructure/tenancy.store";
import { resolveOutputTaxLines } from "../application/tax-lines";
import { runCreditCheck } from "../application/credit-limits";
import { requireCustomer } from "../application/quotations";
import { SalesInvoiceService } from "../application/invoices";
import {
  SalesDeferralRoutingService,
  ACCOUNTING_ACCRUAL_ENGINE_FLAG,
} from "../application/deferral-routing";
import { FeatureNotEntitledError } from "../../tenancy/domain/tenancy-errors";
import { InvoiceLineInvalidError } from "../domain/sales-errors";
import {
  ScheduleStatusInvalidError,
} from "../../accounting/domain/allocation/allocation-errors";
import { PostingError } from "../../accounting/domain/posting-engine/posting-errors";

const AUTHOR = "68000000-0000-4000-8000-0000000000aa";
const INVOICE_ID = "68000000-0000-4000-8000-00000000inv1";
const BRANCH_ID = "68000000-0000-4000-8000-00000000br01";
const CUSTOMER_ID = "68000000-0000-4000-8000-00000000cus1";
const LINE_1 = "68000000-0000-4000-8000-0000000000l1";
const LINE_2 = "68000000-0000-4000-8000-0000000000l2";
const SCHEDULE_ID = "68000000-0000-4000-8000-0000000000s1";
const DEFERRED_ACCOUNT = "68000000-0000-4000-8000-0000000000213";
const REVENUE_ACCOUNT = "68000000-0000-4000-8000-0000000000410";
const JOURNAL_ID = "68000000-0000-4000-8000-0000000000j1";

const findInvoiceMock = vi.mocked(salesStore.findSalesInvoiceById);
const listLinesMock = vi.mocked(salesStore.listSalesInvoiceLines);
const updateStatusMock = vi.mocked(salesStore.updateSalesInvoiceStatus);
const insertInvoiceMock = vi.mocked(salesStore.insertSalesInvoice);
const readSettingMock = vi.mocked(salesStore.readSetting);
const invoicedQtyMock = vi.mocked(salesStore.deliveryLineInvoicedQty);
const requireCustomerMock = vi.mocked(requireCustomer);
const resolveTaxMock = vi.mocked(resolveOutputTaxLines);
const runCreditCheckMock = vi.mocked(runCreditCheck);
const findPurposeMock = vi.mocked(accountingStore.findActivePurpose);
const findItemMock = vi.mocked(itemsStore.findItemById);
const findBranchMock = vi.mocked(tenancyStore.findBranchById);
const entitlementsMock = vi.mocked(tenancyStore.tenantActiveEntitlements);

function invoiceRow(overrides?: Partial<salesStore.SalesInvoiceRow>): salesStore.SalesInvoiceRow {
  return {
    id: INVOICE_ID,
    branchId: BRANCH_ID,
    customerId: CUSTOMER_ID,
    salesRepId: null,
    kind: "CREDIT",
    invoiceNo: null,
    invoiceDate: "2026-01-15",
    dueDate: "2026-02-14",
    currencyCode: "SAR",
    exchangeRate: null,
    orderId: null,
    deliveryId: null,
    warehouseId: null,
    cashAccountId: null,
    status: "APPROVED",
    totalNet: "12000.0000",
    totalTax: "0.0000",
    totalGross: "12000.0000",
    cogsValue: "0.0000",
    taxSummary: null,
    creditCheck: null,
    note: null,
    noteAr: null,
    createdBy: AUTHOR,
    approvedBy: AUTHOR,
    postedJournalId: null,
    postedCogsJournalId: null,
    channel: "STANDARD",
    posTerminalId: null,
    orderType: null,
    posTableId: null,
    offlineReceiptNo: null,
    tenders: null,
    salesChannelId: null,
    jobCardId: null,
    vehicleId: null,
    contractId: null,
    serviceOrderId: null,
    projectId: null,
    claimRef: null,
    postedAt: null,
    zatcaDeviceId: null,
    icv: null,
    previousInvoiceHash: null,
    invoiceHash: null,
    invoiceHashVersion: null,
    qrPayload: null,
    classification: "STANDARD",
    ...overrides,
  };
}

function invoiceLineRow(overrides?: Partial<salesStore.SalesInvoiceLineRow>): salesStore.SalesInvoiceLineRow {
  return {
    id: LINE_1,
    lineNo: 1,
    itemId: null,
    accountId: REVENUE_ACCOUNT,
    deliveryLineId: null,
    description: "the annual support subscription",
    descriptionAr: null,
    qty: "1",
    unitPrice: "10000.0000",
    discountAmount: "0.0000",
    taxCodeId: null,
    netAmount: "10000.0000",
    taxAmount: "0.0000",
    taxSnapshot: null,
    batchId: null,
    serialIds: null,
    issueUnitCost: null,
    issueValue: null,
    focReasonCode: null,
    note: null,
    isDeferred: false,
    deferralScheduleId: null,
    ...overrides,
  };
}

/** The fresh invoice service with the posting spy + the routing mock
 * (the direct-construction shape; the ZATCA arm stubbed stamp-less). */
function newInvoiceService() {
  const audit = { record: vi.fn() };
  const post = vi.fn();
  const posting = { post };
  const numbering = { reserve: vi.fn().mockResolvedValue({ number: "SAL-2026-000042" }), bind: vi.fn() };
  const resolver = { resolveOne: vi.fn() };
  const deferralRouting = {
    authorForLine: vi.fn(),
    activateLinkedSchedules: vi.fn(),
    deferredCreditLeg: vi.fn(),
  };
  const zatca = { stampForPost: vi.fn().mockResolvedValue(null) };
  const service = new SalesInvoiceService(
    audit as never,
    posting as never,
    numbering as never,
    resolver as never,
    zatca as never,
    deferralRouting as never,
  );
  return { audit, post, numbering, deferralRouting, service };
}

beforeEach(() => {
  vi.clearAllMocks();
  // The standing defaults: a base-currency tenant, an entitled tenant,
  // no settings overrides, the purposes mapped, no tax lines, an
  // ALLOWing credit check.
  readSettingMock.mockResolvedValue(undefined);
  invoicedQtyMock.mockResolvedValue(new Map());
  requireCustomerMock.mockResolvedValue({
    id: CUSTOMER_ID,
    code: "CUST-001",
    name: "Fixture Customer",
    nameAr: null,
    kind: "CUSTOMER",
    creditTermId: null,
    creditLimit: null,
    priceListId: null,
    status: "ACTIVE",
    creditScoreClass: null,
  });
  resolveTaxMock.mockResolvedValue({ lines: [], totalTax: "0.0000", summaryGroups: [] });
  runCreditCheckMock.mockResolvedValue({
    posture: "allow",
    partnerId: CUSTOMER_ID,
    openBalance: "0.0000",
    documentAmount: "12000.0000",
    limit: null,
    wouldExceed: false,
    overdueCount: 0,
    decision: "ALLOW",
    math: "no limit — allow by shape",
  });
  findPurposeMock.mockImplementation(async (purposeKey: string) =>
    purposeKey === "DEFERRED_REVENUE"
      ? { id: "p1", purposeKey, accountId: DEFERRED_ACCOUNT, activeFrom: "2026-01-01", activeTo: null }
      : { id: "p2", purposeKey, accountId: REVENUE_ACCOUNT, activeFrom: "2026-01-01", activeTo: null },
  );
  findItemMock.mockResolvedValue(undefined);
  findBranchMock.mockResolvedValue(undefined);
  entitlementsMock.mockResolvedValue([
    { id: "e1", tenantId: "68000000-0000-4000-8000-0000000000t1", featureKey: ACCOUNTING_ACCRUAL_ENGINE_FLAG, source: "plan", expiresAt: null },
  ]);
});

// -- (i) THE POSTING INTEGRATION (D-04: the standing engine, never a forked path) --

describe("PHASE-068 W-321 (i) — the posting integration (CR deferred-liability, not revenue)", () => {
  it("a deferred line's net posts CR the DEFERRED_REVENUE liability — never the revenue account — and the linked schedule ACTIVATES in the same act", async () => {
    const { service, post, deferralRouting } = newInvoiceService();
    deferralRouting.deferredCreditLeg.mockReturnValue({
      purpose: "DEFERRED_REVENUE",
      direction: "CREDIT",
      amount: "10000.0000",
      memo: { en: "Deferred revenue — invoice …", ar: "إيراد مؤجل — فاتورة …" },
    });
    // The invoice row: APPROVED, credit-kind, no warehouse (a service
    // invoice — no COGS arm), no tax codes.
    let posted = false;
    findInvoiceMock.mockImplementation(async () =>
      invoiceRow(posted ? { status: "POSTED", invoiceNo: "SAL-2026-000042", postedAt: "2026-01-15T10:00:00.000Z" } : {}),
    );
    updateStatusMock.mockImplementation(async () => {
      posted = true;
    });
    listLinesMock.mockResolvedValue([
      invoiceLineRow({ isDeferred: true, deferralScheduleId: SCHEDULE_ID }),
      invoiceLineRow({ id: LINE_2, lineNo: 2, netAmount: "2000.0000", unitPrice: "2000.0000" }),
    ]);
    post.mockResolvedValue({ journalEntryId: JOURNAL_ID, entryNo: "JE-2026-000103", idempotentReplay: false, status: "POSTED" });

    const result = await service.post(INVOICE_ID, AUTHOR);

    // ONE post through the standing engine (D-04): the invoice's own
    // sales_invoice:post entry.
    expect(post).toHaveBeenCalledTimes(1);
    const spec = post.mock.calls[0]![0] as {
      source: { docType: string; operation: string };
      lines: { purpose?: string; accountId?: string; direction: string; amount: string; partnerId?: string }[];
    };
    expect(spec.source).toEqual({ docType: "sales_invoice", docId: INVOICE_ID, operation: "post" });

    // The AR debit carries the FULL gross (the settlement is unchanged).
    const ar = spec.lines.find((line) => line.purpose === "AR_CONTROL");
    expect(ar).toMatchObject({ direction: "DEBIT", amount: "12000.0000" });

    // THE DEFERRED ROUTING: the liability leg carries the deferred line's
    // net — the J-DEF shape (neither partner nor project rides it).
    const deferred = spec.lines.find((line) => line.purpose === "DEFERRED_REVENUE");
    expect(deferred).toMatchObject({ direction: "CREDIT", amount: "10000.0000" });
    expect(deferred!.partnerId).toBeUndefined();
    expect(deferred!.accountId).toBeUndefined();

    // The revenue leg carries ONLY the non-deferred line's net (2,000 —
    // the deferred 10,000 NEVER reaches the revenue account, even though
    // both lines target the SAME account).
    const revenue = spec.lines.filter(
      (line) => line.accountId === REVENUE_ACCOUNT && line.direction === "CREDIT",
    );
    expect(revenue).toHaveLength(1);
    expect(revenue[0]!.amount).toBe("2000.0000");

    // The journal balances: Σ credits = the AR debit.
    const credits = spec.lines
      .filter((line) => line.direction === "CREDIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    expect(credits).toBe(12000);

    // THE RELEASE PLANE OPENS: the linked schedule activates in the
    // same UoW (the standing engine's period-run owns the release
    // journals from here — never re-proven here).
    expect(deferralRouting.activateLinkedSchedules).toHaveBeenCalledTimes(1);
    expect(deferralRouting.activateLinkedSchedules).toHaveBeenCalledWith(AUTHOR, [
      expect.objectContaining({ lineNo: 1, isDeferred: true, deferralScheduleId: SCHEDULE_ID }),
    ]);

    expect(result.invoice.status).toBe("POSTED");
    expect(result.journalEntryId).toBe(JOURNAL_ID);
  });

  it("a non-deferred invoice posts EXACTLY as before — no deferred leg, no activation, no routing calls", async () => {
    const { service, post, deferralRouting } = newInvoiceService();
    let posted = false;
    findInvoiceMock.mockImplementation(async () =>
      invoiceRow(posted ? { status: "POSTED", invoiceNo: "SAL-2026-000043", postedAt: "2026-01-15T10:00:00.000Z" } : {}),
    );
    updateStatusMock.mockImplementation(async () => {
      posted = true;
    });
    listLinesMock.mockResolvedValue([
      invoiceLineRow({}),
      invoiceLineRow({ id: LINE_2, lineNo: 2, netAmount: "2000.0000", unitPrice: "2000.0000" }),
    ]);
    post.mockResolvedValue({ journalEntryId: JOURNAL_ID, entryNo: "JE-2026-000104", idempotentReplay: false, status: "POSTED" });

    await service.post(INVOICE_ID, AUTHOR);

    const spec = post.mock.calls[0]![0] as {
      lines: { purpose?: string; accountId?: string; direction: string; amount: string }[];
    };
    expect(spec.lines.find((line) => line.purpose === "DEFERRED_REVENUE")).toBeUndefined();
    // The revenue leg carries BOTH nets (the ordinary fold, unchanged).
    const revenue = spec.lines.filter(
      (line) => line.accountId === REVENUE_ACCOUNT && line.direction === "CREDIT",
    );
    expect(revenue).toHaveLength(1);
    expect(revenue[0]!.amount).toBe("12000.0000");
    expect(deferralRouting.deferredCreditLeg).not.toHaveBeenCalled();
    expect(deferralRouting.activateLinkedSchedules).not.toHaveBeenCalled();
  });

  it("a deferred ITEM line leaves the SALES_REVENUE/SERVICE_REVENUE purpose fold entirely (the deferred net never aggregates there)", async () => {
    const { service, post, deferralRouting } = newInvoiceService();
    deferralRouting.deferredCreditLeg.mockReturnValue({
      purpose: "DEFERRED_REVENUE",
      direction: "CREDIT",
      amount: "12000.0000",
      memo: { en: "…", ar: "…" },
    });
    let posted = false;
    findInvoiceMock.mockImplementation(async () =>
      invoiceRow(posted ? { status: "POSTED", invoiceNo: "SAL-2026-000044", postedAt: "2026-01-15T10:00:00.000Z" } : {}),
    );
    updateStatusMock.mockImplementation(async () => {
      posted = true;
    });
    listLinesMock.mockResolvedValue([
      invoiceLineRow({ itemId: "68000000-0000-4000-8000-00000000it01", accountId: null, isDeferred: true, deferralScheduleId: SCHEDULE_ID }),
    ]);
    post.mockResolvedValue({ journalEntryId: JOURNAL_ID, entryNo: "JE-2026-000105", idempotentReplay: false, status: "POSTED" });

    await service.post(INVOICE_ID, AUTHOR);
    const spec = post.mock.calls[0]![0] as {
      lines: { purpose?: string; direction: string; amount: string }[];
    };
    // No revenue-purpose leg at all: the only item line is deferred.
    expect(spec.lines.find((line) => line.purpose === "SALES_REVENUE")).toBeUndefined();
    expect(spec.lines.find((line) => line.purpose === "DEFERRED_REVENUE")).toMatchObject({
      direction: "CREDIT",
      amount: "12000.0000",
    });
  });

  it("an unwired routing seam refuses a deferred line typed (never a silent revenue posting)", async () => {
    const audit = { record: vi.fn() };
    const post = vi.fn();
    const service = new SalesInvoiceService(
      audit as never,
      { post } as never,
      { reserve: vi.fn().mockResolvedValue({ number: "SAL-1" }), bind: vi.fn() } as never,
      { resolveOne: vi.fn() } as never,
    );
    findInvoiceMock.mockResolvedValue(invoiceRow());
    listLinesMock.mockResolvedValue([invoiceLineRow({ isDeferred: true, deferralScheduleId: SCHEDULE_ID })]);
    await expect(service.post(INVOICE_ID, AUTHOR)).rejects.toThrow(InvoiceLineInvalidError);
    expect(post).not.toHaveBeenCalled();
  });
});

// -- (ii) THE SCHEDULE LINKAGE (the create act stamps the 0267 §4 pair) --------------

describe("PHASE-068 W-321 (ii) — the schedule linkage (the create act)", () => {
  function deferredCreateInput() {
    return {
      actorId: AUTHOR,
      branchId: BRANCH_ID,
      customerId: CUSTOMER_ID,
      salesRepId: null,
      kind: "CREDIT" as const,
      invoiceDate: "2026-01-15",
      dueDate: null,
      currencyCode: "SAR",
      exchangeRate: null,
      orderId: null,
      deliveryId: null,
      warehouseId: null,
      cashAccountId: null,
      note: null,
      noteAr: null,
      lines: [
        {
          itemId: null,
          accountId: REVENUE_ACCOUNT,
          deliveryLineId: null,
          description: "the annual support subscription",
          descriptionAr: null,
          qty: "1",
          unitPrice: "10000.0000",
          discountAmount: null,
          taxCodeId: null,
          batchId: null,
          serialIds: null,
          note: null,
          isDeferred: true,
          deferral: {
            rule: "RATABLY_OVER_PERIODS",
            startDate: "2026-02-01",
            endDate: "2026-04-30",
          },
        },
        {
          itemId: null,
          accountId: REVENUE_ACCOUNT,
          deliveryLineId: null,
          description: "the setup fee",
          descriptionAr: null,
          qty: "1",
          unitPrice: "2000.0000",
          discountAmount: null,
          taxCodeId: null,
          batchId: null,
          serialIds: null,
          note: null,
        },
      ],
    };
  }

  it("the flagged line authors its linked DEFERRED_REVENUE schedule (amount = THE LINE'S NET, the terms, the account pair) and stamps the 0267 §4 pair in the same write", async () => {
    const { service, deferralRouting } = newInvoiceService();
    deferralRouting.authorForLine.mockResolvedValue({ scheduleId: SCHEDULE_ID });
    insertInvoiceMock.mockImplementation(async (input: { id?: string }) =>
      invoiceRow({ id: input.id ?? INVOICE_ID, status: "DRAFT" }),
    );

    await service.create(deferredCreateInput());

    // The authoring call: amount = the line's NET (10,000 — qty × price),
    // the terms + the invoice's currency + the base, the pre-generated
    // line id the schedule's source link binds to.
    expect(deferralRouting.authorForLine).toHaveBeenCalledTimes(1);
    const call = deferralRouting.authorForLine.mock.calls[0]![0];
    expect(call.netAmount).toBe("10000.0000");
    expect(call.lineNo).toBe(1);
    expect(call.currencyCode).toBe("SAR");
    expect(call.baseCurrency).toBe("SAR");
    expect(call.terms).toEqual({ rule: "RATABLY_OVER_PERIODS", startDate: "2026-02-01", endDate: "2026-04-30" });
    expect(call.itemId).toBeNull();
    expect(call.accountId).toBe(REVENUE_ACCOUNT);
    expect(call.invoiceId).toBe(insertInvoiceMock.mock.calls[0]![0].id);

    // THE STAMP: the line lands with the pre-generated id + the flag +
    // the linked schedule; the ordinary line lands untouched.
    const payload = insertInvoiceMock.mock.calls[0]![0];
    expect(payload.lines[0]).toMatchObject({
      isDeferred: true,
      deferralScheduleId: SCHEDULE_ID,
    });
    expect(payload.lines[0]!.id).toBe(call.lineId);
    expect(payload.lines[1]).not.toHaveProperty("isDeferred");
    expect(payload.lines[1]).not.toHaveProperty("deferralScheduleId");
  });

  it("the flag without terms refuses typed with ZERO residue (no schedule authored, no invoice inserted)", async () => {
    const { service, deferralRouting } = newInvoiceService();
    const input = deferredCreateInput();
    (input.lines[0] as { deferral?: unknown }).deferral = undefined;
    await expect(service.create(input)).rejects.toThrow(InvoiceLineInvalidError);
    expect(deferralRouting.authorForLine).not.toHaveBeenCalled();
    expect(insertInvoiceMock).not.toHaveBeenCalled();
  });
});

// -- (iii) THE AUTHORING SERVICE (the floors + the schedule payload) -------------------

describe("PHASE-068 W-321 (iii) — the routing service's authoring floors", () => {
  function newRouting() {
    const create = vi.fn().mockResolvedValue({
      schedule: {
        id: SCHEDULE_ID,
        code: `DEF-${LINE_1}`,
        status: "DRAFT",
      },
    });
    const get = vi.fn();
    const activate = vi.fn();
    const routing = new SalesDeferralRoutingService({ create, get, activate } as never);
    return { routing, create, get, activate };
  }

  function authorInput(overrides?: Record<string, unknown>) {
    return {
      actorId: AUTHOR,
      invoiceId: INVOICE_ID,
      lineId: LINE_1,
      lineNo: 1,
      itemId: null,
      accountId: REVENUE_ACCOUNT,
      netAmount: "10000.0000",
      currencyCode: "SAR",
      baseCurrency: "SAR",
      terms: { rule: "RATABLY_OVER_PERIODS", startDate: "2026-02-01", endDate: "2026-04-30" },
      ...overrides,
    };
  }

  it("authors the schedule through the STANDING AllocationScheduleService — kind DEFERRED_REVENUE, amount = the line's net, the line-id source link, the liability → revenue account pair", async () => {
    const { routing, create } = newRouting();
    const { scheduleId } = await routing.authorForLine(authorInput());
    expect(scheduleId).toBe(SCHEDULE_ID);
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0]![0]).toBe(AUTHOR);
    expect(create.mock.calls[0]![1]).toMatchObject({
      code: `DEF-${LINE_1}`,
      sourceDocType: "SALES_INVOICE_LINE",
      sourceDocId: LINE_1,
      scheduleKind: "DEFERRED_REVENUE",
      rule: "RATABLY_OVER_PERIODS",
      amount: "10000.0000",
      startDate: "2026-02-01",
      endDate: "2026-04-30",
      currencyCode: "SAR",
      debitAccountId: DEFERRED_ACCOUNT,
      creditAccountId: REVENUE_ACCOUNT,
    });
  });

  it("an ITEM line's release credits its own revenue purpose (SERVICE items → SERVICE_REVENUE; goods → SALES_REVENUE) — the account the non-deferred posting would have credited", async () => {
    const { routing, create } = newRouting();
    findItemMock.mockResolvedValue({
      id: "68000000-0000-4000-8000-00000000it01",
      sku: "SVC-001",
      name: "the support subscription",
      nameAr: null,
      kind: "SERVICE",
      uomId: "68000000-0000-4000-8000-00000000u01",
      categoryId: null,
      taxCodeId: null,
      costingMethod: "WAC",
      trackBatch: false,
      trackSerial: false,
      trackImei: false,
      hasExpiry: false,
      shelfLifeDays: null,
      reorderLevel: null,
      reorderQty: null,
      basePrice: null,
      status: "ACTIVE",
      deletedAt: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      version: 1,
    });
    await routing.authorForLine(
      authorInput({ itemId: "68000000-0000-4000-8000-00000000it01", accountId: null }),
    );
    const payload = create.mock.calls[0]![1];
    expect(payload.debitAccountId).toBe(DEFERRED_ACCOUNT);
    expect(payload.creditAccountId).toBe(REVENUE_ACCOUNT); // the mocked SALES_REVENUE/SERVICE_REVENUE mapping
    // The purpose lookup rode the item's OWN kind.
    expect(findItemMock).toHaveBeenCalledWith("68000000-0000-4000-8000-00000000it01");
  });

  it("THE FAMILY ENTITLEMENT GATE: a tenant without accounting.accrual_engine never authors a deferral", async () => {
    const { routing, create } = newRouting();
    entitlementsMock.mockResolvedValue([
      { id: "e1", tenantId: "68000000-0000-4000-8000-0000000000t1", featureKey: "some.other_feature", source: "plan", expiresAt: null },
    ]);
    await expect(routing.authorForLine(authorInput())).rejects.toThrow(FeatureNotEntitledError);
    expect(create).not.toHaveBeenCalled();
  });

  it("THE BASE-CURRENCY LAW: a foreign-currency deferred line refuses typed at authoring (never a stranded unreleaseable liability)", async () => {
    const { routing, create } = newRouting();
    await expect(
      routing.authorForLine(authorInput({ currencyCode: "USD" })),
    ).rejects.toThrow(InvoiceLineInvalidError);
    expect(create).not.toHaveBeenCalled();
  });

  it("the purpose mappings resolve fail-closed (PURPOSE_NOT_MAPPED — the J-DEF convention)", async () => {
    const { routing, create } = newRouting();
    findPurposeMock.mockResolvedValue(undefined);
    await expect(routing.authorForLine(authorInput())).rejects.toThrow(PostingError);
    expect(create).not.toHaveBeenCalled();
  });

  it("the deferred credit leg's own shape (the J-DEF law: neither partner nor project rides the deferred leg)", () => {
    const { routing } = newRouting();
    const leg = routing.deferredCreditLeg({ invoiceNo: "SAL-2026-000042", invoiceId: INVOICE_ID, amount: "10000.0000" });
    expect(leg).toEqual({
      purpose: "DEFERRED_REVENUE",
      direction: "CREDIT",
      amount: "10000.0000",
      memo: { en: "Deferred revenue — invoice SAL-2026-000042", ar: "إيراد مؤجل — فاتورة SAL-2026-000042" },
    });
    expect((leg as { partnerId?: unknown }).partnerId).toBeUndefined();
    expect((leg as { projectId?: unknown }).projectId).toBeUndefined();
    // The invoice-numberless shape (a DRAFT posting window) degrades to the id, never a blank memo.
    const bare = routing.deferredCreditLeg({ invoiceNo: null, invoiceId: INVOICE_ID, amount: "1.0000" });
    expect(bare.memo.en).toContain(INVOICE_ID);
  });
});

// -- (iv) THE ACTIVATION FLOORS --------------------------------------------------------

describe("PHASE-068 W-321 (iv) — the post-time activation floors", () => {
  function newRouting() {
    const create = vi.fn();
    const get = vi.fn();
    const activate = vi.fn();
    const routing = new SalesDeferralRoutingService({ create, get, activate } as never);
    return { routing, get, activate };
  }

  const linkedLines = [
    { lineNo: 1, isDeferred: true, deferralScheduleId: SCHEDULE_ID },
    { lineNo: 2, isDeferred: false, deferralScheduleId: null },
  ];

  it("activates the DRAFT linked schedule (the release plane opens); an already-ACTIVE schedule is the idempotent belt (no double activation)", async () => {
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

  it("a terminal linked schedule refuses the post typed (an unreleaseable liability never lands) + THE LINKAGE INVARIANT (a deferred line without its stamped link)", async () => {
    const { routing, get, activate } = newRouting();
    get.mockResolvedValue({ schedule: { id: SCHEDULE_ID, status: "RETIRED" }, lines: [] });
    await expect(routing.activateLinkedSchedules(AUTHOR, linkedLines)).rejects.toThrow(
      ScheduleStatusInvalidError,
    );
    expect(activate).not.toHaveBeenCalled();

    await expect(
      routing.activateLinkedSchedules(AUTHOR, [
        { lineNo: 1, isDeferred: true, deferralScheduleId: null },
      ]),
    ).rejects.toThrow(InvoiceLineInvalidError);
  });
});

// -- (v) THE ROUTE REGISTRATION + THE STANDING COUNT PIN -------------------------------

describe("PHASE-068 W-321 (v) — the route registration + the standing count pin", () => {
  it("the liability balances read rides accounting.allocation.read; the W-320 allocation family is untouched (still its own nine)", () => {
    const deferred = ROUTE_PERMISSIONS.filter((rule) => rule.path === "/api/v1/accounting/deferred-balances");
    expect(deferred).toHaveLength(1);
    expect(deferred[0]).toEqual({
      method: "GET",
      path: "/api/v1/accounting/deferred-balances",
      permission: "accounting.allocation.read",
    });
    const allocation = ROUTE_PERMISSIONS.filter((rule) =>
      rule.path.startsWith("/api/v1/accounting/allocation-"),
    );
    expect(allocation).toHaveLength(9);
  });

  it("ROUTE_PERMISSIONS 1,983 (this wave's band)", () => {
    expect(ROUTE_PERMISSIONS).toHaveLength(2_024); // PHASE-068 (W-328 — T-10, dated 2026-12-21): 2,020 → 2,024 — the IFRS-15 contract-balances family's FOUR routes (POST /api/v1/sales/contract-balance-runs — THE DERIVATION RUN [the bounded per-tenant computation at an as-of date: recognized = Σ the obligation schedules' POSTED slices through the as-of period {the W-322 REVENUE_RECOGNITION grids + the W-321 DEFERRED_REVENUE release grids — the L2-17 liability class's direct substrate} · billed = Σ the contract's POSTED invoices' net through the as-of date {the crm cluster's own billed fold, consumed read-only} · CONTRACT_ASSET recognized > billed {L2-14} · CONTRACT_LIABILITY billed > recognized {L2-17} · the zero case stamps NOTHING; the append-only computation stamps D-03 — the register IS the history, the reads idempotent per (contract, as-of); the D-15 048 progress certificates honored through the W-322 reconcileProgressCertificate hook — the output-method consistency L2-15, a disagreement the typed fail-closed refusal] on accounting.schedules.post + GET /api/v1/sales/contract-balances — THE BALANCE REGISTER BOARD + GET /contract-balances/:contractId — THE DERIVATION HISTORY WALK + GET /api/v1/sales/rpo-disclosure — THE RPO DISCLOSURE READ [the transaction price allocated to unsatisfied obligations with expected timing] on sales.contract-balances.read; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-327 — T-09, dated 2026-12-21): 2,014 → 2,020 — the subscription-depth family's SIX routes (POST /api/v1/sales/usage-events — THE METERED-USAGE INGESTION ACT [an UNRATED event lands: contract + the metered fee item + the event timestamp + the quantity/unit pair; NO price ever rides the event — an event can never self-rate] + GET /api/v1/sales/usage-events — THE REGISTER BOARD + THE UNRATED QUEUE [every UNRATED row its honest reason: awaiting the covering period's billing run · the covering plan line UNPRICED {the HOURLY amount-NULL shape} · no plan line covers the event · the covering line already INVOICED — late usage never re-rates a posted period] + GET /usage-events/:id — THE EVENT READ [the rated shape — the rated-line link + rated_at — or its queue reason] on sales.usage.manage · POST /api/v1/sales/contracts/:id/escalation — THE ESCALATION AUTHORING [one effective-dated clause per contract — FIXED_STEP a % or absolute step at each ANNUAL anniversary or PERIOD boundary · INDEXED the sourced user-supplied factor, never a fabricated index number; the act re-prices the PLANNED tail future-only, posted INVOICED history never rewritten — the D-05 law] + GET /contracts/:id/escalation — THE CLAUSE READ [the stored clause + the priced tail fold] + POST /api/v1/sales/contracts/:id/renew-with-repricing — THE RENEWAL WITH REPRICING [the shipped RENEWED contract-copy flow EXTENDED: the copy's prices = the old term's × the escalation ladder at the new term's start; the original's posted history untouched; the reprice-without-clause the TYPED refusal — never a guessed factor] on sales.subscriptions.manage; every route on the family flag sales.subscriptions_depth; THE RATING ACT itself rides the scheduled invoice's billing run [the plan's own binding: the run's due PLANNED schedule entry IS the priced plan line, its amount the unit price, the rated amount = quantity × the line's unit price; unrated usage queues, never a guess — D-07/BR-120; the audit events on every rating act]) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-326 — T-08, dated 2026-12-21): 2,004 → 2,014 — the customer standing-order family's TEN routes (POST /api/v1/sales/standing-orders — THE AUTHORING ACT [the register lands DRAFT: customer + the order template lines + cycle + the validity window + THE MAX-COMMITMENT CAP + price_locked + currency; the next-release cursor through the house clipped-calendar law — the W-325 recurring-cycle domain REUSED, never duplicated; the standing number STO- through the numbering reserve, the blanket BLK- mirror] + GET /api/v1/sales/standing-orders — THE REGISTER BOARD [the commitment-cap console walk] + GET /standing-orders/:id — the standing-order read [the register row + the commitment fold: the released + the remaining headroom] + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE [the suspend act] + POST /:id/resume + POST /:id/close — THE CLOSED TERMINAL [the expire act — the blanket close mirror, an UPDATE never a delete, D-03] + POST /:id/retire — THE RETIRED TERMINAL [D-03] + POST /:id/release — THE SINGLE-ORDER RELEASE RUN [the due periods fired THROUGH THE STANDARD ORDER AUTHORING SERVICE — SalesOrderService.create, a DRAFT that then follows the normal submit/approve/issue chain {the official SOR- number mints at issue, BR-029}; the replay's standing cursor the graceful SKIPPED verdict naming the released commitment; the over-release the TYPED rejection with the remaining headroom] + POST /api/v1/sales/standing-order-releases — THE TENANT SWEEP [the catch-up fires every missed period in order, each exactly once — the (standing order, period_key) idempotency via the register's OWN cursor binding {last_release_period_key + the GUARDED RELEASE CLAIM, the blanket releaseBlanketCommitment race-floor mirror}; the concurrent double-fire the loser's graceful skip {its draft discarded by the per-period SAVEPOINT, zero residue}; one order's over-release refusal never aborts the sweep — the headroom lands on that order's verdict board]) — every route on the family key sales.standing-orders.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-325 — T-07, dated 2026-12-21): 1,994 → 2,004 — the recurring-invoice family's TEN routes (POST /api/v1/sales/recurring-invoices — THE AUTHORING ACT [the register lands DRAFT: customer + lines payload {the same line shape the invoice authoring consumes, minus the one-shot links} + cycle + validity + currency; the next_run cursor through the house clipped-calendar law] + GET /api/v1/sales/recurring-invoices — THE REGISTER BOARD + GET /:id — the template read + its run history + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE + POST /:id/resume + POST /:id/retire — THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + POST /:id/run — THE SINGLE-TEMPLATE RUN [the due periods fired THROUGH THE STANDARD AUTHORING SERVICE — a DRAFT that then follows the normal posting/approval chain; the replay's standing rows the graceful SKIPPED verdicts naming their invoices] + POST /api/v1/sales/recurring-invoice-runs — THE TENANT SWEEP [the catch-up loop fires every missed period in order, each exactly once — the (template, period_key) idempotency via the runs-table partial unique uq_recurring_invoice_runs_tenant_period, one row per (template, period) EVER, the contract_invoices precedent generalized; the concurrent double-fire the constraint violation → the graceful skip; FAILED runs record the typed error + the cursor advances] + GET /api/v1/sales/recurring-invoice-runs — THE RUNS BOARD [the append-only ledger walk]) — every route on the family key sales.recurring.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-324 — T-06, dated 2026-12-21): 1,987 → 1,994 — the accrual auto-reversal family's SEVEN routes (POST /api/v1/accounting/accruals — THE ACCRUAL-TEMPLATE AUTHORING ACT [a standing recurring_journals row carrying the 0267 §3 pair columns: reversal_mode AT_CLOSE + accrual_kind + the MONTHLY cadence + the balanced template lines — Σ DR = Σ CR, the mirror law's own floor] on accounting.accruals.manage + GET /api/v1/accounting/accruals — THE ACCRUAL REGISTER BOARD [the AT_CLOSE template walk + the pair state] + GET /api/v1/accounting/accruals/close-checklist — THE CLOSE-CHECKLIST SECTION READ [§2.9's «what released, what remains, what reverses tomorrow» fold: the pending templates · the generated accruals {DRAFT · awaiting approval · posted} · the reversals scheduled for tomorrow's period + the overdue catch-up] on accounting.allocation.read + POST /api/v1/accounting/accruals/:id/generate — THE PER-TEMPLATE ACCRUE-AT-CLOSE ACT [the accrual DRAFT through the standing recurring machinery; it then rides the EXISTING approval path from DRAFT — the standing submit → approve → post lifecycle, never re-implemented; the replay the typed BR-119 rejection] + POST /api/v1/accounting/accrual-runs — THE CLOSE-RUN SWEEP [every ACTIVE AT_CLOSE template due in the period generates its accrual DRAFT exactly once — the {template, period} idempotence scan + the next-run claim; the concurrent double-fire the graceful skip, the contract_invoices pattern] + POST /api/v1/accounting/accruals/:id/reverse — THE PER-TEMPLATE PERIOD-START REVERSAL ACT [the exact mirror of the prior-period accrual — debits ↔ credits, Σ DR = Σ CR — posted at the first day of the run period through the standing engine, D-04; the replay + the orphan the typed BR-119 rejections] + POST /api/v1/accounting/accrual-reversal-runs — THE PERIOD-START REVERSAL RUN [every owed reversal posts exactly once paired with its POSTED accrual — the engine's INV-013 source key `recurring_journal:{template}:reverse_{period}` the leg's own exactly-once record; the missed pairs stay caught by the through-history scan, never stranded; the fresh orphans listed blocked] on accounting.schedules.post; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-323 — T-05, dated 2026-12-21): 1,986 → 1,987 — the prepaid-expense family's ONE route (GET /api/v1/accounting/prepaid-balances — THE PER-SUPPLIER COVERAGE BALANCE FOLD: the prepaid balance Σ scheduled − Σ amortized + the amortized-to-date + the remaining grid, the tie Σ amortized + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law], on accounting.allocation.read + the family flag accounting.accrual_engine; the prepaid authoring rides the standing supplier-invoice line fields — no new authoring route; the posting routing DR prepaid-asset through the standing engine at supplier-invoice post + the amortization slices DR expense / CR prepaid per period through the W-320 period-run — D-04, no route of their own) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-322 — T-04, dated 2026-12-21): 1,983 → 1,986 — the IFRS-15 five-step recognition family's THREE routes (POST /api/v1/accounting/revenue-recognition — THE FIVE-STEP AUTHORING ACT [step 1 the contract link floored real · step 2 the obligation-labeled grid lines, the over-time window itself the single obligation on the ratably rule · step 3 the transaction price · step 4 the weights — Σ the slices = the price EXACTLY the completeness law · step 5 the standing period-run posts DR the contract-asset/unearned clearing position / CR revenue, D-04 — the act computes and never posts] on accounting.schedules.manage + GET /api/v1/accounting/revenue-recognition — THE RECOGNITION BOARD [the REVENUE_RECOGNITION register rows + the per-schedule step-5 fold, the tie re-proven per row] + GET /api/v1/accounting/revenue-recognition/:id — THE FIVE-STEP READ with the D-15 048 progress-certificate reconciliation hook [the L2-15 output-method consistency, parallel-safe] on accounting.allocation.read; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-321 — T-03, dated 2026-12-21): 1,982 → 1,983 — the deferred-revenue family's ONE route (GET /api/v1/accounting/deferred-balances — THE PER-CUSTOMER/CONTRACT LIABILITY BALANCE FOLD: the deferred balance Σ scheduled − Σ released + the released-to-date + the remaining grid, the tie Σ released + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law]; the §2.2 liability balance report's + the W-330 board's + the W-331 deferred-prepaid-balances contract's own data plane, on accounting.allocation.read + the family flag accounting.accrual_engine; the deferral authoring rides the standing invoice-line fields — no new authoring route; the posting routing CR deferred-liability through the standing engine, D-04) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-320 — T-02, dated 2026-12-21): 1,973 → 1,982 — the allocation-schedule engine family's nine routes (THE AUTHORING ACT [the register row + the generated period grid — the completeness law Σ grid = amount EXACTLY] + THE SCHEDULE BOARD + the row read + the folded progress read on accounting.allocation.read · THE ACTIVATION GATE + THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + THE FUTURE-ONLY AMENDMENT [BR-118/D-05 — the effective period strictly after the posted-through cursor; the posted grid immutable; the amendment posts nothing itself] on accounting.schedules.manage · THE PER-SCHEDULE PERIOD ACT [the release slice through the standing PostingService, D-04; the replay the BR-117 typed rejection] + THE PERIOD-RUN TRIGGER [the tenant + period sweep, each due slice exactly once, the concurrent double-fire the graceful skip] on accounting.schedules.post; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows
  });
});
