import { beforeEach, describe, expect, it, vi } from "vitest";

import { PosReceiptService } from "../application/receipt-service";
import * as salesStore from "../../sales/infrastructure/sales.store";
import * as posStore from "../infrastructure/pos.store";
import * as taxStore from "../../tax/infrastructure/tax.store";
import * as zatcaStore from "../../tax/infrastructure/zatca.store";
import * as tenancyStore from "../../tenancy/infrastructure/tenancy.store";

/**
 * PHASE-063 (W-235 — T-05, DF-03): THE POS RECEIPT'S TAFQEET SEAM — the
 * plan's own receipts surface (المبلغ كتابةً on the thermal roll), the
 * server-side payload enrichment every receipt path consumes (the web
 * preview iframe · the browser print · the ESC/POS raw bytes — ONE data
 * path). The store reads are the mocked seam's own resolved values:
 *
 * - THE FLAG GATE: localization.tafqeet (default-ON, the tenant
 *   off-switch) — an unflagged tenant renders NO line.
 * - THE FAIL-CLOSED DOCUMENT BOUNDARY: an unmapped base currency
 *   renders NO line (never a guessed unit), the receipt NEVER breaks.
 * - THE REVIEW RIDER: the honest pending notice rides while the W-234
 *   sign-off record is PENDING.
 */

const INVOICE_ID = "018f8000-0000-7000-8000-0000000000i1";

/** The own-tenant base-currency read's controllable seam (the ambient
 * tenant context's tx.execute — the integrations module's own reader
 * pattern the receipt seam mirrors). */
const tenantExecute = vi.hoisted(() =>
  vi.fn().mockResolvedValue({ rows: [{ baseCurrency: "SAR" }] }),
);

function invoiceRow(overrides: Partial<salesStore.SalesInvoiceRow> = {}): salesStore.SalesInvoiceRow {
  return {
    id: INVOICE_ID,
    branchId: "b1",
    customerId: "c1",
    salesRepId: null,
    kind: "WITH_GOODS",
    invoiceNo: "POS-2026-000123",
    invoiceDate: "2026-12-15",
    dueDate: "2026-12-15",
    currencyCode: "SAR",
    exchangeRate: null,
    orderId: null,
    deliveryId: null,
    warehouseId: null,
    cashAccountId: null,
    status: "POSTED",
    totalNet: "6.0400",
    totalTax: "0.0000",
    totalGross: "6.0400",
    cogsValue: "0.0000",
    taxSummary: null,
    creditCheck: null,
    note: null,
    noteAr: null,
    createdBy: null,
    approvedBy: null,
    postedJournalId: null,
    postedCogsJournalId: null,
    channel: "POS",
    posTerminalId: null,
    orderType: null,
    posTableId: null,
    offlineReceiptNo: null,
    tenders: [],
    salesChannelId: null,
    jobCardId: null,
    vehicleId: null,
    contractId: null,
    serviceOrderId: null,
    projectId: null,
    claimRef: null,
    postedAt: "2026-12-15T10:00:00Z",
    zatcaDeviceId: null,
    icv: null,
    previousInvoiceHash: null,
    invoiceHash: null,
    invoiceHashVersion: null,
    qrPayload: null,
    classification: "SIMPLIFIED",
    ...overrides,
  };
}

vi.mock("../../sales/infrastructure/sales.store", () => ({
  findSalesInvoiceById: vi.fn(),
  listSalesInvoiceLines: vi.fn().mockResolvedValue([]),
}));

vi.mock("../infrastructure/pos.store", () => ({
  findTerminalById: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../../tax/infrastructure/tax.store", () => ({
  findTaxRegistrationByCountry: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../../tax/infrastructure/zatca.store", () => ({
  listZatcaDevices: vi.fn().mockResolvedValue([]),
}));

vi.mock("../../tax/application/zatca/qr-renderer", () => ({
  qrDataUri: vi.fn().mockResolvedValue("data:image/png;base64,qr"),
}));

