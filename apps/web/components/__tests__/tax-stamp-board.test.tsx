/**
 * PHASE-054 (W-79 — T-14) THE STAMP DUTY BOARD's component tests:
 *
 * - THE REGISTERS TABLE renders the register VERBATIM (the XOR law's
 *   two faces — the ad-valorem rate row and the fixed-amount row).
 * - THE REGISTER ACT posts the exact body (the ad-valorem shape).
 * - THE AR PARITY renders Arabic-first.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { StampRegisterRow } from "../../lib/api-types";
import { TaxStampBoard } from "../tax-stamp-board";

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
  vi.spyOn(window, "confirm").mockRestore();
});

const AD_VALOREM: StampRegisterRow = {
  id: "reg-1",
  registerNo: "ST-2026-001",
  documentKind: "CONTRACT",
  jurisdiction: "SA",
  rate: "5.0000",
  fixedAmount: null,
  effectiveFrom: "2026-01-01",
  effectiveTo: null,
  status: "ACTIVE",
  description: "Contracts (ad valorem)",
  descriptionAr: "العقود (نسبة)",
};

const FIXED: StampRegisterRow = {
  id: "reg-2",
  registerNo: "ST-2026-002",
  documentKind: "NOTARY_DEED",
  jurisdiction: "SA",
  rate: null,
  fixedAmount: "50.0000",
  effectiveFrom: "2026-01-01",
  effectiveTo: null,
  status: "ACTIVE",
  description: "Notary deeds (fixed)",
  descriptionAr: "صكوك التوثيق (ثابت)",
};

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

describe("PHASE-054 W-79 — the stamp duty board", () => {
  it("(a) the registers table renders the XOR law's two faces VERBATIM", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <TaxStampBoard
          locale="en"
          initialRegisters={[AD_VALOREM, FIXED]}
          registersError={null}
          canManage
        />
      </ToastProvider>,
    );
    expect(screen.getByText("ST-2026-001")).toBeTruthy();
    expect(screen.getByText("ST-2026-002")).toBeTruthy();
    expect(screen.getByText("CONTRACT")).toBeTruthy();
    expect(screen.getByText("NOTARY_DEED")).toBeTruthy();
    // The ad-valorem face: 5% + a dash on the fixed column; the fixed
    // face: 50.0000 + a dash on the rate column.
    expect(screen.getByText("5%")).toBeTruthy();
    expect(screen.getByText("50.0000")).toBeTruthy();
  });

  it("(b) the register act posts the exact body (the ad-valorem shape — the fixed field absent)", async () => {
    bffFetchMock
      .mockResolvedValueOnce(resultOk(AD_VALOREM))
      .mockResolvedValue(resultOk([AD_VALOREM]) as never);
    render(
      <ToastProvider>
        <TaxStampBoard
          locale="en"
          initialRegisters={[]}
          registersError={null}
          canManage
        />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Register a stamp duty" }));
    const textboxes = screen.getAllByRole("textbox");
    // Dialog textboxes: [documentKind, jurisdiction, rate, fixedAmount, desc, descAr].
    fireEvent.change(textboxes[0]!, { target: { value: "CONTRACT" } });
    fireEvent.change(textboxes[1]!, { target: { value: "SA" } });
    fireEvent.change(textboxes[2]!, { target: { value: "5.0000" } });
    const dateInputs = screen.getAllByLabelText(/Effective from/);
    fireEvent.change(dateInputs[dateInputs.length - 1]!, { target: { value: "2026-01-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("tax/stamp/registers", {
        method: "POST",
        body: {
          documentKind: "CONTRACT",
          jurisdiction: "SA",
          rate: "5.0000",
          fixedAmount: null,
          effectiveFrom: "2026-01-01",
          effectiveTo: null,
          description: null,
          descriptionAr: null,
        },
      });
    });
  });

  it("(c) AR renders Arabic-first (the bilingual view read)", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <TaxStampBoard
          locale="ar"
          initialRegisters={[FIXED]}
          registersError={null}
          canManage={false}
        />
      </ToastProvider>,
    );
    expect(screen.getByText("رسوم الدمغة")).toBeTruthy();
    expect(screen.getByText("صكوك التوثيق (ثابت)")).toBeTruthy();
  });
});
