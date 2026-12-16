import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * PHASE-064 (W-263 — T-15) — THE AI SETTINGS BOARD'S LAWS (the owner's
 * control plane over GET/PUT /api/v1/ai/settings):
 *
 * - THE OPT-IN FLOOR (INV-045): the toggle defaults OFF (the view's own
 *   fail-closed default) and flipping ON renders the EXPLICIT WARNING
 *   text (the audit + cost ledgers + the hard stop).
 * - THE ZOD MIRROR: the PUT body mirrors ai-settings.controller.ts's
 *   update schema EXACTLY (providerConfig's members ride only when
 *   written; the cap/threshold/currency canonical strings; the
 *   no-training ack).
 * - THE NO-TRAINING GATE: the live provider (http-openai) demands the
 *   ack before the save (the adapter contract clause 1).
 * - THE HONEST FAILURE FLOOR: a typed provider refusal surfaces
 *   localized (never a raw code); the board never breaks.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@erp/ui";

import { AiSettingsBoard } from "../../components/ai-settings-board";
import { bffFetch } from "../../lib/client-api";
import type { AiSettingsView } from "../../lib/api-types";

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

/** The fail-closed default view (a fresh tenant: OFF by construction). */
function freshView(overrides: Partial<AiSettingsView> = {}): AiSettingsView {
  return {
    optIn: false,
    providerId: "scripted",
    providerLabel: "Scripted (deterministic — tests + the degraded default)",
    providerLabelAr: "المبرمَج (حتمي — الاختبارات والوضع المتدهور الافتراضي)",
    model: "",
    baseUrl: null,
    apiKeyConfigured: false,
    monthlyCostCap: "0",
    alertThresholdPct: "80.00",
    costCurrency: "USD",
    note: null,
    noteAr: null,
    requiresNoTrainingAck: false,
    ...overrides,
  };
}

function board(view: AiSettingsView) {
  return render(
    <ToastProvider>
      <AiSettingsBoard locale="ar" initialView={view} />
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

function openSelect(trigger: HTMLElement): void {
  trigger.focus();
  fireEvent.keyDown(trigger, { key: "Enter" });
}

describe("PHASE-064 W-263 — the AI settings board (the owner's control plane)", () => {
  it("THE OPT-IN FLOOR — the toggle defaults OFF (INV-045) and flipping ON renders the explicit warning text", async () => {
    bffFetchMock.mockImplementation(async () => FAIL(403));
    const user = userEvent.setup();
    board(freshView());
    const toggle = screen.getByRole("switch", { name: /تفعيل الذكاء الاصطناعي/ });
    // Default OFF — the fresh tenant is off by construction.
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    expect(screen.queryByText(/بتفعيلك تقبل/)).toBeNull();
    await user.click(toggle);
    await waitFor(() => {
      expect(toggle.getAttribute("aria-checked")).toBe("true");
    });
    // The explicit warning renders when flipping ON.
    expect(screen.getByText(/بتفعيلك تقبل أن تُسجَّل كل نداءات النموذج/)).toBeTruthy();
  });

  it("THE ZOD MIRROR — the PUT body mirrors the controller's update schema exactly (the write-only apiKey rides only when written)", async () => {
    bffFetchMock.mockImplementation(async () => OK(freshView({ optIn: true })) as never);
    const user = userEvent.setup();
    board(freshView());
    // Flip the opt-in ON (the owner's own act).
    await user.click(screen.getByRole("switch", { name: /تفعيل الذكاء الاصطناعي/ }));
    // A fresh WRITE-ONLY apiKey + a cap value (the threshold + the
    // currency ride the view's own canonical strings).
    await user.type(screen.getByLabelText("مفتاح الواجهة (كتابة فقط)"), "sk-test-1234");
    await user.clear(screen.getByLabelText("السقف الشهري للتكلفة"));
    await user.type(screen.getByLabelText("السقف الشهري للتكلفة"), "250");
    await user.click(screen.getByRole("button", { name: "حفظ الإعدادات" }));
    await waitFor(() => {
      expect(bffFetchMock.mock.calls.some((entry) => entry[0] === "ai/settings")).toBe(true);
    });
    const put = bffFetchMock.mock.calls.find((entry) => entry[0] === "ai/settings")!;
    expect(put[1]).toEqual({
      method: "PUT",
      body: {
        optIn: true,
        providerId: "scripted",
        providerConfig: { apiKey: "sk-test-1234" },
        monthlyCostCap: "250",
        alertThresholdPct: "80.00",
        costCurrency: "USD",
        noTrainingAck: false,
      },
    });
    // The saved notice renders (the sealed key never echoes).
    await waitFor(() => {
      expect(screen.getByText(/حُفظت الإعدادات/)).toBeTruthy();
    });
  });

  it("THE NO-TRAINING GATE — the live provider demands the ack before the save (the adapter contract clause 1)", async () => {
    bffFetchMock.mockImplementation(async () => OK(freshView({ providerId: "http-openai", requiresNoTrainingAck: true })) as never);
    const user = userEvent.setup();
    board(freshView());
    // Switch the provider to the live http-openai endpoint.
    const providerSelect = screen.getByRole("combobox", { name: "المزوّد" });
    openSelect(providerSelect);
    const option = (await screen.findAllByRole("option", { name: /نقطة HTTP متوافقة مع OpenAI/ }))[0]!;
    fireEvent.click(option);
    await waitFor(() => {
      expect(screen.getByText(/هذا المزوّد يشترط الإقرار بعدم التدريب قبل الحفظ/)).toBeTruthy();
    });
    const save = screen.getByRole("button", { name: "حفظ الإعدادات" }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    // Tick the ack — the save opens (the provider law satisfied).
    await user.click(screen.getByRole("checkbox"));
    await waitFor(() => {
      expect((screen.getByRole("button", { name: "حفظ الإعدادات" }) as HTMLButtonElement).disabled).toBe(false);
    });
  });

  it("the honest failure floor — the typed provider refusal surfaces localized (never a raw code)", async () => {
    bffFetchMock.mockImplementation(async () => FAIL(400, "AI_PROVIDER_MISCONFIGURED") as never);
    const user = userEvent.setup();
    board(freshView());
    await user.click(screen.getByRole("button", { name: "حفظ الإعدادات" }));
    await waitFor(() => {
      expect(screen.getByText("تعذّر حفظ الإعدادات")).toBeTruthy();
      expect(screen.getByText(/إعداد المزوّد غير مكتمل/)).toBeTruthy();
    });
    // The board never breaks: the form still renders beneath the error.
    expect(screen.getByRole("switch", { name: /تفعيل الذكاء الاصطناعي/ })).toBeTruthy();
  });
});
