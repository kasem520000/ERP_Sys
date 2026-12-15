import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * PHASE-063 (W-239 — T-09, DF-10): THE CONTRACT CARD'S OWN LAWS — the
 * schedule grid + the documented structures + the SoD-gated acts
 * (the card's three tab planes, asserted at their client components):
 *
 * - THE SCHEDULE RENDERING: the api's OWN derived rows render
 *   verbatim — the seq, the DUAL-DATE discipline on every schedule
 *   date (the Gregorian record string + the Hijri companion line at
 *   the 'dual' preference), the murabaha identity per installment
 *   (total = cost + markup rendered from the api's own numbers), the
 *   status labels, the paid_on stamp.
 * - THE Σ IDENTITY (the schedule law's own voice at the display
 *   floor): the footer's sums fold the api's own 4dp strings through
 *   EXACT BigInt arithmetic — Σ totals = cost + markup to the cent
 *   (the remainder-on-the-last included, never a float drift).
 * - THE SETTLE GATING: the settle act renders ONLY on an ACTIVE
 *   contract for a session carrying the SoD poster key, ONLY on an
 *   unsettled row (scheduled/due); a paid row renders its stamp, a
 *   draft contract renders no settle at all (the posting act is the
 *   only draft → active entry).
 * - THE SETTLE HONESTY: the settle confirm names the law (settlement
 *   posts NO journal); an accepted settle POSTs the audited act and
 *   re-reads the schedule through the SAME seam.
 * - THE DOCUMENTED STRUCTURES: the three designated accounts render
 *   with their resolved chart names + the ONE recognition journal's
 *   posted shape (DR receivable · CR cost · CR profit) + the
 *   no-interest statement + the SHARIA DISCLAIMER beside them (the
 *   plan's own pairing).
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@erp/ui";

import { IslamicFinanceContractActions } from "../../components/islamic-finance-contract-actions";
import { IslamicFinanceSchedule } from "../../components/islamic-finance-schedule";
import { IslamicFinanceStructures } from "../../components/islamic-finance-structures";
import { bffFetch } from "../../lib/client-api";
import { sumMoney4 } from "../../lib/islamic-finance-labels";
import type {
  AccountRow,
  IslamicFinanceContractView,
  IslamicFinanceInstallmentView,
  IslamicFinanceProductView,
} from "../../lib/api-types";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

const bffFetchMock = vi.mocked(bffFetch);

const OK = <T,>(data: T) =>
  ({ ok: true, data, status: 200, meta: undefined }) as Awaited<ReturnType<typeof bffFetch>>;

const CONTRACT_ID = "018f9000-0000-7000-8000-0000000000c1";

function contract(overrides: Partial<IslamicFinanceContractView> = {}): IslamicFinanceContractView {
  return {
    id: CONTRACT_ID,
    contractNo: "IF-2026-001",
    customerId: "99999999-9999-4999-8999-999999999999",
    customerName: "Gulf Trading Co.",
    customerNameAr: "شركة الخليج التجارية",
    productId: "018f9000-0000-7000-8000-0000000000a1",
    productCode: "MUR-STD",
    productStructure: "murabaha",
    costAmount: "100000.0000",
    markupAmount: "15000.0000",
    installmentCount: 6,
    startDate: "2026-01-31",
    status: "active",
    createdBy: "author-1",
    postedBy: "poster-9",
    postedAt: "2026-12-02T10:00:00Z",
    note: null,
    noteAr: null,
    version: 2,
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-02T10:00:00Z",
    ...overrides,
  };
}

/** The api's OWN derived schedule — the 115,000/6 remainder split the
 * G-79 golden proves at the SQL floor (5 × 19,166.6667 + 19,166.6665
 * = 115,000.0000): the golden's own worked example rendered verbatim. */
function installment(
  seqNo: number,
  overrides: Partial<IslamicFinanceInstallmentView> = {},
): IslamicFinanceInstallmentView {
  const standard = {
    costAmount: "16666.6667",
    markupAmount: "2500.0000",
    totalAmount: "19166.6667",
    status: "scheduled" as const,
    paidOn: null,
  };
  const last = {
    costAmount: "16666.6665",
    markupAmount: "2500.0000",
    totalAmount: "19166.6665",
  };
  const merged = seqNo === 6 ? { ...standard, ...last } : standard;
  return {
    id: `${CONTRACT_ID}-i${seqNo}`,
    contractId: CONTRACT_ID,
    seqNo,
    dueDate: `2026-0${seqNo + 1}-28`,
    ...merged,
    ...overrides,
  } as IslamicFinanceInstallmentView;
}

const SCHEDULE: readonly IslamicFinanceInstallmentView[] = [
  installment(1),
  installment(2),
  installment(3),
  installment(4),
  installment(5),
  installment(6, { status: "paid", paidOn: "2026-03-01" }),
];

const PRODUCT: IslamicFinanceProductView = {
  id: "018f9000-0000-7000-8000-0000000000a1",
  code: "MUR-STD",
  name: "Standard murabaha",
  nameAr: "مرابحة قياسية",
  structure: "murabaha",
  costAccountId: "11111111-1111-4111-8111-111111111111",
  markupReceivableAccountId: "22222222-2222-4222-8222-222222222222",
  profitAccountId: "33333333-3333-4333-8333-333333333333",
  status: "active",
  note: null,
  noteAr: null,
  version: 1,
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
};

const ACCOUNTS: readonly AccountRow[] = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    code: "1401",
    name: "Islamic cost of goods",
    nameAr: "تكلفة البضاعة",
    type: "ASSET",
    parentId: null,
    isPostable: true,
    currencyCode: null,
    status: "ACTIVE",
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    code: "1305",
    name: "Murabaha receivable",
    nameAr: "ذمة المرابحة",
    type: "ASSET",
    parentId: null,
    isPostable: true,
    currencyCode: null,
    status: "ACTIVE",
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    code: "4200",
    name: "Islamic finance profit",
    nameAr: "ربح التمويل الإسلامي",
    type: "REVENUE",
    parentId: null,
    isPostable: true,
    currencyCode: null,
    status: "ACTIVE",
  },
];

beforeEach(() => {
  bffFetchMock.mockReset();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("PHASE-063 W-239 — the contract card (the schedule grid + the structures + the acts)", () => {
  it("THE SCHEDULE RENDERING — the api's own rows render verbatim with the DUAL-DATE discipline on every schedule date", () => {
    bffFetchMock.mockImplementation(async () => OK([]) as never);
    render(
      <ToastProvider>
        <IslamicFinanceSchedule
          locale="ar"
          calendar="dual"
          contractId={CONTRACT_ID}
          contractStatus="active"
          initialInstallments={SCHEDULE}
          canPost
        />
      </ToastProvider>,
    );
    const grid = screen.getByTestId("islamic-finance-schedule-grid");
    // The murabaha identity per installment rendered from the api's
    // own numbers (the 0230 CHECK at the view seam).
    expect(grid.textContent).toContain("16666.6667");
    expect(grid.textContent).toContain("19166.6665");
    // The paid row's own stamp + the status labels.
    const paidRow = screen.getByTestId("islamic-finance-installment-row-6");
    expect(paidRow.textContent).toContain("مدفوعة");
    expect(paidRow.textContent).toContain("2026-03-01");
    expect(screen.getByTestId("islamic-finance-installment-row-1").textContent).toContain(
      "مجدولة",
    );
    // THE DUAL-DATE DISCIPLINE — every schedule date renders the Hijri
    // companion line at the 'dual' preference (the per-user calendar;
    // the Gregorian record string stays the row's own): the six due
    // dates + the paid row's paid_on stamp = seven dual-date renders.
    expect(screen.getAllByTestId("hijri-date-line").length).toBe(SCHEDULE.length + 1);
    expect(screen.getByTestId("islamic-finance-installment-row-1").textContent).toContain(
      "2026-02-28",
    );
  });

  it("THE Σ IDENTITY — the footer folds the api's own 4dp strings EXACTLY (Σ totals = cost + markup, never a float drift)", () => {
    bffFetchMock.mockImplementation(async () => OK([]) as never);
    render(
      <ToastProvider>
        <IslamicFinanceSchedule
          locale="ar"
          calendar="gregorian"
          contractId={CONTRACT_ID}
          contractStatus="active"
          initialInstallments={SCHEDULE}
          canPost={false}
        />
      </ToastProvider>,
    );
    const sumRow = screen.getByTestId("islamic-finance-schedule-sum");
    // The golden's own worked example: Σ = 115,000.0000 EXACTLY (the
    // 6-row remainder split folded through scaled BigInt integers).
    expect(sumMoney4(SCHEDULE.map((row) => row.totalAmount))).toBe("115000.0000");
    expect(sumRow.textContent).toContain("115000.0000");
    // The identity note rides the footer (the schedule law's voice).
    expect(sumRow.textContent).toContain("Σ الأقساط = التكلفة + الهامش بالضبط");
  });

  it("THE SETTLE GATING — the settle act renders only on an ACTIVE contract, only on an unsettled row, only with the poster key", () => {
    bffFetchMock.mockImplementation(async () => OK([]) as never);
    // An ACTIVE contract + the poster key: the unsettled rows carry
    // the settle act; the PAID row renders none.
    const { rerender } = render(
      <ToastProvider>
        <IslamicFinanceSchedule
          locale="ar"
          calendar="gregorian"
          contractId={CONTRACT_ID}
          contractStatus="active"
          initialInstallments={SCHEDULE}
          canPost
        />
      </ToastProvider>,
    );
    expect(screen.getByTestId("islamic-finance-settle-1")).toBeTruthy();
    expect(screen.queryByTestId("islamic-finance-settle-6")).toBeNull();
    // A session WITHOUT the poster key: no settle acts at all (the
    // absent affordance, never the enforcement).
    rerender(
      <ToastProvider>
        <IslamicFinanceSchedule
          locale="ar"
          calendar="gregorian"
          contractId={CONTRACT_ID}
          contractStatus="active"
          initialInstallments={SCHEDULE}
          canPost={false}
        />
      </ToastProvider>,
    );
    expect(screen.queryByTestId("islamic-finance-settle-1")).toBeNull();
    // A DRAFT contract: no settle acts either (the posting act is the
    // only draft → active entry — the settle plane waits for the post).
    rerender(
      <ToastProvider>
        <IslamicFinanceSchedule
          locale="ar"
          calendar="gregorian"
          contractId={CONTRACT_ID}
          contractStatus="draft"
          initialInstallments={SCHEDULE}
          canPost
        />
      </ToastProvider>,
    );
    expect(screen.queryByTestId("islamic-finance-settle-1")).toBeNull();
  });

  it("THE SETTLE HONESTY — the confirm names the law (settlement posts NO journal); an accepted settle POSTs the audited act + re-reads the schedule", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    bffFetchMock.mockImplementation(async (path: string) => {
      if (path.endsWith("/settle")) {
        return OK(installment(1, { status: "paid", paidOn: "2026-03-05" })) as never;
      }
      return OK(
        SCHEDULE.map((row) =>
          row.seqNo === 1 ? installment(1, { status: "paid", paidOn: "2026-03-05" }) : row,
        ),
      ) as never;
    });
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <IslamicFinanceSchedule
          locale="ar"
          calendar="gregorian"
          contractId={CONTRACT_ID}
          contractStatus="active"
          initialInstallments={SCHEDULE}
          canPost
        />
      </ToastProvider>,
    );
    await user.click(screen.getByTestId("islamic-finance-settle-1"));
    const confirmText = vi.mocked(window.confirm).mock.calls[0]![0] as string;
    expect(confirmText).toContain("لا يرحّل أي قيد");
    await waitFor(() => {
      const settleCall = bffFetchMock.mock.calls.find(
        (entry) => typeof entry[0] === "string" && (entry[0] as string).endsWith("/settle"),
      );
      expect(settleCall?.[0]).toBe(
        `localization/islamic-finance/contracts/${CONTRACT_ID}/installments/1/settle`,
      );
      expect(settleCall?.[1]).toEqual({ method: "POST", body: {} });
      // The honest refresh — the whole schedule re-read through the
      // same seam.
      expect(
        bffFetchMock.mock.calls.some(
          (entry) => entry[0] === `localization/islamic-finance/contracts/${CONTRACT_ID}/installments`,
        ),
      ).toBe(true);
    });
    // The refreshed register's own state renders (the paid stamp).
    await waitFor(() => {
      expect(screen.getByTestId("islamic-finance-installment-row-1").textContent).toContain(
        "2026-03-05",
      );
    });
  });

  it("THE DRAFT ACTS — the card's action rail: the post confirm names the recognition journal; the SoD note replaces the button for the creator", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    bffFetchMock.mockImplementation(async () => OK(contract({ status: "draft", postedBy: null })) as never);
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <IslamicFinanceContractActions
          locale="ar"
          contract={contract({ status: "draft", postedBy: null })}
          canManage
          canPost
          sessionUserId="poster-9"
          onMoved={() => undefined}
        />
      </ToastProvider>,
    );
    await user.click(screen.getByTestId(`islamic-finance-post-${CONTRACT_ID}`));
    const confirmText = vi.mocked(window.confirm).mock.calls[0]![0] as string;
    // The confirm names the ONE recognition journal's own shape (the
    // fixed markup recognized ONCE, never re-valued with time).
    expect(confirmText).toContain("قيد الاعتراف الوحيد");
    expect(confirmText).toContain("مرة واحدة");
    expect(bffFetchMock).toHaveBeenCalledWith(
      `localization/islamic-finance/contracts/${CONTRACT_ID}/post`,
      { method: "POST" },
    );
  });

  it("THE DRAFT ACTS (SoD) — the creator's own rail renders the honest note, never the post button; an ACTIVE contract renders nothing here", () => {
    bffFetchMock.mockImplementation(async () => OK([]) as never);
    const { rerender } = render(
      <ToastProvider>
        <IslamicFinanceContractActions
          locale="ar"
          contract={contract({ status: "draft" })}
          canManage
          canPost
          sessionUserId="author-1"
        />
      </ToastProvider>,
    );
    expect(screen.queryByTestId(`islamic-finance-post-${CONTRACT_ID}`)).toBeNull();
    expect(screen.getByTestId(`islamic-finance-sod-note-${CONTRACT_ID}`).textContent).toContain(
      "فصل المهام",
    );
    // The frozen machine: an ACTIVE contract's rail renders nothing
    // (the journals reverse through the standing engine; the settle
    // acts live on the schedule grid).
    rerender(
      <ToastProvider>
        <IslamicFinanceContractActions
          locale="ar"
          contract={contract({ status: "active" })}
          canManage
          canPost
          sessionUserId="poster-9"
        />
      </ToastProvider>,
    );
    expect(screen.queryByTestId(`islamic-finance-post-${CONTRACT_ID}`)).toBeNull();
    expect(screen.queryByTestId(`islamic-finance-cancel-${CONTRACT_ID}`)).toBeNull();
  });

  it("THE DOCUMENTED STRUCTURES — the three designated accounts + the recognition shape + the no-interest statement + the SHARIA DISCLAIMER beside them", () => {
    bffFetchMock.mockImplementation(async () => OK([]) as never);
    render(
      <ToastProvider>
        <IslamicFinanceStructures
          locale="ar"
          product={PRODUCT}
          accounts={ACCOUNTS}
          costAmount="100000.0000"
          markupAmount="15000.0000"
        />
      </ToastProvider>,
    );
    const structures = screen.getByTestId("islamic-finance-structures");
    // The three designated accounts with their resolved chart names
    // (G-79's own shape, documented).
    expect(structures.textContent).toContain("1401 — Islamic cost of goods");
    expect(structures.textContent).toContain("1305 — Murabaha receivable");
    expect(structures.textContent).toContain("4200 — Islamic finance profit");
    // The ONE recognition journal's posted shape.
    expect(structures.textContent).toContain("100000.0000 + 15000.0000");
    expect(structures.textContent).toContain("مدين: حساب الذمة (التكلفة + الهامش)");
    // The no-interest statement.
    expect(structures.textContent).toContain("لا فوائد بأي هيكل");
    // THE SHARIA DISCLAIMER rides the documented structures (the plan's
    // own pairing — the honest-scope statement beside the structures).
    const disclaimer = screen.getByTestId("islamic-finance-sharia-disclaimer");
    expect(structures.contains(disclaimer)).toBe(true);
    expect(disclaimer.textContent).toContain("ليست فتوى");
    expect(disclaimer.textContent).toContain("هيئة شرعية مؤهلة");
  });
});
