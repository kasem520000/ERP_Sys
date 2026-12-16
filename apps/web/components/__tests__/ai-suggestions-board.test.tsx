import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * PHASE-064 (W-263 — T-15) — THE AI SUGGESTIONS REVIEW BOARD'S LAWS (the
 * family's SHARED review plane over the staged ai_suggestions rows —
 * D-05 THE STAGING LAW + the review-pair law):
 *
 * - THE HONEST RENDER: every typed column renders verbatim (the
 *   confidence is the api's canonical decimal string — zero client-side
 *   float math, ADR-0009); the payload renders its KEY FIELDS
 *   generically (the gl_account proposal's account + the ranking arm +
 *   the target) with the full JSON summary collapsible in a <details>.
 * - THE RESOLVE ACT: the review posts to the SHARED route
 *   (POST /ai/suggestions/:id/resolve {status, note?}) under the
 *   reviewing user's identity, then the queue refreshes through the
 *   same seam — the recorded row IS the deterministic loop's learning
 *   signal.
 * - THE HONEST FAILURE FLOOR: a failed read surfaces the localized
 *   error state (never a broken board, never a raw code).
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@erp/ui";

import { AiSuggestionsBoard } from "../../components/ai-suggestions-board";
import { bffFetch } from "../../lib/client-api";
import type { AiSuggestionQueueRow } from "../../lib/api-types";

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

const SUGGESTION_ID = "64050000-0000-4000-8000-0000000000c1";

/** The golden staged gl_account suggestion: the W-256 payload's own
 * shape (the proposal's account + the arm + the target) + the
 * canonical confidence string. */
function glAccountRow(overrides: Partial<AiSuggestionQueueRow> = {}): AiSuggestionQueueRow {
  return {
    id: SUGGESTION_ID,
    type: "gl_account",
    status: "pending",
    confidence: "0.7400",
    source: "api",
    created_at: "2026-12-18T00:00:00Z",
    payload: {
      proposal: { accountId: "64050000-0000-4000-8000-0000000000a9", score: 0.74 },
      target: { partnerId: "64050000-0000-4000-8000-0000000000b1" },
      arm: "partner",
    },
    ...overrides,
  };
}

function board(rows: readonly AiSuggestionQueueRow[]) {
  return render(
    <ToastProvider>
      <AiSuggestionsBoard locale="ar" initialQueue={rows} />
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

beforeEach(() => {
  bffFetchMock.mockReset();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("PHASE-064 W-263 — the AI suggestions review board (the shared review plane)", () => {
  it("renders the queue row honestly — the typed columns verbatim + the gl_account payload's labeled key fields + the collapsible JSON summary", () => {
    bffFetchMock.mockImplementation(async () => FAIL(403));
    board([glAccountRow()]);
    const row = screen.getByTestId("suggestions-queue-row");
    // The typed columns render verbatim (the type + the status labels,
    // the created date, the canonical confidence string — never a
    // reformatted float).
    expect(row.textContent).toContain("تصنيف الحساب");
    expect(row.textContent).toContain("معلّق");
    expect(row.textContent).toContain("2026-12-18");
    expect(row.textContent).toContain("0.7400");
    // The payload's own compact render: the labeled key fields (the
    // proposal's account + the ranking arm + the target) + the honest
    // full JSON summary inside the collapsible <details>.
    const details = screen.getByTestId("suggestions-payload");
    expect(details.textContent).toContain("الحساب المقترح");
    expect(details.textContent).toContain("64050000-0000-4000-8000-0000000000a9");
    expect(details.textContent).toContain("partner");
    expect(details.textContent).toContain("64050000-0000-4000-8000-0000000000b1");
  });

  it("THE RESOLVE ACT — the review posts to the SHARED route with the note, then the queue refreshes through the same seam (the review-pair law)", async () => {
    bffFetchMock.mockImplementation(async (path: string) => {
      if (path.startsWith("ai/suggestions")) {
        return OK({ rows: [] }) as never;
      }
      return FAIL(404) as never;
    });
    const user = userEvent.setup();
    board([glAccountRow()]);
    // Open the review panel.
    await user.click(screen.getByRole("button", { name: "مراجعة" }));
    await user.type(screen.getByLabelText("ملاحظة المراجعة (اختياري)"), "حساب مطابق لسجل الشريك");
    await user.click(screen.getByRole("button", { name: "قبول" }));
    await waitFor(() => {
      const resolveCall = bffFetchMock.mock.calls.find(
        (entry) =>
          typeof entry[0] === "string" && (entry[0] as string).endsWith("/resolve"),
      );
      expect(resolveCall).toBeDefined();
    });
    const resolveCall = bffFetchMock.mock.calls.find(
      (entry) => typeof entry[0] === "string" && (entry[0] as string).endsWith("/resolve"),
    )!;
    expect(resolveCall[0]).toBe(`ai/suggestions/${SUGGESTION_ID}/resolve`);
    expect(resolveCall[1]).toEqual({
      method: "POST",
      body: { status: "accepted", note: "حساب مطابق لسجل الشريك" },
    });
    // The honest refresh: the queue re-reads through the same seam +
    // the recorded-decision notice renders.
    await waitFor(() => {
      expect(
        bffFetchMock.mock.calls.filter((entry) => entry[0] === "ai/suggestions").length,
      ).toBeGreaterThanOrEqual(1);
    });
    await waitFor(() => {
      expect(screen.getByText(/سُجِّل قرار المراجعة/)).toBeTruthy();
    });
  });

  it("the honest failure floor — a failed read surfaces the localized error state, never a broken board", async () => {
    bffFetchMock.mockImplementation(async () => FAIL(500, "INTERNAL_ERROR"));
    const user = userEvent.setup();
    board([]);
    expect(screen.getByTestId("suggestions-empty")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "تحديث" }));
    await waitFor(() => {
      expect(screen.getByText("تعذّر إتمام المراجعة")).toBeTruthy();
      expect(screen.getByText("حدث خطأ غير متوقع في قراءة الاقتراحات أو مراجعتها.")).toBeTruthy();
    });
    // The board never breaks: the empty state still renders beneath
    // the error (the queue was never replaced by the failed read).
    expect(screen.getByTestId("suggestions-empty")).toBeTruthy();
  });

  it("the type + status filters ride the SHARED queue read (the one endpoint, both filters)", async () => {
    bffFetchMock.mockImplementation(async () => OK({ rows: [] }) as never);
    board([]);
    // Open the type filter + pick the reorder type.
    const typeTrigger = screen.getByRole("combobox", { name: "النوع" });
    typeTrigger.focus();
    fireEvent.keyDown(typeTrigger, { key: "Enter" });
    const option = (await screen.findAllByRole("option", { name: "توصيات إعادة الطلب" }))[0]!;
    fireEvent.click(option);
    await waitFor(() => {
      expect(
        bffFetchMock.mock.calls.some(
          (entry) => entry[0] === "ai/suggestions?type=reorder_recommendation",
        ),
      ).toBe(true);
    });
  });
});
