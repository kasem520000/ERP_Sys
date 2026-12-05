"use client";

/**
 * PHASE-054 (W-79 — T-14, D-16) THE TAX CALENDAR BOARD — the
 * jurisdiction-aware obligations tracker over the tax/calendar routes
 * (the 0152-seeded tax.calendar.view/manage keys): the obligations
 * table (the materialized due dates + the completion states — G-08)
 * + the definitions register (the due rule + the reminder lead days
 * as tenant data, never shipped facts) + the materialize/complete/
 * cancel acts + the definition register/deactivate acts.
 *
 * THE DATA-SLOT SHAPE: the page server-fetches the definitions and
 * the obligations; every act rides the bffFetch client path with the
 * typed-refusal surfaces; the due dates, the completion stamps and
 * every register figure render the engine's own values VERBATIM —
 * zero client-side recomputation.
 */
import { useState } from "react";
import type { JSX } from "react";

import {
  Badge,
  Button,
  DataTable,
  Dialog,
  Input,
  NumberInput,
  Select,
  useToast,
  type DataTableColumn,
} from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  ApiErrorBody,
  TaxCalendarRow,
  TaxObligationRow,
} from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { formatDateTime, localizedName, localizedTaxError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice, SuccessNotice } from "./notices";
import { activeLocaleHeader } from "./table-header";

const TAX_KINDS = ["CIT", "ZAKAT", "WHT", "EXCISE", "STAMP", "VAT"] as const;
const OBLIGATION_KINDS = ["RETURN", "RENEWAL", "INSTALMENT"] as const;

