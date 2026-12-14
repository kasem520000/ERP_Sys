import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * PHASE-062 (W-222 — T-14): the locale packs board's LAWS — the
 * install-from-data act (the example payload posted VERBATIM
 * through the same POST seam), the enable/disable metadata act,
 * the honest uninstall confirm, the register refresh after every
 * write, the typed refusal surface, and THE RENDER PROOF (the
 * preview panel renders the pack's overlaid strings through the
 * ladder with the direction applied — dir=rtl for the Urdu pack,
 * dir=ltr for the French pack). Rendered with @testing-library/react
 * against jsdom; bffFetch is mocked at the module seam (the
 * onboarding-checklist-card precedent).
 */
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";

import {
  LocalePacksBoard,
  type LocalePackExampleView,
  type LocalePackView,
} from "../../components/locale-packs-board";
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
  title: "اللغات والأرقام",
  subtitle: "الحزم القابلة للتثبيت",
  installedTitle: "الحزم المثبتة",
  installedEmpty: "لا حزم مثبتة",
  examplesTitle: "حزم جاهزة",
  codeLabel: "الرمز",
  nameLabel: "الاسم",
  directionLabel: "الاتجاه",
  directionLtr: "من اليسار إلى اليمين",
  directionRtl: "من اليمين إلى اليسار",
  versionLabel: "الإصدار",
  keysLabel: "المفاتيح",
  enabledLabel: "مفعّلة",
  disabledLabel: "معطّلة",
  enableAction: "تفعيل",
  disableAction: "تعطيل",
  installAction: "تثبيت",
  uninstallAction: "إزالة",
  uninstallConfirm: "هل تريد الإزالة؟",
  noticeInstalled: "تم التثبيت",
  noticeUpdated: "تم التحديث",
  noticeRemoved: "تمت الإزالة",
  actionFailed: "فشلت العملية",
  canonicalNote: "العربية والإنجليزية أساس",
  previewTitle: "المعاينة",
  previewNote: "سلّم العرض",
  previewAction: "معاينة",
};

const URDU_PACK: LocalePackView = {
  id: "p-1",
  code: "ur",
  name: { ar: "الأردية", en: "Urdu" },
  direction: "rtl",
  messages: {
    appTitle: "یونیورسل بزنس ERP",
    navHome: "ہوم",
    settingsTitle: "تنظیمی ترتیبات",
  },
  packVersion: 1,
  isEnabled: true,
};

const FRENCH_PACK: LocalePackView = {
  id: "p-2",
  code: "fr",
  name: { ar: "الفرنسية", en: "French" },
  direction: "ltr",
  messages: { appTitle: "ERP Universel d'Entreprise", navHome: "Accueil" },
  packVersion: 1,
  isEnabled: false,
};

const examples: readonly LocalePackExampleView[] = [
  {
    code: "ur",
    name: { ar: "الأردية", en: "Urdu" },
    direction: "rtl",
    packVersion: 1,
    note: null,
    messages: { appTitle: "یونیورسل بزنس ERP", navHome: "ہوم", settingsTitle: "تنظیمی ترتیبات" },
  },
  {
    code: "fr",
    name: { ar: "الفرنسية", en: "French" },
    direction: "ltr",
    packVersion: 1,
    note: null,
    messages: { appTitle: "ERP Universel d'Entreprise", navHome: "Accueil" },
  },
];

function board(packs: readonly LocalePackView[]): React.ReactElement {
  return React.createElement(LocalePacksBoard, {
    locale: "ar",
    initial: packs,
    examples,
    labels,
  });
}

