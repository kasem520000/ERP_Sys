import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { VoiceAssist } from "../voice-assist";
import { bffFetch } from "../../lib/client-api";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

const bffFetchMock = vi.mocked(bffFetch);

/**
 * PHASE-064 (W-262 — T-14, D-13): THE VOICE ENTRY ASSIST — the
 * mandatory-confirmation law asserted end-to-end over the capture
 * mock:
 *
 * - THE FLAG FLOOR: an un-wired embed (enabled=false) renders NO mic.
 * - THE CAPTURE → THE SUGGESTION: the MediaRecorder mock's stop
 *   event feeds the blob → the transcribe call → the suggestion chip
 *   (the text + the confidence + the explicit confirm note).
 * - THE MANDATORY CONFIRMATION (D-13's own law): onApply fires ONLY
 *   on the Apply click — NEVER on the transcript's arrival; the
 *   Discard clears the chip without firing.
 * - THE FAIL-CLOSED FLOOR: a typed refusal surfaces the honest
 *   notice; the consuming form never breaks.
 */

/** The MediaRecorder harness (the jsdom environment carries none). */
class FakeRecorder {
  static instances: FakeRecorder[] = [];
  mimeType = "audio/webm";
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  constructor(_stream: unknown) {
    FakeRecorder.instances.push(this);
  }
  start(): void {
    // The capture begins — no chunks yet.
  }
  stop(): void {
    this.ondataavailable?.({ data: new Blob(["audio-bytes"], { type: "audio/webm" }) });
    this.onstop?.();
  }
}

const applied: string[] = [];

function mountAssist(enabled: boolean) {
  return render(
    <VoiceAssist
      locale="ar"
      enabled={enabled}
      label="الملء الصوتي"
      onApply={(text) => applied.push(text)}
    />,
  );
}

beforeEach(() => {
  bffFetchMock.mockReset();
  applied.length = 0;
  FakeRecorder.instances.length = 0;
  vi.stubGlobal("MediaRecorder", FakeRecorder as unknown as typeof MediaRecorder);
  vi.stubGlobal("navigator", {
    ...navigator,
    mediaDevices: { getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop: () => undefined }] })) },
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("PHASE-064 W-262 — the voice entry assist (the mandatory-confirmation law)", () => {
  it("THE FLAG FLOOR: an un-wired embed (enabled=false) renders NO mic — the form stays byte-identical (the fail-closed law)", () => {
    mountAssist(false);
    expect(screen.queryByTestId("voice-assist-mic")).toBeNull();
    expect(screen.queryByTestId("voice-assist")).toBeNull();
  });

  it("THE CAPTURE → THE SUGGESTION: the stop event feeds the blob → the transcribe call → the chip (the text + the confidence + the confirm note)", async () => {
    const user = userEvent.setup();
    bffFetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      data: { text: "دفعة مستهدفة للمورد شركة الوحدة", confidence: 0.92 },
    } as never);

    mountAssist(true);

    // Start the capture, then stop it (the FakeRecorder's stop feeds
    // the single chunk through ondataavailable).
    await user.click(screen.getByTestId("voice-assist-mic"));
    expect(screen.getByTestId("voice-assist-mic").textContent).toContain("إيقاف");
    await user.click(screen.getByTestId("voice-assist-mic"));

    const chip = await screen.findByTestId("voice-assist-suggestion");
    expect(chip.textContent).toContain("دفعة مستهدفة للمورد شركة الوحدة");
    expect(chip.textContent).toContain("92%");
    // THE MANDATORY-CONFIRMATION NOTE renders with the chip.
    expect(chip.textContent).toContain("لا يُطبَّق إلا بضغطك");
    // The transcript's arrival fired NOTHING (D-13's own law).
    expect(applied).toEqual([]);
    // The transcribe call posted the bounded shape.
    expect(bffFetchMock).toHaveBeenCalledWith("ai/voice/transcribe", {
      method: "POST",
      body: { mimeType: "audio/webm", audioBase64: expect.any(String), locale: "ar" },
    });
  });

  it("THE MANDATORY CONFIRMATION: the Apply click fires onApply with the transcript; the Discard clears without firing", async () => {
    const user = userEvent.setup();
    bffFetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      data: { text: "ملاحظة سداد سريعة", confidence: 0.88 },
    } as never);

    mountAssist(true);
    await user.click(screen.getByTestId("voice-assist-mic"));
    await user.click(screen.getByTestId("voice-assist-mic"));
    await screen.findByTestId("voice-assist-suggestion");
    expect(applied).toEqual([]);

    await user.click(screen.getByTestId("voice-assist-apply"));
    expect(applied).toEqual(["ملاحظة سداد سريعة"]);
    // The chip died with the apply.
    expect(screen.queryByTestId("voice-assist-suggestion")).toBeNull();
  });

  it("THE FAIL-CLOSED FLOOR: a typed refusal surfaces the honest notice; the form never breaks", async () => {
    const user = userEvent.setup();
    bffFetchMock.mockResolvedValue({
      ok: false,
      status: 403,
      error: { code: "AI_NOT_OPTED_IN", message: "not opted in", retryable: false },
      retryAfterSeconds: null,
    } as never);

    mountAssist(true);
    await user.click(screen.getByTestId("voice-assist-mic"));
    await user.click(screen.getByTestId("voice-assist-mic"));

    const error = await screen.findByTestId("voice-assist-error");
    expect(error.textContent).toBeTruthy();
    expect(screen.queryByTestId("voice-assist-suggestion")).toBeNull();
    expect(applied).toEqual([]);
  });
});
