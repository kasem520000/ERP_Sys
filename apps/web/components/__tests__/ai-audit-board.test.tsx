import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * PHASE-064 (W-263 — T-15) — THE AI AUDIT BOARD'S LAWS (the owner's
 * audit view over the family's append-only trio):
 *
 * - THE HONEST RENDER: the month-to-date summary + the interactions
 *   ledger (the created time · the feature · the provider/model · the
 *   disposition · the tokens · the outcome's compact render) + the
 *   cost ledger (the per-row canonical cost string + the currency + the
 *   accounting period) all render verbatim — zero client-side float
 *   math (ADR-0009).
 * - THE PERIOD FILTER: the cost ledger re-reads through the same seam
 *   client-side (GET /ai/audit/costs?period=) — the period select's own
 *   vocabulary comes from the fetched rows themselves.
 * - THE HONEST FAILURE FLOOR: a failed re-read surfaces the localized
 *   error state (never a broken board, never a silent empty).
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ToastProvider } from "@erp/ui";

import { AiAuditBoard } from "../../components/ai-audit-board";
import { bffFetch } from "../../lib/client-api";
import type { AiAuditCostRow, AiAuditInteractionRow, AiAuditSummary } from "../../lib/api-types";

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

const SUMMARY: AiAuditSummary = { spent: "12.5000", periodStart: "2026-12-01" };

function interactionRow(): AiAuditInteractionRow {
  return {
    id: "64050000-0000-4000-8000-0000000000i1",
    created_at: "2026-12-18T09:30:00Z",
    actor_user_id: "64050000-0000-4000-8000-0000000000u1",
    feature: "copilot",
    provider_id: "scripted",
    model: "scripted-default",
    prompt_tokens: 120,
    completion_tokens: 80,
    disposition: "answered",
    duration_ms: 250,
    outcome: { answer: "الجواب", toolsUsed: 2 },
  };
}

function costRow(overrides: Partial<AiAuditCostRow> = {}): AiAuditCostRow {
  return {
    id: "64050000-0000-4000-8000-0000000000k1",
    created_at: "2026-12-18T09:30:00Z",
    ai_interaction_id: "64050000-0000-4000-8000-0000000000i1",
    feature: "copilot",
    provider_id: "scripted",
    model: "scripted-default",
    input_tokens: 120,
    output_tokens: 80,
    cost_amount: "0.0400",
    currency_code: "USD",
    period_start: "2026-12-01",
    ...overrides,
  };
}

function board(props: {
  summary?: AiAuditSummary | null;
  interactions?: readonly AiAuditInteractionRow[];
  costs?: readonly AiAuditCostRow[];
  costsError?: string | null;
}) {
  return render(
    <ToastProvider>
      <AiAuditBoard
        locale="ar"
        summary={props.summary ?? SUMMARY}
        summaryError={null}
        interactions={props.interactions ?? [interactionRow()]}
        interactionsError={null}
        costs={props.costs ?? [costRow()]}
        costsError={props.costsError ?? null}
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

beforeEach(() => {
  bffFetchMock.mockReset();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("PHASE-064 W-263 — the AI audit board (the summary + the two append-only ledgers)", () => {
  it("the summary + the two ledgers render honestly — every figure verbatim from the api (ADR-0009)", () => {
    bffFetchMock.mockImplementation(async () => FAIL(403));
    board({});
    // The month-to-date summary (the canonical spend string + the period).
    expect(screen.getByText("12.5000")).toBeTruthy();
    // The summary's period — scoped by testid: the SAME string also renders
    // inside each cost row's period_start span below, so the bare text
    // query is ambiguous (the W-263 test catch, repaired in the same
    // increment — the scoped id, never a weakened getAllByText assertion).
    expect(screen.getByTestId("audit-summary-period").textContent).toBe("2026-12-01");
    // The interactions ledger row: the disposition + the feature + the
    // provider/model + the tokens (in/out) + the outcome's compact render.
    const interaction = screen.getByTestId("audit-interaction-row");
    expect(interaction.textContent).toContain("answered");
    expect(interaction.textContent).toContain("copilot");
    expect(interaction.textContent).toContain("scripted");
    expect(interaction.textContent).toContain("scripted-default");
    expect(interaction.textContent).toContain("120/80");
    const outcome = screen.getByTestId("audit-outcome");
    expect(outcome.textContent).toContain("answer");
    expect(outcome.textContent).toContain("الجواب");
    expect(outcome.textContent).toContain("toolsUsed");
    // The cost ledger row: the canonical cost string + the currency +
    // the accounting period.
    const cost = screen.getByTestId("audit-cost-row");
    expect(cost.textContent).toContain("0.0400");
    expect(cost.textContent).toContain("USD");
    expect(cost.textContent).toContain("2026-12-01");
  });

  it("the period filter re-reads through the same seam (GET ai/audit/costs?period=)", async () => {
    bffFetchMock.mockImplementation(async (path: string) => {
      if (path === "ai/audit/costs?period=2026-12-01") {
        return OK({ rows: [costRow({ id: "64050000-0000-4000-8000-0000000000k2", cost_amount: "1.2500" })] }) as never;
      }
      return FAIL(404) as never;
    });
    board({});
    // Open the period filter + pick the fetched rows' own period.
    const periodTrigger = screen.getByRole("combobox", { name: "الفترة المحاسبية" });
    periodTrigger.focus();
    fireEvent.keyDown(periodTrigger, { key: "Enter" });
    const option = (await screen.findAllByRole("option", { name: "2026-12-01" }))[0]!;
    fireEvent.click(option);
    await waitFor(() => {
      expect(
        bffFetchMock.mock.calls.some((entry) => entry[0] === "ai/audit/costs?period=2026-12-01"),
      ).toBe(true);
    });
    // The re-read rows render (the canonical cost string verbatim).
    await waitFor(() => {
      expect(screen.getByText("1.2500")).toBeTruthy();
    });
  });

  it("the honest failure floor — a failed re-read surfaces the localized error state, the board never breaks", async () => {
    bffFetchMock.mockImplementation(async () => FAIL(0, "NETWORK_ERROR") as never);
    board({});
    // The summary + the interactions ledger still stand.
    expect(screen.getByText("12.5000")).toBeTruthy();
    expect(screen.getByTestId("audit-interaction-row")).toBeTruthy();
    // Change the period → the re-read fails → the localized network
    // error renders in the costs section (never a silent empty).
    const periodTrigger = screen.getByRole("combobox", { name: "الفترة المحاسبية" });
    periodTrigger.focus();
    fireEvent.keyDown(periodTrigger, { key: "Enter" });
    const option = (await screen.findAllByRole("option", { name: "2026-12-01" }))[0]!;
    fireEvent.click(option);
    await waitFor(() => {
      expect(screen.getByText("تعذّر الاتصال بالخادم.")).toBeTruthy();
    });
    // The board never breaks: the summary still renders beneath.
    expect(screen.getByText("12.5000")).toBeTruthy();
  });

  it("the honest empty states — no interactions + no cost rows render their own empty notes", () => {
    bffFetchMock.mockImplementation(async () => FAIL(403));
    board({ interactions: [], costs: [] });
    expect(screen.getByTestId("audit-interactions-empty").textContent).toContain(
      "لا نداءات نموذج مسجّلة بعد.",
    );
    expect(screen.getByTestId("audit-costs-empty").textContent).toContain("لا صفوف تكلفة تحت هذا المرشّح.");
  });
});
