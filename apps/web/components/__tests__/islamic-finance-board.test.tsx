import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * PHASE-063 (W-239 — T-09, DF-10): THE ISLAMIC FINANCE BOARD'S LAWS —
 * the murabaha/tawarruq family's own management surface:
 *
 * - THE SHARIA DISCLAIMER PLACEMENT (the phase doc's own law): the
 *   board — every surface of the family — renders the honest-scope
 *   disclaimer BEFORE the register (a factual product statement:
 *   structures, not rulings; consult a qualified Sharia board; NEVER a
 *   fatwa — the wording law asserted at the text itself).
 * - THE SoD ACTION GATING (the phase doc's own law: creator ≠ poster):
 *   a DRAFT contract renders the post act ONLY for a session carrying
 *   the poster key localization.islamic-finance.post; a session WITH
 *   the key that IS the contract's own creator renders the honest SoD
 *   note INSTEAD of the button (never a move the api would refuse).
 * - THE PERMISSION FLOOR: an unpermissioned session renders NO act
 *   buttons (the absent affordance, never the enforcement — the api's
 *   RequirePermissions + the typed SoD refusal stay the floors).
 * - THE HONEST REFRESH: an accepted act re-reads the register through
 *   the SAME seam.
 * - THE FILTER LAW: a status-filter change re-runs the SAME filter set
 *   against the api — never a client-side guess.
 * - THE DOCUMENTED STRUCTURES INLINE: the products rows render the
 *   THREE designated accounts (G-79's own shape).
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@erp/ui";

import { IslamicFinanceBoard } from "../../components/islamic-finance-board";
import { bffFetch } from "../../lib/client-api";
import type {
  AccountRow,
  IslamicFinanceContractView,
  IslamicFinanceProductView,
} from "../../lib/api-types";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

const bffFetchMock = vi.mocked(bffFetch);

const OK = <T,>(data: T) =>
  ({ ok: true, data, status: 200, meta: undefined }) as Awaited<ReturnType<typeof bffFetch>>;
const FAIL = (status: number) =>
  ({ ok: false, status, error: { code: "X", message: "x" } }) as Awaited<
    ReturnType<typeof bffFetch>
  >;

function product(overrides: Partial<IslamicFinanceProductView> = {}): IslamicFinanceProductView {
  return {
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
    ...overrides,
  };
}

function contract(overrides: Partial<IslamicFinanceContractView> = {}): IslamicFinanceContractView {
  return {
    id: "018f9000-0000-7000-8000-0000000000c1",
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
    status: "draft",
    createdBy: "author-1",
    postedBy: null,
    postedAt: null,
    note: null,
    noteAr: null,
    version: 1,
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
    ...overrides,
  };
}

const PRODUCTS: readonly IslamicFinanceProductView[] = [
  product(),
  product({
    id: "018f9000-0000-7000-8000-0000000000a2",
    code: "TWR-STD",
    name: "Standard tawarruq",
    structure: "tawarruq",
    status: "retired",
  }),
];

const CONTRACTS: readonly IslamicFinanceContractView[] = [
  contract(),
  contract({
    id: "018f9000-0000-7000-8000-0000000000c2",
    contractNo: "IF-2026-002",
    status: "active",
    createdBy: "author-2",
    postedBy: "poster-9",
    postedAt: "2026-12-02T10:00:00Z",
  }),
  contract({
    id: "018f9000-0000-7000-8000-0000000000c3",
    contractNo: "IF-2026-003",
    status: "completed",
  }),
];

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

/** The default read set: the saved-views read degrades (the plain
 * table) — the board's own 062-framework honest floor. */
function plainRoute(): void {
  bffFetchMock.mockImplementation(async () => FAIL(403));
}

function board(
  overrides: {
    products?: readonly IslamicFinanceProductView[];
    contracts?: readonly IslamicFinanceContractView[];
    canManage?: boolean;
    canPost?: boolean;
    sessionUserId?: string;
  } = {},
) {
  return render(
    <ToastProvider>
      <IslamicFinanceBoard
        locale="ar"
        initialProducts={overrides.products ?? PRODUCTS}
        initialContracts={overrides.contracts ?? CONTRACTS}
        calendar="gregorian"
        canManage={overrides.canManage ?? true}
        canPost={overrides.canPost ?? true}
        sessionUserId={overrides.sessionUserId ?? "poster-9"}
        accounts={ACCOUNTS}
        customers={[]}
      />
    </ToastProvider>,
  );
}

beforeAll(() => {
  // jsdom lacks pointer capture + scrollIntoView — Radix Select
  // needs both (the dsr-board / analytics-compare house pattern).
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

/** The house Radix-select interaction (the statutory-profiles jsdom
 * law: the selects open on focus + Enter — never pointer capture). */
function openSelect(trigger: HTMLElement): void {
  trigger.focus();
  fireEvent.keyDown(trigger, { key: "Enter" });
}

/** The board's own tab switch — the contracts register lives on its
 * own tab (Radix unmounts the inactive TabsContent, the composite
 * Tabs' own law): the contract-side laws open the tab first. */
async function openContractsTab(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.click(screen.getByRole("tab", { name: "العقود" }));
}

describe("PHASE-063 W-239 — the islamic finance board (the murabaha/tawarruq surface)", () => {
  it("THE SHARIA DISCLAIMER PLACEMENT — the board renders the honest-scope statement BEFORE the register (structures, never a fatwa)", () => {
    plainRoute();
    const { container } = board();
    const disclaimer = screen.getByTestId("islamic-finance-sharia-disclaimer");
    // The disclaimer renders BEFORE the board's register (the surface's
    // own first statement — placement asserted, not just presence).
    const register = screen.getByTestId("islamic-finance-products-list");
    expect(disclaimer.compareDocumentPosition(register) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    // THE WORDING LAW (the no-fabricated-content house law): the
    // statement is a factual product disclaimer — it names what the
    // software is NOT (a fatwa / a Sharia ruling / a certification)
    // and what the owner must do (consult a qualified Sharia board).
    expect(disclaimer.textContent).toContain("هياكل محاسبية");
    expect(disclaimer.textContent).toContain("ليست فتوى");
    expect(disclaimer.textContent).toContain("هيئة شرعية مؤهلة");
    void container;
  });

  it("renders the products register's own rows — code, name, structure, the THREE designated accounts inline, the status", () => {
    plainRoute();
    board();
    const murabahaRow = screen.getByTestId("islamic-finance-product-row-018f9000-0000-7000-8000-0000000000a1");
    expect(murabahaRow.textContent).toContain("MUR-STD");
    expect(murabahaRow.textContent).toContain("مرابحة");
    expect(murabahaRow.textContent).toContain("نشط");
    // THE DOCUMENTED STRUCTURES INLINE — the product's three
    // designated accounts resolve through the accounts register
    // (G-79's own shape rendered on the template board).
    const accountsCell = screen.getByTestId(
      "islamic-finance-product-accounts-018f9000-0000-7000-8000-0000000000a1",
    );
    expect(accountsCell.textContent).toContain("1401 — Islamic cost of goods");
    expect(accountsCell.textContent).toContain("1305 — Murabaha receivable");
    expect(accountsCell.textContent).toContain("4200 — Islamic finance profit");
    expect(screen.getByTestId("islamic-finance-product-row-018f9000-0000-7000-8000-0000000000a2").textContent).toContain(
      "تورق",
    );
  });

  it("THE SoD ACTION GATING — the post act renders only with the poster key; the CREATOR renders the honest SoD note instead; non-draft renders nothing", async () => {
    plainRoute();
    board();
    const user = userEvent.setup();
    await openContractsTab(user);
    const draftId = "018f9000-0000-7000-8000-0000000000c1";
    const activeId = "018f9000-0000-7000-8000-0000000000c2";
    const completedId = "018f9000-0000-7000-8000-0000000000c3";
    // A draft authored by ANOTHER user: the post act renders (this
    // session carries the poster key).
    expect(screen.getByTestId(`islamic-finance-post-${draftId}`)).toBeTruthy();
    // The frozen machine: an ACTIVE contract renders no post/cancel
    // here (its journals reverse through the standing engine) and a
    // COMPLETED contract offers nothing.
    expect(screen.queryByTestId(`islamic-finance-post-${activeId}`)).toBeNull();
    expect(screen.queryByTestId(`islamic-finance-cancel-${activeId}`)).toBeNull();
    expect(screen.queryByTestId(`islamic-finance-post-${completedId}`)).toBeNull();
    expect(screen.queryByTestId(`islamic-finance-cancel-${completedId}`)).toBeNull();
    // THE CREATOR FLOOR: the same board, the session IS the draft's
    // own creator — the honest SoD note replaces the button (the
    // creator never posts what they authored).
    cleanup();
    plainRoute();
    board({ sessionUserId: "author-1" });
    await openContractsTab(userEvent.setup());
    expect(screen.queryByTestId(`islamic-finance-post-${draftId}`)).toBeNull();
    expect(screen.getByTestId(`islamic-finance-sod-note-${draftId}`).textContent).toContain(
      "فصل المهام",
    );
  });

  it("THE SoD KEY FLOOR — a session WITHOUT the poster key renders neither the post button nor the note", async () => {
    plainRoute();
    board({ canPost: false });
    await openContractsTab(userEvent.setup());
    expect(
      screen.queryByTestId("islamic-finance-post-018f9000-0000-7000-8000-0000000000c1"),
    ).toBeNull();
    expect(
      screen.queryByTestId("islamic-finance-sod-note-018f9000-0000-7000-8000-0000000000c1"),
    ).toBeNull();
  });

  it("THE PERMISSION FLOOR — an unpermissioned session renders NO authoring affordances (no retire, no cancel, no forms)", () => {
    plainRoute();
    board({ canManage: false, canPost: false });
    for (const id of PRODUCTS.map((row) => row.id)) {
      expect(screen.queryByTestId(`islamic-finance-retire-${id}`)).toBeNull();
    }
    expect(
      screen.queryByTestId("islamic-finance-cancel-018f9000-0000-7000-8000-0000000000c1"),
    ).toBeNull();
    expect(screen.queryByText("قالب أداة جديد")).toBeNull();
    expect(screen.queryByText("عقد تمويل جديد")).toBeNull();
  });

  it("THE HONEST REFRESH — an accepted post confirm POSTs the audited act + re-reads the register through the same seam", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    bffFetchMock.mockImplementation(async (path: string) => {
      if (path.startsWith("analytics/views")) {
        return OK({ views: [] }) as never;
      }
      if (path.endsWith("/post")) {
        return OK(contract()) as never;
      }
      return OK(CONTRACTS) as never;
    });
    const user = userEvent.setup();
    board();
    await openContractsTab(user);
    await user.click(
      screen.getByTestId("islamic-finance-post-018f9000-0000-7000-8000-0000000000c1"),
    );
    await waitFor(() => {
      const postCall = bffFetchMock.mock.calls.find(
        (entry) => typeof entry[0] === "string" && (entry[0] as string).endsWith("/post"),
      );
      expect(postCall?.[0]).toBe(
        "localization/islamic-finance/contracts/018f9000-0000-7000-8000-0000000000c1/post",
      );
      expect(postCall?.[1]).toEqual({ method: "POST" });
    });
    // The refreshed register read (the honest refresh — the same seam).
    await waitFor(() => {
      expect(
        bffFetchMock.mock.calls.some(
          (entry) =>
            entry[0] === "localization/islamic-finance/contracts" && entry[1] === undefined,
        ),
      ).toBe(true);
    });
  });

  it("a cancelled confirm NEVER posts the act", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);
    const user = userEvent.setup();
    plainRoute();
    board();
    await openContractsTab(user);
    await user.click(
      screen.getByTestId("islamic-finance-post-018f9000-0000-7000-8000-0000000000c1"),
    );
    expect(confirmSpy).toHaveBeenCalled();
    expect(bffFetchMock).toHaveBeenCalledTimes(1); // the saved-views degrade read only
  });

  it("THE FILTER LAW — the products status-filter change re-runs the SAME filter set against the api", async () => {
    bffFetchMock.mockImplementation(async (path: string) => {
      if (path.startsWith("analytics/views")) {
        return OK({ views: [] }) as never;
      }
      return OK(PRODUCTS) as never;
    });
    board();
    // The board's own products status filter (the template board's
    // machine: active/retired).
    const trigger = screen.getByRole("combobox", { name: "الحالة" });
    openSelect(trigger);
    const option = (await screen.findAllByRole("option", { name: "متوقف" }))[0]!;
    fireEvent.click(option);
    await waitFor(() => {
      const call = bffFetchMock.mock.calls.find(
        (entry) =>
          typeof entry[0] === "string" &&
          (entry[0] as string).startsWith("localization/islamic-finance/products?"),
      );
      expect(call).toBeDefined();
      expect(call?.[0]).toBe("localization/islamic-finance/products?status=retired");
    });
  });
});
