"use client";

/**
 * PHASE-054 (W-79 — T-14, D-16) THE TAX DECLARATIONS BOARD — the
 * non-VAT declaration family over the tax/declarations routes (the
 * 0152-seeded tax.declarations.view/file keys): the declaration
 * documents (CIT · ZAKAT · WHT · EXCISE · STAMP) with the filing
 * workflow prepare → verify → reject → file → archive through the
 * WorkflowGateway — INV-039's immutability once FILED honored in the
 * UI (the filed/archived rows carry no further act buttons) + the
 * four create dialogs (the Zakat worksheet · the CIT declaration
 * from a provision run · the excise declaration from the positions ·
 * the stamp declaration from the registers).
 *
 * THE DATA-SLOT SHAPE: the page server-fetches the declarations;
 * every act rides the bffFetch client path with the typed-refusal
 * surfaces; the base, the adjustments and the final base render the
 * engine's own canonical strings VERBATIM — zero client-side
 * recomputation.
 */
import { useState } from "react";
import type { JSX } from "react";

import {
  Badge,
  Button,
  DataTable,
  Dialog,
  Input,
  useToast,
  type DataTableColumn,
} from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { ApiErrorBody, TaxDeclarationRow } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { formatDateTime, localizedName, localizedTaxError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice, InfoNotice, SuccessNotice } from "./notices";
import { activeLocaleHeader } from "./table-header";

/** Canonical money strings ("12345.6700") render verbatim, LTR-isolated. */
function moneyCell(value: string): JSX.Element {
  return (
    <span className="font-mono tabular-nums" dir="ltr">
      {value}
    </span>
  );
}

type CreateKind = "ZAKAT" | "CIT" | "EXCISE" | "STAMP";

