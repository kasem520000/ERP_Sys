import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * PHASE-064 (W-254 — T-07) — THE OCR REVIEW BOARD'S LAWS (the review
 * queue over the staged ai_suggestions — D-05 THE STAGING LAW):
 *
 * - THE FIELD-LEVEL CONFIDENCE HIGHLIGHTING (the phase doc §2 item 2's
 *   own letter): every field's confidence < 0.8 renders the AMBER chip
 *   (ocr-confidence-low, the amber highlight), ≥ 0.8 the GREEN chip
 *   (ocr-confidence-high) — on the queue rows AND the review drawer.
 * - THE SUPPLIER-MATCH PROPOSAL CARD: the proposal (the supplier + the
 *   score) renders — never an assignment; a no-proposal row renders
 *   the honest pick-manually note.
 * - THE ACCEPT GATE: the accept stays disabled until EVERY line carries
 *   the expense account the extraction cannot know (the human
 *   completes the draft); the accept POSTs the FULL reviewed shape to
 *   /ocr/suggestions/:id/confirm (branch + supplier + the edited
 *   lines) → the created DRAFT's number renders with the posting-rides
 *   -the-existing-AP-flow note (never a posting from this board).
 * - THE REJECT ACT: the reason rides the POST (the review-pair law).
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@erp/ui";

import { AiOcrBoard, OCR_CONFIDENCE_THRESHOLD, type OcrSuggestionRow } from "../../components/ai-ocr-board";
import { bffFetch } from "../../lib/client-api";
import type { AccountRow, BranchRow, PartnerRow } from "../../lib/api-types";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

const bffFetchMock = vi.mocked(bffFetch);

const OK = <T,>(data: T) =>
  ({ ok: true, data, status: 200, meta: undefined }) as Awaited<ReturnType<typeof bffFetch>>;
const FAIL = (status: number, code = "X") =>
  ({ ok: false, status, error: { code, message: "x" } }) as Awaited<
    ReturnType<typeof bffFetch>
  >;

const SUGGESTION_ID = "64050000-0000-4000-8000-0000000000f1";
const SUPPLIER_ID = "64050000-0000-4000-8000-0000000000a1";
const BRANCH_ID = "64050000-0000-4000-8000-0000000000e2";
const EXPENSE_ACCOUNT_ID = "64050000-0000-4000-8000-0000000000a2";
const DRAFT_ID = "64050000-0000-4000-8000-0000000000d1";

/** The golden staged suggestion: the supplier name is the classic
 * LOW-confidence field (0.62 < 0.8 → amber); the invoice no/date and
 * the amounts are high; one line's qty is low (0.72). */
function suggestion(overrides: Partial<OcrSuggestionRow> = {}): OcrSuggestionRow {
  return {
    id: SUGGESTION_ID,
    type: "ocr_invoice_draft",
    status: "pending",
    confidence: "0.9600",
    source: "inline",
    created_at: "2026-12-17T00:00:00Z",
    payload: {
      extraction: {
        supplierName: "شركة التوريدات الحديثة",
        supplierNameConfidence: 0.62,
        supplierTaxId: "310000000000003",
        supplierTaxIdConfidence: 0.95,
        invoiceNo: "INV-2026-0042",
        invoiceNoConfidence: 0.99,
        invoiceDate: "2026-12-05",
        invoiceDateConfidence: 0.98,
        dueDate: "2027-01-04",
        dueDateConfidence: 0.88,
        currencyCode: "SAR",
        currencyCodeConfidence: 0.99,
        lines: [
          {
            description: "استشارات فنية",
            descriptionConfidence: 0.92,
            qty: "1",
            qtyConfidence: 0.72,
            unitPrice: "1000",
            unitPriceConfidence: 0.93,
          },
        ],
        vatTotal: "195.0000",
        vatTotalConfidence: 0.94,
        netTotal: "1300.0000",
        netTotalConfidence: 0.95,
        grossTotal: "1495.0000",
        grossTotalConfidence: 0.96,
        usageTokens: 850,
      },
      partnerMatch: {
        supplierId: SUPPLIER_ID,
        supplierName: "Modern Supplies Company",
        score: 1,
      },
    },
    ...overrides,
  };
}

const SUPPLIERS: readonly PartnerRow[] = [
  {
    id: SUPPLIER_ID,
    tenantId: "t",
    kind: "SUPPLIER",
    code: "SUP-01",
    name: "Modern Supplies Company",
    nameAr: "شركة التوريدات الحديثة",
    taxNumber: "310000000000003",
    creditLimit: null,
    creditTermsId: null,
    priceListId: null,
    status: "ACTIVE",
    deletedAt: null,
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
    version: 1,
  } as PartnerRow,
];

