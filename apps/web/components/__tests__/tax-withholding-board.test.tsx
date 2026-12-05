/**
 * PHASE-054 (W-79 — T-14) THE WITHHOLDING TAX BOARD's component tests
 * (the treasury-forecasts-board pattern):
 *
 * - THE RULES TABLE renders the register VERBATIM (the rule numbers,
 *   the trimmed rates, the partner slots).
 * - THE CERTIFICATES TABLE renders the engine's own deducted amounts
 *   VERBATIM (G-72's evidence face).
 * - THE REGISTER ACT posts the exact body (the absent optionals when
 *   empty).
 * - THE AR PARITY renders Arabic-first.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { WithholdingCertificateRow, WithholdingRuleRow } from "../../lib/api-types";
import { WithholdingBoard } from "../tax-withholding-board";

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

const PARTNER_RULE: WithholdingRuleRow = {
  id: "rule-1",
  ruleNo: "WHT-SA-001",
  jurisdiction: "SA",
  nature: "SERVICE_FEES",
  partnerId: "partner-77",
  rate: "15.0000",
  accountId: "acc-2300",
  effectiveFrom: "2026-01-01",
  effectiveTo: null,
  status: "ACTIVE",
  description: "Partner-specific service fees",
  descriptionAr: "أتعاب خدمات لشريك محدد",
};

const GENERAL_RULE: WithholdingRuleRow = {
  ...PARTNER_RULE,
  id: "rule-2",
  ruleNo: "WHT-SA-002",
  partnerId: null,
  rate: "5.0000",
  description: null,
  descriptionAr: null,
};

const CERTIFICATE: WithholdingCertificateRow = {
  id: "cert-1",
  certificateNo: "WHTC-2026-001",
  ruleId: "rule-1",
  partnerId: "partner-77",
  sourceType: "purchase_invoice",
  sourceId: "pi-100",
  certificateDate: "2026-12-01",
  currencyCode: "SAR",
  amountDeducted: "150.0000",
  journalEntryId: "je-90",
  status: "ISSUED",
  description: null,
  descriptionAr: null,
};

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

describe("PHASE-054 W-79 — the withholding tax board", () => {
  it("(a) the rules + certificates tables render the registers VERBATIM", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <WithholdingBoard
          locale="en"
          initialRules={[PARTNER_RULE, GENERAL_RULE]}
          rulesError={null}
          initialCertificates={[CERTIFICATE]}
          certificatesError={null}
          canManage
        />
      </ToastProvider>,
    );
    expect(screen.getByText("WHT-SA-001")).toBeTruthy();
    expect(screen.getByText("WHT-SA-002")).toBeTruthy();
    expect(screen.getByText("15%")).toBeTruthy();
    expect(screen.getByText("5%")).toBeTruthy();
    // The nature renders in the cell (the raw UPPERCASE_SNAKE vocabulary).
    expect(screen.getAllByText("SERVICE_FEES").length).toBeGreaterThanOrEqual(1);
    // The certificates table — G-72's evidence face renders verbatim.
    expect(screen.getByText("WHTC-2026-001")).toBeTruthy();
    expect(screen.getByText("150.0000")).toBeTruthy();
    expect(screen.getByText("purchase_invoice:pi-100")).toBeTruthy();
    expect(screen.getByText("Issued")).toBeTruthy();
  });

  it("(b) the register act posts the exact body (the absent optionals when empty)", async () => {
    bffFetchMock
      .mockResolvedValueOnce(resultOk(PARTNER_RULE))
      .mockResolvedValue(resultOk([PARTNER_RULE]) as never);
    render(
      <ToastProvider>
        <WithholdingBoard
          locale="en"
          initialRules={[]}
          rulesError={null}
          initialCertificates={[]}
          certificatesError={null}
          canManage
        />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Register a WHT rule" }));
    const textboxes = screen.getAllByRole("textbox");
    // Dialog textboxes: [ruleNo, jurisdiction, nature, rate, partner, account,
    // effectiveFrom, effectiveTo, desc, descAr] — the date inputs are textboxes.
    fireEvent.change(textboxes[0]!, { target: { value: "WHT-SA-003" } });
    fireEvent.change(textboxes[1]!, { target: { value: "SA" } });
    fireEvent.change(textboxes[2]!, { target: { value: "RENT" } });
    fireEvent.change(textboxes[3]!, { target: { value: "10.0000" } });
    fireEvent.change(textboxes[5]!, { target: { value: "acc-2300" } });
    const dateInputs = screen.getAllByLabelText(/Effective from/);
    fireEvent.change(dateInputs[dateInputs.length - 1]!, { target: { value: "2026-01-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("tax/withholding/rules", {
        method: "POST",
        body: {
          ruleNo: "WHT-SA-003",
          jurisdiction: "SA",
          nature: "RENT",
          partnerId: null,
          rate: "10.0000",
          accountId: "acc-2300",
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
        <WithholdingBoard
          locale="ar"
          initialRules={[PARTNER_RULE]}
          rulesError={null}
          initialCertificates={[]}
          certificatesError={null}
          canManage={false}
        />
      </ToastProvider>,
    );
    // The board's own AR surfaces (the rules + certificates cards).
    expect(screen.getByText("قواعد الاستقطاع")).toBeTruthy();
    expect(screen.getByText("شهادات الاستقطاع")).toBeTruthy();
  });

  it("(d) the typed refusal renders the WHT_RULE_AMBIGUOUS dedicated sentence", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <WithholdingBoard
          locale="en"
          initialRules={null}
          rulesError={{
            code: "WHT_RULE_AMBIGUOUS",
            message: "two rules match at the same specificity",
          }}
          initialCertificates={[]}
          certificatesError={null}
          canManage={false}
        />
      </ToastProvider>,
    );
    expect(
      screen.getByText("Two rules match at the same specificity — disambiguate the rule set."),
    ).toBeTruthy();
  });
});
