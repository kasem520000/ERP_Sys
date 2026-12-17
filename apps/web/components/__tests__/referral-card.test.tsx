import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * PHASE-065 (W-269 — T-02) — THE REFERRAL CARD'S LAWS:
 *
 * - THE CODE BOARD: the active code renders monospaced (dir=ltr) with the
 *   redemption counter; the empty state renders the honest no-code notice.
 * - THE BALANCE FOLD: the credit balance renders as the API's canonical
 *   numeric string (never a JS float re-format).
 * - THE HISTORY LIST: grant rows carry the reward label, application rows
 *   the applied label; the list is bounded (the overflow scroll is the
 *   house UI law).
 * - THE COPY ACT: the copy button fires the clipboard write + the toast
 *   feedback (never a silent copy).
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ToastProvider } from "@erp/ui";

// NB: the copy act asserts through fireEvent (NOT userEvent) — userEvent's
// own setup stubs navigator.clipboard and would swallow the spy (the
// write-side test pattern this file establishes for the repo).

import { ReferralCard } from "../../components/referral-card";
import type { ReferralSummaryData } from "../../lib/api-types";

vi.unmock("../../i18n/dictionaries");

const writeText = vi.fn().mockResolvedValue(undefined);
Object.assign(navigator, {
  clipboard: { writeText },
});

function freshSummary(overrides: Partial<ReferralSummaryData> = {}): ReferralSummaryData {
  return {
    codes: [
      {
        id: "rc-1",
        tenantId: "t-1",
        code: "AB12CD34",
        label: null,
        status: "ACTIVE",
        maxRedemptions: 10,
        redemptionCount: 2,
        createdAt: "2026-12-17T00:00:00Z",
      },
    ],
    balance: "50.0000",
    history: [
      {
        id: "credit-1",
        tenantId: "t-1",
        amount: "25.0000",
        currencyCode: "USD",
        sourceType: "REFERRAL_GRANT",
        sourceReferralCode: "AB12CD34",
        attributedTenantId: "t-2",
        appliedInvoiceId: null,
        grantedBy: "SYSTEM",
        note: null,
        createdAt: "2026-12-16T00:00:00Z",
      },
      {
        id: "credit-2",
        tenantId: "t-1",
        amount: "-25.0000",
        currencyCode: "USD",
        sourceType: "INVOICE_APPLICATION",
        sourceReferralCode: null,
        attributedTenantId: null,
        appliedInvoiceId: "inv-1",
        grantedBy: null,
        note: null,
        createdAt: "2026-12-17T00:00:00Z",
      },
    ],
    ...overrides,
  };
}

function card(summary: ReferralSummaryData) {
  return render(
    <ToastProvider>
      <ReferralCard locale="ar" summary={summary} />
    </ToastProvider>,
  );
}

beforeAll(() => {
  // jsdom lacks scrollIntoView (the ToastProvider mount path).
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(cleanup);

describe("PHASE-065 W-269 — the referral card (T-02, CR-35)", () => {
  it("renders the active code (dir=ltr, monospaced) + the redemption counter", () => {
    card(freshSummary());
    const code = screen.getByText("AB12CD34");
    expect(code.getAttribute("dir")).toBe("ltr");
    expect(screen.getByText(/2 \/ 10/)).not.toBeNull();
  });

  it("renders the honest no-code empty state", () => {
    card(freshSummary({ codes: [] }));
    expect(
      screen.getByText(
        "لا يوجد رمز إحالة نشط — يُصدره مشغّل المنصة لحسابك.",
      ),
    ).not.toBeNull();
  });

  it("renders the balance as the API's canonical numeric string", () => {
    card(freshSummary());
    expect(screen.getByText(/50\.0000/)).not.toBeNull();
  });

  it("labels grant rows and application rows distinctly", () => {
    card(freshSummary());
    expect(screen.getByText("مكافأة إحالة")).not.toBeNull();
    expect(screen.getByText("تطبيق على فاتورة اشتراك")).not.toBeNull();
  });

  it("the copy act fires the clipboard write + the toast feedback (never silent)", () => {
    card(freshSummary());
    fireEvent.click(screen.getByRole("button", { name: "نسخ الرمز" }));
    expect(writeText).toHaveBeenCalledWith("AB12CD34");
    return waitFor(() => {
      expect(screen.getByText("تم نسخ رمز الإحالة")).not.toBeNull();
    });
  });

  it("the bounded history list carries the overflow scroll (the house UI law)", () => {
    const { container } = card(freshSummary());
    const list = container.querySelector("ul.max-h-72.overflow-y-auto");
    expect(list).not.toBeNull();
  });

  it("the empty history renders the honest empty state", () => {
    card(freshSummary({ history: [], balance: "0.0000" }));
    expect(screen.getByText("لا حركات بعد.")).not.toBeNull();
  });
});
