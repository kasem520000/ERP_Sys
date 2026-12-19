import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * PHASE-066 (W-297 — T-11, D-12): THE RELATED-PARTY CONSOLE BOARD'S
 * LAWS (the islamic-finance-board test pattern; the W-287 API surface's
 * own web seat):
 *
 * - THE REGISTER RENDER: the IAS 24 relation register renders the
 *   API's own answer (the typed taxonomy columns + the D-05 evidence
 *   citation rendered on every row).
 * - THE SoD ACT GATING: a DRAFT row renders the approve act; an
 *   ACTIVE row renders the retire act (the register's own ladder) —
 *   the API's SoD floor (the author never approves) stays the floor,
 *   localized when it refuses typed.
 * - THE TYPED-REFUSAL LOCALIZATION: the SoD refusal code renders the
 *   family's own localized message, never a raw code to the user.
 * - THE HONEST REFRESH: an accepted act re-reads the register through
 *   the SAME seam.
 * - THE EVIDENCE FLOOR: the create act refuses client-side without
 *   the D-05 evidence citation (the belt; the API's zod + service
 *   floors are the braces).
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@erp/ui";

import { IfrsRelatedPartiesBoard } from "../../components/ifrs-related-parties-board";
import { bffFetch } from "../../lib/client-api";
import type { IfrsRelatedPartyRow } from "../../lib/api-types";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

const bffFetchMock = vi.mocked(bffFetch);

const OK = <T,>(data: T) =>
  ({ ok: true, data, status: 200, meta: undefined }) as Awaited<ReturnType<typeof bffFetch>>;
const FAIL = (status: number, code: string) =>
  ({ ok: false, status, error: { code, message: "x" } }) as Awaited<
    ReturnType<typeof bffFetch>
  >;

function relation(overrides: Partial<IfrsRelatedPartyRow> = {}): IfrsRelatedPartyRow {
  return {
    id: "018f9000-0000-7000-8000-0000000000a1",
    code: "RP-001",
    partyType: "PARTNER",
    partyRef: "99999999-9999-4999-8999-999999999999",
    relatedType: "OWNERSHIP",
    relatedPartyRef: null,
    relationDetails: "Parent holding",
    sharePct: "55.00",
    evidence: "Commercial register extract 2026/11/04",
    status: "DRAFT",
    createdBy: "author-1",
    version: 1,
    createdAt: "2026-12-19T00:00:00Z",
    updatedAt: "2026-12-19T00:00:00Z",
    ...overrides,
  };
}

const ROWS: readonly IfrsRelatedPartyRow[] = [
  relation(),
  relation({
    id: "018f9000-0000-7000-8000-0000000000a2",
    code: "RP-002",
    status: "ACTIVE",
  }),
  relation({
    id: "018f9000-0000-7000-8000-0000000000a3",
    code: "RP-003",
    status: "RETIRED",
  }),
];

beforeAll(() => {
  if (!Element.prototype.scrollIntoView) {
    Object.defineProperty(Element.prototype, "scrollIntoView", {
      value: () => {},
      writable: true,
      configurable: true,
    });
  }
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("PHASE-066 W-297 — the related-party console board", () => {
  it("renders the register: the relation rows with the evidence citation on every row (the API's own answer)", async () => {
    bffFetchMock.mockResolvedValue(OK(ROWS));
    render(
      <ToastProvider>
        <IfrsRelatedPartiesBoard locale="ar" />
      </ToastProvider>,
    );
    expect(await screen.findByText("RP-001")).toBeTruthy();
    expect(screen.getByText("RP-002")).toBeTruthy();
    // The three register rows + the create form's selected option (the
    // same typed vocabulary on both surfaces).
    expect(screen.getAllByText("OWNERSHIP").length).toBe(4);
    expect(screen.getAllByText("Commercial register extract 2026/11/04").length).toBeGreaterThan(0);
  });

  it("the ladder's own act gating — a DRAFT row renders the approve act, an ACTIVE row renders the retire act, a RETIRED row renders neither", async () => {
    bffFetchMock.mockResolvedValue(OK(ROWS));
    render(
      <ToastProvider>
        <IfrsRelatedPartiesBoard locale="ar" />
      </ToastProvider>,
    );
    expect(await screen.findByText("RP-001")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "اعتمد" })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "أحيل للتقاعد" })).toHaveLength(1);
  });

  it("the SoD typed refusal renders the family's own localized message — never a raw code", async () => {
    bffFetchMock
      .mockResolvedValueOnce(OK(ROWS))
      .mockResolvedValueOnce(FAIL(403, "RELATED_PARTY_SOD_REFUSED"))
      .mockResolvedValue(OK(ROWS));
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <IfrsRelatedPartiesBoard locale="ar" />
      </ToastProvider>,
    );
    await user.click(await screen.findByRole("button", { name: "اعتمد" }));
    await waitFor(() => {
      expect(
        screen.getByText("قانون الفصل: المُعدّ لا يعتمد ما أعدّه — اطلب اعتماد مستخدم آخر."),
      ).toBeTruthy();
    });
  });

  it("the honest refresh — an accepted act re-reads the register through the SAME seam", async () => {
    bffFetchMock.mockResolvedValue(OK(ROWS));
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <IfrsRelatedPartiesBoard locale="ar" />
      </ToastProvider>,
    );
    await user.click(await screen.findByRole("button", { name: "اعتمد" }));
    await waitFor(() => {
      const reads = bffFetchMock.mock.calls.filter(
        (call) => typeof call[0] === "string" && call[0] === "ifrs/related-parties",
      );
      expect(reads.length).toBeGreaterThanOrEqual(2);
    });
  });

  it("the evidence floor — the create act refuses without the D-05 citation (the client-side belt)", async () => {
    bffFetchMock.mockResolvedValue(OK(ROWS));
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <IfrsRelatedPartiesBoard locale="ar" />
      </ToastProvider>,
    );
    await user.type(await screen.findByLabelText(/الرمز \(حتى 40 حرفًا\)/), "RP-009");
    await user.type(screen.getByLabelText(/معرّف الطرف \(UUID\)/), "99999999-9999-4999-8999-999999999999");
    await user.click(screen.getByRole("button", { name: "سجّل العلاقة" }));
    await waitFor(() => {
      expect(
        screen.getByText(
          "قانون الدليل: كل معدل أو علاقة أو تقدير يستلزم مصدرًا موثقًا — أرفق الدليل ثم أعد المحاولة.",
        ),
      ).toBeTruthy();
    });
    expect(bffFetchMock.mock.calls.filter((call) => call[1]?.method === "POST")).toHaveLength(0);
  });
});
