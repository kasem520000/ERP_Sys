import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@erp/ui";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * PHASE-063 (W-237 — T-07, DF-02, dated 2026-12-15): THE SEASON-COMPARISON
 * REPORT'S WEB SURFACE — `localization.season-comparison`, the
 * season-over-season analytics surface over the season-packs register
 * (step 1's api plane: the contract + the registry registration + the DB
 * acceptance). The web surface rides the EXISTING report workspace (the
 * master plan §0b's own letter: the localization reports ride the
 * registry's catalog surfaces, no new item), so this suite pins the two
 * halves the report's web life actually has:
 *
 * - THE CATALOG LAW (the registration): the workspace's permission
 *   filter — a session holding the family key localization.seasons.manage
 *   sees the registry row (the bilingual title, the analytics category);
 *   a session without it NEVER sees it (the entitlement vanishing — the
 *   api's own guard stays the enforcement, never a feature-existence
 *   leak).
 * - THE RENDERER (the plan's exact spec, proven against the contract's
 *   own output shape — the S2 acceptance's figures, the two seeded
 *   Ramadans + the Eid kind-partition pack): the run POSTs the report
 *   key + the window params; the envelope renders the kind group
 *   headers, the honest first-of-kind dash on every comparison column,
 *   the same-kind LAG fold (Ramadan over Ramadan, never Ramadan over
 *   Eid), the drill to the W-236 pack card, the Decimal-exact totals,
 *   the season-window-law PASS chip, and the same-kind comparison note;
 *   a season-window-law FAIL blocks the export buttons client-side too
 *   (the server blocks them regardless).
 * - THE FAMILY ENTRY (the report's registration INTO the workspace from
 *   the register it reports over): the season-packs board's toolbar
 *   carries the report's own deep link (the T19-WEB mechanism) with the
 *   honest two-year window — the seasons recur annually, so a
 *   season-over-season fold needs two occurrences of a kind inside the
 *   window (the acceptance's own 2025-01-01 → 2026-12-31 shape).
 */
import { ReportWorkspace } from "../../components/report-workspace";
import {
  SEASON_COMPARISON_REPORT_KEY,
  SeasonPacksBoard,
  seasonComparisonEntryWindow,
} from "../../components/season-packs-board";
import { bffFetch } from "../../lib/client-api";
import type {
  ReportRegistryItem,
  ReportResultColumn,
  ReportResultEnvelope,
  ReportRunOutcome,
  SeasonPackView,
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

/** The registry row EXACTLY as the api's snapshot serializes it (step 1's
 * contract: the bilingual title, the analytics category, the family key,
 * the engine's default PDF · XLSX · CSV export formats). */
const SEASON_COMPARISON_REGISTRY: ReportRegistryItem = {
  id: SEASON_COMPARISON_REPORT_KEY,
  title: { ar: "مقارنة المواسم (موسم بموسم)", en: "Season Comparison (Season-over-Season)" },
  category: "analytics",
  requiredPermission: "localization.seasons.manage",
  version: 1,
  executionClass: "inline",
  exportFormats: ["pdf", "xlsx", "csv"],
  semantics: "current",
};

const FAMILY_KEY = "localization.seasons.manage";

/** The contract's own 14 columns, verbatim (season-comparison.contract.ts). */
const COLUMNS: ReportResultColumn[] = [
  { id: "name", label: { ar: "الحزمة", en: "Pack" }, type: "text" },
  { id: "nameAr", label: { ar: "الاسم العربي", en: "Arabic name" }, type: "text" },
  { id: "kind", label: { ar: "النوع", en: "Kind" }, type: "status" },
  { id: "status", label: { ar: "الحالة", en: "Status" }, type: "status" },
  { id: "windowStart", label: { ar: "بداية النافذة", en: "Window start" }, type: "date" },
  { id: "windowEnd", label: { ar: "نهاية النافذة", en: "Window end" }, type: "date" },
  { id: "windowDays", label: { ar: "أيام النافذة", en: "Days" }, type: "qty", numeric: true },
  {
    id: "budgetTotal",
    label: { ar: "إجمالي قالب الموازنة", en: "Budget template total" },
    type: "money",
    numeric: true,
  },
  { id: "profileCount", label: { ar: "ملفات الطلب", en: "Profiles" }, type: "qty", numeric: true },
  {
    id: "avgUpliftPct",
    label: { ar: "متوسط الرفع ٪", en: "Avg uplift %" },
    type: "text",
    numeric: true,
  },
  {
    id: "prevName",
    label: { ar: "الموسم السابق (النوع نفسه)", en: "Previous season (same kind)" },
    type: "text",
  },
  { id: "gapDays", label: { ar: "الفاصل بين الموسمين (يوم)", en: "Gap (days)" }, type: "qty", numeric: true },
  { id: "daysDelta", label: { ar: "فرق أيام النافذة", en: "Days Δ" }, type: "qty", numeric: true },
  { id: "budgetDelta", label: { ar: "فرق الموازنة", en: "Budget Δ" }, type: "money", numeric: true },
  { id: "upliftDelta", label: { ar: "فرق الرفع ٪", en: "Uplift Δ %" }, type: "text", numeric: true },
];

const PACK_1446 = "018f8000-0000-7000-8000-00000000sc46";
const PACK_1447 = "018f8000-0000-7000-8000-00000000sc47";
const PACK_EID = "018f8000-0000-7000-8000-00000000sc3d";
const RUN_ID = "018f8000-0000-7000-8000-00000000sc01";

/**
 * The two-seeded-seasons envelope (the S2 acceptance's own figures — the
 * windows DERIVED from the W-231 Umm al-Qura single source, the SQL's own
 * decimal folds, the kind-ordered rows: eid then ramadan by window start).
 */
function seasonComparisonEnvelope(
  window: { from: string; to: string },
  assertionStatus: "PASS" | "FAIL",
): ReportResultEnvelope {
  const drill = (id: string) => [
    {
      label: { ar: "بطاقة الحزمة الموسمية", en: "The season pack card" },
      route: `/en/accounting/season-packs/${id}`,
    },
  ];
  return {
    reportId: SEASON_COMPARISON_REPORT_KEY,
    contractVersion: 1,
    runId: RUN_ID,
    paramsEcho: { dateFrom: window.from, dateTo: window.to, locale: "en" },
    columns: COLUMNS,
    groups: [
      { key: "eid", label: { ar: "العيد", en: "Eid" } },
      { key: "ramadan", label: { ar: "رمضان", en: "Ramadan" } },
    ],
    rows: [
      {
        key: PACK_EID,
        groupKey: "eid",
        drillLinks: drill(PACK_EID),
        values: {
          name: "Eid al-Fitr 1447",
          nameAr: "عيد الفطر ١٤٤٧",
          kind: "Eid",
          status: "active",
          windowStart: "2026-03-20",
          windowEnd: "2026-03-22",
          windowDays: 3,
          budgetTotal: "0.0000",
          profileCount: 0,
          avgUpliftPct: "—",
          prevName: "—",
          gapDays: "—",
          daysDelta: "—",
          budgetDelta: "—",
          upliftDelta: "—",
        },
      },
      {
        // THE BASELINE SEASON — the kind's first rendered season carries
        // the honest dash on every comparison column (no fabricated
        // baseline, never a zero).
        key: PACK_1446,
        groupKey: "ramadan",
        drillLinks: drill(PACK_1446),
        values: {
          name: "Ramadan 1446",
          nameAr: "رمضان ١٤٤٦",
          kind: "Ramadan",
          status: "active",
          windowStart: "2025-03-01",
          windowEnd: "2025-03-30",
          windowDays: 30,
          budgetTotal: "25000.0000",
          profileCount: 1,
          avgUpliftPct: "25.00",
          prevName: "—",
          gapDays: "—",
          daysDelta: "—",
          budgetDelta: "—",
          upliftDelta: "—",
        },
      },
      {
        // THE CURRENT SEASON — the same-kind LAG fold, every figure the
        // engine's own numeric text.
        key: PACK_1447,
        groupKey: "ramadan",
        drillLinks: drill(PACK_1447),
        values: {
          name: "Ramadan 1447",
          nameAr: "رمضان ١٤٤٧",
          kind: "Ramadan",
          status: "active",
          windowStart: "2026-02-18",
          windowEnd: "2026-03-19",
          windowDays: 30,
          budgetTotal: "40000.0000",
          profileCount: 1,
          avgUpliftPct: "40.00",
          prevName: "Ramadan 1446",
          gapDays: 325,
          daysDelta: 0,
          budgetDelta: "15000.0000",
          upliftDelta: "15.00",
        },
      },
    ],
    totals: [
      {
        id: "packs-rendered",
        label: { ar: "عدد المواسم المعروضة", en: "Seasons rendered" },
        amount: "3",
        kind: "sum",
      },
      {
        id: "budget-total",
        label: { ar: "إجمالي قوالب الموازنة", en: "Total budget templates" },
        amount: "65000.0000",
        kind: "sum",
      },
      {
        id: "profiles-total",
        label: { ar: "إجمالي ملفات الطلب", en: "Total demand profiles" },
        amount: "2",
        kind: "sum",
      },
    ],
    assertions: [
      {
        id: "season-window-law",
        status: assertionStatus,
        ...(assertionStatus === "FAIL"
          ? {
              detail: {
                ar: "صفوف تخالف قانون نافذة الموسم",
                en: "Rows violating the season window law",
              },
            }
          : {}),
      },
    ],
    freshness: { computedAt: "2026-12-15T10:00:00Z", asOf: null, cacheState: "fresh" },
    formatting: { baseCurrency: "SAR", numerals: "western", locale: "en" },
    notes: [
      {
        ar: "المقارنة تقرن كل حزمة بالحزمة السابقة من النوع نفسه حسب بداية النافذة (رمضان مع رمضان)",
        en: "The comparison pairs each pack with the previous pack of the SAME kind by window start (Ramadan over Ramadan) — a kind's first rendered season carries the honest dash; different kinds are never compared",
      },
    ],
  };
}

/** Render the workspace against the season-comparison registry row. */
function renderWorkspace(overrides: Record<string, unknown> = {}): void {
  render(
    <ReportWorkspace
      locale="en"
      registry={[SEASON_COMPARISON_REGISTRY]}
      initialRuns={[]}
      permissions={[FAMILY_KEY, "reporting.reports.export"]}
      canExport
      {...overrides}
    />,
  );
}

/** Wire the inline run outcome + the run-history reads. */
function routeRun(outcome: ReportRunOutcome): void {
  bffFetchMock.mockImplementation(async (path: string) => {
    if (path === "reporting/report-runs") {
      return OK(outcome) as never;
    }
    if (path === "reporting/report-runs?limit=20") {
      return OK([]) as never;
    }
    return FAIL(403) as never;
  });
}

// The board entry's own fixture (the register the report reports over).
function pack(overrides: Partial<SeasonPackView> = {}): SeasonPackView {
  return {
    id: "018f8000-0000-7000-8000-0000000000p1",
    name: "Ramadan 1447",
    nameAr: "رمضان ١٤٤٧",
    kind: "ramadan",
    windowStart: "2026-02-18",
    windowEnd: "2026-03-19",
    budgetTemplate: { lines: [] },
    shiftPattern: [null, null, null, null, null, null, null],
    status: "active",
    note: null,
    noteAr: null,
    version: 1,
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
    profileCount: 2,
    ...overrides,
  };
}

function board(locale: "ar" | "en"): void {
  render(
    <ToastProvider>
      <SeasonPacksBoard
        locale={locale}
        initialPacks={[pack()]}
        calendar="gregorian"
        canManage
        accounts={[]}
        shiftTemplates={[]}
        sessionUserId="user-1"
      />
    </ToastProvider>,
  );
}

beforeAll(() => {
  // The ui Select (Radix) pointer-capture + scroll seams (the
  // report-workspace / season-packs-board house patterns).
  if (!Element.prototype.hasPointerCapture) {
    Object.defineProperty(Element.prototype, "hasPointerCapture", {
      value: () => false,
      writable: true,
      configurable: true,
    });
  }
  if (!Element.prototype.setPointerCapture) {
    Object.defineProperty(Element.prototype, "setPointerCapture", {
      value: () => {},
      writable: true,
      configurable: true,
    });
  }
  if (!Element.prototype.releasePointerCapture) {
    Object.defineProperty(Element.prototype, "releasePointerCapture", {
      value: () => {},
      writable: true,
      configurable: true,
    });
  }
  if (typeof Element.prototype.scrollIntoView !== "function") {
    Object.defineProperty(Element.prototype, "scrollIntoView", {
      value: () => {},
      writable: true,
      configurable: true,
    });
  }
});

beforeEach(() => {
  bffFetchMock.mockReset();
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("PHASE-063 W-237 — the season-comparison report's workspace surface", () => {
  it("THE CATALOG LAW — the registry row renders for a session holding the family key, and NEVER renders without it (the entitlement vanishing; the api's own guard stays the enforcement)", async () => {
    renderWorkspace();
    // The catalog renders the bilingual title (the active locale + the
    // companion line) under the analytics category.
    expect(
      await screen.findByText("Season Comparison (Season-over-Season)"),
    ).toBeTruthy();
    expect(screen.getByText("مقارنة المواسم (موسم بموسم)")).toBeTruthy();
    expect(screen.getByText("analytics")).toBeTruthy();

    // The same registry WITHOUT the family key — the row never surfaces
    // (the workspace's own permission filter; the report key resolves
    // to no selection even if hand-typed into the deep link).
    cleanup();
    renderWorkspace({ permissions: ["reporting.reports.run"], canExport: false });
    // Both empty states (the catalog + the workspace column) carry the
    // honest no-report note — and the registry row never surfaces.
    expect(screen.getAllByText(/No report selected yet/)).toHaveLength(2);
    expect(screen.queryByText("Season Comparison (Season-over-Season)")).toBeNull();
  });

  it("THE RENDERER — the run POSTs the report key + the window params, and the envelope renders per the contract's own shape (the kind groups · the honest first-of-kind dash · the same-kind LAG fold · the drill · the Decimal totals · the season-window-law PASS)", async () => {
    const now = new Date();
    const pad = (value: number): string => String(value).padStart(2, "0");
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const expectedParams = {
      dateFrom: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`,
      dateTo: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(monthEnd)}`,
      locale: "en",
    };
    routeRun({
      runId: RUN_ID,
      status: "SUCCEEDED",
      result: seasonComparisonEnvelope(
        { from: expectedParams.dateFrom, to: expectedParams.dateTo },
        "PASS",
      ),
    });
    const user = userEvent.setup();
    renderWorkspace();

    await user.click(screen.getByText("Season Comparison (Season-over-Season)"));
    await user.click(await screen.findByRole("button", { name: "Run report" }));

    // The run seam: the report key + the engine's own Gregorian window.
    await waitFor(() => {
      const runCall = bffFetchMock.mock.calls.find(
        (entry) => entry[0] === "reporting/report-runs",
      );
      expect(runCall).toBeDefined();
      expect(runCall?.[1]).toEqual({
        method: "POST",
        body: { reportKey: SEASON_COMPARISON_REPORT_KEY, params: expectedParams },
      });
    });

    // THE RESULT — the inline envelope renders (the totals are the
    // result card's own footer — the appearance proves the state).
    await screen.findByText("Seasons rendered");

    // THE KIND GROUP HEADERS — the envelope's own groups, rendered as
    // section rows between the grouped data rows.
    const groupHeaders = screen
      .getAllByRole("row")
      .filter((row) => row.textContent === "Eid" || row.textContent === "Ramadan");
    expect(groupHeaders).toHaveLength(2);

    const rows = screen.getAllByRole("row");

    // THE HONEST FIRST-OF-KIND DASH — Ramadan 1446's comparison columns
    // carry the dash (no fabricated baseline, never a zero).
    const baselineRow = rows.find((row) => row.textContent?.includes("2025-03-01"));
    expect(baselineRow).toBeDefined();
    expect(baselineRow!.textContent).toContain("Ramadan 1446");
    expect(baselineRow!.textContent).toContain("25000.0000");
    expect(baselineRow!.textContent).toContain("25.00");
    expect(baselineRow!.textContent).toContain("—");

    // THE SAME-KIND LAG FOLD — Ramadan 1447 compared with 1446: the
    // previous season, the year-over-year gap, every delta the engine's
    // own numeric text.
    const currentRow = rows.find((row) => row.textContent?.includes("2026-02-18"));
    expect(currentRow).toBeDefined();
    expect(currentRow!.textContent).toContain("Ramadan 1446");
    expect(currentRow!.textContent).toContain("40000.0000");
    expect(currentRow!.textContent).toContain("325");
    expect(currentRow!.textContent).toContain("15000.0000");
    expect(currentRow!.textContent).toContain("15.00");

    // THE KIND PARTITION — the Eid pack references NEITHER Ramadan pack
    // (the honest first-of-kind dash), and its un-authored template
    // folds to the register's own zero at 4dp.
    const eidRow = rows.find((row) => row.textContent?.includes("2026-03-20"));
    expect(eidRow).toBeDefined();
    expect(eidRow!.textContent).toContain("Eid al-Fitr 1447");
    expect(eidRow!.textContent).toContain("0.0000");
    expect(eidRow!.textContent).toContain("—");

    // THE DRILL — the W-236 pack card, the family key's own route.
    const drillLink = within(currentRow!).getByRole("link", {
      name: "The season pack card",
    });
    expect(drillLink.getAttribute("href")).toBe(`/en/accounting/season-packs/${PACK_1447}`);

    // THE DECIMAL-EXACT TOTALS — the rendered seasons, Σ budget at the
    // engine's own 4dp fold, the profiles.
    const packsTotal = screen.getByText("Seasons rendered").closest("tr");
    expect(packsTotal?.textContent).toContain("3");
    const budgetTotal = screen.getByText("Total budget templates").closest("tr");
    expect(budgetTotal?.textContent).toContain("65000.0000");
    const profilesTotal = screen.getByText("Total demand profiles").closest("tr");
    expect(profilesTotal?.textContent).toContain("2");

    // THE WINDOW-LAW ASSERTION — the PASS chip + the same-kind note.
    // (the chip's own text: the id span + the status span — the
    // parentElement is the chip itself)
    const assertionChip = screen.getByText("season-window-law").parentElement;
    expect(assertionChip?.textContent).toContain("PASS");
    expect(screen.getByText(/Ramadan over Ramadan/)).toBeTruthy();

    // THE EXPORT PATH — the registry row's own formats render enabled
    // (the server signs every export; the FAIL floor is the next test).
    for (const label of ["Export PDF", "Export XLSX", "Export CSV"]) {
      const button = screen.getByRole("button", { name: label });
      expect((button as HTMLButtonElement).disabled).toBe(false);
    }
  });

  it("THE EXPORT FLOOR — a season-window-law FAIL blocks the export buttons client-side too (the server blocks them regardless)", async () => {
    routeRun({
      runId: RUN_ID,
      status: "SUCCEEDED",
      result: seasonComparisonEnvelope({ from: "2025-01-01", to: "2026-12-31" }, "FAIL"),
    });
    const user = userEvent.setup();
    renderWorkspace();

    await user.click(screen.getByText("Season Comparison (Season-over-Season)"));
    await user.click(await screen.findByRole("button", { name: "Run report" }));

    await waitFor(() => {
      expect(screen.getByText(/Reconciliation assertion failed/)).toBeTruthy();
    });
    const assertionChip = screen.getByText("season-window-law").parentElement;
    expect(assertionChip?.textContent).toContain("FAIL");
    for (const label of ["Export PDF", "Export XLSX", "Export CSV"]) {
      const button = screen.getByRole("button", { name: label });
      expect((button as HTMLButtonElement).disabled).toBe(true);
    }
  });
});

describe("PHASE-063 W-237 — the family entry (the board's comparison action)", () => {
  it("THE DEEP LINK — the board's toolbar carries the report's own entry: the report key + the honest two-year window (the acceptance's own shape)", () => {
    // The window helper's own law — the two seeded Ramadans (1446 +
    // 1447) sit inside exactly this window: the seasons recur annually,
    // so the season-over-season fold needs two occurrences of a kind.
    expect(seasonComparisonEntryWindow(new Date("2026-12-15T00:00:00Z"))).toEqual({
      from: "2025-01-01",
      to: "2026-12-31",
    });

    // The default read set degrades to the plain table (the board's own
    // 062-framework honest floor).
    bffFetchMock.mockImplementation(async () => FAIL(403));
    board("ar");
    const entry = screen.getByRole("link", { name: "مقارنة المواسم" });
    const window = seasonComparisonEntryWindow();
    expect(entry.getAttribute("href")).toBe(
      `/ar/reports?report=${SEASON_COMPARISON_REPORT_KEY}&dateFrom=${window.from}&dateTo=${window.to}`,
    );
  });

  it("THE EN ENTRY — the same action renders the EN label on the /en route (the AR/EN parity of the family entry)", () => {
    bffFetchMock.mockImplementation(async () => FAIL(403));
    board("en");
    const entry = screen.getByRole("link", { name: "Season comparison" });
    const window = seasonComparisonEntryWindow();
    expect(entry.getAttribute("href")).toBe(
      `/en/reports?report=${SEASON_COMPARISON_REPORT_KEY}&dateFrom=${window.from}&dateTo=${window.to}`,
    );
  });
});
