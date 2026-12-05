/**
 * PHASE-054 (W-79 — T-15) THE SAF-T-STYLE AUDIT-FILE WIZARD's
 * component tests:
 *
 * - THE EXPORT ACT posts the exact body.
 * - THE RESULT CARD renders the engine's file face VERBATIM (the
 *   schema version · the sha256 · the byte size · the expiry) + the
 *   download link.
 * - THE AR PARITY renders Arabic-first.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { SaftExportResultRow } from "../../lib/api-types";
import { TaxAuditFileWizard } from "../tax-audit-file-wizard";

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

const EXPORT_RESULT: SaftExportResultRow = {
  schemaVersion: "1.0.4",
  url: "/api/v1/files/audit/saft-2026.xml?token=signed",
  expiresInSeconds: 900,
  sha256: "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
  bytes: 48213,
};

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

describe("PHASE-054 W-79 — the SAF-T-style audit-file wizard", () => {
  it("(a) the export act posts the exact body", async () => {
    bffFetchMock.mockResolvedValue(resultOk(EXPORT_RESULT) as never);
    render(
      <ToastProvider>
        <TaxAuditFileWizard locale="en" canExport />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Generate the file" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("tax/audit-file/exports", {
        method: "POST",
        body: { fromDate: "2026-01-01", toDate: "2026-12-31" },
      });
    });
  });

  it("(b) the result card renders the engine's file face VERBATIM + the download link", async () => {
    bffFetchMock.mockResolvedValue(resultOk(EXPORT_RESULT) as never);
    render(
      <ToastProvider>
        <TaxAuditFileWizard locale="en" canExport />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Generate the file" }));
    await waitFor(() => {
      expect(screen.getByText("1.0.4")).toBeTruthy();
      expect(screen.getByText(EXPORT_RESULT.sha256)).toBeTruthy();
      expect(screen.getByText("48213")).toBeTruthy();
      expect(screen.getByText("900")).toBeTruthy();
      const link = screen.getByRole("link", { name: "Download the file" });
      expect(link.getAttribute("href")).toBe(EXPORT_RESULT.url);
    });
  });

  it("(c) AR renders Arabic-first (the bilingual view read)", () => {
    bffFetchMock.mockResolvedValue(resultOk(EXPORT_RESULT) as never);
    render(
      <ToastProvider>
        <TaxAuditFileWizard locale="ar" canExport={false} />
      </ToastProvider>,
    );
    expect(screen.getByText("ملف التدقيق (بنمط SAF-T)")).toBeTruthy();
    // The honesty sentence — a SAF-T-style map, never a conformance claim
    // (the intro sentence carries the SAF-T face too).
    expect(screen.getAllByText(/SAF-T/).length).toBeGreaterThanOrEqual(2);
  });
});
