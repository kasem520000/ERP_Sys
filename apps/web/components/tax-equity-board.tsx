"use client";

/**
 * PHASE-054 (W-79 — T-14, D-16) THE EQUITY & EPS BOARD — the share
 * register + the IAS 33 earnings-per-share computation over the
 * tax/equity routes (the 0152-seeded tax.provisions.view/run keys —
 * the EPS rides the provisions keys by the 0152 grant's own letter):
 * the share-movements table (the tenant-entered movements with source
 * evidence — REQUIRES_VERIFICATION data, never a seed; the signed
 * quantity rides the kind — +ISSUE −BUYBACK, the direction law) + the
 * record-movement dialog + THE EPS COMPUTATION CARD (the
 * weighted-average shares + the window's net income + the basic
 * figure — the engine's own computation, the cleanly-omitted diluted
 * layer disclosed: the PHASE-067 instruments interface; an empty
 * register is omitted honestly, never a zero-share guess).
 *
 * THE DATA-SLOT SHAPE: the page server-fetches the movements; the EPS
 * read rides the bffFetch client path with the typed-refusal
 * surfaces; the weighted-average shares, the net income and the EPS
 * figure render the engine's own canonical strings VERBATIM — zero
 * client-side recomputation.
 */
import { useState } from "react";
import type { JSX } from "react";

import {
  Badge,
  Button,
  DataTable,
  DatePicker,
  Dialog,
  Input,
  useToast,
  type DataTableColumn,
} from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { ApiErrorBody, EquityShareMovementRow, EpsResultRow } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { localizedName, localizedTaxError } from "../lib/messages";
import { Card } from "./card";
import { DefList } from "./def-list";
import { ErrorNotice, InfoNotice, SuccessNotice } from "./notices";
import { activeLocaleHeader } from "./table-header";

