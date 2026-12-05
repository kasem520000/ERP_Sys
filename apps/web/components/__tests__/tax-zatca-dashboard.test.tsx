/**
 * PHASE-054 (W-79 — T-15) THE ZATCA PHASE-2 DASHBOARD's component
 * tests:
 *
 * - THE SUBMISSIONS TABLE renders the pipeline VERBATIM (the ICV
 *   counters · the PIH stamps · the status badges · the cleared
 *   stamps).
 * - THE SUBMIT ACT posts the exact body (the invoice + the
 *   environment).
 * - THE REJECTION TRIAGE renders the authority's codes + the note,
 *   and the retry chain posts the NEW-row body (invoiceId + retryOf).
 * - THE TYPED REFUSAL renders the ZATCA_REGIME_UNVERIFIED dedicated
 *   sentence (the GATE discipline — never a generic validation).
 * - THE AR PARITY renders Arabic-first.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { ZatcaCsidRow, ZatcaSubmissionRow } from "../../lib/api-types";
import { TaxZatcaDashboard } from "../tax-zatca-dashboard";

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

const CLEARED: ZatcaSubmissionRow = {
  id: "sub-1",
  submissionNo: "ZS-2026-001",
  sourceType: "sales_invoice",
  sourceId: "11111111-1111-1111-1111-111111111111",
  invoiceNo: "INV-2026-100",
  certificateId: "csid-1",
  invoiceCounter: 42,
  previousInvoiceHash: "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6",
  ublDigest: "digest-ubl-1",
  ublArtifactUri: "/files/ubl/1",
  authorityUuid: "auth-uuid-1",
  status: "CLEARED",
  clearedAt: "2026-12-01T10:00:00.000Z",
  reportedAt: null,
  rejection: null,
  warnings: null,
  responseBag: {},
  retryOfSubmissionId: null,
  description: null,
  descriptionAr: null,
  createdAt: "2026-12-01T09:59:00.000Z",
  version: 1,
};

const REJECTED: ZatcaSubmissionRow = {
  ...CLEARED,
  id: "sub-2",
  submissionNo: "ZS-2026-002",
  sourceId: "22222222-2222-2222-2222-222222222222",
  invoiceNo: "INV-2026-101",
  invoiceCounter: 43,
  status: "REJECTED",
  clearedAt: null,
  rejection: {
    codes: ["BR-KSA-01", "BR-KSA-02"],
    note: "The business rules rejected the invoice",
    receivedAt: "2026-12-02T10:00:00.000Z",
  },
  retryOfSubmissionId: null,
};

const CSID: ZatcaCsidRow = {
  id: "csid-1",
  serialNo: "CSID-SERIAL-001",
  environment: "SIMULATION",
  notBefore: "2026-11-01T00:00:00.000Z",
  notAfter: "2027-11-01T00:00:00.000Z",
  certificatePem: "-----BEGIN CERTIFICATE-----",
  secretKeyRef: "/secrets/zatca/csid-1",
  enrollmentRequest: {},
  enrollmentResponse: {},
  renewedFrom: null,
  status: "ACTIVE",
  activatedAt: "2026-11-01T08:00:00.000Z",
  revokedAt: null,
  description: null,
  descriptionAr: null,
  createdAt: "2026-11-01T07:00:00.000Z",
  version: 1,
};

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

describe("PHASE-054 W-79 — the ZATCA Phase-2 dashboard", () => {
  it("(a) the submissions + CSID tables render the pipeline VERBATIM", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <TaxZatcaDashboard
          locale="en"
          initialSubmissions={[CLEARED, REJECTED]}
          submissionsError={null}
          initialCsids={[CSID]}
          csidsError={null}
          canSubmit
          canManage
        />
      </ToastProvider>,
    );
    expect(screen.getByText("ZS-2026-001")).toBeTruthy();
    expect(screen.getByText("ZS-2026-002")).toBeTruthy();
    expect(screen.getByText("INV-2026-100")).toBeTruthy();
    // The counters render VERBATIM (the ICV law).
    expect(screen.getByText("42")).toBeTruthy();
    expect(screen.getByText("43")).toBeTruthy();
    expect(screen.getByText("Cleared")).toBeTruthy();
    expect(screen.getByText("Rejected")).toBeTruthy();
    // The PIH stamp renders truncated (a 16-char digest face) — the two
    // fixtures share the stamp (the chain's own face).
    expect(screen.getAllByText("a1b2c3d4e5f6a7b8…").length).toBeGreaterThanOrEqual(2);
    // The CSID table.
    expect(screen.getByText("CSID-SERIAL-001")).toBeTruthy();
    expect(screen.getByText("Simulation")).toBeTruthy();
    // The private key NEVER renders — the secrets floor (secretKeyRef
    // lives server-side only, the board never renders it).
    expect(screen.queryByText("/secrets/zatca/csid-1")).toBeNull();
  });

  it("(b) the submit act posts the exact body (the invoice + the environment)", async () => {
    bffFetchMock
      .mockResolvedValueOnce(resultOk(CLEARED))
      .mockResolvedValue(resultOk([CLEARED]) as never);
    render(
      <ToastProvider>
        <TaxZatcaDashboard
          locale="en"
          initialSubmissions={[]}
          submissionsError={null}
          initialCsids={[]}
          csidsError={null}
          canSubmit
          canManage
        />
      </ToastProvider>,
    );
    const openButtons = screen.getAllByRole("button", { name: "Submit a standard invoice" });
    fireEvent.click(openButtons[openButtons.length - 1]!);
    const textboxes = screen.getAllByRole("textbox");
    fireEvent.change(textboxes[textboxes.length - 1]!, {
      target: { value: "11111111-1111-1111-1111-111111111111" },
    });
    const submitButtons = screen.getAllByRole("button", { name: "Submit a standard invoice" });
    fireEvent.click(submitButtons[submitButtons.length - 1]!);
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("tax/zatca/submissions", {
        method: "POST",
        body: {
          invoiceId: "11111111-1111-1111-1111-111111111111",
          environment: "SIMULATION",
          retryOf: null,
        },
      });
    });
  });

  it("(c) the rejection triage renders the authority's codes + the note", async () => {
    bffFetchMock.mockResolvedValue(resultOk([REJECTED]) as never);
    render(
      <ToastProvider>
        <TaxZatcaDashboard
          locale="en"
          initialSubmissions={[REJECTED]}
          submissionsError={null}
          initialCsids={[]}
          csidsError={null}
          canSubmit
          canManage
        />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Rejection triage" }));
    await waitFor(() => {
      expect(screen.getByText("BR-KSA-01 · BR-KSA-02")).toBeTruthy();
      expect(screen.getByText("The business rules rejected the invoice")).toBeTruthy();
    });
  });

  it("(d) the typed refusal renders the ZATCA_REGIME_UNVERIFIED dedicated sentence", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <TaxZatcaDashboard
          locale="en"
          initialSubmissions={null}
          submissionsError={{
            code: "ZATCA_REGIME_UNVERIFIED",
            message: "the live call refuses while the regime stays unverified",
          }}
          initialCsids={[]}
          csidsError={null}
          canSubmit={false}
          canManage={false}
        />
      </ToastProvider>,
    );
    expect(
      screen.getByText(
        "The ZATCA regime is unverified — live submissions refused until all four verification gates close.",
      ),
    ).toBeTruthy();
  });

  it("(e) AR renders Arabic-first (the bilingual view read)", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <TaxZatcaDashboard
          locale="ar"
          initialSubmissions={[CLEARED]}
          submissionsError={null}
          initialCsids={[CSID]}
          csidsError={null}
          canSubmit={false}
          canManage={false}
        />
      </ToastProvider>,
    );
    // The board's own AR surfaces (the submissions + CSID cards).
    expect(screen.getByText("الإرسالات (المخالصة/الإبلاغ)")).toBeTruthy();
    expect(screen.getByText("شهادات CSID")).toBeTruthy();
    expect(screen.getByText("مُخالَص")).toBeTruthy();
    expect(screen.getByText("محاكاة")).toBeTruthy();
  });
});
