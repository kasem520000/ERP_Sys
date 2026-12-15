"use client";

/**
 * PHASE-063 (W-236 — T-06, DF-02): THE SEASONAL DEMAND PROFILES — the
 * 043 feed's own authoring register (the pack card's profiles tab):
 *
 * 1. THE 043 FEED LAW: each profile lifts the profiled item's DIRECT
 *    demand inside the run's own MPS/SALES_ORDER terms (the in-place
 *    lift — never a parallel demand kind); the api's gated read feeds
 *    the engine only under the ACTIVE pack whose window covers the
 *    run's as-of date. The tab renders the feed's own hint verbatim —
 *    the surface never re-narrates the engine's law.
 * 2. THE AUTHORING: the per-item upsert on the (pack, item) natural key
 *    (PUT) + the honest remove (a confirm precedes the DELETE — the
 *    remove STOPS the feed). Every write re-reads the register
 *    through the same seam (the honest refresh — the row is the api's
 *    own answer, never a local guess).
 * 3. THE ARCHIVED FLOOR: an archived pack's register is CLOSED (the
 *    api's own typed refusal — SeasonPackStateError); the tab renders
 *    the honest note + no form (the history plane).
 * 4. THE PICKER FALLBACK: when the items register read was unavailable
 *    (the items picker's own 403 floor), the form degrades to the
 *    manual-id input (the print-studio manual run-id precedent) —
 *    never a fabricated picker.
 */
import { useCallback, useState } from "react";
import type { JSX } from "react";

import { Button, Input, Select } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { Card } from "./card";
import { ErrorNotice, InfoNotice, SuccessNotice } from "./notices";
import { bffFetch } from "../lib/client-api";
import type { ItemRow, SeasonDemandProfileView } from "../lib/api-types";
import { localizedName } from "../lib/messages";