export function TaxCalendarBoard({
  locale,
  initialDefinitions,
  definitionsError,
  initialObligations,
  obligationsError,
  canManage,
}: {
  locale: Locale;
  initialDefinitions: readonly TaxCalendarRow[] | null;
  definitionsError: ApiErrorBody | null;
  initialObligations: readonly TaxObligationRow[] | null;
  obligationsError: ApiErrorBody | null;
  canManage: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [error, setError] = useState<string | null>(
    obligationsError !== null
      ? localizedTaxError(d, obligationsError)
      : definitionsError !== null
        ? localizedTaxError(d, definitionsError)
        : null,
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [definitions, setDefinitions] = useState<readonly TaxCalendarRow[] | null>(
    initialDefinitions,
  );
  const [obligations, setObligations] = useState<readonly TaxObligationRow[] | null>(
    initialObligations,
  );

  // Materialize dialog state.
  const [materializeOpen, setMaterializeOpen] = useState(false);
  const [materializeCalendarId, setMaterializeCalendarId] = useState("");
  const [materializePeriodId, setMaterializePeriodId] = useState("");

  // Complete dialog state.
  const [completeId, setCompleteId] = useState<string | null>(null);
  const [completeDeclarationId, setCompleteDeclarationId] = useState("");
  const [completeNote, setCompleteNote] = useState("");

  // Definition create dialog state.
  const [createOpen, setCreateOpen] = useState(false);
  const [code, setCode] = useState("");
  const [jurisdiction, setJurisdiction] = useState("");
  const [taxKind, setTaxKind] = useState<string>("CIT");
  const [obligationKind, setObligationKind] = useState<string>("RETURN");
  const [title, setTitle] = useState("");
  const [titleAr, setTitleAr] = useState("");
  const [dueDay, setDueDay] = useState("15");
  const [monthsAfter, setMonthsAfter] = useState("1");
  const [reminderLead, setReminderLead] = useState("30");

  function taxKindLabel(kind: string): string {
    switch (kind) {
      case "CIT":
        return d.taxKindCit;
      case "ZAKAT":
        return d.taxKindZakat;
      case "WHT":
        return d.taxKindWht;
      case "EXCISE":
        return d.taxKindExcise;
      case "STAMP":
        return d.taxKindStamp;
      default:
        return d.taxKindVat;
    }
  }

  function obligationKindLabel(kind: string): string {
    switch (kind) {
      case "RETURN":
        return d.taxCalendarObligationReturn;
      case "RENEWAL":
        return d.taxCalendarObligationRenewal;
      default:
        return d.taxCalendarObligationInstalment;
    }
  }

  async function refreshObligations(): Promise<void> {
    const refreshed = await bffFetch<readonly TaxObligationRow[]>("tax/calendar/obligations");
    if (refreshed.ok) {
      setObligations(refreshed.data);
    }
  }

  async function refreshDefinitions(): Promise<void> {
    const refreshed = await bffFetch<readonly TaxCalendarRow[]>("tax/calendar/definitions");
    if (refreshed.ok) {
      setDefinitions(refreshed.data);
    }
  }

  const materializeReady =
    materializeCalendarId !== "" && materializePeriodId.trim().length >= 8;

  async function materializeObligation(): Promise<void> {
    setError(null);
    setNotice(null);
    if (!materializeReady) {
      setError(d.errorsValidation);
      return;
    }
    setBusy("materialize");
    const created = await bffFetch<TaxObligationRow>("tax/calendar/obligations/materialize", {
      method: "POST",
      body: {
        calendarId: materializeCalendarId,
        fiscalPeriodId: materializePeriodId.trim(),
      },
    });
    setBusy(null);
    if (!created.ok) {
      setError(localizedTaxError(d, created.error, created.retryAfterSeconds));
      return;
    }
    setMaterializeOpen(false);
    await refreshObligations();
    setNotice(d.taxCalendarMaterializeToast);
    toast({ tone: "success", title: d.taxCalendarMaterializeToast });
  }

  const completeReady = completeDeclarationId.trim() === "" || completeDeclarationId.trim().length >= 8;

  async function completeObligation(): Promise<void> {
    if (completeId === null) {
      return;
    }
    setError(null);
    setNotice(null);
    if (!completeReady) {
      setError(d.errorsValidation);
      return;
    }
    setBusy(completeId);
    const completed = await bffFetch<TaxObligationRow>(
      `tax/calendar/obligations/${completeId}/complete`,
      {
        method: "POST",
        body: {
          declarationId: completeDeclarationId.trim() === "" ? null : completeDeclarationId.trim(),
          completionNote: completeNote.trim() === "" ? null : completeNote.trim(),
        },
      },
    );
    setBusy(null);
    if (!completed.ok) {
      setError(localizedTaxError(d, completed.error, completed.retryAfterSeconds));
      return;
    }
    setCompleteId(null);
    setCompleteDeclarationId("");
    setCompleteNote("");
    await refreshObligations();
    setNotice(d.taxCalendarCompletedToast);
    toast({ tone: "success", title: d.taxCalendarCompletedToast });
  }

  async function cancelObligation(obligationId: string): Promise<void> {
    setError(null);
    setNotice(null);
    if (!window.confirm(d.taxCalendarCancelConfirm)) {
      return;
    }
    setBusy(obligationId);
    const cancelled = await bffFetch<TaxObligationRow>(
      `tax/calendar/obligations/${obligationId}/cancel`,
      { method: "POST", body: {} },
    );
    setBusy(null);
    if (!cancelled.ok) {
      setError(localizedTaxError(d, cancelled.error, cancelled.retryAfterSeconds));
      return;
    }
    await refreshObligations();
    setNotice(d.taxCalendarCancelledToast);
    toast({ tone: "success", title: d.taxCalendarCancelledToast });
  }

  const createReady =
    code.trim() !== "" &&
    jurisdiction.trim().length === 2 &&
    title.trim() !== "" &&
    titleAr.trim() !== "" &&
    Number.isInteger(Number(dueDay)) &&
    Number(dueDay) >= 1 &&
    Number(dueDay) <= 28;

  async function createDefinition(): Promise<void> {
    setError(null);
    setNotice(null);
    if (!createReady) {
      setError(d.errorsValidation);
      return;
    }
    setBusy("create-definition");
    const created = await bffFetch<TaxCalendarRow>("tax/calendar/definitions", {
      method: "POST",
      body: {
        code: code.trim(),
        jurisdiction: jurisdiction.trim().toUpperCase(),
        taxKind: taxKind,
        obligationKind: obligationKind,
        title: title.trim(),
        titleAr: titleAr.trim(),
        dueDay: Number(dueDay),
        monthsAfterPeriodEnd: monthsAfter.trim() === "" ? null : Number(monthsAfter),
        reminderLeadDays: reminderLead.trim() === "" ? null : Number(reminderLead),
      },
    });
    setBusy(null);
    if (!created.ok) {
      setError(localizedTaxError(d, created.error, created.retryAfterSeconds));
      return;
    }
    setCreateOpen(false);
    await refreshDefinitions();
    setNotice(d.taxCalendarCreatedToast);
    toast({ tone: "success", title: d.taxCalendarCreatedToast });
  }

  async function deactivateDefinition(definitionId: string): Promise<void> {
    setError(null);
    setNotice(null);
    setBusy(definitionId);
    const deactivated = await bffFetch<TaxCalendarRow>(
      `tax/calendar/definitions/${definitionId}/deactivate`,
      { method: "POST", body: {} },
    );
    setBusy(null);
    if (!deactivated.ok) {
      setError(localizedTaxError(d, deactivated.error, deactivated.retryAfterSeconds));
      return;
    }
    await refreshDefinitions();
    setNotice(d.taxCalendarDeactivatedToast);
    toast({ tone: "success", title: d.taxCalendarDeactivatedToast });
  }

  const definitionTitle = (obligation: TaxObligationRow): string => {
    const definition = definitions?.find((row) => row.id === obligation.calendarId);
    if (definition === undefined) {
      return obligation.periodLabel;
    }
    return localizedName(definition.title, definition.titleAr, locale);
  };

  const obligationColumns: DataTableColumn<TaxObligationRow>[] = [
    {
      id: "title",
      header: activeLocaleHeader(d.taxCalendarColTitle),
      accessor: (row) => definitionTitle(row),
      render: (row) => definitionTitle(row),
    },
    {
      id: "period",
      header: activeLocaleHeader(d.taxCalendarColPeriod),
      accessor: (row) => row.periodLabel,
      render: (row) => (
        <span className="font-mono text-sm" dir="ltr">
          {row.periodLabel}
        </span>
      ),
    },
    {
      id: "dueDate",
      header: activeLocaleHeader(d.taxCalendarColDueDate),
      accessor: (row) => row.dueDate,
      sortable: true,
      render: (row) => (
        <span className="font-mono text-sm" dir="ltr">
          {row.dueDate}
        </span>
      ),
    },
    {
      id: "status",
      header: activeLocaleHeader(d.colStatus),
      accessor: (row) => row.status,
      render: (row) => {
        if (row.status === "COMPLETED") {
          return <Badge tone="primary">{d.taxCalendarStatusCompleted}</Badge>;
        }
        if (row.status === "CANCELLED") {
          return <Badge tone="neutral">{d.statusCancelled}</Badge>;
        }
        return <Badge tone="neutral">{d.statusPending}</Badge>;
      },
    },
    {
      id: "completedAt",
      header: activeLocaleHeader(d.taxCalendarColCompletedAt),
      accessor: (row) => row.completedAt ?? "",
      render: (row) => (
        <span dir="ltr">{row.completedAt === null ? "—" : formatDateTime(row.completedAt, locale)}</span>
      ),
    },
    {
      id: "declaration",
      header: activeLocaleHeader(d.taxCalendarColDeclaration),
      accessor: (row) => row.declarationId ?? "",
      mono: true,
      render: (row) =>
        row.declarationId === null ? (
          <span>—</span>
        ) : (
          <span className="font-mono text-xs" dir="ltr">
            {row.declarationId}
          </span>
        ),
    },
    {
      id: "actions",
      header: activeLocaleHeader(d.taxCalendarComplete),
      accessor: (row) => row.status,
      render: (row) => (
        <span className="flex flex-wrap gap-2">
          {canManage && row.status === "PENDING" ? (
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setError(null);
                  setCompleteDeclarationId("");
                  setCompleteNote("");
                  setCompleteId(row.id);
                }}
                disabled={busy !== null}
              >
                {d.taxCalendarComplete}
              </Button>
              <Button
                variant="danger"
                onClick={() => void cancelObligation(row.id)}
                disabled={busy !== null}
              >
                {d.taxCalendarCancel}
              </Button>
            </>
          ) : null}
        </span>
      ),
    },
  ];

  const definitionColumns: DataTableColumn<TaxCalendarRow>[] = [
    {
      id: "code",
      header: activeLocaleHeader(d.taxCalendarCode),
      accessor: (row) => row.code,
      mono: true,
      sortable: true,
      render: (row) => (
        <span className="font-mono text-sm" dir="ltr">
          {row.code}
        </span>
      ),
    },
    {
      id: "title",
      header: activeLocaleHeader(d.taxCalendarColTitle),
      accessor: (row) => localizedName(row.title, row.titleAr, locale),
      render: (row) => localizedName(row.title, row.titleAr, locale),
    },
    {
      id: "jurisdiction",
      header: activeLocaleHeader(d.taxColJurisdiction),
      accessor: (row) => row.jurisdiction,
      mono: true,
      render: (row) => (
        <span className="font-mono text-sm" dir="ltr">
          {row.jurisdiction}
        </span>
      ),
    },
    {
      id: "taxKind",
      header: activeLocaleHeader(d.taxDeclarationsColKind),
      accessor: (row) => row.taxKind,
      render: (row) => <Badge tone="neutral">{taxKindLabel(row.taxKind)}</Badge>,
    },
    {
      id: "obligationKind",
      header: activeLocaleHeader(d.taxCalendarColObligation),
      accessor: (row) => row.obligationKind,
      render: (row) => <Badge tone="primary">{obligationKindLabel(row.obligationKind)}</Badge>,
    },
    {
      id: "dueDay",
      header: activeLocaleHeader(d.taxCalendarColDueDay),
      accessor: (row) => String(row.dueDay),
      numeric: true,
      render: (row) => (
        <span className="font-mono tabular-nums" dir="ltr">
          {row.dueDay}
        </span>
      ),
    },
    {
      id: "reminder",
      header: activeLocaleHeader(d.taxCalendarColReminder),
      accessor: (row) => String(row.reminderLeadDays),
      numeric: true,
      render: (row) => (
        <span className="font-mono tabular-nums" dir="ltr">
          {row.reminderLeadDays}
        </span>
      ),
    },
    {
      id: "status",
      header: activeLocaleHeader(d.colStatus),
      accessor: (row) => row.status,
      render: (row) =>
        row.status === "ACTIVE" ? (
          <Badge tone="primary">{d.statusActive}</Badge>
        ) : (
          <Badge tone="neutral">{d.statusInactive}</Badge>
        ),
    },
    {
      id: "actions",
      header: activeLocaleHeader(d.taxCalendarDeactivate),
      accessor: (row) => row.status,
      render: (row) => (
        <span className="flex flex-wrap gap-2">
          {canManage && row.status === "ACTIVE" ? (
            <Button
              variant="danger"
              onClick={() => void deactivateDefinition(row.id)}
              disabled={busy !== null}
            >
              {d.taxCalendarDeactivate}
            </Button>
          ) : null}
        </span>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {error !== null && <ErrorNotice>{error}</ErrorNotice>}
      {notice !== null && <SuccessNotice>{notice}</SuccessNotice>}

      <Card
        title={d.taxCalendarObligationsTitle}
        actions={
          canManage ? (
            <Button
              variant="primary"
              onClick={() => {
                setError(null);
                setNotice(null);
                setMaterializeCalendarId(
                  (definitions ?? []).find((row) => row.status === "ACTIVE")?.id ?? "",
                );
                setMaterializePeriodId("");
                setMaterializeOpen(true);
              }}
            >
              {d.taxCalendarMaterialize}
            </Button>
          ) : null
        }
      >
        <DataTable
          columns={obligationColumns}
          rows={[...(obligations ?? [])]}
          rowKey={(row) => row.id}
          empty={{ title: d.taxCalendarEmpty }}
        />
      </Card>

      <Card
        title={d.taxCalendarDefinitionsTitle}
        actions={
          canManage ? (
            <Button
              variant="primary"
              onClick={() => {
                setError(null);
                setNotice(null);
                setCode("");
                setJurisdiction("");
                setTaxKind("CIT");
                setObligationKind("RETURN");
                setTitle("");
                setTitleAr("");
                setDueDay("15");
                setMonthsAfter("1");
                setReminderLead("30");
                setCreateOpen(true);
              }}
            >
              {d.taxCalendarCreateTitle}
            </Button>
          ) : null
        }
      >
        <DataTable
          columns={definitionColumns}
          rows={[...(definitions ?? [])]}
          rowKey={(row) => row.id}
          empty={{ title: d.taxCalendarEmpty }}
        />
      </Card>

      {materializeOpen ? (
        <Dialog
          open
          onOpenChange={(open) => setMaterializeOpen(open)}
          title={d.taxCalendarMaterialize}
        >
          <div className="mt-4 flex flex-col gap-3">
            <Select
              label={d.taxCalendarColTitle}
              value={materializeCalendarId}
              onValueChange={setMaterializeCalendarId}
              placeholder="—"
              options={(definitions ?? [])
                .filter((row) => row.status === "ACTIVE")
                .map((row) => ({
                  value: row.id,
                  label: `${row.code} · ${localizedName(row.title, row.titleAr, locale)}`,
                }))}
              required
            />
            <Input
              label={d.taxDeclarationsPeriod}
              hint="UUID"
              value={materializePeriodId}
              onValueChange={setMaterializePeriodId}
              required
              mono
              bidiIsolate
            />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setMaterializeOpen(false)}>
                {d.commonCancel}
              </Button>
              <Button
                variant="primary"
                loading={busy === "materialize"}
                disabled={!materializeReady}
                onClick={() => void materializeObligation()}
              >
                {d.taxCalendarMaterialize}
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}

      {completeId !== null ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setCompleteId(null);
          }}
          title={d.taxCalendarComplete}
        >
          <div className="mt-4 flex flex-col gap-3">
            <Input
              label={d.taxCalendarColDeclaration}
              hint="UUID — optional"
              value={completeDeclarationId}
              onValueChange={setCompleteDeclarationId}
              mono
              bidiIsolate
            />
            <Input
              label={d.taxCalendarCompleteNote}
              value={completeNote}
              onValueChange={setCompleteNote}
            />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setCompleteId(null)}>
                {d.commonCancel}
              </Button>
              <Button
                variant="primary"
                loading={busy === completeId}
                disabled={!completeReady}
                onClick={() => void completeObligation()}
              >
                {d.taxCalendarComplete}
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}

      {createOpen ? (
        <Dialog open onOpenChange={(open) => setCreateOpen(open)} title={d.taxCalendarCreateTitle}>
          <div className="mt-4 flex flex-col gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label={d.taxCalendarCode} value={code} onValueChange={setCode} required mono bidiIsolate />
              <Input
                label={d.taxProvisionsJurisdiction}
                value={jurisdiction}
                onValueChange={setJurisdiction}
                hint="SA / EG — ISO 3166-1 alpha-2"
                required
                mono
                bidiIsolate
              />
              <Select
                label={d.taxDeclarationsColKind}
                value={taxKind}
                onValueChange={setTaxKind}
                options={TAX_KINDS.map((value) => ({ value, label: taxKindLabel(value) }))}
                required
              />
              <Select
                label={d.taxCalendarColObligation}
                value={obligationKind}
                onValueChange={setObligationKind}
                options={OBLIGATION_KINDS.map((value) => ({
                  value,
                  label: obligationKindLabel(value),
                }))}
                required
              />
              <Input label={d.taxCalendarTitleLabel} value={title} onValueChange={setTitle} required />
              <Input label={d.taxCalendarTitleArLabel} value={titleAr} onValueChange={setTitleAr} required />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <NumberInput
                label={d.taxCalendarDueDay}
                value={dueDay}
                onValueChange={setDueDay}
                required
              />
              <NumberInput
                label={d.taxCalendarMonthsAfter}
                value={monthsAfter}
                onValueChange={setMonthsAfter}
              />
              <NumberInput
                label={d.taxCalendarReminderLead}
                value={reminderLead}
                onValueChange={setReminderLead}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setCreateOpen(false)}>
                {d.commonCancel}
              </Button>
              <Button
                variant="primary"
                loading={busy === "create-definition"}
                disabled={!createReady}
                onClick={() => void createDefinition()}
              >
                {d.commonCreate}
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