const BRANCHES: readonly BranchRow[] = [
  { id: BRANCH_ID, tenantId: "t", code: "MAIN", name: "OCR Branch", nameAr: "فرع القراءة", isActive: true, createdAt: "2026-12-01T00:00:00Z" },
];

const EXPENSE_ACCOUNTS: readonly AccountRow[] = [
  {
    id: EXPENSE_ACCOUNT_ID,
    code: "5100",
    name: "Operating Expenses",
    nameAr: "مصاريف تشغيلية",
    type: "EXPENSE",
    parentId: null,
    isPostable: true,
    currencyCode: null,
    status: "ACTIVE",
  } as AccountRow,
];

function board(rows: readonly OcrSuggestionRow[]) {
  return render(
    <ToastProvider>
      <AiOcrBoard
        locale="ar"
        initialQueue={rows}
        suppliers={SUPPLIERS}
        branches={BRANCHES}
        expenseAccounts={EXPENSE_ACCOUNTS}
      />
    </ToastProvider>,
  );
}

beforeAll(() => {
  // jsdom lacks pointer capture + scrollIntoView — Radix Select needs
  // both (the season-packs house pattern).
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
  if (!Element.prototype.scrollIntoView) {
    Object.defineProperty(Element.prototype, "scrollIntoView", { value: () => {}, writable: true, configurable: true });
  }
});

function openSelect(trigger: HTMLElement): void {
  trigger.focus();
  fireEvent.keyDown(trigger, { key: "Enter" });
}

