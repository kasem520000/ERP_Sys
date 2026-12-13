/**
 * PHASE-062 (W-214 — T-06) THE FORM HOOKS' tests (the api-keys-board
 * pattern — renderHook):
 *
 * - THE AUTOSAVE LADDER (FD-09): the local draft lands instantly
 *   (localStorage), the debounced server write fires (1.5 s), and the
 *   hydration ladder prefers the STRICTLY NEWER server value.
 * - THE DOUBLE-SUBMIT GUARD (PP-33): the second act while the first
 *   rides is a no-op (the guarded call returns undefined); the button
 *   state (inFlight) rides the honest window.
 */
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { bffFetch } from "../client-api";
import { clearLocalDraft, useAutosaveDraft, useInFlight } from "../form-hooks";

vi.mock("../client-api", () => ({
  bffFetch: vi.fn(),
}));

const bffFetchMock = vi.mocked(bffFetch);

beforeEach(() => {
  window.localStorage.clear();
  vi.clearAllMocks();
  bffFetchMock.mockResolvedValue({ ok: true, data: null, status: 200 } as never);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("PHASE-062 W-214 — the autosave ladder (FD-09/PP-34)", () => {
  it("THE LOCAL WRITE lands instantly; the debounced server write fires after 1.5s", async () => {
    vi.useFakeTimers();
    bffFetchMock.mockResolvedValue({
      ok: true,
      data: { payload: {}, savedAt: "2026-12-14T01:00:00Z" },
      status: 200,
    } as never);
    const { result } = renderHook(() => useAutosaveDraft("partners.form", null));

    act(() => {
      result.current.save({ name: "Acme" });
    });
    // Local-first: the localStorage write is immediate.
    expect(window.localStorage.getItem("erp.draft.partners.form")).toContain("Acme");
    expect(result.current.saving).toBe(true);
    expect(bffFetchMock).not.toHaveBeenCalledWith(
      "ux/drafts",
      expect.anything(),
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1600);
    });
    expect(bffFetchMock).toHaveBeenCalledWith("ux/drafts", {
      method: "PUT",
      body: JSON.stringify({ surfaceKey: "partners.form", entityId: null, payload: { name: "Acme" } }),
    });
    expect(result.current.saving).toBe(false);
  });

  it("THE HYDRATION LADDER: the local draft hydrates instantly; the server value overrides ONLY when strictly newer", async () => {
    window.localStorage.setItem(
      "erp.draft.partners.form",
      JSON.stringify({ payload: { name: "Local" }, savedAt: "2026-12-14T01:00:00Z" }),
    );
    bffFetchMock.mockResolvedValue({
      ok: true,
      data: { payload: { name: "Server" }, savedAt: "2026-12-14T02:00:00Z" },
      status: 200,
    } as never);
    const { result } = renderHook(() => useAutosaveDraft("partners.form", null));
    // The local value lands instantly.
    expect(result.current.hydrated?.payload.name).toBe("Local");
    // The NEWER server value overrides.
    await waitFor(() => expect(result.current.hydrated?.payload.name).toBe("Server"));

    // The OLDER server value does not override the local truth.
    window.localStorage.setItem(
      "erp.draft.partners.form",
      JSON.stringify({ payload: { name: "Local2" }, savedAt: "2026-12-14T03:00:00Z" }),
    );
    bffFetchMock.mockResolvedValue({
      ok: true,
      data: { payload: { name: "OldServer" }, savedAt: "2026-12-14T02:30:00Z" },
      status: 200,
    } as never);
    const second = renderHook(() => useAutosaveDraft("partners.form", null));
    await waitFor(() => expect(second.result.current.hydrated?.payload.name).toBe("Local2"));
  });

  it("THE DISCARD clears the local draft + the server row (the act's own letter)", async () => {
    const { result } = renderHook(() => useAutosaveDraft("partners.form", null));
    act(() => {
      result.current.save({ name: "Acme" });
    });
    expect(window.localStorage.getItem("erp.draft.partners.form")).not.toBeNull();
    await act(async () => {
      result.current.discard();
    });
    expect(window.localStorage.getItem("erp.draft.partners.form")).toBeNull();
    expect(bffFetchMock).toHaveBeenCalledWith(
      "ux/drafts?surfaceKey=partners.form",
      { method: "DELETE" },
    );
    clearLocalDraft("partners.form", null);
  });

  it("AN EMPTY payload never saves (the empty-form noise floor)", () => {
    const { result } = renderHook(() => useAutosaveDraft("partners.form", null));
    act(() => {
      result.current.save({});
    });
    expect(result.current.saving).toBe(false);
    expect(window.localStorage.getItem("erp.draft.partners.form")).toBeNull();
  });
});

describe("PHASE-062 W-214 — the double-submit guard (PP-33)", () => {
  it("THE SECOND act while the first rides is a no-op", async () => {
    let release: (() => void) | undefined;
    const first = new Promise<string>((resolve) => {
      release = () => resolve("first");
    });
    const { result } = renderHook(() => useInFlight());

    let firstDone: string | undefined;
    let secondDone: string | undefined;
    await act(async () => {
      void result.current.guarded(async () => first).then((value) => {
        firstDone = value;
      });
    });
    expect(result.current.inFlight).toBe(true);

    // The second act while the first rides: the guarded no-op.
    await act(async () => {
      secondDone = await result.current.guarded(async () => "second");
    });
    expect(secondDone).toBeUndefined();
    expect(result.current.inFlight).toBe(true);

    release?.();
    await waitFor(() => {
      expect(result.current.inFlight).toBe(false);
      expect(firstDone).toBe("first");
    });
  });

  it("THE SAME-RENDER double call (the double-click class) sees the guard", async () => {
    let release: (() => void) | undefined;
    const first = new Promise<string>((resolve) => {
      release = () => resolve("first");
    });
    const { result } = renderHook(() => useInFlight());
    const outcomes: Array<string | undefined> = [];
    // Two calls in the SAME render cycle — the ref is the authority.
    void result.current.guarded(async () => first).then((value) => outcomes.push(value));
    void result.current
      .guarded(async () => "second")
      .then((value) => outcomes.push(value ?? "no-op"));
    release?.();
    await waitFor(() => {
      // The no-op resolves immediately; the first act resolves at the
      // release — the ORDER is the promises' own, the CONTENTS the law.
      expect(outcomes).toContain("first");
      expect(outcomes).toContain("no-op");
      expect(outcomes).toHaveLength(2);
    });
  });
});
