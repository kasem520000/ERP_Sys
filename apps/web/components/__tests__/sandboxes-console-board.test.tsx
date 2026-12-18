/**
 * PHASE-059 (W-161 — T-09) THE SANDBOX LIFECYCLE CONSOLE board's
 * component specs (the jobs-console-board pattern): the board renders
 * VERBATIM (the live state + the expiry axes + the sweep's evidence
 * badges — the honest state machine: expired + demoDataPurged, expired
 * without the purge (the credential-unset shape), and the live row),
 * the refresh re-reads through the BFF, the typed refusal renders the
 * localized error, and the AR parity renders Arabic-first.
 *
 * PHASE-065 (W-280 — T-13, D-20, dated 2026-12-18): RE-ANCHORED at the
 * conversion wave — the board gained the sandbox→paid WIZARD (the
 * per-row convert act + the guided plan pick + the dry-run panel + the
 * cutover toast), so the specs wrap in <ToastProvider> (the board's
 * new useToast — the consent-board test convention) and carry the
 * plans pick fixture (the public plans read the page pre-fetches);
 * the verbatim arms additionally pin the wizard's door (the per-row
 * convert act) — the pin-site law honored in the SAME increment that
 * extends the board.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import {
  SandboxesConsoleBoard,
  type SandboxPlanPick,
  type SandboxRowWire,
} from "../sandboxes-console-board";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

const bffFetchMock = vi.mocked(bffFetch);

beforeAll(() => {
  if (!Element.prototype.hasPointerCapture) {
    Object.defineProperty(Element.prototype, "hasPointerCapture", {
      value: () => false,
      writable: true,
      configurable: true,
    });
  }
  if (!Element.prototype.setPointerCapture) {
    Object.defineProperty(Element.prototype, "setPointerCapture", { value: () => {}, writable: true });
  }
  if (!Element.prototype.releasePointerCapture) {
    Object.defineProperty(Element.prototype, "releasePointerCapture", { value: () => {}, writable: true });
  }
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function ok<T>(data: T): { ok: true; data: T; status: number } {
  return { ok: true, data, status: 200 };
}

function refused(status: number): {
  ok: false;
  status: number;
  error: { code: string; message: string };
} {
  return { ok: false, status, error: { code: "FORBIDDEN", message: "no key" } };
}

const PURGED: SandboxRowWire = {
  tenantId: "aaaaaaaa-0000-4000-8000-000000000001",
  name: "Acme Demo",
  status: "SUSPENDED",
  expiresAt: "2026-12-08T00:00:00.000Z",
  maxUsers: 3,
  ownerEmail: "acme@sandbox-expiry.test",
  templateKey: "industry.retail",
  createdAt: "2026-12-01T00:00:00.000Z",
  expired: true,
  demoDataPurged: true,
};

const DEGRADED: SandboxRowWire = {
  ...PURGED,
  tenantId: "aaaaaaaa-0000-4000-8000-000000000002",
  name: "Degraded Demo",
  ownerEmail: "degraded@sandbox-expiry.test",
  demoDataPurged: false,
};

const LIVE: SandboxRowWire = {
  tenantId: "aaaaaaaa-0000-4000-8000-000000000003",
  name: "Live Demo",
  status: "ACTIVE",
  expiresAt: "2027-01-10T00:00:00.000Z",
  maxUsers: 5,
  ownerEmail: "live@sandbox-expiry.test",
  templateKey: "industry.manufacturing",
  createdAt: "2026-12-09T00:00:00.000Z",
  expired: false,
  demoDataPurged: false,
};

/** The wizard's plan pick list (W-280 — the public plans read the page
 * pre-fetches; the placeholder prices ride the OQ-002 badge upstream). */
const PLANS: readonly SandboxPlanPick[] = [
  { key: "starter", name: "Starter", nameAr: "المبتدئة", priceAmount: "149.0000", currencyCode: "SAR" },
  { key: "business", name: "Business", nameAr: "الأعمال", priceAmount: "299.0000", currencyCode: "SAR" },
];

/** The board under its toast host (W-280's useToast seam — the
 * consent-board convention). */
function renderBoard(locale: "en" | "ar", sandboxes: readonly SandboxRowWire[]): void {
  render(
    <ToastProvider>
      <SandboxesConsoleBoard locale={locale} sandboxes={sandboxes} plans={PLANS} />
    </ToastProvider>,
  );
}

describe("PHASE-059 W-161 — the sandbox lifecycle console board", () => {
  it("renders the board verbatim: the three lifecycle shapes side by side", () => {
    bffFetchMock.mockResolvedValue(ok([PURGED, DEGRADED, LIVE]));
    renderBoard("en", [PURGED, DEGRADED, LIVE]);

    expect(screen.getByText("Acme Demo")).toBeTruthy();
    expect(screen.getByText("Degraded Demo")).toBeTruthy();
    expect(screen.getByText("Live Demo")).toBeTruthy();
    // The evidence badges: the purged row carries BOTH; the degraded row
    // carries ONLY the expired badge (the honest credential-unset shape);
    // the live row carries neither (the live label instead).
    expect(screen.getByText("demo data purged")).toBeTruthy();
    expect(screen.getAllByText("Expired")).toHaveLength(2);
    expect(screen.getByText("live")).toBeTruthy();
    // The state column's honest split — the owner emails ride the name cell.
    expect(screen.getByText("acme@sandbox-expiry.test")).toBeTruthy();
    expect(screen.getAllByText("industry.retail")).toHaveLength(2);
    // W-280: THE WIZARD'S DOOR — every row carries the convert act (the
    // platform console's guided migration entry, D-20).
    expect(screen.getAllByText("Convert to paid")).toHaveLength(3);
  });

  it("the refresh re-reads through the BFF and re-folds the board", async () => {
    bffFetchMock.mockResolvedValue(ok([PURGED]));
    renderBoard("en", [LIVE]);
    expect(screen.getByText("Live Demo")).toBeTruthy();

    bffFetchMock.mockResolvedValue(ok([PURGED, DEGRADED, LIVE]));
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => {
      expect(screen.getByText("Degraded Demo")).toBeTruthy();
    });
    expect(bffFetchMock).toHaveBeenCalledWith("platform/sandboxes");
  });

  it("the typed refusal renders the localized error (the FORBIDDEN shape)", async () => {
    bffFetchMock.mockResolvedValue(ok([LIVE]));
    renderBoard("en", [LIVE]);
    bffFetchMock.mockResolvedValue(refused(403));
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => {
      expect(screen.getByText("You do not have permission to do that.")).toBeTruthy();
    });
  });

  it("AR parity: the Arabic dictionary drives the board Arabic-first", () => {
    bffFetchMock.mockResolvedValue(ok([PURGED]));
    renderBoard("ar", [PURGED]);
    expect(screen.getByText("الصناديق المعزولة")).toBeTruthy();
    expect(screen.getByText("بياناتها محذوفة")).toBeTruthy();
    expect(screen.getByText("منتهية")).toBeTruthy();
    // W-280: the wizard's door renders Arabic-first too.
    expect(screen.getByText("تحويل إلى مدفوع")).toBeTruthy();
  });
});