beforeEach(() => {
  bffFetchMock.mockReset();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("PHASE-064 W-254 — the OCR review board (the staged suggestions queue)", () => {
  it("renders the queue row — the extraction summary + THE SUPPLIER-MATCH PROPOSAL CARD + the source chip", () => {
    bffFetchMock.mockImplementation(async () => FAIL(403));
    board([suggestion()]);
    const row = screen.getByTestId("ocr-queue-row");
    expect(row.textContent).toContain("شركة التوريدات الحديثة");
    expect(row.textContent).toContain("INV-2026-0042");
    expect(row.textContent).toContain("1495.0000");
    // The proposal card: the supplier + the score (a proposal, never an
    // assignment).
    expect(row.textContent).toContain("Modern Supplies Company");
    expect(row.textContent).toContain("1.00");
    // The source chip (the direct-upload path).
    expect(row.textContent).toContain("رفع مباشر");
  });

  it("THE FIELD-LEVEL CONFIDENCE HIGHLIGHTING — the low-confidence field renders the AMBER chip, the high ones the GREEN", () => {
    bffFetchMock.mockImplementation(async () => FAIL(403));
    board([suggestion()]);
    const row = screen.getByTestId("ocr-queue-row");
    // The supplier name (0.62 < 0.8) is amber; the invoice no (0.99),
    // the date (0.98) and the gross (0.96) are green.
    const low = within(row).getAllByTestId("ocr-confidence-low");
    expect(low.length).toBe(1);
    const high = within(row).getAllByTestId("ocr-confidence-high");
    expect(high.length).toBe(4);
    expect(OCR_CONFIDENCE_THRESHOLD).toBe(0.8);
  });

  it("a NO-PROPOSAL row renders the honest pick-manually note (never a guess)", () => {
    bffFetchMock.mockImplementation(async () => FAIL(403));
    const noProposal = suggestion({
      id: "64050000-0000-4000-8000-0000000000f2",
      payload: { ...suggestion().payload, partnerMatch: null },
    });
    board([noProposal]);
    const row = screen.getByTestId("ocr-queue-row");
    expect(row.textContent).toContain("لا اقتراح مطابقة");
  });

  it("THE ACCEPT GATE — the accept stays disabled until every line carries the expense account, then POSTs the FULL reviewed shape → the created DRAFT's number + the existing-AP-flow note", async () => {
    bffFetchMock.mockImplementation(async (path: string) => {
      if (path.startsWith("ai/ocr/queue")) {
        return OK({ rows: [] }) as never;
      }
      if (path === `ai/ocr/suggestions/${SUGGESTION_ID}/confirm`) {
        return OK({ draftId: DRAFT_ID }) as never;
      }
      if (path === `purchasing/supplier-invoices/${DRAFT_ID}`) {
        return OK({ invoiceNo: "INV-2026-0042", status: "DRAFT" }) as never;
      }
      return FAIL(404) as never;
    });
    const user = userEvent.setup();
    board([suggestion()]);
    // Open the review drawer.
    await user.click(screen.getByRole("button", { name: "مراجعة" }));
    const acceptButton = screen.getByTestId("ocr-accept-button") as HTMLButtonElement;
    // The line's account is EMPTY (the extraction cannot know it) — the
    // accept is disabled until the human completes the draft.
    expect(acceptButton.disabled).toBe(true);
    // Pick the expense account for line 0 (the house Radix interaction).
    const line = screen.getByTestId("ocr-line-0");
    openSelect(within(line).getByRole("combobox"));
    const option = (await screen.findAllByRole("option", { name: /5100/ }))[0]!;
    fireEvent.click(option);
    await waitFor(() => {
      expect((screen.getByTestId("ocr-accept-button") as HTMLButtonElement).disabled).toBe(false);
    });
    await user.click(screen.getByTestId("ocr-accept-button"));
    await waitFor(() => {
      const confirmCall = bffFetchMock.mock.calls.find(
        (entry) => typeof entry[0] === "string" && (entry[0] as string).endsWith("/confirm"),
      );
      expect(confirmCall).toBeDefined();
    });
    const confirmCall = bffFetchMock.mock.calls.find(
      (entry) => typeof entry[0] === "string" && (entry[0] as string).endsWith("/confirm"),
    )!;
    expect(confirmCall[0]).toBe(`ai/ocr/suggestions/${SUGGESTION_ID}/confirm`);
    expect(confirmCall[1]).toEqual({
      method: "POST",
      body: {
        edits: {
          branchId: BRANCH_ID,
          supplierId: SUPPLIER_ID,
          invoiceNo: "INV-2026-0042",
          invoiceDate: "2026-12-05",
          dueDate: "2027-01-04",
          currencyCode: "SAR",
          lines: [
            {
              description: "استشارات فنية",
              qty: "1",
              unitPrice: "1000",
              accountId: EXPENSE_ACCOUNT_ID,
            },
          ],
        },
      },
    });
    // The created DRAFT's number + the posting-rides-the-existing-AP-
    // flow note (never a posting from this board).
    await waitFor(() => {
      expect(screen.getByText("INV-2026-0042", { selector: "span.font-mono" })).toBeTruthy();
    });
    expect(screen.getByText(/الترحيل لا يتم من هنا/)).toBeTruthy();
  });

  it("THE REJECT ACT — the reason rides the POST (the review-pair law) + the honest queue refresh", async () => {
    bffFetchMock.mockImplementation(async (path: string) => {
      if (path.startsWith("ai/ocr/queue")) {
        return OK({ rows: [] }) as never;
      }
      if (path.endsWith("/reject")) {
        return OK({ rejected: true }) as never;
      }
      return FAIL(404) as never;
    });
    const user = userEvent.setup();
    board([suggestion()]);
    await user.click(screen.getByRole("button", { name: "مراجعة" }));
    await user.type(screen.getByLabelText("السبب (اختياري)"), "فاتورة مكررة");
    await user.click(screen.getByTestId("ocr-reject-button"));
    await waitFor(() => {
      const rejectCall = bffFetchMock.mock.calls.find(
        (entry) => typeof entry[0] === "string" && (entry[0] as string).endsWith("/reject"),
      );
      expect(rejectCall).toBeDefined();
    });
    const rejectCall = bffFetchMock.mock.calls.find(
      (entry) => typeof entry[0] === "string" && (entry[0] as string).endsWith("/reject"),
    )!;
    expect(rejectCall[1]).toEqual({ method: "POST", body: { reason: "فاتورة مكررة" } });
    // The honest refresh: the queue re-read through the same seam.
    await waitFor(() => {
      expect(
        bffFetchMock.mock.calls.some((entry) => entry[0] === "ai/ocr/queue"),
      ).toBe(true);
    });
    expect(screen.getByText(/تم رفض الاقتراح/)).toBeTruthy();
  });

  it("the typed AI refusal surfaces localized (the opt-in floor — never a raw code)", async () => {
    bffFetchMock.mockImplementation(async (path: string) => {
      if (path.startsWith("ai/ocr/")) {
        return FAIL(403, "AI_NOT_OPTED_IN") as never;
      }
      return FAIL(404) as never;
    });
    const user = userEvent.setup();
    board([suggestion()]);
    await user.click(screen.getByRole("button", { name: "مراجعة" }));
    await user.click(screen.getByTestId("ocr-dismiss-button"));
    await waitFor(() => {
      expect(screen.getByText(/الذكاء الاصطناعي غير مفعّل/)).toBeTruthy();
    });
  });
});
