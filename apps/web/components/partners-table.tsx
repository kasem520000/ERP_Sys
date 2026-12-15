"use client";

/**
 * P6-T11a — partner directory list (List+Search archetype): DataTable with
 * mono codes, bilingual names, kind Badge, formatted credit limit and status.
 * The server page fetches page one; the kind filter, debounced search and
 * cursor pagination re-fetch through the BFF client wrapper
 * (meta.hasMore/nextCursor from the paginated envelope).
 *
 * PHASE-062 (W-213 — T-05, CR-32; THE LIST FRAMEWORK's adoption surface):
 * the COLUMN CHOOSER (FD-02 — the per-list hidden/order state over the
 * full column list INCLUDING the WEB-036 custom fields; the one-visible-
 * column floor) · THE SAVED-VIEWS PLANE (FD-03 — the surface reads the
 * user's DEFAULT view on entry and applies its columns + sort — the
 * applied-on-entry law; the save act posts the full list state: filters
 * + columns + sort + the default flag) · THE LIST EXPORT (FD-04 — the
 * visible page's visible columns as CSV) · THE UNIFIED PAGINATION (FD-05
 * — the shared 25/50/100 budget vocabulary + the cursor stack).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { JSX } from "react";

import {
  Badge,
  Button,
  DataTable,
  type DataTableColumn,
  Input,
  SearchInput,
  Select,
  formatMoneyDisplay,
  useToast,
  type DataTableSort,
} from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { CustomFieldDefinitionRow, PartnerRow, SavedViewRowView } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { downloadCsv } from "../lib/list-export";
import { formatNumerals, type NumeralsPreference } from "../lib/numerals";
import {
  customFieldValueLabel,
  formatMessage,
  localizedMasterDataError,
  localizedName,
  statusTone,
} from "../lib/messages";
import { BulkActionsBar } from "./bulk-actions-bar";
import {
  ColumnChooser,
  applyColumnChooserState,
  columnChooserStateOf,
  type ColumnChooserState,
} from "./column-chooser";
import { LinkButton } from "./link-button";
import { ListPagination, PAGE_SIZE_OPTIONS, type PageSize } from "./list-pagination";
import { LastUpdatedStamp, useLastUpdated } from "./last-updated-stamp";
import { ErrorNotice } from "./notices";
import { activeLocaleHeader } from "./table-header";

const SURFACE_KEY = "partners.list";

export function PartnersTable({
  locale,
  initialRows,
  initialHasMore,
  initialNextCursor,
  customFieldDefinitions = [],
  permissions = [],
  sessionUserId = "",
  initialKind = "",
  numerals = "western",
}: {
  locale: Locale;
  initialRows: readonly PartnerRow[];
  initialHasMore: boolean;
  initialNextCursor?: string;
  /** WEB-036: the tenant's ACTIVE partner custom fields (server-fetched
   *  surface) — one dynamic column per definition, defensive on missing
   *  values (em dash). */
  customFieldDefinitions?: readonly CustomFieldDefinitionRow[];
  /** PHASE-062 (W-212 — FD-01): the session's permission keys — the bulk
   *  plane's client intersection input (the runner key enables the
   *  selection column; the bar intersects the op keys per selection;
   *  the server re-checks everything at execution). */
  permissions?: readonly string[];
  /** The caller's own user id (the default view's own-row law — another
   * user's default never applies to this entry). */
  sessionUserId?: string;
  /** PHASE-063 (W-243 — T-13, OA-01; D-10): the per-user numerals
   * rendering preference (the 062-stored user_ui_preferences.numerals
   * flag the page resolves through resolveNumeralsPreference) — the LIST's
   * money cell renders ٠١٢٣٤٥٦٧٨٩ for an arabic-indic user while the
   * LIST'S OWN CSV EXPORT keeps the raw canonical ASCII string (the plan's
   * export law — machine-readable fields never localize digits; this
   * surface is the single-component proof of BOTH laws, asserted in the
   * numerals-rendering suite). The DEFAULT 'western' keeps an un-wired
   * embed byte-identical to today. */
  numerals?: NumeralsPreference;
  /** The URL-carried kind filter (the W-127 URL-addressable law). */
  initialKind?: string;
}): JSX.Element {
  const d = getDictionary(locale);
  const router = useRouter();
  const { toast } = useToast();
  const [rows, setRows] = useState<readonly PartnerRow[]>(initialRows);
  const [kind, setKind] = useState<string>(initialKind);
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [nextCursor, setNextCursor] = useState<string | undefined>(initialNextCursor);
  const [cursorStack, setCursorStack] = useState<Array<string | undefined>>([]);
  const [pageSize, setPageSize] = useState<PageSize>(PAGE_SIZE_OPTIONS[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState<DataTableSort[]>([]);
  // PHASE-062 (W-212 — FD-01): the row-selection state — the bulk plane's
  // own selection (the runner key enables the column; the bar's client
  // intersection filters the ops; the server re-checks at execution).
  const bulkEnabled = permissions.includes("ux.bulk-operations.execute");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // PHASE-062 (W-213 — FD-02): the column-chooser state (the per-list
  // hidden/order map; the default view's columns apply on entry).
  const [columnState, setColumnState] = useState<ColumnChooserState>({ hidden: [], order: [] });
  const [viewName, setViewName] = useState("");
  const [viewDefault, setViewDefault] = useState(false);
  const [viewSaving, setViewSaving] = useState(false);
  const [viewError, setViewError] = useState<string | null>(null);
  const runRef = useRef(0);
  const skipInitialLoad = useRef(true);
  // PHASE-062 (W-220 — T-12, D-11; PP-29): THE LAST-UPDATED INDICATOR —
  // the data-fetched-at stamp (every successful page load stamps; the
  // shared surface — never a per-board re-implementation).
  const lastUpdated = useLastUpdated();

  const loadPage = useCallback(
    async (cursor: string | undefined, options: { pushHistory: boolean }): Promise<void> => {
      const run = runRef.current + 1;
      runRef.current = run;
      setBusy(true);
      setError(null);
      const search = new URLSearchParams({ limit: String(pageSize) });
      if (kind !== "") {
        search.set("kind", kind);
      }
      if (appliedQuery !== "") {
        search.set("q", appliedQuery);
      }
      if (cursor !== undefined && cursor !== "") {
        search.set("cursor", cursor);
      }
      const result = await bffFetch<readonly PartnerRow[]>(`partners/partners?${search.toString()}`);
      if (run !== runRef.current) {
        return; // stale response — a newer filter/search superseded it
      }
      setBusy(false);
      if (!result.ok) {
        setError(localizedMasterDataError(d, result.error, result.retryAfterSeconds));
        return;
      }
      lastUpdated.stamp();
      setRows(result.data);
      setHasMore(result.meta?.hasMore ?? false);
      setNextCursor(result.meta?.nextCursor);
      if (options.pushHistory) {
        setCursorStack((stack) => [...stack, cursor]);
      }
    },
    [d, kind, appliedQuery, pageSize, lastUpdated.stamp],
  );

  // Filter/search/page-size changes reset to page one. The server page already fetched
  // the first page for the initial (empty) filters — the first run is a no-op.
  useEffect(() => {
    if (skipInitialLoad.current) {
      skipInitialLoad.current = false;
      // The server-rendered first page IS fresh data (the page's own
      // fetch) — the stamp carries its moment (PP-29's own letter).
      lastUpdated.stamp();
      return;
    }
    void loadPage(undefined, { pushHistory: false });
  }, [kind, appliedQuery, pageSize, loadPage, lastUpdated.stamp]);

  /**
   * PHASE-062 (W-213 — FD-03): THE APPLIED-ON-ENTRY READ — the user's
   * DEFAULT view's columns + sort apply on list entry (the is_default
   * flag's own law); a failure degrades to the plain table (a tenant
   * without the analytics entitlement ships zero views).
   */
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
      if (Array.isArray(defaultView.sort) && defaultView.sort.length > 0) {
        setSort(
          defaultView.sort.map((entry) => ({
            columnId: entry.columnId,
            direction: entry.direction,
          })),
        );
      }
    })();
  }, []);

  /**
   * THE FULL COLUMN LIST (FD-02 — the custom fields are columns
   * automatically; the chooser never distinguishes them).
   */
  const allColumns = useMemo(
    () => [
      { id: "code", label: d.partnersColCode },
      { id: "name", label: d.colName },
      { id: "kind", label: d.kindLabel },
      ...customFieldDefinitions.map((definition) => ({
        id: `custom-${definition.key}`,
        label: localizedName(definition.label, definition.labelAr, locale),
      })),
      { id: "creditLimit", label: d.partnersColCreditLimit },
      { id: "status", label: d.colStatus },
    ],
    [d, customFieldDefinitions, locale],
  );

  /** The save act (FD-03): the FULL list state — filters + columns +
   * sort + the default flag — one view row. */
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
    if (appliedQuery !== "") {
      filters.q = appliedQuery;
    }
    const result = await bffFetch<SavedViewRowView>("analytics/views", {
      method: "POST",
      body: JSON.stringify({
        surfaceKey: SURFACE_KEY,
        name: trimmed,
        filters,
        columns: { hidden: columnState.hidden, order: columnState.order },
        sort,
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

  const visibleColumns = useMemo(() => applyColumnChooserState(allColumns, columnState), [
    allColumns,
    columnState,
  ]);
  const visibleIds = useMemo(() => new Set(visibleColumns.map((column) => column.id)), [
    visibleColumns,
  ]);

  function exportCsv(): void {
    // PHASE-063 (W-243 — T-13, OA-01) — THE EXPORT LAW (the plan's own
    // letter): the CSV cells carry the RAW canonical ASCII strings —
    // formatNumerals is NEVER applied on this path (machine-readable
    // fields keep ASCII digits; parsability preserved — asserted in the
    // numerals-rendering suite).
    const headers = visibleColumns.map((column) => column.label);
    const body = rows.map((row) =>
      visibleColumns.map((column) => {
        if (column.id === "name") {
          return localizedName(row.name, row.nameAr, locale);
        }
        if (column.id === "creditLimit") {
          return row.creditLimit;
        }
        if (column.id.startsWith("custom-")) {
          const key = column.id.slice("custom-".length);
          return customFieldValueLabel(row.customFields?.[key], locale);
        }
        return row[column.id as keyof PartnerRow];
      }),
    );
    downloadCsv(d.listExportFilename, headers, body);
  }

  return (
    <div className="flex flex-col gap-3">
      {bulkEnabled && (
        <BulkActionsBar
          locale={locale}
          surfaceKey={SURFACE_KEY}
          rows={rows.map((row) => ({ id: row.id, status: row.status, deletedAt: row.deletedAt }))}
          selected={selected}
          permissions={permissions}
          onChanged={() => void loadPage(undefined, { pushHistory: false })}
        />
      )}
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full max-w-xs">
          <SearchInput
            value={query}
            onValueChange={setQuery}
            onDebouncedChange={(debounced) => setAppliedQuery(debounced.trim())}
            placeholder={d.partnersSearchPlaceholder}
            label={d.listSearchLabel}
          />
        </div>
        <div className="w-44">
          <Select
            id="partners-kind-filter"
            label={d.partnersKindLabel}
            value={kind}
            onValueChange={setKind}
            options={[
              { value: "", label: d.kindFilterAll },
              { value: "CUSTOMER", label: d.kindCustomer },
              { value: "SUPPLIER", label: d.kindSupplier },
              { value: "BOTH", label: d.kindBoth },
            ]}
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
        <LastUpdatedStamp at={lastUpdated.at} label={d.lastUpdatedLabel} locale={locale} />
        <Button variant="secondary" size="sm" onClick={exportCsv}>
          {d.listExport}
        </Button>
        <LinkButton href={`/${locale}/partners/new`} variant="primary">
          {d.partnersNewButton}
        </LinkButton>
      </div>
      {error !== null && <ErrorNotice>{error}</ErrorNotice>}
      <DataTable
        columns={(
          [
            {
              id: "code",
              header: activeLocaleHeader(d.partnersColCode),
              accessor: (row: PartnerRow) => row.code,
              mono: true,
              sortable: true,
              width: "9rem",
              render: (row: PartnerRow) => (
              <a
                href={`/${locale}/partners/${row.id}`}
                className="font-mono text-primary-700 underline decoration-primary-200 hover:text-primary-800"
              >
                {row.code}
              </a>
            ),
          },
          {
            id: "name",
            header: activeLocaleHeader(d.colName),
            accessor: (row: PartnerRow) => localizedName(row.name, row.nameAr, locale),
            sortable: true,
            render: (row: PartnerRow) => (
              <span className="flex min-w-0 flex-col">
                <span className="truncate">{localizedName(row.name, row.nameAr, locale)}</span>
                {locale === "en" && row.nameAr !== null && row.nameAr !== "" && (
                  <span lang="ar" dir="rtl" className="truncate text-xs text-gray-500">
                    {row.nameAr}
                  </span>
                )}
              </span>
            ),
          },
          {
            id: "kind",
            header: activeLocaleHeader(d.kindLabel),
            accessor: (row: PartnerRow) => row.kind,
            render: (row: PartnerRow) => (
              <Badge tone="neutral">
                {row.kind === "CUSTOMER"
                  ? d.kindCustomer
                  : row.kind === "SUPPLIER"
                    ? d.kindSupplier
                    : d.kindBoth}
              </Badge>
            ),
          },
          ...customFieldDefinitions.map((definition) => ({
            id: `custom-${definition.key}`,
            header: activeLocaleHeader(
              localizedName(definition.label, definition.labelAr, locale),
            ),
            accessor: (row: PartnerRow) =>
              customFieldValueLabel(row.customFields?.[definition.key], locale),
            render: (row: PartnerRow) => (
              <span className="truncate">
                {customFieldValueLabel(row.customFields?.[definition.key], locale)}
              </span>
            ),
          })),
          {
            id: "creditLimit",
            header: activeLocaleHeader(d.partnersColCreditLimit),
            accessor: (row: PartnerRow) => row.creditLimit ?? "",
            numeric: true,
            // PHASE-063 (W-243 — T-13, OA-01): the DISPLAY cell renders
            // through the per-user numerals preference; the EXPORT below
            // keeps the raw canonical string (the export law — asserted
            // in the numerals-rendering suite).
            render: (row: PartnerRow) =>
              row.creditLimit === null || row.creditLimit === "" ? (
                <span className="text-gray-500">—</span>
              ) : (
                formatNumerals(formatMoneyDisplay(row.creditLimit, 2), numerals)
              ),
          },
          {
            id: "status",
            header: activeLocaleHeader(d.colStatus),
            accessor: (row: PartnerRow) => row.status,
            render: (row: PartnerRow) => (
              <Badge tone={statusTone(row.status)}>
                {row.status === "ARCHIVED"
                  ? d.statusArchived
                  : row.status === "INACTIVE"
                    ? d.statusInactive
                    : d.statusActive}
              </Badge>
            ),
          },
        ] as Array<DataTableColumn<PartnerRow>>).filter((column) => visibleIds.has(column.id))}
        rows={[...rows]}
        rowKey={(row) => row.id}
        sort={sort}
        onSortChange={setSort}
        loading={busy && rows.length === 0}
        selected={bulkEnabled ? selected : undefined}
        onSelectedChange={bulkEnabled ? setSelected : undefined}
        selectionLabel={
          bulkEnabled ? (count: number) => formatMessage(d.bulkSelectedCount, { count }) : undefined
        }
        rowActions={[
          {
            id: "open",
            label: d.commonOpen,
            onSelect: (row) => router.push(`/${locale}/partners/${row.id}`),
          },
        ]}
        empty={{ title: d.partnersEmpty }}
      />
      <ListPagination
        pageSize={pageSize}
        onPageSizeChange={setPageSize}
        hasPrev={cursorStack.length > 0}
        hasNext={hasMore}
        busy={busy}
        onPrev={() => {
          const previous = cursorStack.slice(0, -1);
          setCursorStack(previous);
          void loadPage(previous[previous.length - 1], { pushHistory: false });
        }}
        onNext={() => void loadPage(nextCursor, { pushHistory: true })}
        labels={{ pageSize: d.listPageSize, prev: d.listPrevPage, next: d.listNextPage }}
      />
      <div className="flex flex-wrap items-end gap-2 border-t border-subtle pt-3">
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
    </div>
  );
}
