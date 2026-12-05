"use client";

/**
 * PHASE-054 (W-79 — T-14, D-16) THE EXCISE BOARD — the excise-tagged
 * items' register over the tax/excise/positions routes (the
 * 0152-seeded tax.excise.manage key — the whole surface is
 * manage-gated): the positions table (one live position per
 * item + jurisdiction) + the register-position dialog + the
 * deactivate act. The positions feed the excise declarations
 * (the /tax/declarations board's create dialog).
 *
 * THE DATA-SLOT SHAPE: the page server-fetches the positions; every
 * act rides the bffFetch client path with the typed-refusal
 * surfaces; the rates render the engine's own canonical strings
 * trimmed to % — zero client-side recomputation.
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
import type { ApiErrorBody, ExcisePositionRow } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { localizedName, localizedTaxError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice, SuccessNotice } from "./notices";
import { activeLocaleHeader } from "./table-header";

/** Rate strings travel as canonical decimals ("50.0000") — display trimmed + %. */
function percentLabel(rate: string): string {
  const trimmed = rate.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
  return `${trimmed === "" ? "0" : trimmed}%`;
}

export function TaxExciseBoard({
  locale,
  initialPositions,
  positionsError,
  canManage,
}: {
  locale: Locale;
  initialPositions: readonly ExcisePositionRow[] | null;
  positionsError: ApiErrorBody | null;
  canManage: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [error, setError] = useState<string | null>(
    positionsError !== null ? localizedTaxError(d, positionsError) : null,
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [positions, setPositions] = useState<readonly ExcisePositionRow[] | null>(
    initialPositions,
  );

  // Register-position dialog state.
  const [createOpen, setCreateOpen] = useState(false);
  const [itemId, setItemId] = useState("");
  const [jurisdiction, setJurisdiction] = useState("");
  const [rate, setRate] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState("");
  const [effectiveTo, setEffectiveTo] = useState("");
  const [description, setDescription] = useState("");
  const [descriptionAr, setDescriptionAr] = useState("");

  async function refreshPositions(): Promise<void> {
    const refreshed = await bffFetch<readonly ExcisePositionRow[]>("tax/excise/positions");
    if (refreshed.ok) {
      setPositions(refreshed.data);
    }
  }

  const createReady =
    itemId.trim().length >= 8 &&
    jurisdiction.trim().length === 2 &&
    rate.trim() !== "" &&
    effectiveFrom.trim() !== "";

  async function createPosition(): Promise<void> {
    setError(null);
    setNotice(null);
    if (!createReady) {
      setError(d.errorsValidation);
      return;
    }
    setBusy("create");
    const created = await bffFetch<ExcisePositionRow>("tax/excise/positions", {
      method: "POST",
      body: {
        itemId: itemId.trim(),
        jurisdiction: jurisdiction.trim().toUpperCase(),
        rate: rate.trim(),
        effectiveFrom: effectiveFrom.trim(),
        effectiveTo: effectiveTo.trim() === "" ? null : effectiveTo.trim(),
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
    await refreshPositions();
    setNotice(d.taxExciseCreatedToast);
    toast({ tone: "success", title: d.taxExciseCreatedToast });
  }

  async function deactivatePosition(positionId: string): Promise<void> {
    setError(null);
    setNotice(null);
    setBusy(positionId);
    const deactivated = await bffFetch<ExcisePositionRow>(
      `tax/excise/positions/${positionId}/deactivate`,
      { method: "POST", body: {} },
    );
    setBusy(null);
    if (!deactivated.ok) {
      setError(localizedTaxError(d, deactivated.error, deactivated.retryAfterSeconds));
      return;
    }
    await refreshPositions();
    setNotice(d.taxExciseDeactivatedToast);
    toast({ tone: "success", title: d.taxExciseDeactivatedToast });
  }

  const positionColumns: DataTableColumn<ExcisePositionRow>[] = [
    {
      id: "positionNo",
      header: activeLocaleHeader(d.taxExciseColPositionNo),
      accessor: (row) => row.positionNo,
      mono: true,
      sortable: true,
      render: (row) => (
        <span className="font-mono text-sm" dir="ltr">
          {row.positionNo}
        </span>
      ),
    },
    {
      id: "item",
      header: activeLocaleHeader(d.taxExciseColItem),
      accessor: (row) => row.itemId,
      mono: true,
      render: (row) => (
        <span className="font-mono text-xs" dir="ltr">
          {row.itemId}
        </span>
      ),
    },
    {
      id: "jurisdiction",
      header: activeLocaleHeader(d.taxColJurisdiction),
      accessor: (row) => row.jurisdiction,
      mono: true,
      sortable: true,
      render: (row) => (
        <span className="font-mono text-sm" dir="ltr">
          {row.jurisdiction}
        </span>
      ),
    },
    {
      id: "rate",
      header: activeLocaleHeader(d.taxColRate),
      accessor: (row) => row.rate,
      numeric: true,
      sortable: true,
      render: (row) => (
        <span className="font-mono tabular-nums" dir="ltr">
          {percentLabel(row.rate)}
        </span>
      ),
    },
    {
      id: "effectiveFrom",
      header: activeLocaleHeader(d.taxColEffectiveFrom),
      accessor: (row) => row.effectiveFrom,
      sortable: true,
      render: (row) => (
        <span className="font-mono text-sm" dir="ltr">
          {row.effectiveFrom}
        </span>
      ),
    },
    {
      id: "effectiveTo",
      header: activeLocaleHeader(d.taxColEffectiveTo),
      accessor: (row) => row.effectiveTo ?? "",
      render: (row) => (
        <span className="font-mono text-sm" dir="ltr">
          {row.effectiveTo === null ? "—" : row.effectiveTo}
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
      id: "description",
      header: activeLocaleHeader(d.colName),
      accessor: (row) => localizedName(row.description ?? "", row.descriptionAr, locale),
      render: (row) => localizedName(row.description ?? "", row.descriptionAr, locale),
    },
    {
      id: "actions",
      header: activeLocaleHeader(d.taxExciseDeactivate),
      accessor: (row) => row.status,
      render: (row) => (
        <span className="flex flex-wrap gap-2">
          {canManage && row.status === "ACTIVE" ? (
            <Button
              variant="danger"
              onClick={() => void deactivatePosition(row.id)}
              disabled={busy !== null}
            >
              {d.taxExciseDeactivate}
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
        title={d.taxExciseTitle}
        actions={
          canManage ? (
            <Button
              variant="primary"
              onClick={() => {
                setError(null);
                setNotice(null);
                setItemId("");
                setJurisdiction("");
                setRate("");
                setEffectiveFrom("");
                setEffectiveTo("");
                setDescription("");
                setDescriptionAr("");
                setCreateOpen(true);
              }}
            >
              {d.taxExciseCreateTitle}
            </Button>
          ) : null
        }
      >
        <DataTable
          columns={positionColumns}
          rows={[...(positions ?? [])]}
          rowKey={(row) => row.id}
          empty={{ title: d.taxExciseEmpty }}
        />
      </Card>

      {createOpen ? (
        <Dialog open onOpenChange={(open) => setCreateOpen(open)} title={d.taxExciseCreateTitle}>
          <div className="mt-4 flex flex-col gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label={d.taxExciseItemId}
                value={itemId}
                onValueChange={setItemId}
                required
                mono
                bidiIsolate
              />
              <Input
                label={d.taxProvisionsJurisdiction}
                value={jurisdiction}
                onValueChange={setJurisdiction}
                hint="SA / EG — ISO 3166-1 alpha-2"
                required
                mono
                bidiIsolate
              />
              <Input
                label={d.taxProvisionsRate}
                value={rate}
                onValueChange={setRate}
                hint="50.0000"
                required
                mono
                bidiIsolate
              />
              <div className="grid gap-3 sm:grid-cols-2 sm:col-span-2">
                <DatePicker
                  locale={locale}
                  label={d.taxColEffectiveFrom}
                  value={effectiveFrom}
                  onSelect={setEffectiveFrom}
                  required
                />
                <DatePicker
                  locale={locale}
                  label={d.taxColEffectiveTo}
                  value={effectiveTo}
                  onSelect={setEffectiveTo}
                />
              </div>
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
                onClick={() => void createPosition()}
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