export function SeasonPackProfiles({
  locale,
  packId,
  packStatus,
  initialProfiles,
  items,
  canManage,
}: {
  locale: Locale;
  packId: string;
  packStatus: string;
  initialProfiles: readonly SeasonDemandProfileView[];
  items: readonly ItemRow[];
  canManage: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const [profiles, setProfiles] = useState<readonly SeasonDemandProfileView[]>(initialProfiles);
  const [itemId, setItemId] = useState("");
  const [upliftPct, setUpliftPct] = useState("");
  const [demandFactor, setDemandFactor] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const archived = packStatus === "archived";

  const refresh = useCallback(async (): Promise<void> => {
    const refreshed = await bffFetch<readonly SeasonDemandProfileView[]>(
      `localization/season-packs/${packId}/demand-profiles`,
    );
    if (refreshed.ok) {
      setProfiles(refreshed.data);
    }
  }, [packId]);

  async function upsert(): Promise<void> {
    setBusy(true);
    setNotice(null);
    setError(null);
    const result = await bffFetch<SeasonDemandProfileView>(
      `localization/season-packs/${packId}/demand-profiles`,
      {
        method: "PUT",
        body: {
          itemId,
          upliftPct,
          demandFactor: demandFactor === "" ? null : demandFactor,
          note: note === "" ? null : note,
        },
      },
    );
    setBusy(false);
    if (!result.ok) {
      // The typed validation floor (the item probe, the uplift/factor
      // ranges) surfaces with its status — never a guessed row.
      setError(`${d.seasonPacksActionFailed} (${result.status})`);
      return;
    }
    setNotice(d.seasonPacksProfilesUpsertedNotice);
    setUpliftPct("");
    setDemandFactor("");
    setNote("");
    await refresh();
  }

  async function remove(itemIdToRemove: string): Promise<void> {
    if (!window.confirm(d.seasonPacksProfilesRemoveConfirm)) {
      return;
    }
    setBusy(true);
    setError(null);
    const result = await bffFetch<{ removed: boolean }>(
      `localization/season-packs/${packId}/demand-profiles/${itemIdToRemove}`,
      { method: "DELETE" },
    );
    setBusy(false);
    if (!result.ok) {
      setError(`${d.seasonPacksActionFailed} (${result.status})`);
      return;
    }
    setNotice(d.seasonPacksProfilesRemovedNotice);
    await refresh();
  }

  return (
    <Card title={d.seasonPacksProfilesTitle} description={d.seasonPacksProfilesHint}>
      {archived ? <InfoNotice>{d.seasonPacksProfilesArchivedNote}</InfoNotice> : null}
      {notice !== null ? <SuccessNotice>{notice}</SuccessNotice> : null}
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}
      {profiles.length === 0 ? (
        <p data-testid="season-profiles-empty" className="text-sm text-gray-500">
          {d.seasonPacksProfilesEmpty}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-160 text-sm" data-testid="season-profiles-list">
            <thead>
              <tr className="border-b border-subtle text-xs text-gray-500">
                <th className="py-2 pe-3 text-start">{d.seasonPacksProfilesItemLabel}</th>
                <th className="py-2 pe-3 text-start">{d.seasonPacksProfilesUpliftLabel}</th>
                <th className="py-2 pe-3 text-start">{d.seasonPacksProfilesFactorLabel}</th>
                <th className="py-2 pe-3 text-start">{d.seasonPacksProfilesNoteLabel}</th>
                {canManage && !archived ? (
                  <th className="py-2 pe-3" aria-hidden="true" />
                ) : null}
              </tr>
            </thead>
            <tbody>
              {profiles.map((profile) => (
                <tr key={profile.id} data-testid={`season-profile-${profile.itemId}`} className="border-b border-subtle">
                  <td className="py-2 pe-3">
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate">
                        {localizedName(profile.itemName, profile.itemNameAr, locale)}
                      </span>
                      <span className="font-mono text-xs text-gray-500" dir="ltr">
                        {profile.itemSku}
                      </span>
                    </span>
                  </td>
                  <td className="py-2 pe-3 font-mono tabular-nums" dir="ltr">
                    {profile.upliftPct}
                  </td>
                  <td className="py-2 pe-3 font-mono tabular-nums" dir="ltr">
                    {profile.demandFactor ?? "—"}
                  </td>
                  <td className="py-2 pe-3 text-gray-600">{profile.note ?? "—"}</td>
                  {canManage && !archived ? (
                    <td className="py-2 pe-3">
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={busy}
                        aria-label={d.seasonPacksProfilesRemoveAction}
                        onClick={() => void remove(profile.itemId)}
                      >
                        {d.seasonPacksProfilesRemoveAction}
                      </Button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {canManage && !archived ? (
        <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-subtle pt-3">
          {items.length > 0 ? (
            <div className="w-64">
              <Select
                id="season-profile-item"
                label={d.seasonPacksProfilesItemLabel}
                value={itemId}
                onValueChange={setItemId}
                options={items.map((item) => ({
                  value: item.id,
                  label: `${item.sku} — ${localizedName(item.name, item.nameAr, locale)}`,
                }))}
              />
            </div>
          ) : (
            <div className="w-64">
              <Input
                label={d.seasonPacksProfilesItemLabel}
                value={itemId}
                onValueChange={setItemId}
                hint={d.seasonPacksManualIdHint}
                mono
              />
            </div>
          )}
          <div className="w-32">
            <Input
              label={d.seasonPacksProfilesUpliftLabel}
              value={upliftPct}
              onValueChange={setUpliftPct}
              hint={d.seasonPacksProfilesUpliftHint}
              inputMode="decimal"
              mono
            />
          </div>
          <div className="w-36">
            <Input
              label={d.seasonPacksProfilesFactorLabel}
              value={demandFactor}
              onValueChange={setDemandFactor}
              hint={d.seasonPacksProfilesFactorHint}
              inputMode="decimal"
              mono
            />
          </div>
          <div className="w-48">
            <Input
              label={d.seasonPacksProfilesNoteLabel}
              value={note}
              onValueChange={setNote}
            />
          </div>
          <Button
            disabled={busy || itemId === "" || upliftPct === ""}
            onClick={() => void upsert()}
          >
            {d.seasonPacksProfilesUpsertAction}
          </Button>
        </div>
      ) : null}
    </Card>
  );
}
