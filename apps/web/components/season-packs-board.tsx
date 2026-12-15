"use client";

/**
 * PHASE-063 (W-236 — T-06, DF-02): THE SEASON PACKS BOARD — the seasonal
 * register's own management surface, the 062 list framework composed
 * (the partners-table precedent):
 *
 * 1. THE 062 LIST FRAMEWORK: the COLUMN CHOOSER (hidden/order per
 *    user, FD-02) + the APPLIED-ON-ENTRY DEFAULT VIEW (the
 *    report_views.columns read, FD-03) + the SAVE-VIEW control (the
 *    full list state — filters + columns — one view row). A tenant
 *    without the analytics entitlement degrades to the plain table
 *    (the honest degrade — the saved-views panel's own law).
 * 2. THE FILTER LAW: the kind/status filters re-run the SAME filter set
 *    against the api (GET localization/season-packs?kind=&status=) —
 *    the register is the api's own answer, never a client-side guess;
 *    every write re-reads through the same seam (the honest refresh).
 * 3. THE DUAL-DATE DISCIPLINE: the window column renders through the
 *    shared DualDate seam (the per-user calendar preference the page
 *    resolved — the Gregorian record string + the Hijri companion
 *    line, the fiscal machinery stays Gregorian).
 * 4. THE LIFECYCLE GATING: the row actions render per the frozen
 *    machine's own transitions (draft → activate; active → archive;
 *    archived → nothing) — the SeasonPackLifecycleActions component's
 *    own law.
 * 5. THE CREATE EDITOR: the board carries the create form (the
 *    season-windows derivation readout + the budget-template authoring
 *    + the weekly shift-pattern authoring — the SeasonPackForm's own
 *    planes); a created pack refreshes the register honestly.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { JSX } from "react";

import { Button, Input, Select, useToast } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { DualDate } from "./dual-date";
import { Card } from "./card";
import { ErrorNotice } from "./notices";
import { LinkButton } from "./link-button";
import { SeasonPackForm } from "./season-pack-form";
import { SeasonPackLifecycleActions } from "./season-pack-lifecycle-actions";
import {
  ColumnChooser,
  applyColumnChooserState,
  columnChooserStateOf,
  type ColumnChooserState,
} from "./column-chooser";
import { bffFetch } from "../lib/client-api";
import type {
  AccountRow,
  HrShiftRow,
  SavedViewRowView,
  SeasonPackView,
} from "../lib/api-types";
import type { CalendarPreference } from "../lib/hijri-calendar";
import { localizedMasterDataError } from "../lib/messages";
import {
  seasonKindLabel,
  seasonKindOptions,
  seasonStatusClass,
  seasonStatusLabel,
  seasonStatusOptions,
} from "../lib/season-packs-labels";

const SURFACE_KEY = "localization.seasons.list";

/**
 * PHASE-063 (W-237 — T-07, DF-02, dated 2026-12-15): the season-comparison
 * report's own key — the season-over-season analytics surface over THIS
 * register (the report engine's registered contract, step 1's api plane).
 * The web surface rides the EXISTING report workspace (the group-11
 * catalog surface — the master plan §0b's own letter: the localization
 * reports ride the registry's catalog surfaces, no new item), and THIS
 * board is the family's entry point that registers the report into it.
 */
export const SEASON_COMPARISON_REPORT_KEY = "localization.season-comparison";

/**
 * PHASE-063 (W-237 — T-07): the entry window handed to the report
 * workspace by the family deep link — the prior year's January 1 through
 * the current year's December 31 (the T19-WEB deep-link mechanism, the
 * owner-dashboard precedent). The honest default: the seasons recur
 * ANNUALLY, so a season-over-season fold needs the window to span at
 * least two occurrences of a kind — the workspace's own current-month
 * floor would render an empty register for most of the year, and the
 * two-year window is exactly the acceptance's own shape (the two seeded
 * Ramadans 1446 + 1447). The engine's overlap law still decides what
 * renders; the server stays the enforcer of every row.
 */
export function seasonComparisonEntryWindow(now = new Date()): { from: string; to: string } {
  const year = now.getFullYear();
  return { from: `${year - 1}-01-01`, to: `${year}-12-31` };
}

