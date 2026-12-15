import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { AccountRow, ManualJournalRow } from "../../lib/api-types";
import { JournalDetailPanel } from "../journal-detail-panel";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

/**
 * PHASE-063 (W-235 — T-05, DF-03): THE JOURNAL DETAIL'S AMOUNT-IN-WORDS
 * ROW — the Σ debit total narrated in the entry's own currency (the
 * api's own server-side enrichment through the W-234 platform, passed
 * to the panel as its own prop). The asserted laws:
 *
 * - THE ROW RIDES THE LINES CARD under the Σ totals line — the same
 *   document's own money figure, narrated beside its digits.
 * - THE REVIEW RIDER: the honest pending notice rides while the W-234
 *   sign-off record is PENDING.
 * - THE HONEST FLOOR: a null/absent member (an unflagged tenant or a
 *   typed narrator refusal) renders NO row — the panel stays
 *   byte-identical to its pre-W-235 form.
 */

const JOURNAL: ManualJournalRow = {
  id: "018f8000-0000-7000-8000-0000000000j1",
  status: "DRAFT",
  entryDate: "2026-12-15",
  currencyCode: "SAR",
  exchangeRate: "1",
  rateSource: "TABLE",
  description: "Opening fixture",
  descriptionAr: null,
  reference: "JV-001",
  recurrenceId: null,
  templateId: null,
  postedJournalId: null,
  approvalStep: 0,
  createdBy: null,
  approvedBy: null,
  cancelledReason: null,
};

const DRAFT_LINES = [
  { direction: "DEBIT", amount: "1234.5600", accountId: "a1", memo: null },
  { direction: "CREDIT", amount: "1234.5600", accountId: "a2", memo: null },
] as const;

const ACCOUNTS: readonly AccountRow[] = [];

function mountPanel(tafqeet?: { words: string; pendingReview: boolean } | null) {
  return render(
    <JournalDetailPanel
      locale="ar"
      journalId={JOURNAL.id}
      draft={JOURNAL}
      draftLines={[...DRAFT_LINES]}
      posted={null}
      accounts={ACCOUNTS}
      canApprove={false}
      canPost={false}
      canReverse={false}
      tafqeet={tafqeet}
    />,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("PHASE-063 W-235 — the journal detail's Tafqeet row (the on-screen journal surface)", () => {
  it("renders the Σ debit narration + the pending notice under the totals line", () => {
    mountPanel({ words: "ألف ومائتان وأربعة وثلاثون ريالاً وست وخمسون هللةً", pendingReview: true });
    const line = screen.getByTestId("journal-tafqeet-line");
    expect(line.textContent).toContain("المبلغ كتابةً");
    expect(line.textContent).toContain("ألف ومائتان وأربعة وثلاثون ريالاً وست وخمسون هللةً");
    expect(line.textContent).toContain("بانتظار المراجعة اللغوية");
    // The Σ totals line still renders (the panel never breaks).
    expect(screen.getByText(/Σ مدين: 1234.56/)).toBeTruthy();
  });

  it("renders NO row for the absent member — the honest floor, the panel stays byte-identical", () => {
    mountPanel(undefined);
    expect(screen.queryByTestId("journal-tafqeet-line")).toBeNull();
    expect(screen.getByText(/Σ مدين: 1234.56/)).toBeTruthy();
  });

  it("renders NO row for the null member (the api's unflagged-tenant floor)", () => {
    mountPanel(null);
    expect(screen.queryByTestId("journal-tafqeet-line")).toBeNull();
  });

  it("the review notice dies at the flip — the reviewed row renders the words alone", () => {
    mountPanel({ words: "ألف ومائتان وأربعة وثلاثون ريالاً وست وخمسون هللةً", pendingReview: false });
    const line = screen.getByTestId("journal-tafqeet-line");
    expect(line.textContent).toContain("المبلغ كتابةً");
    expect(line.textContent).not.toContain("بانتظار المراجعة اللغوية");
  });
});
