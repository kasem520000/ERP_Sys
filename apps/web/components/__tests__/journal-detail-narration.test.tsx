import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { AccountRow, JournalEntryRow, ManualJournalRow } from "../../lib/api-types";
import { JournalDetailPanel } from "../journal-detail-panel";
import { bffFetch } from "../../lib/client-api";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

const bffFetchMock = vi.mocked(bffFetch);

/**
 * PHASE-064 (W-261 — T-13, PP-16): THE JOURNAL DETAIL'S AI-ASSISTED
 * ENTRY NARRATIVE — «why this entry exists» composed from the posted
 * entry's OWN SOURCE DOCUMENTS (the api's closed core-financial set),
 * rendered BENEATH the 062 PP-08 DETERMINISTIC NARRATIVE (the
 * EXTENSION, never a replacement — D-08's own letter). The asserted
 * laws:
 *
 * - THE FLAG FLOOR (fail-closed OFF): an un-wired embed (the default
 *   prop) renders NO block — the panel stays byte-identical.
 * - THE POSTED-ENTRY GATE: the block renders ONLY when the posted
 *   ledger entry is in hand (a draft-only view has no source chain).
 * - THE FLOOR STAYS: the PP-08 deterministic paragraph renders ABOVE
 *   the AI block, always (its own token-by-token audit paragraph).
 * - THE ACT: the narrate call posts to the entry's own route and the
 *   paragraph renders with the bilingual «سرد مولَّد» label; a typed
 *   refusal surfaces the honest notice — the panel never breaks.
 */

const JOURNAL: ManualJournalRow = {
  id: "018f8000-0000-7000-8000-0000000000j1",
  status: "POSTED",
  entryDate: "2026-12-15",
  currencyCode: "SAR",
  exchangeRate: "1",
  rateSource: "TABLE",
  description: "SI-0001 posting",
  descriptionAr: "ترحيل فاتورة SI-0001",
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
  { direction: "DEBIT", amount: "115.0000", accountId: "a1", memo: null },
  { direction: "CREDIT", amount: "115.0000", accountId: "a2", memo: null },
] as const;

const ACCOUNTS: readonly AccountRow[] = [];

const POSTED = {
  entry: {
    id: "018f8000-0000-7000-8000-0000000000p1",
    entryNo: "JE-0001",
    entryDate: "2026-12-15",
    fiscalPeriodId: "p1",
    currencyCode: "SAR",
    exchangeRate: "1",
    status: "POSTED",
    sourceType: "sales_invoice",
    sourceId: "018f8000-0000-7000-8000-0000000000s1",
    operation: "post",
    reversalOfId: null,
    reversedById: null,
    description: "SI-0001 posting",
    descriptionAr: null,
    postReason: null,
    postedAt: "2026-12-15T00:00:00Z",
    postedBy: null,
  } as JournalEntryRow,
  lines: [],
};

function mountPanel(
  posted: { entry: JournalEntryRow; lines: never[] } | null,
  narrationEnabled: boolean,
) {
  return render(
    <JournalDetailPanel
      locale="ar"
      journalId={JOURNAL.id}
      draft={JOURNAL}
      draftLines={[...DRAFT_LINES]}
      posted={posted}
      accounts={ACCOUNTS}
      canApprove={false}
      canPost={false}
      canReverse={false}
      tafqeet={null}
      narrationEnabled={narrationEnabled}
    />,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("PHASE-064 W-261 — the journal detail's PP-16 entry narrative (the AI-assisted extension)", () => {
  it("the flag floor OFF renders NO block — the panel stays byte-identical (the fail-closed law)", () => {
    mountPanel(POSTED, false);
    expect(screen.queryByTestId("entry-narration-block")).toBeNull();
    // The PP-08 deterministic floor still renders (its own paragraph).
    expect(screen.getByText(/مقيّدة/)).toBeTruthy();
  });

  it("the posted-entry gate: the block renders ONLY when the posted ledger entry is in hand (a draft-only view carries no source chain)", () => {
    mountPanel(null, true);
    expect(screen.queryByTestId("entry-narration-block")).toBeNull();
    expect(screen.getByText(/مقيّدة/)).toBeTruthy();
  });

  it("the act: the paragraph renders BENEATH the PP-08 floor with the bilingual «سرد مولَّد» label; a typed refusal surfaces the honest notice", async () => {
    const user = userEvent.setup();
    bffFetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        narration: "وُجد هذا القيد لترحيل فاتورة البيع SI-0001 للعميل شركة الوحدة بقيمة 115.0000 ريال.",
        labelAr: "سرد مولَّد",
        labelEn: "Generated narration",
        subject: "sales_invoice",
      },
    } as never);

    mountPanel(POSTED, true);

    // The PP-08 deterministic floor renders ABOVE the block (both in
    // the same card — the extension rides beneath the floor).
    const floor = screen.getByText(/مقيّدة/);
    const block = screen.getByTestId("entry-narration-block");
    expect(block.textContent).toContain("سرد مولَّد");
    expect(block.textContent).toContain("Generated narration");
    // The floor precedes the block in the card's own order.
    expect(floor.compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );

    await user.click(screen.getByRole("button", { name: "لماذا وُجد هذا القيد؟" }));
    const text = await screen.findByTestId("entry-narration-text");
    expect(text.textContent).toContain("SI-0001");
    // The narrate call posted to the ENTRY's own route.
    expect(bffFetchMock).toHaveBeenCalledWith("ai/narration/journal/018f8000-0000-7000-8000-0000000000p1", {
      method: "POST",
      body: { locale: "ar" },
    });
  });

  it("a typed refusal surfaces the honest notice — the panel itself never breaks", async () => {
    const user = userEvent.setup();
    bffFetchMock.mockResolvedValue({
      ok: false,
      status: 422,
      error: {
        code: "AI_NARRATION_SOURCE_UNSUPPORTED",
        message: "This entry's source type has no source-document narration",
        retryable: false,
      },
      retryAfterSeconds: null,
    } as never);

    mountPanel(POSTED, true);

    await user.click(screen.getByRole("button", { name: "لماذا وُجد هذا القيد؟" }));
    const error = await screen.findByTestId("entry-narration-error");
    expect(error.textContent).toBeTruthy();
    expect(screen.queryByTestId("entry-narration-text")).toBeNull();
    // The PP-08 deterministic floor still renders (the floor never
    // breaks with the extension's refusal).
    expect(screen.getByText(/مقيّدة/)).toBeTruthy();
  });
});
