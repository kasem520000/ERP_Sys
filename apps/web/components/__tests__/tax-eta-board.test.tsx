/**
 * PHASE-054 (W-79 — T-15) THE EGYPT ETA MIRROR BOARD's component
 * tests:
 *
 * - THE SUBMISSIONS TABLE renders the mirror pipeline VERBATIM (the
 *   digests · the status badges · the acceptance stamps).
 * - THE SUBMIT ACT posts the exact body.
 * - THE GATE NOTE renders on the board (the documented stub's own
 *   refusal sentence).
 * - THE TYPED REFUSAL renders the ETA_REGIME_UNVERIFIED dedicated
 *   sentence.
 * - THE AR PARITY renders Arabic-first.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { EtaSubmissionRow } from "../../lib/api-types";
import { TaxEtaBoard } from "../tax-eta-board";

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

const ACCEPTED: EtaSubmissionRow = {
  id: "eta-1",
  submissionNo: "ES-2026-001",
  sourceType: "sales_invoice",
  sourceId: "11111111-1111-1111-1111-111111111111",
  invoiceNo: "INV-EG-2026-001",
  documentDigest: "0f1e2d3c4b5a69788796a5b4c3d2e1f0",
  documentArtifactUri: "/files/eta/1",
  authorityUuid: "auth-uuid-eta-1",
  status: "ACCEPTED",
  acceptedAt: "2026-12-01T11:00:00.000Z",
  rejection: null,
  responseBag: {},
  retryOfSubmissionId: null,
  description: null,
  descriptionAr: null,
  createdAt: "2026-12-01T10:59:00.000Z",
  version: 1,
};

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

describe("PHASE-054 W-79 — the Egypt ETA mirror board", () => {
  it("(a) the submissions table renders the mirror pipeline VERBATIM + the gate note", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <TaxEtaBoard
          locale="en"
          initialSubmissions={[ACCEPTED]}
          submissionsError={null}
          canManage
        />
      </ToastProvider>,
    );
    expect(screen.getByText("ES-2026-001")).toBeTruthy();
    expect(screen.getByText("INV-EG-2026-001")).toBeTruthy();
    expect(screen.getByText("0f1e2d3c4b5a6978…")).toBeTruthy();
    expect(screen.getByText("Accepted")).toBeTruthy();
    // The gate note renders on the board (the documented stub's own sentence).
    expect(
      screen.getByText(
        "The adapter is a documented stub — live submission is refused until the verification gates close",
      ),
    ).toBeTruthy();
  });

  it("(b) the submit act posts the exact body", async () => {
    bffFetchMock
      .mockResolvedValueOnce(resultOk(ACCEPTED))
      .mockResolvedValue(resultOk([ACCEPTED]) as never);
    render(
      <ToastProvider>
        <TaxEtaBoard locale="en" initialSubmissions={[]} submissionsError={null} canManage />
      </ToastProvider>,
    );
    const openButtons = screen.getAllByRole("button", { name: "Submit an Egyptian invoice" });
    fireEvent.click(openButtons[openButtons.length - 1]!);
    const textboxes = screen.getAllByRole("textbox");
    fireEvent.change(textboxes[textboxes.length - 1]!, {
      target: { value: "11111111-1111-1111-1111-111111111111" },
    });
    const submitButtons = screen.getAllByRole("button", { name: "Submit an Egyptian invoice" });
    fireEvent.click(submitButtons[submitButtons.length - 1]!);
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("tax/eta/submissions", {
        method: "POST",
        body: {
          invoiceId: "11111111-1111-1111-1111-111111111111",
          retryOf: null,
        },
      });
    });
  });

  it("(c) the typed refusal renders the ETA_REGIME_UNVERIFIED dedicated sentence", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <TaxEtaBoard
          locale="en"
          initialSubmissions={null}
          submissionsError={{
            code: "ETA_REGIME_UNVERIFIED",
            message: "the documented stub refuses live submission",
          }}
          canManage={false}
        />
      </ToastProvider>,
    );
    expect(
      screen.getByText(
        "The Egypt ETA regime is unverified — the documented refusal stands until verification completes.",
      ),
    ).toBeTruthy();
  });

  it("(d) AR renders Arabic-first (the bilingual view read)", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <TaxEtaBoard
          locale="ar"
          initialSubmissions={[ACCEPTED]}
          submissionsError={null}
          canManage={false}
        />
      </ToastProvider>,
    );
    expect(screen.getByText("هيئة الضرائب المصرية")).toBeTruthy();
    expect(screen.getByText("مقبول") ?? screen.getByText("مقبولة")).toBeTruthy();
  });
});