export function SeasonPacksBoard({
  locale,
  initialPacks,
  calendar,
  canManage,
  accounts,
  shiftTemplates,
  sessionUserId,
}: {
  locale: Locale;
  initialPacks: readonly SeasonPackView[];
  calendar: CalendarPreference;
  canManage: boolean;
  accounts: readonly AccountRow[];
  shiftTemplates: readonly HrShiftRow[];
  /** The caller's own user id (the default view's own-row law). */
  sessionUserId: string;
}): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [packs, setPacks] = useState<readonly SeasonPackView[]>(initialPacks);
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // PHASE-062 (W-213 — FD-02): the column-chooser state + the default
  // view's applied-on-entry read (the partners-table wiring).
  const [columnState, setColumnState] = useState<ColumnChooserState>({ hidden: [], order: [] });
  const [viewName, setViewName] = useState("");
  const [viewDefault, setViewDefault] = useState(false);
  const [viewSaving, setViewSaving] = useState(false);
  const [viewError, setViewError] = useState<string | null>(null);
  const runRef = useRef(0);

  const loadRegister = useCallback(
    async (nextKind: string, nextStatus: string): Promise<void> => {
      const run = runRef.current + 1;
      runRef.current = run;
      setBusy(true);
      setError(null);
      const search = new URLSearchParams();
      if (nextKind !== "") {
        search.set("kind", nextKind);
      }
      if (nextStatus !== "") {
        search.set("status", nextStatus);
      }
      const query = search.toString();
      const result = await bffFetch<readonly SeasonPackView[]>(
        `localization/season-packs${query === "" ? "" : `?${query}`}`,
      );
      if (run !== runRef.current) {
        return; // a newer filter superseded this read
      }
      setBusy(false);
      if (!result.ok) {
        setError(localizedMasterDataError(d, result.error, result.retryAfterSeconds));
        return;
      }
      setPacks(result.data);
    },
    [d],
  );

  // Filter changes re-run the SAME filter set against the api (the
  // partners-table law — the initial page read is the server's own).
  const skipInitialLoad = useRef(true);
  useEffect(() => {
    if (skipInitialLoad.current) {
      skipInitialLoad.current = false;
      return;
    }
    void loadRegister(kind, status);
  }, [kind, status, loadRegister]);

  // PHASE-062 (W-213 — FD-03): the applied-on-entry default view (the
  // user's own default's columns apply on list entry; a failure or an
  // analytics-less tenant degrades to the plain table).
  useEffect(() => {
    void (async () => {
      const result = await bffFetch<{ views: readonly SavedViewRowView[] }>(
        `analytics/views?surfaceKey=${encodeURIComponent(SURFACE_KEY)}`,
      );
      if (!result.ok) {
        return; // the honest degrade — the plain table
      }
      const mine = result.data.views.filter(
        (view) => sessionUserId !== "" && view.userId === sessionUserId,
      );
      const defaultView = mine.find((view) => view.isDefault);
      if (defaultView === undefined) {
        return;
      }
      setColumnState(columnChooserStateOf(defaultView.columns));
    })();
  }, [sessionUserId]);

  const refresh = useCallback(async (): Promise<void> => {
    await loadRegister(kind, status);
  }, [kind, status, loadRegister]);

  /** The save act (FD-03): the list state — filters + columns — one view row. */
  async function saveView(): Promise<void> {
    const trimmed = viewName.trim();
    if (trimmed === "") {
      return;
    }
    setViewSaving(true);
    setViewError(null);
    const filters: Record<string, string> = {};
    if (kind !== "") {
      filters.kind = kind;
    }
    if (status !== "") {
      filters.status = status;
    }
    const result = await bffFetch<SavedViewRowView>("analytics/views", {
      method: "POST",
      body: JSON.stringify({
        surfaceKey: SURFACE_KEY,
        name: trimmed,
        filters,
        columns: { hidden: columnState.hidden, order: columnState.order },
        isDefault: viewDefault,
        shared: false,
      }),
    });
    setViewSaving(false);
    if (result.ok) {
      setViewName("");
      toast({ tone: "success", title: d.viewSavedNotice });
    } else {
      setViewError(d.viewSaveFailed);
    }
  }

  const allColumns = useMemo(
    () => [
      { id: "name", label: d.seasonPacksColName },
      { id: "kind", label: d.seasonPacksColKind },
      { id: "window", label: d.seasonPacksColWindow },
      { id: "status", label: d.seasonPacksColStatus },
      { id: "profiles", label: d.seasonPacksColProfiles },
    ],
    [d],
  );
  const visibleColumns = useMemo(
    () => applyColumnChooserState(allColumns, columnState),
    [allColumns, columnState],
  );
  const visibleIds = useMemo(
    () => new Set(visibleColumns.map((column) => column.id)),
    [visibleColumns],
  );

  // PHASE-063 (W-237 — T-07): the comparison entry's own window (the
  // family deep link's honest default — the helper's own law above).
  const entryWindow = seasonComparisonEntryWindow();

  return (
    <div className="flex flex-col gap-4">
      <Card title={d.seasonPacksTitle} description={d.seasonPacksSubtitle}>
        <p className="text-sm text-gray-600">{d.seasonPacksHint}</p>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <div className="w-44">
            <Select
              id="season-packs-kind-filter"
              label={d.seasonPacksKindFilterLabel}
              value={kind}
              onValueChange={setKind}
              options={[{ value: "", label: d.seasonPacksFilterAll }, ...seasonKindOptions(d)]}
            />
          </div>
          <div className="w-44">
            <Select
              id="season-packs-status-filter"
              label={d.seasonPacksStatusFilterLabel}
              value={status}
              onValueChange={setStatus}
              options={[{ value: "", label: d.seasonPacksFilterAll }, ...seasonStatusOptions(d)]}
            />
          </div>
          <ColumnChooser
            columns={allColumns}
            state={columnState}
            onStateChange={setColumnState}
            labels={{
              title: d.columnsTitle,
              reset: d.columnsReset,
              moveUp: d.columnsMoveUp,
              moveDown: d.columnsMoveDown,
              hideColumn: d.columnsHideColumn,
              lastVisibleFloor: d.columnsLastVisibleFloor,
            }}
          />
          <Button variant="secondary" size="sm" disabled={busy} onClick={() => void refresh()}>
            {d.seasonPacksRefresh}
          </Button>
          {/* PHASE-063 (W-237 — T-07): the family's own entry into the
           * season-comparison report — the deep link registers the report
           * into the report workspace (its catalog + run + export path),
           * preselected with the honest two-year window. The workspace's
           * own permission filter stays the enforcement: a session
           * without the family key resolves to no selection there. */}
          <LinkButton
            href={`/${locale}/reports?report=${encodeURIComponent(SEASON_COMPARISON_REPORT_KEY)}&dateFrom=${entryWindow.from}&dateTo=${entryWindow.to}`}
            variant="secondary"
            className="text-sm"
          >
            {d.seasonPacksCompareAction}
          </LinkButton>
        </div>
        <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-subtle pt-3">
          <div className="w-56">
            <Input
              label={d.viewNameLabel}
              value={viewName}
              onValueChange={setViewName}
              aria-label={d.viewNameLabel}
            />
          </div>
          <label className="flex items-center gap-2 pb-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={viewDefault}
              onChange={(event) => setViewDefault(event.target.checked)}
            />
            {d.viewMakeDefault}
          </label>
          <Button
            size="sm"
            disabled={viewSaving || viewName.trim() === ""}
            onClick={() => void saveView()}
          >
            {d.viewSaveButton}
          </Button>
          {viewError !== null ? (
            <span role="alert" className="pb-2 text-sm text-danger-700">
              {viewError}
            </span>
          ) : null}
        </div>
        {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}
        {packs.length === 0 ? (
          <p data-testid="season-packs-empty" className="mt-3 text-sm text-gray-500">
            {d.seasonPacksEmpty}
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-160 text-sm" data-testid="season-packs-list">
              <thead>
                <tr className="border-b border-subtle text-start text-xs text-gray-500">
                  {visibleIds.has("name") ? <th className="py-2 pe-3 text-start">{d.seasonPacksColName}</th> : null}
                  {visibleIds.has("kind") ? <th className="py-2 pe-3 text-start">{d.seasonPacksColKind}</th> : null}
                  {visibleIds.has("window") ? <th className="py-2 pe-3 text-start">{d.seasonPacksColWindow}</th> : null}
                  {visibleIds.has("status") ? <th className="py-2 pe-3 text-start">{d.seasonPacksColStatus}</th> : null}
                  {visibleIds.has("profiles") ? <th className="py-2 pe-3 text-start">{d.seasonPacksColProfiles}</th> : null}
                  {canManage ? <th className="py-2 pe-3" aria-hidden="true" /> : null}
                </tr>
              </thead>
              <tbody>
                {packs.map((pack) => (
                  <tr key={pack.id} data-testid={`season-pack-row-${pack.id}`} className="border-b border-subtle">
                    {visibleIds.has("name") ? (
                      <td className="py-2 pe-3">
                        <LinkButton
                          href={`/${locale}/accounting/season-packs/${pack.id}`}
                          variant="ghost"
                          className="text-primary-700"
                        >
                          {pack.name}
                        </LinkButton>
                      </td>
                    ) : null}
                    {visibleIds.has("kind") ? (
                      <td className="py-2 pe-3">{seasonKindLabel(d, pack.kind)}</td>
                    ) : null}
                    {visibleIds.has("window") ? (
                      <td className="py-2 pe-3">
                        <span className="inline-flex flex-col gap-0">
                          <DualDate iso={pack.windowStart} calendar={calendar} locale={locale} />
                          <DualDate iso={pack.windowEnd} calendar={calendar} locale={locale} />
                        </span>
                      </td>
                    ) : null}
                    {visibleIds.has("status") ? (
                      <td className="py-2 pe-3">
                        <span className={seasonStatusClass(pack.status)}>
                          {seasonStatusLabel(d, pack.status)}
                        </span>
                      </td>
                    ) : null}
                    {visibleIds.has("profiles") ? (
                      <td className="py-2 pe-3 tabular-nums" dir="ltr">
                        {pack.profileCount}
                      </td>
                    ) : null}
                    {canManage ? (
                      <td className="py-2 pe-3">
                        <SeasonPackLifecycleActions
                          locale={locale}
                          pack={pack}
                          canManage={canManage}
                          onMoved={() => void refresh()}
                        />
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <SeasonPackForm
        locale={locale}
        calendar={calendar}
        accounts={accounts}
        shiftTemplates={shiftTemplates}
        onCreated={() => void refresh()}
      />
    </div>
  );
}
