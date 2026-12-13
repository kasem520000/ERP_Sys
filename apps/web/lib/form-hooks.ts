"use client";

/**
 * PHASE-062 (W-214 — T-06, CR-32; FD-09/PP-34 the autosave drafts;
 * PP-33 the idempotency double-submit guard): the two list-framework
 * form hooks.
 *
 * - useAutosaveDraft: LOCAL-FIRST (localStorage — the report-workspace
 *   precedent), then the debounced server persistence (PUT /ux/drafts —
 *   the document_drafts register). The hydration ladder: the local
 *   value lands instantly (the tab-reload case); the server value
 *   overrides ONLY when strictly newer (savedAt > local savedAt — the
 *   same-device cross-tab case). A draft NEVER posts — it is the form's
 *   own state, restored verbatim.
 * - useInFlight (PP-33): the retry-button's in-flight law as a shared
 *   hook for EVERY mutating form — the second submit while the first
 *   rides is a guarded no-op (the idempotency floor at the button).
 */
import { useCallback, useEffect, useRef, useState } from "react";

import { bffFetch } from "./client-api";

export interface AutosavedDraft {
  payload: Record<string, unknown>;
  savedAt: string;
}

const AUTOSAVE_DEBOUNCE_MS = 1500;

function localKey(surfaceKey: string, entityId: string | null): string {
  return `erp.draft.${surfaceKey}${entityId === null ? "" : `.${entityId}`}`;
}

function readLocalDraft(surfaceKey: string, entityId: string | null): AutosavedDraft | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(localKey(surfaceKey, entityId));
    if (raw === null) {
      return null;
    }
    const parsed = JSON.parse(raw) as { payload?: unknown; savedAt?: unknown };
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      typeof parsed.payload === "object" &&
      parsed.payload !== null &&
      !Array.isArray(parsed.payload) &&
      typeof parsed.savedAt === "string"
    ) {
      return { payload: parsed.payload as Record<string, unknown>, savedAt: parsed.savedAt };
    }
    return null;
  } catch {
    return null;
  }
}

function writeLocalDraft(surfaceKey: string, entityId: string | null, draft: AutosavedDraft): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(localKey(surfaceKey, entityId), JSON.stringify(draft));
  } catch {
    // The honest degrade: the local write is best-effort (a full quota
    // or a private-mode refusal never blocks the form).
  }
}

export function clearLocalDraft(surfaceKey: string, entityId: string | null): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.removeItem(localKey(surfaceKey, entityId));
  } catch {
    // best-effort, same as the write
  }
}

export interface AutosaveState {
  /** The hydrated draft (the local value instantly; the server value
   * when strictly newer) — null when none exists. */
  hydrated: AutosavedDraft | null;
  /** The debounced server save's status (the honest indicator). */
  saving: boolean;
}

/**
 * The autosave: call `save(payload)` on every form change; the local
 * write lands instantly, the server write debounces (1.5 s) and only
 * fires when the payload is non-empty. The hydration effect runs once
 * on mount.
 */
export function useAutosaveDraft(
  surfaceKey: string,
  entityId: string | null,
): AutosaveState & { save: (payload: Record<string, unknown>) => void; discard: () => void } {
  const [hydrated, setHydrated] = useState<AutosavedDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // The hydration ladder (once on mount): local instantly, the server
  // value overrides only when strictly newer.
  useEffect(() => {
    let cancelled = false;
    const local = readLocalDraft(surfaceKey, entityId);
    if (local !== null && !cancelled) {
      setHydrated(local);
    }
    void (async () => {
      const search = new URLSearchParams({ surfaceKey });
      if (entityId !== null) {
        search.set("entityId", entityId);
      }
      const result = await bffFetch<AutosavedDraft | null>(`ux/drafts?${search.toString()}`);
      if (cancelled || !result.ok || result.data === null) {
        return;
      }
      const server = result.data;
      if (local === null || server.savedAt > local.savedAt) {
        setHydrated(server);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [surfaceKey, entityId]);

  const save = useCallback(
    (payload: Record<string, unknown>) => {
      if (Object.keys(payload).length === 0) {
        return;
      }
      const draft: AutosavedDraft = { payload, savedAt: new Date().toISOString() };
      writeLocalDraft(surfaceKey, entityId, draft);
      if (timer.current !== null) {
        clearTimeout(timer.current);
      }
      setSaving(true);
      timer.current = setTimeout(() => {
        void (async () => {
          const result = await bffFetch<AutosavedDraft>("ux/drafts", {
            method: "PUT",
            body: JSON.stringify({ surfaceKey, entityId, payload }),
          });
          if (result.ok && typeof result.data.savedAt === "string" && result.data.savedAt > draft.savedAt) {
            // The server's own savedAt (the DB clock) is the newer truth.
            writeLocalDraft(surfaceKey, entityId, result.data);
          }
          setSaving(false);
        })();
      }, AUTOSAVE_DEBOUNCE_MS);
    },
    [surfaceKey, entityId],
  );

  const discard = useCallback(() => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
      setSaving(false);
    }
    clearLocalDraft(surfaceKey, entityId);
    const search = new URLSearchParams({ surfaceKey });
    if (entityId !== null) {
      search.set("entityId", entityId);
    }
    void bffFetch<void>(`ux/drafts?${search.toString()}`, { method: "DELETE" });
  }, [surfaceKey, entityId]);

  useEffect(() => {
    return () => {
      if (timer.current !== null) {
        clearTimeout(timer.current);
      }
    };
  }, []);

  return { hydrated, saving, save, discard };
}

/**
 * PP-33 — the idempotency double-submit guard: the shared in-flight
 * law for every mutating form (the retry-button precedent): the guard
 * wraps the submit act — the second call while the first rides is a
 * no-op; `inFlight` drives the button's disabled state. THE REF IS THE
 * AUTHORITY (a same-render double call — the double-click class — must
 * see the guard; the state closure alone would see a stale false).
 */
export function useInFlight(): {
  inFlight: boolean;
  guarded: <T>(act: () => Promise<T>) => Promise<T | undefined>;
} {
  const [inFlight, setInFlight] = useState(false);
  const inFlightRef = useRef(false);

  const guarded = useCallback(async <T,>(act: () => Promise<T>): Promise<T | undefined> => {
    if (inFlightRef.current) {
      return undefined; // THE GUARD: the second submit is a no-op
    }
    inFlightRef.current = true;
    setInFlight(true);
    try {
      return await act();
    } finally {
      inFlightRef.current = false;
      setInFlight(false);
    }
  }, []);

  return { inFlight, guarded };
}
