"use client";

/**
 * PHASE-063 (W-239 — T-09, DF-10, D-06): THE ISLAMIC FINANCE CONTRACT
 * ACTIONS — the contract register's own audited acts rendered as the
 * board row + card-header action rail:
 *
 * 1. THE SoD AFFORDANCE LAW (the phase doc's own law: creator ≠
 *    poster — the api's typed ISLAMIC_FINANCE_SOD_REFUSED stays the
 *    enforcement; the surface renders the honest AFFORDANCE, never the
 *    wall): the POST act renders ONLY for a session carrying the SoD
 *    poster key localization.islamic-finance.post — and when the
 *    session user IS the contract's own creator, the surface renders
 *    the honest SoD note INSTEAD of the button (the creator never
 *    posts what they authored — the board never renders a move the
 *    api would refuse; the note names the law, never a guess).
 * 2. THE FROZEN MACHINE (rendered): a DRAFT contract offers the POST
 *    act (the ONLY draft → active entry — the recognition journal
 *    through the standing engine) + the draft ABORT (cancel); an
 *    ACTIVE contract offers NOTHING here (its journals reverse through
 *    the standing engine's reversal flow — the reversals-only undo
 *    law; an active contract is never cancelled through this surface)
 *    — the installment SETTLE acts live on the schedule grid; a
 *    COMPLETED/CANCELLED contract offers nothing (the terminal
 *    states).
 * 3. THE HONEST CONFIRMS: the post confirm names the recognition
 *    journal's own shape (DR the markup-receivable at cost + markup ·
 *    CR the cost account · CR the Islamic-finance-profit — the fixed
 *    markup recognized ONCE); the cancel confirm warns the draft
 *    abort is final (the schedule goes with it).
 * 4. THE PERMISSION FLOOR (the season-lifecycle precedent): an
 *    unpermissioned session renders NO act buttons — the absent
 *    affordance, never the enforcement (the api's RequirePermissions
 *    + the SoD typed refusal stay the real floors).
 * 5. THE HONEST REFRESH: every successful act re-reads through the
 *    caller's own callback (the row's state is the api's own, never a
 *    local guess).
 */
import { useCallback, useState } from "react";
import type { JSX } from "react";

import { Button } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import type { IslamicFinanceContractView } from "../lib/api-types";

export function IslamicFinanceContractActions({
  locale,
  contract,
  canManage,
  canPost,
  sessionUserId,
  onMoved,
}: {
  locale: Locale;
  contract: Pick<IslamicFinanceContractView, "id" | "contractNo" | "status" | "createdBy">;
  /** The authoring key's own affordance floor (the draft abort). */
  canManage: boolean;
  /** The SoD poster key's own affordance floor (the posting act). */
  canPost: boolean;
  /** The caller's own user id (the creator-never-posts register law). */
  sessionUserId: string;
  onMoved?: () => void | Promise<void>;
}): JSX.Element {
  const d = getDictionary(locale);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const move = useCallback(
    async (act: "post" | "cancel"): Promise<void> => {
      const confirmText = act === "post" ? d.islamicFinancePostConfirm : d.islamicFinanceCancelConfirm;
      if (!window.confirm(confirmText)) {
        return;
      }
      setBusy(true);
      setError(null);
      const result = await bffFetch<IslamicFinanceContractView>(
        `localization/islamic-finance/contracts/${contract.id}/${act}`,
        { method: "POST" },
      );
      setBusy(false);
      if (result.ok) {
        await onMoved?.();
        return;
      }
      // A refused act (the typed SoD/state/invalid shapes — the api's
      // own floors) surfaces with its status: the row never guesses a
      // state the api refused.
      setError(`${d.islamicFinanceActionFailed} (${result.status})`);
    },
    [d.islamicFinancePostConfirm, d.islamicFinanceCancelConfirm, d.islamicFinanceActionFailed, contract.id, onMoved],
  );

  // The frozen machine's terminal + active states render nothing here
  // (the active contract's journals reverse through the standing
  // engine — never a surface cancel; the settle acts live on the
  // schedule grid).
  if (contract.status !== "draft") {
    return <></>;
  }

  // THE SoD AFFORDANCE LAW: a session WITHOUT the poster key renders
  // no post button; a session WITH the key that IS the creator renders
  // the honest SoD note instead (the creator never posts what they
  // authored — the register's own created_by anchor).
  const creatorIsSession = contract.createdBy !== null && contract.createdBy === sessionUserId;
  const postAffordance: JSX.Element = !canPost ? (
    <></>
  ) : creatorIsSession ? (
    <span
      data-testid={`islamic-finance-sod-note-${contract.id}`}
      className="max-w-56 text-xs text-gray-600"
    >
      {d.islamicFinanceSodNote}
    </span>
  ) : (
    <Button
      variant="secondary"
      size="sm"
      disabled={busy}
      data-testid={`islamic-finance-post-${contract.id}`}
      onClick={() => void move("post")}
    >
      {d.islamicFinancePostAction}
    </Button>
  );

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {error !== null ? (
        <span role="alert" className="text-xs text-danger-700">
          {error}
        </span>
      ) : null}
      {postAffordance}
      {canManage ? (
        <Button
          variant="ghost"
          size="sm"
          disabled={busy}
          data-testid={`islamic-finance-cancel-${contract.id}`}
          onClick={() => void move("cancel")}
        >
          {d.islamicFinanceCancelAction}
        </Button>
      ) : null}
    </div>
  );
}
