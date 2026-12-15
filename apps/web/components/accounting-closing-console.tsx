"use client";

/**
 * PHASE-053 (W-63 — T-12's web half, PP-09) THE CLOSING CHECKLIST
 * CONSOLE — the tenant's own persisted close plan per period with the
 * LIVE overlay (the same latest-run read the PC-04 lock gate uses,
 * rendered VERBATIM beside the persisted stamp — zero client-side
 * recomputation) + the verify/waive acts (the reason MANDATORY at the
 * edge — never a silent pass) + THE CLOSE ACT (the ladder + the live
 * PC-04 gate + the drive through the standing machinery, all
 * server-side; the button confirms, the engine decides) + the
 * group-close orchestration board (A-04 — the advisory READ over the
 * per-member coordination scope, the readiness chips per step, the
 * blockers named).
 *
 * THE DATA-SLOT SHAPE (the 045/048/050/051/052 convention): the page
 * server-fetches the years + the first plan; every act rides the
 * bffFetch client path with the typed-refusal surfaces (the full
 * localized error payload, never a silent failure).
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { Button, DataTable, Dialog, Input, useToast, type DataTableColumn } from "@erp/ui";
import { BooksHealthPanel, WhatIfPanel, type BooksHealthCounts } from "./accountant-polish-panels";
import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  AccountRow,
  ApiErrorBody,
  ClosingChecklistItemView,
  ClosingChecklistView,
  FiscalPeriodRow,
  FiscalYearRow,
  GroupCloseStatusView,
} from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import {
  HIJRI_MONTH_NAMES,
  UMM_ALQURA_TABLE_FIRST_AH,
  UMM_ALQURA_TABLE_LAST_AH,
  type CalendarPreference,
} from "../lib/hijri-calendar";
import { fiscalPeriodsOverlappingHijriMonth, hijriWindowLabelOf } from "../lib/hijri-period";
import { formatDateTime, formatMessage, localizedAccountingError } from "../lib/messages";
import { Card } from "./card";
import { DualDate } from "./dual-date";
import { ErrorNotice, SuccessNotice } from "./notices";
import { activeLocaleHeader } from "./table-header";

type ChipTone = "success" | "danger" | "warning" | "info" | "neutral";
const CHIP_TONE_CLASSES: Record<ChipTone, string> = {
  success: "border-success-border bg-success-bg text-success-text",
  danger: "border-danger-border bg-danger-bg text-danger-text",
  warning: "border-warning-border bg-warning-bg text-warning-text",
  info: "border-info-border bg-info-bg text-info-text",
  neutral: "border-subtle bg-gray-100 text-gray-600",
};

function Chip({ tone, children }: { tone: ChipTone; children: string }): JSX.Element {
  return (
    <span
      className={`inline-flex w-fit items-center rounded-sm border px-1.5 py-0.5 text-xs leading-4 ${CHIP_TONE_CLASSES[tone]}`}
    >
      {children}
    </span>
  );
}

function monoCell(value: string, title?: string): JSX.Element {
  return (
    <span className="font-mono tabular-nums" dir="ltr" title={title ?? value}>
      {value}
    </span>
  );
}

export function AccountingClosingConsole({
  locale,
  initialYears,
  yearsError,
  initialPlan,
  planError,
  canAct,
  initialGroupStatus,
  groupStatusError,
  polishAccounts,
  healthCounts,
  calendar,
  hijriFamily = false,
}: {
  locale: Locale;
  initialYears: readonly FiscalYearRow[] | null;
  yearsError: ApiErrorBody | null;
  initialPlan: ClosingChecklistView | null;
  planError: ApiErrorBody | null;
  canAct: boolean;
  initialGroupStatus: GroupCloseStatusView | null;
  groupStatusError: ApiErrorBody | null;
  /** PHASE-062 (W-217 — T-09, PP-07): the page's CoA read for the
   * what-if scratch panel's account pool (optional — the honest empty
   * picker when absent). */
  polishAccounts?: readonly AccountRow[];
  /** PHASE-062 (W-217 — T-09, PP-10): the page's folded health counts
   * (optional — the honest "—" when absent). */
  healthCounts?: BooksHealthCounts;
  /** PHASE-063 (W-232 — T-02, D-02): the flag-gated calendar rendering
   * preference (the page resolves it; the DEFAULT 'gregorian' keeps an
   * un-wired embed byte-identical to today — the fail-closed floor). */
  calendar?: CalendarPreference;
  /** PHASE-063 (W-232 — T-02, D-02): the localization.hijri family flag
   * (gates the PP-09 Hijri labels + the closing notes + the Hijri month
   * filter — the family's own floor; default OFF keeps an un-wired
   * embed byte-identical). */
  hijriFamily?: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [error, setError] = useState<ApiErrorBody | null>(yearsError ?? planError);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [years] = useState<readonly FiscalYearRow[] | null>(initialYears);
  const [selectedYear, setSelectedYear] = useState<FiscalYearRow | null>(initialYears?.[0] ?? null);
  const [periods, setPeriods] = useState<readonly FiscalPeriodRow[]>([]);
  const [selectedPeriod, setSelectedPeriod] = useState<FiscalPeriodRow | null>(
    initialPlan?.period ?? null,
  );
  const [plan, setPlan] = useState<ClosingChecklistView | null>(initialPlan);

  // The waive dialog's target + reason (the reason MANDATORY at the edge).
  const [waiveTarget, setWaiveTarget] = useState<ClosingChecklistItemView | null>(null);
  const [waiveReason, setWaiveReason] = useState("");
  // The add-item dialog's fields.
  const [addItemOpen, setAddItemOpen] = useState(false);
  const [addItemTitle, setAddItemTitle] = useState("");
  const [addItemKind, setAddItemKind] = useState<"REVIEW" | "REPORT" | "CUSTOM">("REVIEW");
  const [addItemBlocking, setAddItemBlocking] = useState(true);

  // The group-close orchestration board (the advisory read).
  const [groupStatus, setGroupStatus] = useState<GroupCloseStatusView | null>(initialGroupStatus);
  const [groupError, setGroupError] = useState<ApiErrorBody | null>(groupStatusError);
  const [groupId, setGroupId] = useState(initialGroupStatus?.group.id ?? "");
  const [groupFrom, setGroupFrom] = useState(initialGroupStatus?.window.start ?? "");
  const [groupTo, setGroupTo] = useState(initialGroupStatus?.window.end ?? "");

  // PHASE-063 (W-232 — T-02, D-02): the Hijri month filter's own state
  // ("" = unset; the mapped note is the filter's honest answer).
  const [hijriYear, setHijriYear] = useState("");
  const [hijriMonth, setHijriMonth] = useState("");
  const [hijriNote, setHijriNote] = useState<string | null>(null);

  const loadPeriods = useCallback(
    async (year: FiscalYearRow): Promise<void> => {
      setSelectedYear(year);
      const result = await bffFetch<readonly FiscalPeriodRow[]>(
        `accounting/fiscal-years/${year.id}/periods`,
      );
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setPeriods(result.data);
      setError(null);
      // The plan survives the year's own load (the initial plan rides
      // the first year); a plan belonging to ANOTHER year wipes — the
      // picker's own selection discipline.
      setPlan((current) =>
        current !== null && result.data.some((period) => period.id === current.period.id)
          ? current
          : null,
      );
    },
    [],
  );

  useEffect(() => {
    if (selectedYear !== null && periods.length === 0) {
      void loadPeriods(selectedYear);
    }
  }, [loadPeriods, periods.length, selectedYear]);

  const loadPlan = useCallback(
    async (period: FiscalPeriodRow): Promise<void> => {
      setSelectedPeriod(period);
      setPlan(null);
      setError(null);
      const result = await bffFetch<ClosingChecklistView>(
        `accounting/periods/${period.id}/closing-checklist`,
      );
      if (!result.ok) {
        if (result.status === 404) {
          // No plan yet for this period — the create act is the console's
          // own offer (never a silent pass, never a fabricated plan).
          return;
        }
        setError(result.error);
        return;
      }
      setPlan(result.data);
    },
    [],
  );

  async function createPlan(): Promise<void> {
    if (selectedPeriod === null) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const created = await bffFetch<ClosingChecklistView>(
      `accounting/periods/${selectedPeriod.id}/closing-checklist`,
      { method: "POST", body: {} },
    );
    setBusy(false);
    if (!created.ok) {
      setError(created.error);
      return;
    }
    setPlan(created.data);
    setNotice(d.accountingClosingCreatePlan);
  }

  async function itemAct(
    item: ClosingChecklistItemView,
    action: "verify" | "waive",
    body?: Record<string, unknown>,
  ): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    const acted = await bffFetch<ClosingChecklistItemView>(
      `accounting/closing-checklist/items/${item.id}/${action}`,
      { method: "POST", body: body ?? {} },
    );
    setBusy(false);
    if (!acted.ok) {
      setError(acted.error);
      return;
    }
    setPlan((current) =>
      current === null
        ? current
        : {
            ...current,
            items: current.items.map((row) => (row.id === acted.data.id ? acted.data : row)),
          },
    );
    setNotice(action === "verify" ? d.accountingClosingVerify : d.accountingClosingWaive);
  }

  async function waiveWithReason(): Promise<void> {
    if (waiveTarget === null) return;
    if (waiveReason.trim() === "") {
      setError({
        code: "CLOSING_WAIVE_REASON_REQUIRED",
        message: d.accountingClosingWaiveReasonRequired,
      });
      return;
    }
    await itemAct(waiveTarget, "waive", { reason: waiveReason.trim() });
    setWaiveTarget(null);
    setWaiveReason("");
  }

  async function addItem(): Promise<void> {
    if (plan === null || addItemTitle.trim() === "") return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const added = await bffFetch<ClosingChecklistItemView>("accounting/closing-checklist/items", {
      method: "POST",
      body: {
        checklistId: plan.checklist.id,
        itemKind: addItemKind,
        title: addItemTitle.trim(),
        isBlocking: addItemBlocking,
      },
    });
    setBusy(false);
    if (!added.ok) {
      setError(added.error);
      return;
    }
    setPlan((current) =>
      current === null ? current : { ...current, items: [...current.items, added.data] },
    );
    setAddItemOpen(false);
    setAddItemTitle("");
    setNotice(d.accountingClosingAddItem);
  }

  async function runClose(): Promise<void> {
    if (plan === null || !window.confirm(d.accountingClosingCloseConfirm)) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const closed = await bffFetch<ClosingChecklistView>(
      `accounting/closing-checklist/${plan.checklist.id}/close`,
      { method: "POST", body: {} },
    );
    setBusy(false);
    if (!closed.ok) {
      setError(closed.error);
      return;
    }
    // Refresh the period face too (the standing machinery drove the
    // state — the plan's own period row is the engine's word).
    const refreshed = await bffFetch<ClosingChecklistView>(
      `accounting/periods/${closed.data.period.id}/closing-checklist`,
    );
    setPlan(refreshed.ok ? refreshed.data : closed.data);
    if (selectedPeriod !== null) {
      setSelectedPeriod(refreshed.ok ? refreshed.data.period : closed.data.period);
    }
    setNotice(d.accountingClosingCloseAct);
    toast({ tone: "success", title: d.accountingClosingCloseAct });
  }

  async function loadGroupStatus(): Promise<void> {
    if (groupId === "" || groupFrom === "" || groupTo === "") return;
    setBusy(true);
    setGroupError(null);
    const status = await bffFetch<GroupCloseStatusView>(
      `accounting/closing/group-status?groupId=${groupId}&from=${groupFrom}&to=${groupTo}`,
    );
    setBusy(false);
    if (!status.ok) {
      setGroupError(status.error);
      return;
    }
    setGroupStatus(status.data);
  }

  /** PHASE-063 (W-232 — T-02, D-02): THE HIJRI MONTH FILTER — the
   * picker accepts a Hijri range and maps it ONTO THE EXISTING
   * Gregorian fiscal periods of the selected year (the overlap law;
   * the existing periods are only ever SELECTED — never a second
   * engine, never a re-derivation; D-02). The first overlapping
   * period is selected; the note names the mapped count. */
  function applyHijriMonthFilter(): void {
    if (hijriYear === "" || hijriMonth === "") return;
    const ah = Number.parseInt(hijriYear, 10);
    const month = Number.parseInt(hijriMonth, 10);
    const monthLabel =
      locale === "ar"
        ? `${HIJRI_MONTH_NAMES[month - 1]?.nameAr ?? month} ${ah}هـ`
        : `${HIJRI_MONTH_NAMES[month - 1]?.nameEn ?? month} ${ah} AH`;
    let overlapping: readonly FiscalPeriodRow[];
    try {
      overlapping = fiscalPeriodsOverlappingHijriMonth(ah, month, periods);
    } catch {
      // The typed range refusal (never reachable from the picker's own
      // shipped-range options — the honest floor anyway, never a crash).
      setHijriNote(d.hijriFilterOutsideTable);
      return;
    }
    if (overlapping.length === 0) {
      setHijriNote(formatMessage(d.hijriFilterNoOverlap, { month: monthLabel }));
      return;
    }
    setHijriNote(
      formatMessage(d.hijriFilterMappedCount, {
        month: monthLabel,
        count: String(overlapping.length),
      }),
    );
    void loadPlan(overlapping[0]!);
  }

  const localizedError =
    error === null ? null : localizedAccountingError(d, error);
  const localizedGroupError =
    groupError === null ? null : localizedAccountingError(d, groupError);

  /** PHASE-063 (W-232 — T-02, D-02): the selected plan's period Hijri
   * window label (null = the period falls outside the shipped tabular
   * table — the honest no-label, the period's own name alone). */
  const planPeriodHijri =
    hijriFamily && plan !== null
      ? hijriWindowLabelOf(plan.period.startDate, plan.period.endDate, locale)
      : null;

  const itemColumns: DataTableColumn<ClosingChecklistItemView>[] = [
    {
      id: "position",
      header: activeLocaleHeader(d.accountingClosingPos),
      accessor: (item) => String(item.position),
      render: (item) => monoCell(String(item.position)),
    },
    {
      id: "itemKind",
      header: activeLocaleHeader(d.accountingClosingKind),
      accessor: (item) => String(item.itemKind),
      render: (item) => {
        const kindLabel =
          item.itemKind === "RECONCILIATION"
            ? d.accountingClosingKindReconciliation
            : item.itemKind === "REPORT"
              ? d.accountingClosingKindReport
              : item.itemKind === "REVIEW"
                ? d.accountingClosingKindReview
                : d.accountingClosingKindCustom;
        return (
          <span>
            {kindLabel}
            {item.reconKind !== null ? (
              <span className="ms-1 font-mono text-xs text-gray-500" dir="ltr">
                {item.reconKind}
              </span>
            ) : null}
          </span>
        );
      },
    },
    {
      id: "title",
      header: activeLocaleHeader(d.accountingClosingItem),
      accessor: (item) => String(item.title),
      render: (item) => (
        <span>
          {item.titleAr !== null && locale === "ar" ? item.titleAr : item.title}
          {item.isBlocking ? (
            <span className="ms-1">
              <Chip tone="warning">{d.accountingClosingBlocking}</Chip>
            </span>
          ) : (
            <span className="ms-1">
              <Chip tone="neutral">{d.accountingClosingOptional}</Chip>
            </span>
          )}
        </span>
      ),
    },
    {
      id: "status",
      header: activeLocaleHeader(d.accountingClosingState),
      accessor: (item) => String(item.status),
      render: (item) =>
        item.status === "VERIFIED" ? (
          <Chip tone="success">
            {`${d.accountingClosingStateVerified}${
              item.verifiedAt !== null ? ` · ${formatDateTime(item.verifiedAt, locale)}` : ""
            }`}
          </Chip>
        ) : item.status === "WAIVED" ? (
          <Chip tone="info">
            {`${d.accountingClosingStateWaived}${
              item.waivedAt !== null ? ` · ${formatDateTime(item.waivedAt, locale)}` : ""
            }`}
          </Chip>
        ) : (
          <Chip tone="neutral">{d.accountingClosingStatePending}</Chip>
        ),
    },
    {
      id: "liveState",
      header: activeLocaleHeader(d.accountingClosingLive),
      accessor: (item) => String(item.liveState),
      render: (item) =>
        item.liveState === undefined ? (
          <span className="text-gray-400">—</span>
        ) : item.liveState === "OK" ? (
          <Chip tone="success">{d.accountingClosingLiveOk}</Chip>
        ) : item.liveState === "BROKEN" ? (
          <Chip tone="danger">{d.accountingClosingLiveBroken}</Chip>
        ) : (
          <Chip tone="warning">{d.accountingClosingLiveNotRun}</Chip>
        ),
    },
    {
      id: "actions",
      header: activeLocaleHeader(""),
      accessor: (item) => item.status,
      render: (item) =>
        !canAct || plan?.checklist.status !== "OPEN" || item.status !== "PENDING" ? null : (
          <span className="flex gap-2">
            <Button
              variant="secondary"
              onClick={() => void itemAct(item, "verify")}
              disabled={busy}
            >
              {d.accountingClosingVerify}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setWaiveTarget(item);
                setWaiveReason("");
              }}
              disabled={busy}
            >
              {d.accountingClosingWaive}
            </Button>
          </span>
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {localizedError !== null ? <ErrorNotice>{localizedError}</ErrorNotice> : null}
      {notice !== null ? <SuccessNotice>{notice}</SuccessNotice> : null}

      {/* PHASE-062 (W-217 — T-09, D-16): THE ACCOUNTANT POLISH on the
       * closing console — the books-health panel (PP-10: the
       * unposted/unreconciled/unclosed counts over the EXISTING reads)
       * + the what-if scratch simulation (PP-07: NEVER a posted row). */}
      <BooksHealthPanel
        locale={locale}
        periods={periods}
        counts={healthCounts ?? { unpostedDraft: null, unpostedApproval: null, unpostedApproved: null, brokenRuns: null }}
      />
      <WhatIfPanel locale={locale} accounts={polishAccounts ?? []} />

      <Card title={d.accountingClosingHeading}>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm">
            <span>{d.accountingYearsTitle}</span>
            <select
              value={selectedYear?.id ?? ""}
              onChange={(event) => {
                const year = years?.find((row) => row.id === event.target.value) ?? null;
                if (year !== null) {
                  setPeriods([]);
                  void loadPeriods(year);
                }
              }}
              disabled={years === null || years.length === 0}
              className="rounded-md border border-input bg-background px-3 py-2"
            >
              {(years ?? []).map((year) => (
                <option key={year.id} value={year.id}>
                  {year.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span>{d.accountingClosingPickPeriod}</span>
            <select
              value={selectedPeriod?.id ?? ""}
              onChange={(event) => {
                const period = periods.find((row) => row.id === event.target.value) ?? null;
                if (period !== null) {
                  void loadPlan(period);
                }
              }}
              disabled={periods.length === 0}
              className="rounded-md border border-input bg-background px-3 py-2"
            >
              {periods.map((period) => {
                // PHASE-063 (W-232 — T-02, D-02): the PP-09 Hijri labels —
                // every fiscal period option gains its Hijri window
                // label (the shipped table's own output; a period
                // outside the table renders its own name alone — never a
                // fabricated label).
                const hijri = hijriFamily
                  ? hijriWindowLabelOf(period.startDate, period.endDate, locale)
                  : null;
                return (
                  <option key={period.id} value={period.id}>
                    {hijri === null ? period.name : `${period.name} — ${hijri.label}`}
                  </option>
                );
              })}
            </select>
          </label>
          {hijriFamily ? (
            <div className="flex flex-col gap-1" data-testid="hijri-month-filter">
              {/* PHASE-063 (W-232 — T-02, D-02): THE HIJRI-AWARE PERIOD
               * FILTER — the picker accepts a Hijri range and maps it
               * ONTO THE EXISTING Gregorian fiscal periods (the overlap
               * law; the fiscal machinery stays Gregorian — D-02).
               * Options come from the shipped table's own range + the
               * canonical month names (domain data, never i18n keys). */}
              <span className="text-sm">{d.hijriFilterHeading}</span>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label={d.hijriFilterYearLabel}
                  value={hijriYear}
                  onChange={(event) => {
                    setHijriYear(event.target.value);
                    setHijriNote(null);
                  }}
                  className="rounded-md border border-input bg-background px-3 py-2"
                  data-testid="hijri-filter-year"
                >
                  <option value="">{d.hijriFilterYearLabel}</option>
                  {Array.from(
                    { length: UMM_ALQURA_TABLE_LAST_AH - UMM_ALQURA_TABLE_FIRST_AH + 1 },
                    (_, index) => UMM_ALQURA_TABLE_FIRST_AH + index,
                  ).map((ah) => (
                    <option key={ah} value={String(ah)}>
                      {`${ah}هـ`}
                    </option>
                  ))}
                </select>
                <select
                  aria-label={d.hijriFilterMonthLabel}
                  value={hijriMonth}
                  onChange={(event) => {
                    setHijriMonth(event.target.value);
                    setHijriNote(null);
                  }}
                  className="rounded-md border border-input bg-background px-3 py-2"
                  data-testid="hijri-filter-month"
                >
                  <option value="">{d.hijriFilterMonthLabel}</option>
                  {HIJRI_MONTH_NAMES.map((name) => (
                    <option key={name.month} value={String(name.month)}>
                      {locale === "ar" ? name.nameAr : name.nameEn}
                    </option>
                  ))}
                </select>
                <Button
                  variant="secondary"
                  onClick={applyHijriMonthFilter}
                  disabled={hijriYear === "" || hijriMonth === ""}
                >
                  {d.hijriFilterApply}
                </Button>
              </div>
              {hijriNote !== null ? (
                <p role="status" className="text-xs text-gray-600" data-testid="hijri-filter-note">
                  {hijriNote}
                </p>
              ) : (
                <p className="text-xs text-gray-500">{d.hijriFilterNote}</p>
              )}
            </div>
          ) : null}
          {plan === null && selectedPeriod !== null && canAct ? (
            <Button onClick={() => void createPlan()} disabled={busy}>
              {d.accountingClosingCreatePlan}
            </Button>
          ) : null}
        </div>
      </Card>

      {plan === null ? (
        selectedPeriod !== null ? (
          <Card title={d.accountingClosingItems}>
            <p className="text-sm text-gray-600">{d.accountingClosingNoPlan}</p>
          </Card>
        ) : null
      ) : (
        <Card
          title={
            planPeriodHijri === null
              ? `${d.accountingClosingItems} — ${plan.period.name}`
              : `${d.accountingClosingItems} — ${plan.period.name} · ${planPeriodHijri.label}`
          }
          actions={
            canAct && plan.checklist.status === "OPEN" ? (
              <span className="flex gap-2">
                <Button variant="secondary" onClick={() => setAddItemOpen(true)} disabled={busy}>
                  {d.accountingClosingAddItem}
                </Button>
                <Button onClick={() => void runClose()} disabled={busy}>
                  {d.accountingClosingCloseAct}
                </Button>
              </span>
            ) : null
          }
        >
          <p className="mb-3 flex flex-wrap items-center gap-2 text-sm">
            <Chip tone={plan.checklist.status === "COMPLETED" ? "success" : "info"}>
              {plan.checklist.status}
            </Chip>
            <span className="text-gray-500">{plan.period.status}</span>
            {plan.checklist.completedAt !== null ? (
              <span className="text-gray-500">
                {/* PHASE-063 (W-232 — T-02, D-02): the closing stamp's
                 * dual render — the completedAt date renders per the
                 * calendar preference (the PP-09 closing note's own
                 * date). */}
                {`${d.accountingClosingCompletedAt}: `}
                <DualDate
                  iso={plan.checklist.completedAt}
                  calendar={calendar}
                  locale={locale}
                  datetime
                />
              </span>
            ) : null}
          </p>
          {hijriFamily ? (
            /* PHASE-063 (W-232 — T-02, D-02/D-03; CR-33 DF-01): THE
             * PP-09 CLOSING NOTE — the selected period's Hijri
             * correspondence (the shipped table's own window, rendered
             * per the calendar preference through the shared DualDate)
             * + the D-02 boundary note + the tabular-approximation
             * disclosure. A period outside the shipped table renders
             * the boundary note alone (never a fabricated label). */
            <div
              className="mb-3 flex flex-col gap-1 rounded-md border border-subtle bg-surface-sunken p-3 text-xs text-gray-600"
              data-testid="closing-hijri-note"
            >
              <span className="font-medium text-gray-700">{d.closingHijriLabel}</span>
              {planPeriodHijri === null ? (
                <span className="font-mono" dir="ltr">{`${plan.period.startDate} … ${plan.period.endDate}`}</span>
              ) : (
                <span className="flex flex-wrap items-baseline gap-2">
                  <span className="font-semibold text-gray-700">{planPeriodHijri.label}</span>
                  <DualDate iso={plan.period.startDate} calendar={calendar} locale={locale} />
                  <span aria-hidden="true">…</span>
                  <DualDate iso={plan.period.endDate} calendar={calendar} locale={locale} />
                </span>
              )}
              <span>{d.closingHijriNote}</span>
            </div>
          ) : null}
          <DataTable
            columns={itemColumns}
            rows={[...plan.items]}
            rowKey={(row) => row.id}
            empty={{ title: d.accountingPeriodsEmpty }}
          />
        </Card>
      )}

      <Card title={d.accountingClosingGroupTitle}>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm">
            <span>{d.accountingClosingGroupPick}</span>
            <Input
              value={groupId}
              onValueChange={setGroupId}
              placeholder="00000000-0000-0000-0000-000000000000"
              mono
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span>{d.accountingClosingGroupWindowFrom}</span>
            <Input value={groupFrom} onValueChange={setGroupFrom} placeholder="2026-01-01" mono />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span>{d.accountingClosingGroupWindowTo}</span>
            <Input value={groupTo} onValueChange={setGroupTo} placeholder="2026-01-31" mono />
          </label>
          <Button variant="secondary" onClick={() => void loadGroupStatus()} disabled={busy}>
            {d.accountingClosingGroupLoad}
          </Button>
        </div>
        {localizedGroupError !== null ? <ErrorNotice>{localizedGroupError}</ErrorNotice> : null}
        {groupStatus !== null ? (
          <div className="mt-3 flex flex-col gap-2">
            {groupStatus.orchestration.map((step, index) => (
              <div
                key={`${step.step}-${step.memberTenantId ?? index}`}
                className="flex flex-wrap items-center gap-2 rounded-md border border-subtle p-2 text-sm"
              >
                <Chip tone={step.ready ? "success" : "warning"}>
                  {step.ready ? d.accountingClosingGroupReady : d.accountingClosingGroupNotReady}
                </Chip>
                <span className="font-medium">
                  {step.step === "MEMBER_CLOSE"
                    ? d.accountingClosingGroupMembers
                    : step.step === "PARENT_ELIMINATIONS"
                      ? d.accountingClosingGroupEliminations
                      : d.accountingClosingGroupParent}
                </span>
                {step.memberTenantId !== undefined ? (
                  <span className="font-mono text-xs text-gray-500" dir="ltr">
                    {step.memberTenantId}
                  </span>
                ) : null}
                <span className="text-gray-600" dir="auto">
                  {step.detail}
                </span>
              </div>
            ))}
            {groupStatus.eliminations.openVouchers.length > 0 ? (
              <div className="rounded-md border border-warning-border bg-warning-bg p-2 text-sm text-warning-text">
                <p className="font-medium">{d.accountingClosingGroupOpenVouchers}:</p>
                <ul className="mt-1 list-disc space-y-1 ps-5">
                  {groupStatus.eliminations.openVouchers.map((voucher) => (
                    <li key={`${voucher.holderTenantId}-${voucher.voucherNo}`}>
                      <span className="font-mono" dir="ltr">
                        {voucher.voucherNo}
                      </span>{" "}
                      — {voucher.status}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}
      </Card>

      {waiveTarget !== null ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) {
              setWaiveTarget(null);
              setWaiveReason("");
            }
          }}
          title={`${d.accountingClosingWaive} — ${waiveTarget.title}`}
        >
          <div className="flex flex-col gap-3">
            <Input
              label={d.accountingClosingWaiveReason}
              value={waiveReason}
              onValueChange={setWaiveReason}
              placeholder={d.accountingClosingWaiveReasonRequired}
            />
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setWaiveTarget(null);
                  setWaiveReason("");
                }}
              >
                {d.commonCancel}
              </Button>
              <Button onClick={() => void waiveWithReason()} disabled={busy}>
                {d.accountingClosingWaive}
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}

      {addItemOpen ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) {
              setAddItemOpen(false);
            }
          }}
          title={d.accountingClosingAddItem}
        >
          <div className="flex flex-col gap-3">
            <Input
              label={d.accountingClosingAddTitle}
              value={addItemTitle}
              onValueChange={setAddItemTitle}
            />
            <label className="flex flex-col gap-1 text-sm">
              <span>{d.accountingClosingAddKind}</span>
              <select
                value={addItemKind}
                onChange={(event) =>
                  setAddItemKind(event.target.value as "REVIEW" | "REPORT" | "CUSTOM")
                }
                className="rounded-md border border-input bg-background px-3 py-2"
              >
                <option value="REVIEW">{d.accountingClosingKindReview}</option>
                <option value="REPORT">{d.accountingClosingKindReport}</option>
                <option value="CUSTOM">{d.accountingClosingKindCustom}</option>
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={addItemBlocking}
                onChange={(event) => setAddItemBlocking(event.target.checked)}
              />
              <span>{d.accountingClosingAddBlocking}</span>
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setAddItemOpen(false)}>
                {d.commonCancel}
              </Button>
              <Button onClick={() => void addItem()} disabled={busy || addItemTitle.trim() === ""}>
                {d.accountingClosingAddItem}
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
