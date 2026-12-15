import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * PHASE-063 (W-236 — T-06, DF-02): THE SEASONAL DEMAND PROFILES' LAWS —
 * the 043 feed's own authoring register (the pack card's profiles tab):
 *
 * - THE REGISTER: the profile rows render (the item's own bilingual
 *   name + SKU + the uplift/factor + the note).
 * - THE AUTHORING: the per-item upsert PUTs the (pack, item) natural
 *   key payload; the honest remove rides a confirm (a cancelled confirm
 *   never deletes) + the DELETE stops the feed + every write re-reads
 *   the register through the same seam.
 * - THE ARCHIVED FLOOR: an archived pack's register is CLOSED — the
 *   note renders and NO form (history, never a write surface).
 * - THE TYPED REFUSAL: a refused upsert (the item probe / the uplift
 *   floors) surfaces the honest error — never a guessed row.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { SeasonPackProfiles } from "../../components/season-pack-profiles";
import { bffFetch } from "../../lib/client-api";
import type { ItemRow, SeasonDemandProfileView } from "../../lib/api-types";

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

const PROFILE: SeasonDemandProfileView = {
  id: "018f8000-0000-7000-8000-0000000000f1",
  packId: "018f8000-0000-7000-8000-0000000000p1",
  itemId: "018f8000-0000-7000-8000-0000000000i1",
  itemSku: "SKU-1",
  itemName: "Dates 1kg",
  itemNameAr: "تمر ١ كجم",
  upliftPct: "40.0000",
  demandFactor: null,
  note: "Ramadan lift",
  noteAr: null,
  version: 1,
};

const ITEM: ItemRow = {
  id: "018f8000-0000-7000-8000-0000000000i1",
  sku: "SKU-1",
  name: "Dates 1kg",
  nameAr: "تمر ١ كجم",
  kind: "GOODS",
  uomId: "u1",
  categoryId: null,
  taxCodeId: null,
  costingMethod: "WEIGHTED_AVG",
  trackBatch: false,
  trackSerial: false,
  trackImei: false,
  hasExpiry: false,
  reorderLevel: null,
  reorderQty: null,
  basePrice: "20.0000",
  status: "ACTIVE",
  deletedAt: null,
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
  version: 1,
} as unknown as ItemRow;

function profiles(overrides: { packStatus?: string; rows?: readonly SeasonDemandProfileView[] } = {}) {
  return render(
    <SeasonPackProfiles
      locale="ar"
      packId={PROFILE.packId}
      packStatus={overrides.packStatus ?? "draft"}
      initialProfiles={overrides.rows ?? [PROFILE]}
      items={[ITEM]}
      canManage
    />,
  );
}

/** The house Radix-select interaction (the statutory-profiles jsdom
 * law: the selects open on focus + Enter — never pointer capture). */
function openSelect(trigger: HTMLElement): void {
  trigger.focus();
  fireEvent.keyDown(trigger, { key: "Enter" });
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

describe("PHASE-063 W-236 — the seasonal demand profiles (the 043 feed's authoring register)", () => {
  it("renders the register's own rows — the item, the uplift, the note", () => {
    profiles();
    const row = screen.getByTestId(`season-profile-${PROFILE.itemId}`);
    expect(row.textContent).toContain("تمر ١ كجم");
    expect(row.textContent).toContain("SKU-1");
    expect(row.textContent).toContain("40.0000");
    expect(row.textContent).toContain("Ramadan lift");
  });

  it("THE AUTHORING — the upsert PUTs the (pack, item) natural-key payload + re-reads the register", async () => {
    bffFetchMock.mockResolvedValueOnce(OK(PROFILE)); // the PUT
    bffFetchMock.mockResolvedValueOnce(OK([PROFILE])); // the refreshed register
    const user = userEvent.setup();
    profiles({ rows: [] });
    expect(screen.getByTestId("season-profiles-empty")).toBeTruthy();
    openSelect(screen.getByRole("combobox", { name: "الصنف" }));
    const option = (await screen.findAllByRole("option", { name: /SKU-1/ }))[0]!;
    fireEvent.click(option);
    await user.type(screen.getByLabelText("نسبة الرفع ٪"), "25");
    await user.click(screen.getByRole("button", { name: "حفظ الملف" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledTimes(2);
    });
    const [path, init] = bffFetchMock.mock.calls[0]!;
    expect(path).toBe(`localization/season-packs/${PROFILE.packId}/demand-profiles`);
    // bffFetch stringifies the body itself — the component passes the
    // raw object (the client-api seam's own law).
    const body = (init as { body: Record<string, unknown> }).body;
    expect(body).toEqual({
      itemId: PROFILE.itemId,
      upliftPct: "25",
      demandFactor: null,
      note: null,
    });
    expect(screen.getByTestId("season-profiles-list")).toBeTruthy();
  });

  it("the honest remove rides a confirm — a cancelled confirm never deletes", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);
    const user = userEvent.setup();
    profiles();
    await user.click(screen.getByRole("button", { name: "إزالة" }));
    expect(confirmSpy).toHaveBeenCalledWith("إزالة ملف الطلب لهذا الصنف؟");
    expect(bffFetchMock).not.toHaveBeenCalled();
  });

  it("an accepted confirm DELETEs the profile (the remove stops the feed) + re-reads", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    bffFetchMock.mockResolvedValueOnce(OK({ removed: true })); // the DELETE
    bffFetchMock.mockResolvedValueOnce(OK([])); // the refreshed register
    const user = userEvent.setup();
    profiles();
    await user.click(screen.getByRole("button", { name: "إزالة" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledTimes(2);
    });
    const [path, init] = bffFetchMock.mock.calls[0]!;
    expect(path).toBe(
      `localization/season-packs/${PROFILE.packId}/demand-profiles/${PROFILE.itemId}`,
    );
    expect(init).toEqual({ method: "DELETE" });
    await waitFor(() => {
      expect(screen.getByTestId("season-profiles-empty")).toBeTruthy();
    });
  });

  it("THE ARCHIVED FLOOR — an archived pack's register is closed (the note renders, no form)", () => {
    profiles({ packStatus: "archived" });
    expect(screen.getByText(/الحزمة مؤرشفة — سجل ملفات الطلب مُغلق/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "حفظ الملف" })).toBeNull();
    expect(screen.queryByRole("button", { name: "إزالة" })).toBeNull();
  });

  it("THE TYPED REFUSAL — a refused upsert surfaces the honest error, never a guessed row", async () => {
    bffFetchMock.mockResolvedValueOnce(FAIL(422));
    const user = userEvent.setup();
    profiles({ rows: [] });
    openSelect(screen.getByRole("combobox", { name: "الصنف" }));
    const option = (await screen.findAllByRole("option", { name: /SKU-1/ }))[0]!;
    fireEvent.click(option);
    await user.type(screen.getByLabelText("نسبة الرفع ٪"), "1");
    await user.click(screen.getByRole("button", { name: "حفظ الملف" }));
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain("فشلت العملية (422)");
    });
    expect(screen.getByTestId("season-profiles-empty")).toBeTruthy();
  });
});
