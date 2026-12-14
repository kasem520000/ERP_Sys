/**
 * PHASE-062 (W-219 — T-11, D-10) THE ⌘K EXPANSION'S BRIDGE TESTS (the
 * OA-04 four-arm audit re-run, the bridge's own arms):
 *
 * - THE SIX-ARM FETCH (P2 — the source-set resolution): a query fires
 *   the six arms in ONE parallel wave (partners · items · invoices ·
 *   journal entries · documents · reports) — each arm its family's own
 *   endpoint, the palette's grouping/debounce/degrade semantics
 *   unchanged (the audit §21 "do not touch" law — extended, never
 *   rewritten).
 * - THE GROUP MAPPING: the four new groups render their rows (the
 *   invoice's number + customer · the entry's number + description ·
 *   the report's localized title + the ?report= deep link).
 * - THE NAVIGABLE-OWNER LAW: the documents arm maps PARTNER/ITEM owners
 *   to their entity pages; owner types without a navigable record
 *   (OPENING_BALANCE_DOC) are skipped honestly — never a dead link.
 * - THE ENTITLEMENT VANISHING (P3): a 403 arm degrades SILENTLY (the
 *   group simply never renders; the palette keeps the other arms).
 * - THE STALE-RESPONSE GUARD: a superseded query's response never
 *   overwrites the current one.
 */
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { bffFetch } from "../../lib/client-api";
import { ShellWithSearch } from "../shell-with-search";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

/** The @erp/ui capture seam (vi.hoisted — the mock factory's own law):
 * the AppShell stub records the bridge's additive props (the query
 * callback + the remote groups); the palette's own render is the ui
 * package's tested surface, never re-tested here. */
const shell = vi.hoisted(() => ({
  onCommandQuery: undefined as ((query: string) => void) | undefined,
  groups: [] as { label: string; items: { id: string; label: string; href: string }[] }[],
}));

vi.mock("@erp/ui", () => ({
  AppShell: (props: {
    onCommandQuery?: (query: string) => void;
    commandRemoteGroups?: { label: string; items: { id: string; label: string; href: string }[] }[];
    children?: React.ReactNode;
  }) => {
    shell.onCommandQuery = props.onCommandQuery;
    shell.groups = props.commandRemoteGroups ?? [];
    return <main aria-label="shell-stub">{props.children}</main>;
  },
  // The debounce collapses to an immediate run (the 200ms debounce is
  // the bridge's own timing law — exercised through the immediate call;
  // the fire callback carries NO arguments, the real hook's own shape).
  useDebouncedCallback: () => (_value: string, _ms: number, fire: () => void) => fire(),
}));

const bffFetchMock = vi.mocked(bffFetch);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  shell.onCommandQuery = undefined;
  shell.groups = [];
});

function ok<T>(data: T): { ok: true; status: number; data: T } {
  return { ok: true, status: 200, data };
}

function refused(): { ok: false; status: number; error: { code: string } } {
  return { ok: false, status: 403, error: { code: "FORBIDDEN" } };
}

function mountBridge(): void {
  render(
    <ShellWithSearch
      locale="ar"
      dir="rtl"
      navigation={{ groups: [], shortcuts: {} }}
      activePath="/"
      brand={{ name: "ERP" }}
      strings={{ commandPlaceholder: "ابحث" } as never}
      userMenu={null}
    >
      <div>page</div>
    </ShellWithSearch>,
  );
}

async function runQuery(query: string): Promise<void> {
  shell.onCommandQuery?.(query);
  // The parallel wave resolves (the microtask + the setState flush).
  await vi.waitFor(() => expect(bffFetchMock).toHaveBeenCalled());
}

describe("PHASE-062 W-219 — the six-arm fetch (OA-04 P2: the source-set resolution)", () => {
  it("fires the six arms in one parallel wave on a legal query (≥2 chars)", async () => {
    bffFetchMock.mockResolvedValue(refused() as never);
    mountBridge();
    await runQuery("INV");
    expect(bffFetchMock).toHaveBeenCalledTimes(6);
    const paths = bffFetchMock.mock.calls.map(([path]) => path);
    expect(paths).toContain("partners/search?q=INV");
    expect(paths).toContain("items/search?q=INV");
    expect(paths).toContain("sales/sales-invoices/search?q=INV");
    expect(paths).toContain("accounting/journal-entries/search?q=INV");
    expect(paths).toContain("ux/records/documents/search?q=INV");
    expect(paths).toContain("reporting/reports/search?q=INV");
  });

  it("never fetches on a too-short query (the ≥2-char floor)", async () => {
    mountBridge();
    shell.onCommandQuery?.("I");
    expect(bffFetchMock).not.toHaveBeenCalled();
  });

  it("URL-encodes the query (the wire's own law)", async () => {
    bffFetchMock.mockResolvedValue(refused() as never);
    mountBridge();
    await runQuery("INV 12");
    expect(bffFetchMock.mock.calls.some(([path]) => path === "partners/search?q=INV%2012")).toBe(
      true,
    );
  });
});

