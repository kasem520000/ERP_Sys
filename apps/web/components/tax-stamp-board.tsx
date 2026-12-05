"use client";

/**
 * PHASE-054 (W-79 — T-14, D-16) THE STAMP DUTY BOARD — the
 * stamped-document classes' register over the tax/stamp/registers
 * routes (the 0152-seeded tax.stamp.manage key — the whole surface
 * is manage-gated): the registers table (the ad-valorem/fixed XOR
 * law — exactly one of a rate or a fixed amount, enforced by the
 * engine, disclosed by the hint sentence) + the register dialog + the
 * deactivate act. The registers feed the stamp declarations (the
 * /tax/declarations board's create dialog).
 *
 * THE DATA-SLOT SHAPE: the page server-fetches the registers; every
 * act rides the bffFetch client path with the typed-refusal
 * surfaces; the rates and the fixed amounts render the engine's own
 * canonical strings VERBATIM — zero client-side recomputation.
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
import type { ApiErrorBody, StampRegisterRow } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { localizedName, localizedTaxError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice, InfoNotice, SuccessNotice } from "./notices";
import { activeLocaleHeader } from "./table-header";

/** Rate strings travel as canonical decimals ("5.0000") — display trimmed + %. */
function percentLabel(rate: string): string {
  const trimmed = rate.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
  return `${trimmed === "" ? "0" : trimmed}%`;
}

export function TaxStampBoard({
  locale,
  initialRegisters,
  registersError,
  canManage,
}: {
  locale: Locale;
  initialRegisters: readonly StampRegisterRow[] | null;
  registersError: ApiErrorBody | null;
  canManage: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [error, setError] = useState<string | null>(
    registersError !== null ? localizedTaxError(d, registersError) : null,
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [registers, setRegisters] = useState<readonly StampRegisterRow[] | null>(initialRegisters);

  // Register dialog state.
  const [createOpen, setCreateOpen] = useState(false);
  const [documentKind, setDocumentKind] = useState("");
  const [jurisdiction, setJurisdiction] = useState("");
  const [rate, setRate] = useState("");
  const [fixedAmount, setFixedAmount] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState("");
  const [effectiveTo, setEffectiveTo] = useState("");
  const [description, setDescription] = useState("");
  const [descriptionAr, setDescriptionAr] = useState("");

  async function refreshRegisters(): Promise<void> {
    const refreshed = await bffFetch<readonly StampRegisterRow[]>("tax/stamp/registers");
    if (refreshed.ok) {
      setRegisters(refreshed.data);
    }
  }

  // THE XOR LAW AT THE EDGE: exactly one of a rate or a fixed amount
  // (the engine's own CHECK floor — the edge guards the input honestly).
  const createReady =
    documentKind.trim() !== "" &&
    jurisdiction.trim().length === 2 &&
    effectiveFrom.trim() !== "" &&
    ((rate.trim() !== "" && fixedAmount.trim() === "") ||
      (rate.trim() === "" && fixedAmount.trim() !== ""));

  async function createRegister(): Promise<void> {
    setError(null);
    setNotice(null);
    if (!createReady) {
      setError(d.errorsValidation);
      return;
    }
    setBusy("create");
    const created = await bffFetch<StampRegisterRow>("tax/stamp/registers", {
      method: "POST",
      body: {
        documentKind: documentKind.trim(),
        jurisdiction: jurisdiction.trim().toUpperCase(),
        rate: rate.trim() === "" ? null : rate.trim(),
        fixedAmount: fixedAmount.trim() === "" ? null : fixedAmount.trim(),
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
    await refreshRegisters();
    setNotice(d.taxStampCreatedToast);
    toast({ tone: "success", title: d.taxStampCreatedToast });
  }

  async function deactivateRegister(registerId: string): Promise<void> {
    setError(null);
    setNotice(null);
    setBusy(registerId);
    const deactivated = await bffFetch<StampRegisterRow>(
      `tax/stamp/registers/${registerId}/deactivate`,
      { method: "POST", body: {} },
    );
    setBusy(null);
    if (!deactivated.ok) {
      setError(localizedTaxError(d, deactivated.error, deactivated.retryAfterSeconds));
      return;
    }
    await refreshRegisters();
    setNotice(d.taxStampDeactivatedToast);
    toast({ tone: "success", title: d.taxStampDeactivatedToast });
  }

  const registerColumns: DataTableColumn<StampRegisterRow>[] = [
    {
      id: "registerNo",
      header: activeLocaleHeader(d.taxStampColRegisterNo),
      accessor: (row) => row.registerNo,
      mono: true,
      sortable: true,
      render: (row) => (
        <span className="font-mono text-sm" dir="ltr">
          {row.registerNo}
        </span>
      ),
    },
    {
      id: "documentKind",
      header: activeLocaleHeader(d.taxStampColDocumentKind),
      accessor: (row) => row.documentKind,
      mono: true,
      sortable: true,
      render: (row) => (
        <span className="font-mono text-sm" dir="ltr">
          {row.documentKind}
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
      accessor: (row) => row.rate ?? "",
      numeric: true,
      render: (row) =>
        row.rate === null ? (
          <span>—</span>
        ) : (
          <span className="font-mono tabular-nums" dir="ltr">
            {percentLabel(row.rate)}
          </span>
        ),
    },
    {
      id: "fixedAmount",
      header: activeLocaleHeader(d.taxStampColFixedAmount),
      accessor: (row) => row.fixedAmount ?? "",
      numeric: true,
      render: (row) =>
        row.fixedAmount === null ? (
          <span>—</span>
        ) : (
          <span className="font-mono tabular-nums" dir="ltr">
            {row.fixedAmount}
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
      header: activeLocaleHeader(d.taxStampDeactivate),
      accessor: (row) => row.status,
      render: (row) => (
        <span className="flex flex-wrap gap-2">
          {canManage && row.status === "ACTIVE" ? (
            <Button
              variant="danger"
              onClick={() => void deactivateRegister(row.id)}
              disabled={busy !== null}
            >
              {d.taxStampDeactivate}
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
        title={d.taxStampTitle}
        actions={
          canManage ? (
            <Button
              variant="primary"
              onClick={() => {
                setError(null);
                setNotice(null);
                setDocumentKind("");
                setJurisdiction("");
                setRate("");
                setFixedAmount("");
                setEffectiveFrom("");
                setEffectiveTo("");
                setDescription("");
                setDescriptionAr("");
                setCreateOpen(true);
              }}
            >
              {d.taxStampCreateTitle}
            </Button>
          ) : null
        }
      >
        <DataTable
          columns={registerColumns}
          rows={[...(registers ?? [])]}
          rowKey={(row) => row.id}
          empty={{ title: d.taxStampEmpty }}
        />
      </Card>

      {createOpen ? (
        <Dialog open onOpenChange={(open) => setCreateOpen(open)} title={d.taxStampCreateTitle}>
          <div className="mt-4 flex flex-col gap-3">
            <InfoNotice>{d.taxStampRateOrFixedHint}</InfoNotice>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label={d.taxStampDocumentKind}
                value={documentKind}
                onValueChange={setDocumentKind}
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
              <Input label={d.taxStampRate} value={rate} onValueChange={setRate} hint="5.0000" mono bidiIsolate />
              <Input
                label={d.taxStampFixedAmount}
                value={fixedAmount}
                onValueChange={setFixedAmount}
                hint="50.0000"
                mono
                bidiIsolate
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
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
                onClick={() => void createRegister()}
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