export function TaxEquityBoard({
  locale,
  initialMovements,
  movementsError,
  canAct,
}: {
  locale: Locale;
  initialMovements: readonly EquityShareMovementRow[] | null;
  movementsError: ApiErrorBody | null;
  canAct: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [error, setError] = useState<string | null>(
    movementsError !== null ? localizedTaxError(d, movementsError) : null,
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [movements, setMovements] = useState<readonly EquityShareMovementRow[] | null>(
    initialMovements,
  );

  // EPS window state (both dates REQUIRED by the read's own law).
  const currentYear = new Date().getFullYear();
  const [epsFrom, setEpsFrom] = useState(`${currentYear}-01-01`);
  const [epsTo, setEpsTo] = useState(`${currentYear}-12-31`);
  const [epsResult, setEpsResult] = useState<EpsResultRow | null>(null);

  // Record-movement dialog state.
  const [createOpen, setCreateOpen] = useState(false);
  const [movementNo, setMovementNo] = useState("");
  const [movementDate, setMovementDate] = useState("");
  const [movementKind, setMovementKind] = useState<string>("ISSUE");
  const [quantity, setQuantity] = useState("");
  const [consideration, setConsideration] = useState("");
  const [sourceRef, setSourceRef] = useState("");
  const [description, setDescription] = useState("");
  const [descriptionAr, setDescriptionAr] = useState("");

  function kindLabel(kind: string): string {
    switch (kind) {
      case "ISSUE":
        return d.taxEquityKindIssue;
      case "BUYBACK":
        return d.taxEquityKindBuyback;
      case "CONVERSION":
        return d.taxEquityKindConversion;
      default:
        return d.taxEquityKindOther;
    }
  }

  async function refreshMovements(): Promise<void> {
    const refreshed = await bffFetch<readonly EquityShareMovementRow[]>(
      "tax/equity/share-movements",
    );
    if (refreshed.ok) {
      setMovements(refreshed.data);
    }
  }

  const createReady =
    movementNo.trim() !== "" &&
    movementDate.trim() !== "" &&
    quantity.trim() !== "" &&
    sourceRef.trim() !== "";

  async function createMovement(): Promise<void> {
    setError(null);
    setNotice(null);
    if (!createReady) {
      setError(d.errorsValidation);
      return;
    }
    setBusy("create");
    const created = await bffFetch<EquityShareMovementRow>("tax/equity/share-movements", {
      method: "POST",
      body: {
        movementNo: movementNo.trim(),
        movementDate: movementDate.trim(),
        movementKind: movementKind,
        quantity: quantity.trim(),
        consideration: consideration.trim() === "" ? null : consideration.trim(),
        sourceRef: sourceRef.trim(),
        description: description.trim() === "" ? null : description.trim(),
        descriptionAr: descriptionAr.trim() === "" ? null : descriptionAr.trim(),
      },
    });
    setBusy(null);
    if (!created.ok) {
      setError(localizedTaxError(d, created.error, created.retryAfterSeconds));
      return;
    }
    setCreateOpen(false);
    await refreshMovements();
    setNotice(d.taxEquityCreatedToast);
    toast({ tone: "success", title: d.taxEquityCreatedToast });
  }

  const epsReady = epsFrom.trim() !== "" && epsTo.trim() !== "";

  async function computeEps(): Promise<void> {
    setError(null);
    setNotice(null);
    if (!epsReady) {
      setError(d.errorsValidation);
      return;
    }
    setBusy("eps");
    const result = await bffFetch<EpsResultRow>(
      `tax/equity/eps?fromDate=${encodeURIComponent(epsFrom.trim())}&toDate=${encodeURIComponent(epsTo.trim())}`,
    );
    setBusy(null);
    if (!result.ok) {
      setError(localizedTaxError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setEpsResult(result.data);
  }

  const movementColumns: DataTableColumn<EquityShareMovementRow>[] = [
    {
      id: "movementNo",
      header: activeLocaleHeader(d.taxEquityColMovementNo),
      accessor: (row) => row.movementNo,
      mono: true,
      sortable: true,
      render: (row) => (
        <span className="font-mono text-sm" dir="ltr">
          {row.movementNo}
        </span>
      ),
    },
    {
      id: "date",
      header: activeLocaleHeader(d.taxEquityColDate),
      accessor: (row) => row.movementDate,
      sortable: true,
      render: (row) => (
        <span className="font-mono text-sm" dir="ltr">
          {row.movementDate}
        </span>
      ),
    },
    {
      id: "kind",
      header: activeLocaleHeader(d.taxEquityColKind),
      accessor: (row) => row.movementKind,
      render: (row) => <Badge tone="primary">{kindLabel(row.movementKind)}</Badge>,
    },
    {
      id: "quantity",
      header: activeLocaleHeader(d.taxEquityColQuantity),
      accessor: (row) => row.quantity,
      numeric: true,
      sortable: true,
      render: (row) => (
        <span className="font-mono tabular-nums" dir="ltr">
          {row.quantity}
        </span>
      ),
    },
    {
      id: "consideration",
      header: activeLocaleHeader(d.taxEquityColConsideration),
      accessor: (row) => row.consideration ?? "",
      numeric: true,
      render: (row) =>
        row.consideration === null ? (
          <span>—</span>
        ) : (
          <span>
            <span className="font-mono tabular-nums" dir="ltr">
              {row.consideration}
            </span>{" "}
            <span className="text-xs text-gray-500" dir="ltr">
              {row.currencyCode}
            </span>
          </span>
        ),
    },
    {
      id: "source",
      header: activeLocaleHeader(d.taxEquityColSource),
      accessor: (row) => row.sourceRef,
      render: (row) => (
        <span className="font-mono text-sm" dir="ltr">
          {row.sourceRef}
        </span>
      ),
    },
    {
      id: "description",
      header: activeLocaleHeader(d.colName),
      accessor: (row) => localizedName(row.description ?? "", row.descriptionAr, locale),
      render: (row) => localizedName(row.description ?? "", row.descriptionAr, locale),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {error !== null && <ErrorNotice>{error}</ErrorNotice>}
      {notice !== null && <SuccessNotice>{notice}</SuccessNotice>}

      <Card title={d.taxEquityEpsTitle}>
        <div className="flex flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <DatePicker
              locale={locale}
              label={d.accountingFromDate}
              value={epsFrom}
              onSelect={setEpsFrom}
              required
            />
            <DatePicker
              locale={locale}
              label={d.accountingToDate}
              value={epsTo}
              onSelect={setEpsTo}
              required
            />
            <Button
              variant="primary"
              loading={busy === "eps"}
              disabled={!epsReady}
              onClick={() => void computeEps()}
              className="self-end"
            >
              {d.taxEquityEpsCompute}
            </Button>
          </div>
          {epsResult !== null ? (
            epsResult.computed ? (
              <div className="flex flex-col gap-3">
                <InfoNotice>{d.taxEquityEpsDilutedNote}</InfoNotice>
                <DefList
                  items={[
                    {
                      term: d.accountingFromDate,
                      children: (
                        <span className="font-mono text-sm" dir="ltr">
                          {epsResult.dateFrom}
                        </span>
                      ),
                    },
                    {
                      term: d.accountingToDate,
                      children: (
                        <span className="font-mono text-sm" dir="ltr">
                          {epsResult.dateTo}
                        </span>
                      ),
                    },
                    {
                      term: d.taxEquityEpsDays,
                      children: (
                        <span className="font-mono tabular-nums" dir="ltr">
                          {epsResult.days}
                        </span>
                      ),
                    },
                    {
                      term: d.taxEquityEpsOpening,
                      children: (
                        <span className="font-mono tabular-nums" dir="ltr">
                          {epsResult.openingShares}
                        </span>
                      ),
                    },
                    {
                      term: d.taxEquityEpsWeighted,
                      children: (
                        <span className="font-mono tabular-nums" dir="ltr">
                          {epsResult.weightedAverageShares}
                        </span>
                      ),
                    },
                    {
                      term: d.taxEquityEpsNetIncome,
                      children: (
                        <span className="font-mono tabular-nums" dir="ltr">
                          {epsResult.netIncome}
                        </span>
                      ),
                    },
                    {
                      term: d.taxEquityEpsBasic,
                      children: (
                        <span className="font-mono tabular-nums" dir="ltr">
                          {epsResult.basicEps}
                        </span>
                      ),
                    },
                  ]}
                />
              </div>
            ) : (
              <InfoNotice>{d.taxEquityEpsOmitted}</InfoNotice>
            )
          ) : null}
        </div>
      </Card>

      <Card
        title={d.taxEquityTitle}
        actions={
          canAct ? (
            <Button
              variant="primary"
              onClick={() => {
                setError(null);
                setNotice(null);
                setMovementNo("");
                setMovementDate("");
                setMovementKind("ISSUE");
                setQuantity("");
                setConsideration("");
                setSourceRef("");
                setDescription("");
                setDescriptionAr("");
                setCreateOpen(true);
              }}
            >
              {d.taxEquityCreateTitle}
            </Button>
          ) : null
        }
      >
        <DataTable
          columns={movementColumns}
          rows={[...(movements ?? [])]}
          rowKey={(row) => row.id}
          empty={{ title: d.taxEquityEmpty }}
        />
      </Card>

      {createOpen ? (
        <Dialog open onOpenChange={(open) => setCreateOpen(open)} title={d.taxEquityCreateTitle}>
          <div className="mt-4 flex flex-col gap-3">
            <InfoNotice>{d.taxEquityQuantityHint}</InfoNotice>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label={d.taxEquityMovementNo} value={movementNo} onValueChange={setMovementNo} required mono bidiIsolate />
              <DatePicker
                locale={locale}
                label={d.taxEquityMovementDate}
                value={movementDate}
                onSelect={setMovementDate}
                required
              />
              <Input
                label={d.taxEquityColKind}
                value={movementKind}
                onValueChange={(value) => setMovementKind(value.toUpperCase())}
                hint="ISSUE · BUYBACK · CONVERSION · OTHER"
                required
                mono
                bidiIsolate
              />
              <Input
                label={d.taxEquityQuantity}
                value={quantity}
                onValueChange={setQuantity}
                hint="+ISSUE −BUYBACK"
                required
                mono
                bidiIsolate
              />
              <Input
                label={d.taxEquityConsideration}
                value={consideration}
                onValueChange={setConsideration}
                mono
                bidiIsolate
              />
              <Input
                label={d.taxEquitySourceRef}
                value={sourceRef}
                onValueChange={setSourceRef}
                required
                mono
                bidiIsolate
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label={`${d.colName} (EN)`} value={description} onValueChange={setDescription} />
              <Input label={`${d.colName} (AR)`} value={descriptionAr} onValueChange={setDescriptionAr} />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setCreateOpen(false)}>
                {d.commonCancel}
              </Button>
              <Button
                variant="primary"
                loading={busy === "create"}
                disabled={!createReady}
                onClick={() => void createMovement()}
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