export function TaxDeclarationsBoard({
  locale,
  initialDeclarations,
  declarationsError,
  canFile,
}: {
  locale: Locale;
  initialDeclarations: readonly TaxDeclarationRow[] | null;
  declarationsError: ApiErrorBody | null;
  canFile: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [error, setError] = useState<string | null>(
    declarationsError !== null ? localizedTaxError(d, declarationsError) : null,
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [declarations, setDeclarations] = useState<readonly TaxDeclarationRow[] | null>(
    initialDeclarations,
  );

  // Create dialog state (the four kinds share the two fields: period + jurisdiction;
  // CIT additionally carries the provision run link).
  const [createKind, setCreateKind] = useState<CreateKind | null>(null);
  const [periodId, setPeriodId] = useState("");
  const [jurisdiction, setJurisdiction] = useState("");
  const [provisionRunId, setProvisionRunId] = useState("");

  // File dialog state.
  const [fileId, setFileId] = useState<string | null>(null);
  const [filingReference, setFilingReference] = useState("");

  // Reject dialog state.
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  function kindLabel(kind: TaxDeclarationRow["taxKind"]): string {
    switch (kind) {
      case "CIT":
        return d.taxKindCit;
      case "ZAKAT":
        return d.taxKindZakat;
      case "WHT":
        return d.taxKindWht;
      case "EXCISE":
        return d.taxKindExcise;
      default:
        return d.taxKindStamp;
    }
  }

  function statusBadge(row: TaxDeclarationRow): JSX.Element {
    switch (row.status) {
      case "PREPARED":
        return <Badge tone="neutral">{d.taxDeclarationsStatusPrepared}</Badge>;
      case "VERIFIED":
        return <Badge tone="primary">{d.taxDeclarationsStatusVerified}</Badge>;
      case "FILED":
        return <Badge tone="primary">{d.taxDeclarationsStatusFiled}</Badge>;
      case "ARCHIVED":
        return <Badge tone="neutral">{d.statusArchived}</Badge>;
      default:
        return <Badge tone="neutral">{d.statusDraft}</Badge>;
    }
  }

  async function refreshDeclarations(): Promise<void> {
    const refreshed = await bffFetch<readonly TaxDeclarationRow[]>("tax/declarations");
    if (refreshed.ok) {
      setDeclarations(refreshed.data);
    }
  }

  function openCreate(kind: CreateKind): void {
    setError(null);
    setNotice(null);
    setPeriodId("");
    setJurisdiction("");
    setProvisionRunId("");
    setCreateKind(kind);
  }

  const createReady =
    createKind !== null &&
    periodId.trim().length >= 8 &&
    jurisdiction.trim().length === 2 &&
    (createKind !== "CIT" || provisionRunId.trim().length >= 8);

  async function createDeclaration(): Promise<void> {
    if (createKind === null) {
      return;
    }
    setError(null);
    setNotice(null);
    if (!createReady) {
      setError(d.errorsValidation);
      return;
    }
    setBusy("create");
    const path =
      createKind === "ZAKAT"
        ? "tax/declarations/zakat-worksheet"
        : createKind === "CIT"
          ? "tax/declarations/cit"
          : createKind === "EXCISE"
            ? "tax/declarations/excise"
            : "tax/declarations/stamp";
    const body =
      createKind === "CIT"
        ? { provisionRunId: provisionRunId.trim() }
        : { fiscalPeriodId: periodId.trim(), jurisdiction: jurisdiction.trim().toUpperCase() };
    const created = await bffFetch<TaxDeclarationRow>(path, { method: "POST", body });
    setBusy(null);
    if (!created.ok) {
      setError(localizedTaxError(d, created.error, created.retryAfterSeconds));
      return;
    }
    setCreateKind(null);
    await refreshDeclarations();
    setNotice(d.taxDeclarationsCreatedToast);
    toast({ tone: "success", title: d.taxDeclarationsCreatedToast });
  }

  async function act(
    declarationId: string,
    action: "prepare" | "verify" | "archive",
    body: Record<string, unknown>,
    toastLabel: string,
  ): Promise<void> {
    setError(null);
    setNotice(null);
    setBusy(declarationId);
    const acted = await bffFetch<TaxDeclarationRow>(
      `tax/declarations/${declarationId}/${action}`,
      { method: "POST", body },
    );
    setBusy(null);
    if (!acted.ok) {
      setError(localizedTaxError(d, acted.error, acted.retryAfterSeconds));
      return;
    }
    await refreshDeclarations();
    setNotice(toastLabel);
    toast({ tone: "success", title: toastLabel });
  }

  async function rejectDeclaration(): Promise<void> {
    if (rejectId === null) {
      return;
    }
    setError(null);
    setNotice(null);
    if (rejectReason.trim() === "") {
      setError(d.errorsValidation);
      return;
    }
    setBusy(rejectId);
    const rejected = await bffFetch<TaxDeclarationRow>(`tax/declarations/${rejectId}/reject`, {
      method: "POST",
      body: { reason: rejectReason.trim() },
    });
    setBusy(null);
    if (!rejected.ok) {
      setError(localizedTaxError(d, rejected.error, rejected.retryAfterSeconds));
      return;
    }
    setRejectId(null);
    setRejectReason("");
    await refreshDeclarations();
    setNotice(d.taxDeclarationsRejectedToast);
    toast({ tone: "success", title: d.taxDeclarationsRejectedToast });
  }

  async function fileDeclaration(): Promise<void> {
    if (fileId === null) {
      return;
    }
    setError(null);
    setNotice(null);
    if (filingReference.trim() === "") {
      setError(d.errorsValidation);
      return;
    }
    setBusy(fileId);
    const filed = await bffFetch<TaxDeclarationRow>(`tax/declarations/${fileId}/file`, {
      method: "POST",
      body: { filingReference: filingReference.trim() },
    });
    setBusy(null);
    if (!filed.ok) {
      setError(localizedTaxError(d, filed.error, filed.retryAfterSeconds));
      return;
    }
    setFileId(null);
    setFilingReference("");
    await refreshDeclarations();
    setNotice(d.taxDeclarationsFiledToast);
    toast({ tone: "success", title: d.taxDeclarationsFiledToast });
  }

  const declarationColumns: DataTableColumn<TaxDeclarationRow>[] = [
    {
      id: "declarationNo",
      header: activeLocaleHeader(d.taxDeclarationsColDeclarationNo),
      accessor: (row) => row.declarationNo,
      mono: true,
      sortable: true,
      render: (row) => (
        <span className="font-mono text-sm" dir="ltr">
          {row.declarationNo}
        </span>
      ),
    },
    {
      id: "kind",
      header: activeLocaleHeader(d.taxDeclarationsColKind),
      accessor: (row) => row.taxKind,
      render: (row) => <Badge tone="primary">{kindLabel(row.taxKind)}</Badge>,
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
      id: "base",
      header: activeLocaleHeader(d.taxDeclarationsColBase),
      accessor: (row) => row.baseAmount,
      numeric: true,
      render: (row) => moneyCell(row.baseAmount),
    },
    {
      id: "adjustments",
      header: activeLocaleHeader(d.taxDeclarationsColAdjustments),
      accessor: (row) => row.adjustmentsAmount,
      numeric: true,
      render: (row) => moneyCell(row.adjustmentsAmount),
    },
    {
      id: "finalBase",
      header: activeLocaleHeader(d.taxDeclarationsColFinalBase),
      accessor: (row) => row.finalBaseAmount,
      numeric: true,
      render: (row) => moneyCell(row.finalBaseAmount),
    },
    {
      id: "status",
      header: activeLocaleHeader(d.colStatus),
      accessor: (row) => row.status,
      render: (row) => statusBadge(row),
    },
    {
      id: "filingReference",
      header: activeLocaleHeader(d.taxDeclarationsColFilingReference),
      accessor: (row) => row.filingReference ?? "",
      render: (row) =>
        row.filingReference === null ? (
          <span>—</span>
        ) : (
          <span className="font-mono text-sm" dir="ltr">
            {row.filingReference}
          </span>
        ),
    },
    {
      id: "filedAt",
      header: activeLocaleHeader(d.taxCalendarColCompletedAt),
      accessor: (row) => row.filedAt ?? "",
      render: (row) => (
        <span dir="ltr">
          {row.filedAt === null ? "—" : formatDateTime(row.filedAt, locale)}
        </span>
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
      header: activeLocaleHeader(d.taxDeclarationsFile),
      accessor: (row) => row.status,
      render: (row) => (
        <span className="flex flex-wrap gap-2">
          {canFile && row.status === "DRAFT" ? (
            <Button
              variant="secondary"
              onClick={() => void act(row.id, "prepare", {}, d.taxDeclarationsPreparedToast)}
              disabled={busy !== null}
            >
              {d.taxDeclarationsPrepare}
            </Button>
          ) : null}
          {canFile && row.status === "PREPARED" ? (
            <>
              <Button
                variant="secondary"
                onClick={() =>
                  void act(row.id, "verify", { comment: null }, d.taxDeclarationsVerifiedToast)
                }
                disabled={busy !== null}
              >
                {d.taxDeclarationsVerify}
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  setError(null);
                  setRejectReason("");
                  setRejectId(row.id);
                }}
                disabled={busy !== null}
              >
                {d.taxDeclarationsReject}
              </Button>
            </>
          ) : null}
          {canFile && row.status === "VERIFIED" ? (
            <Button
              variant="primary"
              onClick={() => {
                setError(null);
                setFilingReference("");
                setFileId(row.id);
              }}
              disabled={busy !== null}
            >
              {d.taxDeclarationsFile}
            </Button>
          ) : null}
          {canFile && row.status === "FILED" ? (
            <Button
              variant="secondary"
              onClick={() => void act(row.id, "archive", {}, d.taxDeclarationsArchivedToast)}
              disabled={busy !== null}
            >
              {d.taxDeclarationsArchive}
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
        title={d.taxDeclarationsTitle}
        actions={
          canFile ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => openCreate("ZAKAT")}>
                {d.taxDeclarationsCreateZakat}
              </Button>
              <Button variant="secondary" onClick={() => openCreate("CIT")}>
                {d.taxDeclarationsCreateCit}
              </Button>
              <Button variant="secondary" onClick={() => openCreate("EXCISE")}>
                {d.taxDeclarationsCreateExcise}
              </Button>
              <Button variant="secondary" onClick={() => openCreate("STAMP")}>
                {d.taxDeclarationsCreateStamp}
              </Button>
            </div>
          ) : null
        }
      >
        <InfoNotice>{d.taxDeclarationsFiledImmutable}</InfoNotice>
        <DataTable
          columns={declarationColumns}
          rows={[...(declarations ?? [])]}
          rowKey={(row) => row.id}
          empty={{ title: d.taxDeclarationsEmpty }}
        />
      </Card>

      {createKind !== null ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setCreateKind(null);
          }}
          title={d.taxDeclarationsCreateTitle}
        >
          <div className="mt-4 flex flex-col gap-3">
            {createKind === "CIT" ? (
              <Input
                label={d.taxDeclarationsProvisionRun}
                hint="UUID"
                value={provisionRunId}
                onValueChange={setProvisionRunId}
                required
                mono
                bidiIsolate
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label={d.taxDeclarationsPeriod}
                  hint="UUID"
                  value={periodId}
                  onValueChange={setPeriodId}
                  required
                  mono
                  bidiIsolate
                />
                <Input
                  label={d.taxDeclarationsJurisdiction}
                  value={jurisdiction}
                  onValueChange={setJurisdiction}
                  hint="SA / EG — ISO 3166-1 alpha-2"
                  required
                  mono
                  bidiIsolate
                />
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setCreateKind(null)}>
                {d.commonCancel}
              </Button>
              <Button
                variant="primary"
                loading={busy === "create"}
                disabled={!createReady}
                onClick={() => void createDeclaration()}
              >
                {d.commonCreate}
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}

      {rejectId !== null ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setRejectId(null);
          }}
          title={d.taxDeclarationsReject}
        >
          <div className="mt-4 flex flex-col gap-3">
            <Input
              label={d.taxDeclarationsRejectReason}
              value={rejectReason}
              onValueChange={setRejectReason}
              required
            />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setRejectId(null)}>
                {d.commonCancel}
              </Button>
              <Button
                variant="danger"
                loading={busy === rejectId}
                disabled={rejectReason.trim() === ""}
                onClick={() => void rejectDeclaration()}
              >
                {d.taxDeclarationsReject}
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}

      {fileId !== null ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setFileId(null);
          }}
          title={d.taxDeclarationsFile}
        >
          <div className="mt-4 flex flex-col gap-3">
            <Input
              label={d.taxDeclarationsFilingReference}
              value={filingReference}
              onValueChange={setFilingReference}
              required
              mono
              bidiIsolate
            />
            <InfoNotice>{d.taxDeclarationsFiledImmutable}</InfoNotice>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setFileId(null)}>
                {d.commonCancel}
              </Button>
              <Button
                variant="primary"
                loading={busy === fileId}
                disabled={filingReference.trim() === ""}
                onClick={() => void fileDeclaration()}
              >
                {d.taxDeclarationsFile}
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