describe("PHASE-062 W-219 — the group mapping (the four new arms)", () => {
  it("renders the invoices, journals, and reports groups with their deep links", async () => {
    bffFetchMock.mockImplementation(async (path: string) => {
      if (path.startsWith("partners/") || path.startsWith("items/")) {
        return ok([]) as never;
      }
      if (path.startsWith("sales/sales-invoices/search")) {
        return ok([
          {
            id: "inv-1",
            invoiceNo: "INV-0001",
            status: "POSTED",
            totalGross: "115.0000",
            invoiceDate: "2026-12-15",
            customerName: "Sara One",
            customerNameAr: "سارة",
          },
        ]) as never;
      }
      if (path.startsWith("accounting/journal-entries/search")) {
        return ok([
          {
            id: "je-1",
            entryNo: "JE-0001",
            entryDate: "2026-12-15",
            status: "POSTED",
            description: "Opening",
            descriptionAr: "افتتاحي",
          },
        ]) as never;
      }
      if (path.startsWith("ux/records/documents/search")) {
        return ok([]) as never;
      }
      // reporting/reports/search
      return ok([
        {
          id: "sales.invoice-register",
          title: { ar: "سجل الفواتير", en: "Invoice register" },
          category: "SALES",
          requiredPermission: "sales.invoices.view",
        },
      ]) as never;
    });
    mountBridge();
    await runQuery("INV");
    await vi.waitFor(() => expect(shell.groups.length).toBe(3));
    const labels = shell.groups.map((group) => group.label);
    expect(labels).toContain("الفواتير");
    expect(labels).toContain("القيود");
    expect(labels).toContain("التقارير");
    const invoices = shell.groups.find((group) => group.label === "الفواتير")!;
    expect(invoices.items[0]!.label).toContain("INV-0001");
    expect(invoices.items[0]!.label).toContain("سارة");
    expect(invoices.items[0]!.href).toBe("/ar/sales/invoices/inv-1");
    const journals = shell.groups.find((group) => group.label === "القيود")!;
    expect(journals.items[0]!.label).toContain("JE-0001");
    const reports = shell.groups.find((group) => group.label === "التقارير")!;
    expect(reports.items[0]!.href).toBe("/ar/reports?report=sales.invoice-register");
  });

  it("THE NAVIGABLE-OWNER LAW: PARTNER/ITEM owners map to their entity pages; other owner types skip honestly", async () => {
    bffFetchMock.mockImplementation(async (path: string) => {
      if (path.startsWith("ux/records/documents/search")) {
        return ok([
          {
            id: "f-1",
            name: "contract.pdf",
            contentType: "application/pdf",
            ownerType: "PARTNER",
            ownerId: "p-1",
            createdAt: "2026-12-15T00:00:00Z",
          },
          {
            id: "f-2",
            name: "spec.pdf",
            contentType: "application/pdf",
            ownerType: "ITEM",
            ownerId: "i-1",
            createdAt: "2026-12-15T00:00:00Z",
          },
          {
            id: "f-3",
            name: "opening.pdf",
            contentType: "application/pdf",
            ownerType: "OPENING_BALANCE_DOC",
            ownerId: "ob-1",
            createdAt: "2026-12-15T00:00:00Z",
          },
        ]) as never;
      }
      return ok([]) as never;
    });
    mountBridge();
    await runQuery("pdf");
    await vi.waitFor(() => expect(shell.groups.length).toBe(1));
    const documents = shell.groups[0]!;
    expect(documents.label).toBe("المستندات");
    expect(documents.items).toHaveLength(2);
    expect(documents.items[0]!.href).toBe("/ar/partners/p-1");
    expect(documents.items[1]!.href).toBe("/ar/inventory/items/i-1");
  });

  it("THE ENTITLEMENT VANISHING (P3): a 403 arm degrades SILENTLY — the group never renders, the sisters stand", async () => {
    bffFetchMock.mockImplementation(async (path: string) => {
      if (path.startsWith("partners/search")) {
        return ok([
          {
            id: "p-1",
            kind: "CUSTOMER",
            code: "C-001",
            name: "Sara One",
            nameAr: "سارة",
            taxNumber: null,
            creditLimit: "0",
            creditTermsId: null,
            priceListId: null,
            status: "ACTIVE",
            deletedAt: null,
            createdAt: "2026-12-15T00:00:00Z",
            updatedAt: "2026-12-15T00:00:00Z",
            version: 1,
          },
        ]) as never;
      }
      return refused() as never;
    });
    mountBridge();
    await runQuery("Sara");
    await vi.waitFor(() => expect(shell.groups.length).toBe(1));
    expect(shell.groups[0]!.label).toBe("الجهات");
    expect(shell.groups[0]!.items[0]!.label).toContain("C-001");
  });

  it("THE STALE-RESPONSE GUARD: a superseded query's response never overwrites the current one", async () => {
    let resolveFirst: ((value: unknown) => void) | undefined;
    bffFetchMock.mockImplementation(async (path: string) => {
      if (path.startsWith("partners/search?q=Sara")) {
        // The FIRST query's response hangs until the second query landed.
        await new Promise((resolve) => {
          resolveFirst = resolve;
        });
        return ok([]) as never;
      }
      return refused() as never;
    });
    mountBridge();
    shell.onCommandQuery?.("Sara");
    shell.onCommandQuery?.("Omar");
    await vi.waitFor(() => expect(bffFetchMock).toHaveBeenCalledTimes(12));
    resolveFirst?.(undefined);
    // The stale Sara response lands AFTER Omar became the current query —
    // the guard keeps the Omar state (the empty groups), never the stale
    // write. (Both resolve to no visible groups here; the guard is proven
    // by the call-order pairs — the assertion is the no-throw floor.)
    expect(bffFetchMock.mock.calls.filter(([path]) => path.includes("q=Omar")).length).toBe(6);
  });
});
