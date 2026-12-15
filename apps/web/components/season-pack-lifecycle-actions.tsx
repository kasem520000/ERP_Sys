"use client";

/**
 * PHASE-063 (W-236 — T-06, DF-02): THE SEASON PACK LIFECYCLE ACTIONS —
 * the frozen machine's own two audited moves rendered as the pack's row
 * + card-header actions:
 *
 * 1. THE STATE GATING (the frozen machine, rendered): a DRAFT pack
 *    offers ACTIVATE only; an ACTIVE pack offers ARCHIVE only; an
 *    ARCHIVED pack offers NOTHING (there is no way back — the board
 *    never renders a move the api's own SEASON_TRANSITIONS would
 *    refuse).
 * 2. THE HONEST CONFIRMS: both moves carry their own confirm — the
 *    activation warns the profiles start feeding the 043 engine the
 *    moment the window covers the day; the archive warns there is NO
 *    WAY BACK (the plan closes for good).
 * 3. THE PERMISSION FLOOR (the print-studio page's own shape): the
 *    page resolves the session's localization.seasons.manage key and
 *    gates the actions client-side — an unpermissioned session renders
 *    NO act buttons (the api's RequirePermissions stays the real
 *    floor; the absent button is the honest affordance, never the
 *    enforcement).
 * 4. THE HONEST REFRESH: every successful move re-reads the register
 *    through the caller's own callback (the row's state is the api's
 *    own, never a local guess — the locale-packs-board law).
 */
import { useCallback, useState } from "react";
import type { JSX } from "react";

import { Button } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import type { SeasonPackView } from "../lib/api-types";

export function SeasonPackLifecycleActions({
  locale,
  pack,
  canManage,
  onMoved,
}: {
  locale: Locale;
  pack: Pick<SeasonPackView, "id" | "name" | "status">;
  canManage: boolean;
  onMoved?: () => void | Promise<void>;
}): JSX.Element {
  const d = getDictionary(locale);
  const [busy, setBusy] = useState(false);

  const move = useCallback(
    async (to: "active" | "archived"): Promise<void> => {
      const confirmText =
        to === "active" ? d.seasonPacksActivateConfirm : d.seasonPacksArchiveConfirm;
      if (!window.confirm(confirmText)) {
        return;
      }
      setBusy(true);
      const result = await bffFetch<SeasonPackView>(
        `localization/season-packs/${pack.id}/${to === "active" ? "activate" : "archive"}`,
        { method: "POST" },
      );
      setBusy(false);
      if (result.ok) {
        await onMoved?.();
      }
      // A refused move (the typed SeasonPackStateError shape) surfaces
      // through the caller's own error plane — the row never guesses a
      // state the api refused.
      if (!result.ok) {
        window.alert(`${d.seasonPacksActionFailed} (${result.status})`);
      }
    },
    [d.seasonPacksActivateConfirm, d.seasonPacksArchiveConfirm, d.seasonPacksActionFailed, pack.id, onMoved],
  );

  if (!canManage) {
    return <></>;
  }
  if (pack.status === "archived") {
    // The frozen machine's own terminal state — no move renders.
    return <></>;
  }
  if (pack.status === "draft") {
    return (
      <Button
        variant="secondary"
        size="sm"
        disabled={busy}
        data-testid={`season-pack-activate-${pack.id}`}
        onClick={() => void move("active")}
      >
        {d.seasonPacksActivate}
      </Button>
    );
  }
  return (
    <Button
      variant="secondary"
      size="sm"
      disabled={busy}
      data-testid={`season-pack-archive-${pack.id}`}
      onClick={() => void move("archived")}
    >
      {d.seasonPacksArchive}
    </Button>
  );
}
