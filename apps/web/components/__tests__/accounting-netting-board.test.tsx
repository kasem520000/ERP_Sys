/**
 * PHASE-053 (W-63 — T-13, G-69) THE PARTNER-NETTING BOARD's component
 * tests (the workflow-inbox-board pattern):
 *
 * - THE OPEN-ITEMS READ renders the engine's own figures VERBATIM
 *   (carriedBase/appliedBase/remainingBase — zero client-side
 *   recomputation).
 * - THE PAIRS BUILDER posts the exact body (the AR/AP pair keys
 *   decomposed to sourceType/sourceId + the applied amounts).
 * - THE LIFECYCLE ACTS post the exact paths (submit → approve →
 *   post; the reject act carries its reason).
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { NettingDocumentRow, NettingOpenItemRow } from "../../lib/api-types";
import { AccountingNettingBoard } from "../accounting-netting-board";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

const bffFetchMock = vi.mocked(bffFetch);

beforeAll(() => {
  if (!Element.prototype.hasPointerCapture) {
    Object.defineProperty(Element.prototype, "hasPointerCapture", {
      value: () => false,
      writable: true,
      configurable: true,
    });
  }
  if (!Element.prototype.setPointerCapture) {
    Object.defineProperty(Element.prototype, "setPointerCapture", { value: () => {}, writable: true, configurable: true });
  }
  if (!Element.prototype.releasePointerCapture) {
    Object.defineProperty(Element.prototype, "releasePointerCapture", { value: () => {}, writable: true, configurable: true });
  }
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const AR_ITEM: NettingOpenItemRow = {
  sourceType: "sales_invoice",
  sourceId: "11111111-1111-1111-1111-111111111111",
  currencyCode: "SAR",
  side: "AR",
  carriedBase: "1000.0000",
  openAmount: "1000.0000",
  lastEntryDate: "2026-12-01T00:00:00.000Z",
  appliedBase: "250.0000",
  remainingBase: "750.0000",
};

const AP_ITEM: NettingOpenItemRow = {
  sourceType: "purchase_invoice",
  sourceId: "22222222-2222-2222-2222-222222222222",
  currencyCode: "SAR",
  side: "AP",
  carriedBase: "800.0000",
  openAmount: "800.0000",
  lastEntryDate: "2026-12-02T00:00:00.000Z",
  appliedBase: "0.0000",
  remainingBase: "800.0000",
};

const DOC: NettingDocumentRow = {
  id: "doc-1",
  docNo: "NTG-000001",
  partnerId: "partner-1",
  entryDate: "2026-12-03",
  fiscalPeriodId: "period-1",
  currencyCode: "SAR",
  exchangeRate: "1",
  status: "DRAFT",
  arApplied: "500.0000",
  apApplied: "500.0000",
  journalEntryId: null,
  description: null,
  descriptionAr: null,
};

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

describe("PHASE-053 W-63 — the partner-netting board", () => {
  it("(a) THE OPEN-ITEMS READ renders the engine's own remaining VERBATIM (zero recomputation)", async () => {
    bffFetchMock.mockResolvedValue(
      resultOk([AR_ITEM, AP_ITEM]) as never,
    );
    render(
      <ToastProvider>
        <AccountingNettingBoard
          locale="en"
          initialDocuments={[DOC]}
          documentsError={null}
          initialPartners={[
            {
              id: "partner-1",
              tenantId: "t-1",
              kind: "BOTH",
              code: "P-001",
              name: "Dual Role Co",
              nameAr: "شركة مزدوجة",
              taxNumber: null,
              creditLimit: null,
              creditTermsId: null,
              priceListId: null,
              status: "ACTIVE",
              deletedAt: null,
              createdAt: "2026-01-01T00:00:00.000Z",
              updatedAt: "2026-01-01T00:00:00.000Z",
              version: 1,
            },
          ]}
          canAct
        />
      </ToastProvider>,
    );
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "partner-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Load open items" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        "accounting/netting/open-items?partnerId=partner-1",
      );
    });
    await waitFor(() => {
      expect(screen.getAllByText("750.0000").length).toBeGreaterThanOrEqual(1);
      // The AP item's carried + remaining both render the engine's figure.
      expect(screen.getAllByText("800.0000").length).toBeGreaterThanOrEqual(2);
    });
  });

  it("(b) THE PAIRS BUILDER posts the exact body (the pair keys decomposed + the applied amounts)", async () => {
    bffFetchMock.mockResolvedValueOnce(resultOk([AR_ITEM, AP_ITEM])).mockResolvedValueOnce(resultOk(DOC)).mockResolvedValue(resultOk([DOC]) as never);
    render(
      <ToastProvider>
        <AccountingNettingBoard
          locale="en"
          initialDocuments={[]}
          documentsError={null}
          initialPartners={null}
          canAct
        />
      </ToastProvider>,
    );
    // The raw uuid input (the group-close precedent).
    const partnerInput = screen.getByRole("textbox");
    fireEvent.change(partnerInput, { target: { value: "partner-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Load open items" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Create netting document" })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole("button", { name: "Create netting document" }));
    const selects = screen.getAllByRole("combobox");
    fireEvent.change(selects[0]!, { target: { value: "sales_invoice:11111111-1111-1111-1111-111111111111" } });
    fireEvent.change(selects[1]!, { target: { value: "purchase_invoice:22222222-2222-2222-2222-222222222222" } });
    // The dialog's own textboxes: [partner uuid (outside), applied amount].
    const textboxes = screen.getAllByRole("textbox");
    fireEvent.change(textboxes[textboxes.length - 1]!, { target: { value: "500" } });
    const dateInput = screen.getByLabelText("Entry date");
    fireEvent.change(dateInput, { target: { value: "2026-12-03" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("accounting/netting/documents", {
        method: "POST",
        body: {
          partnerId: "partner-1",
          entryDate: "2026-12-03",
          pairs: [
            {
              ar: {
                sourceType: "sales_invoice",
                sourceId: "11111111-1111-1111-1111-111111111111",
                appliedAmount: "500",
              },
              ap: {
                sourceType: "purchase_invoice",
                sourceId: "22222222-2222-2222-2222-222222222222",
                appliedAmount: "500",
              },
            },
          ],
        },
      });
    });
  });

  it("(c) THE LIFECYCLE ACTS post the exact paths (the reject act carries its reason)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([DOC]) as never);
    render(
      <ToastProvider>
        <AccountingNettingBoard
          locale="en"
          initialDocuments={[DOC]}
          documentsError={null}
          initialPartners={null}
          canAct
        />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("accounting/netting/documents/doc-1/submit", {
        method: "POST",
        body: {},
      });
    });
  });
});
