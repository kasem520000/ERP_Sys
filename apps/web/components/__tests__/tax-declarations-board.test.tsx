/**
 * PHASE-054 (W-79 — T-14) THE TAX DECLARATIONS BOARD's component tests
 * (the treasury-forecasts-board pattern):
 *
 * - THE DECLARATIONS TABLE renders the engine's own figures VERBATIM
 *   (the canonical base/adjustments/final-base strings + the status
 *   badges + the filing workflow buttons gated by the status).
 * - THE FILE ACT posts the exact body after the dialog.
 * - THE AR PARITY renders Arabic-first.
 * - THE TYPED REFUSAL renders TAX_DECLARATION_IMMUTABLE's dedicated
 *   sentence (INV-039 — never a generic validation).
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { TaxDeclarationRow } from "../../lib/api-types";
import { TaxDeclarationsBoard } from "../tax-declarations-board";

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

const VERIFIED_DECLARATION: TaxDeclarationRow = {
  id: "decl-1",
  declarationNo: "TD-2026-001",
  taxKind: "ZAKAT",
  jurisdiction: "SA",
  fiscalPeriodId: "period-1",
  baseAmount: "1000000.0000",
  adjustmentsAmount: "-50000.0000",
  finalBaseAmount: "950000.0000",
  provisionRunId: null,
  status: "VERIFIED",
  filedAt: null,
  filedBy: null,
  filingReference: null,
  archivedAt: null,
  archivedBy: null,
  description: "Zakat base FY2026",
  descriptionAr: "وعاء الزكاة 2026",
};

const FILED_DECLARATION: TaxDeclarationRow = {
  ...VERIFIED_DECLARATION,
  id: "decl-2",
  declarationNo: "TD-2026-002",
  status: "FILED",
  filedAt: "2026-12-01T10:00:00.000Z",
  filingReference: "ZATCA-REF-77",
};

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

describe("PHASE-054 W-79 — the tax declarations board", () => {
  it("(a) the declarations table renders the engine's own figures VERBATIM", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <TaxDeclarationsBoard
          locale="en"
          initialDeclarations={[VERIFIED_DECLARATION, FILED_DECLARATION]}
          declarationsError={null}
          canFile
        />
      </ToastProvider>,
    );
    expect(screen.getAllByText("TD-2026-001").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("1000000.0000").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("-50000.0000").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("950000.0000").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Verified")).toBeTruthy();
    expect(screen.getByText("Filed")).toBeTruthy();
    // The kind badge renders in EVERY row (both fixtures are ZAKAT).
    expect(screen.getAllByText("Zakat").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("ZATCA-REF-77")).toBeTruthy();
  });

  it("(b) the file act posts the exact body after the dialog", async () => {
    bffFetchMock
      .mockResolvedValueOnce(resultOk(FILED_DECLARATION))
      .mockResolvedValue(resultOk([FILED_DECLARATION]) as never);
    render(
      <ToastProvider>
        <TaxDeclarationsBoard
          locale="en"
          initialDeclarations={[VERIFIED_DECLARATION]}
          declarationsError={null}
          canFile
        />
      </ToastProvider>,
    );
    // The row's inline File button opens the dialog.
    fireEvent.click(screen.getByRole("button", { name: "File" }));
    const textboxes = screen.getAllByRole("textbox");
    fireEvent.change(textboxes[textboxes.length - 1]!, {
      target: { value: "ZATCA-REF-77" },
    });
    // The dialog's own File button (the last of the two).
    const fileButtons = screen.getAllByRole("button", { name: "File" });
    fireEvent.click(fileButtons[fileButtons.length - 1]!);
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("tax/declarations/decl-1/file", {
        method: "POST",
        body: { filingReference: "ZATCA-REF-77" },
      });
    });
  });

  it("(c) AR renders Arabic-first (the bilingual view read)", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <TaxDeclarationsBoard
          locale="ar"
          initialDeclarations={[VERIFIED_DECLARATION]}
          declarationsError={null}
          canFile={false}
        />
      </ToastProvider>,
    );
    expect(screen.getByText("الإقرارات الضريبية")).toBeTruthy();
    expect(screen.getByText("وعاء الزكاة 2026")).toBeTruthy();
    expect(screen.getByText("الزكاة")).toBeTruthy();
    expect(screen.getByText("مُدقَق")).toBeTruthy();
  });

  it("(d) the typed refusal renders TAX_DECLARATION_IMMUTABLE's dedicated sentence", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <TaxDeclarationsBoard
          locale="en"
          initialDeclarations={null}
          declarationsError={{
            code: "TAX_DECLARATION_IMMUTABLE",
            message: "the filed declaration is immutable",
          }}
          canFile={false}
        />
      </ToastProvider>,
    );
    expect(screen.getByText("The declaration is filed — immutable (INV-039).")).toBeTruthy();
  });
});