vi.mock("../../tenancy/infrastructure/tenancy.store", () => ({
  tenantActiveEntitlements: vi.fn().mockResolvedValue([
    { id: "e1", tenantId: "018f8000-0000-7000-8000-0000000000b", featureKey: "localization.tafqeet", source: "plan", expiresAt: null },
  ]),
}));

vi.mock("../../../infra/db/tenant-context", () => ({
  requireTenantContext: () => ({
    tenantId: "018f8000-0000-7000-8000-0000000000b",
    tx: { execute: tenantExecute },
  }),
}));

const salesMock = vi.mocked(salesStore);
const posMock = vi.mocked(posStore);
const taxMock = vi.mocked(taxStore);
const zatcaMock = vi.mocked(zatcaStore);
const tenancyMock = vi.mocked(tenancyStore);

beforeEach(() => {
  vi.clearAllMocks();
  tenantExecute.mockResolvedValue({ rows: [{ baseCurrency: "SAR" }] });
  salesMock.findSalesInvoiceById.mockResolvedValue(invoiceRow());
  posMock.findTerminalById.mockResolvedValue(undefined);
  taxMock.findTaxRegistrationByCountry.mockResolvedValue(undefined);
  zatcaMock.listZatcaDevices.mockResolvedValue([]);
  tenancyMock.tenantActiveEntitlements.mockResolvedValue([
    { id: "e1", tenantId: "018f8000-0000-7000-8000-0000000000b", featureKey: "localization.tafqeet", source: "plan", expiresAt: null },
  ]);
});

describe("PHASE-063 W-235 — the POS receipt's Tafqeet narration (the receipts surface)", () => {
  it("RENDERS the grand-total narration + the pending notice in the html AND the payload (one data path)", async () => {
    const service = new PosReceiptService();
    const result = await service.renderForInvoice({ invoiceId: INVOICE_ID });
    // 6.0400 SAR → «ستة ريالات وأربع هللات» (the platform service's
    // own words — the seam never re-implements the grammar).
    expect(result.payload.tafqeet).toEqual({
      words: "ستة ريالات وأربع هللات",
      pendingReview: true,
    });
    expect(result.html).toContain("المبلغ كتابةً");
    expect(result.html).toContain("ستة ريالات وأربع هللات");
    expect(result.html).toContain("بانتظار المراجعة اللغوية");
  });

  it("keeps the narration OFF for a tenant without the localization.tafqeet flag (the off-switch)", async () => {
    tenancyMock.tenantActiveEntitlements.mockResolvedValue([
      { id: "e3", tenantId: "018f8000-0000-7000-8000-0000000000b", featureKey: "pos.receipts", source: "plan", expiresAt: null },
    ]);
    const service = new PosReceiptService();
    const result = await service.renderForInvoice({ invoiceId: INVOICE_ID });
    expect(result.payload.tafqeet).toBeUndefined();
    expect(result.html).not.toContain("المبلغ كتابةً");
    // The receipt itself never breaks.
    expect(result.html).toContain("POS-2026-000123");
  });

  it("degrades honestly on an unmapped base currency — NO line, the receipt never breaks", async () => {
    // The own-tenant read returns a currency outside the shipped
    // nine-code map (USD) — the typed TAFQEET_CURRENCY_UNKNOWN refusal
    // is caught at the document boundary: the absent line.
    tenantExecute.mockResolvedValue({ rows: [{ baseCurrency: "USD" }] });
    const service = new PosReceiptService();
    const result = await service.renderForInvoice({ invoiceId: INVOICE_ID });
    expect(result.payload.tafqeet).toBeUndefined();
    expect(result.html).not.toContain("المبلغ كتابةً");
    expect(result.html).toContain("POS-2026-000123");
  });

  it("narrates the EN locale receipt with the same words (the locale never changes the grammar)", async () => {
    const service = new PosReceiptService();
    const result = await service.renderForInvoice({ invoiceId: INVOICE_ID, locale: "en" });
    expect(result.payload.tafqeet?.words).toBe("ستة ريالات وأربع هللات");
    expect(result.html).toContain("Amount in words");
  });
});