describe("PHASE-062 W-222 the locale packs board", () => {
  beforeEach(() => {
    bffFetchMock.mockReset();
  });
  afterEach(() => cleanup());

  it("renders the honest empty register + both substrate examples", () => {
    render(board([]));
    expect(screen.getByTestId("locale-packs-empty")).toBeTruthy();
    expect(screen.getByTestId("locale-example-ur")).toBeTruthy();
    expect(screen.getByTestId("locale-example-fr")).toBeTruthy();
  });

  it("renders the installed register with both directions + the enabled state", () => {
    render(board([URDU_PACK, FRENCH_PACK]));
    expect(screen.getByTestId("locale-pack-ur").textContent).toContain("من اليمين إلى اليسار");
    expect(screen.getByTestId("locale-pack-fr").textContent).toContain("من اليسار إلى اليمين");
    expect(screen.getByTestId("locale-pack-ur").textContent).toContain("مفعّلة");
    expect(screen.getByTestId("locale-pack-fr").textContent).toContain("معطّلة");
  });

  it("installs an example FROM DATA — the payload posted verbatim through the SAME seam", async () => {
    bffFetchMock.mockResolvedValueOnce(OK(null)); // the POST
    bffFetchMock.mockResolvedValueOnce(OK([URDU_PACK])); // the refreshed register
    const user = userEvent.setup();
    render(board([]));
    await user.click(
      within(screen.getByTestId("locale-example-ur")).getByRole("button", { name: "تثبيت" }),
    );
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledTimes(2);
    });
    const firstCall = bffFetchMock.mock.calls[0];
    expect(firstCall?.[0]).toBe("ux/locale-packs");
    expect(firstCall?.[1]).toEqual({
      method: "POST",
      body: {
        code: "ur",
        name: { ar: "الأردية", en: "Urdu" },
        direction: "rtl",
        messages: { appTitle: "یونیورسل بزنس ERP", navHome: "ہوم", settingsTitle: "تنظیمی ترتیبات" },
        packVersion: 1,
        note: null,
      },
    });
    await waitFor(() => {
      expect(screen.getByTestId("locale-packs-notice").textContent).toBe("تم التثبيت");
    });
  });

  it("surfaces the typed refusal on a forbidden install (the plan gate fails closed — the honest shape)", async () => {
    bffFetchMock.mockResolvedValueOnce(FAIL(403));
    const user = userEvent.setup();
    render(board([]));
    await user.click(
      within(screen.getByTestId("locale-example-fr")).getByRole("button", { name: "تثبيت" }),
    );
    await waitFor(() => {
      expect(screen.getByTestId("locale-packs-error").textContent).toContain("403");
    });
    expect(bffFetchMock).toHaveBeenCalledTimes(1);
  });

  it("the uninstall rides the confirm floor — a cancelled confirm never deletes", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);
    const user = userEvent.setup();
    render(board([URDU_PACK]));
    await user.click(screen.getByRole("button", { name: "إزالة" }));
    expect(confirmSpy).toHaveBeenCalledWith("هل تريد الإزالة؟");
    expect(bffFetchMock).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });

  it("an accepted confirm deletes and refreshes the register", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    bffFetchMock.mockResolvedValueOnce(OK(null)); // the DELETE
    bffFetchMock.mockResolvedValueOnce(OK([])); // the refreshed register
    const user = userEvent.setup();
    render(board([URDU_PACK]));
    await user.click(screen.getByRole("button", { name: "إزالة" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledTimes(2);
    });
    const firstCall = bffFetchMock.mock.calls[0];
    expect(firstCall?.[0]).toBe("ux/locale-packs/p-1");
    expect(firstCall?.[1]).toEqual({ method: "DELETE" });
    await waitFor(() => {
      expect(screen.getByTestId("locale-packs-empty")).toBeTruthy();
    });
  });

  it("the metadata act (enable/disable) PUTs the id with isEnabled", async () => {
    bffFetchMock.mockResolvedValueOnce(OK(null)); // the PUT
    bffFetchMock.mockResolvedValueOnce(OK([])); // the refreshed register
    const user = userEvent.setup();
    render(board([FRENCH_PACK]));
    await user.click(screen.getByRole("button", { name: "تفعيل" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledTimes(2);
    });
    const firstCall = bffFetchMock.mock.calls[0];
    expect(firstCall?.[0]).toBe("ux/locale-packs/p-2");
    expect(firstCall?.[1]).toEqual({ method: "PUT", body: { isEnabled: true } });
  });

  it("THE RENDER PROOF — the preview panel layers the pack's strings through the ladder with the direction applied (dir=rtl for Urdu, dir=ltr for French)", async () => {
    const user = userEvent.setup();
    render(board([URDU_PACK]));
    await user.click(screen.getByRole("button", { name: "معاينة" }));
    const preview = screen.getByTestId("locale-preview-ur");
    expect(preview.getAttribute("dir")).toBe("rtl");
    expect(preview.textContent).toContain("یونیورسل بزنس ERP");
    expect(preview.textContent).toContain("ہوم");
    // a key the pack does not carry falls to the EN base (the ladder)
    expect(preview.textContent).toContain("Sign out");
  });

  it("the French preview renders LTR (both directions proven by the two substrate examples)", async () => {
    const user = userEvent.setup();
    render(board([FRENCH_PACK]));
    await user.click(screen.getByRole("button", { name: "معاينة" }));
    const preview = screen.getByTestId("locale-preview-fr");
    expect(preview.getAttribute("dir")).toBe("ltr");
    expect(preview.textContent).toContain("ERP Universel d'Entreprise");
  });
});
