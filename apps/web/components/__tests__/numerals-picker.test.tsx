import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * PHASE-062 (W-222 — T-14, OA-01): the numerals picker's LAWS —
 * the per-user flag's STORAGE surface (the PUT ux/preferences
 * self-plane with { numerals }), the saved feedback, the typed
 * refusal, and the honest render boundary note. PHASE-063 (W-243 —
 * T-13, OA-01): the COMPLETION — the boundary note is now the LIVE
 * rendering note (the 062-stored preference renders at 063), plus
 * the two standing-law notes (the digit-shape law + the exports'
 * ASCII law) the plan's own letter mandates beside the preference.
 * Rendered with @testing-library/react against jsdom; bffFetch is
 * mocked at the module seam (the onboarding-checklist precedent).
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";

import { NumeralsPicker } from "../../components/numerals-picker";
import { bffFetch } from "../../lib/client-api";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

const bffFetchMock = vi.mocked(bffFetch);

const OK = <T,>(data: T) =>
  ({ ok: true, data, status: 200 }) as Awaited<ReturnType<typeof bffFetch>>;
const FAIL = (status: number) =>
  ({ ok: false, status, error: { code: "X", message: "x" } }) as Awaited<
    ReturnType<typeof bffFetch>
  >;

const labels = {
  title: "شكل الأرقام",
  western: "غربية (123)",
  arabicIndic: "عربية هندية (١٢٣)",
  saved: "تم الحفظ",
  renderNote: "يُعرض هذا التفضيل فوراً على الأسطح الرقمية — خُزِّن في المرحلة 062 واكتمل عرضه في المرحلة 063.",
  groupLabel: "شكل الأرقام",
  shapeNote: "الشكل المعتمد هو الأرقام العربية الهندية ٠١٢٣٤٥٦٧٨٩ — ولا يُعرض الشكل الشرقي ۰۱۲۳۴۵۶۷۸۹ إطلاقاً.",
  exportNote: "تُبقي عمليات التصدير (CSV/Excel) الأرقام الغربية 0-9 في الحقول الآلية.",
};

describe("PHASE-062 W-222 the numerals picker", () => {
  beforeEach(() => {
    bffFetchMock.mockReset();
  });
  afterEach(() => cleanup());

  it("renders the two options with the aria-pressed state on the stored preference", () => {
    render(
      React.createElement(NumeralsPicker, { initial: "arabic-indic", labels }),
    );
    expect(
      screen.getByRole("button", { name: "عربية هندية (١٢٣)" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect(
      screen.getByRole("button", { name: "غربية (123)" }).getAttribute("aria-pressed"),
    ).toBe("false");
  });

  it("choosing an option STORES the flag through the preferences self-plane", async () => {
    bffFetchMock.mockResolvedValueOnce(OK(null));
    const user = userEvent.setup();
    render(React.createElement(NumeralsPicker, { initial: "western", labels }));
    await user.click(screen.getByRole("button", { name: "عربية هندية (١٢٣)" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledTimes(1);
    });
    const firstCall = bffFetchMock.mock.calls[0];
    expect(firstCall?.[0]).toBe("ux/preferences");
    expect(firstCall?.[1]).toEqual({
      method: "PUT",
      body: { numerals: "arabic-indic" },
    });
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toBe("تم الحفظ");
    });
  });

  it("surfaces the typed refusal (the self-plane's own honest shape)", async () => {
    bffFetchMock.mockResolvedValueOnce(FAIL(422));
    const user = userEvent.setup();
    render(React.createElement(NumeralsPicker, { initial: "western", labels }));
    await user.click(screen.getByRole("button", { name: "عربية هندية (١٢٣)" }));
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain("422");
    });
  });

  it("carries the LIVE rendering note (stored at 062 — the rendering completed at 063) + the two standing-law notes", () => {
    render(React.createElement(NumeralsPicker, { initial: "western", labels }));
    // The completion note (the OA-01 closure statement — the 062
    // boundary note honestly retired).
    expect(
      screen.getByText(/خُزِّن في المرحلة 062 واكتمل عرضه في المرحلة 063/),
    ).toBeTruthy();
    // The digit-shape law's disclosure (the Arabic-Indic shape — the
    // Eastern shape never rendered) + the exports' ASCII law.
    expect(screen.getByText(/ولا يُعرض الشكل الشرقي ۰۱۲۳۴۵۶۷۸۹ إطلاقاً/)).toBeTruthy();
    expect(screen.getByText(/تُبقي عمليات التصدير/)).toBeTruthy();
  });
});
