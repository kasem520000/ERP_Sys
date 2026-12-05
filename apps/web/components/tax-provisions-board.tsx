"use client";

/**
 * PHASE-054 (W-79 — T-14, D-16) THE TAX PROVISIONS BOARD — the CIT
 * provision runs over the tax/provisions routes (the 0152-seeded
 * tax.provisions.view/run keys): the runs list + the create form (the
 * jurisdiction profile with the rate as TENANT DATA carrying its source
 * citation — D-05's rate-honesty floor, never a shipped fact) + the
 * compute act (the GL-derived base) + the verify act (the evidence that
 * flips the profile to VERIFIED — REQUIRES_VERIFICATION honored, the
 * worksheet mode refuses to post) + the G-71 posting (the balanced
 * accrual journal) + the run detail (the provision lines + the
 * fixed-asset tax extract rendered verbatim).
 *
 * THE DATA-SLOT SHAPE: the page server-fetches the runs; every act
 * rides the bffFetch client path with the typed-refusal surfaces; the
 * computed base, the provision amount and every extract figure render
 * the engine's own canonical strings VERBATIM — zero client-side
 * recomputation.
 */
import { useMemo, useState } from "react";
import type { JSX } from "react";

import {
  Badge,
  Button,
  DataTable,
  Dialog,
  Input,
  Select,
  useToast,
  type DataTableColumn,
} from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  ApiErrorBody,
  FiscalPeriodRow,
  FiscalYearRow,
  TaxProvisionDetail,
  TaxProvisionLineRow,
  TaxProvisionRunRow,
} from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { localizedName, localizedTaxError } from "../lib/messages";
import { Card } from "./card";
import { DefList } from "./def-list";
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

/** Rate strings travel as canonical decimals ("20.0000") — display trimmed + %. */
function percentLabel(rate: string): string {
  const trimmed = rate.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
  return `${trimmed === "" ? "0" : trimmed}%`;
}

export function TaxProvisionsBoard({
  locale,
  initialRuns,
  runsError,
  years,
  canAct,
}: {
  locale: Locale;
  initialRuns: readonly TaxProvisionRunRow[] | null;
  runsError: ApiErrorBody | null;
  years: readonly FiscalYearRow[];
  canAct: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [error, setError] = useState<string | null>(
    runsError !== null ? localizedTaxError(d, runsError) : null,
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [runs, setRuns] = useState<readonly TaxProvisionRunRow[] | null>(initialRuns);
  const [detail, setDetail] = useState<TaxProvisionDetail | null>(null);

  // Create form state (the year select drives the client-side period load).
  const [createOpen, setCreateOpen] = useState(false);
  const [yearId, setYearId] = useState(years[0]?.id ?? "");
  const [periods, setPeriods] = useState<readonly FiscalPeriodRow[]>([]);
  const [periodId, setPeriodId] = useState("");
  const [jurisdiction, setJurisdiction] = useState("");
  const [rate, setRate] = useState("");
  const [rateSource, setRateSource] = useState("");
  const [description, setDescription] = useState("");
  const [descriptionAr, setDescriptionAr] = useState("");

  // Verify dialog state (the evidence that flips the profile).
  const [verifyId, setVerifyId] = useState<string | null>(null);
  const [evidence, setEvidence] = useState("");

  const yearOptions = useMemo(
    () =>
      years.map((year) => ({
        value: year.id,
        label: year.name,
      })),
    [years],
  );

  async function loadPeriods(nextYearId: string): Promise<void> {
    setPeriods([]);
    setPeriodId("");
    if (nextYearId === "") {
      return;
    }
    const loaded = await bffFetch<readonly FiscalPeriodRow[]>(
      `accounting/fiscal-years/${nextYearId}/periods`,
    );
    if (loaded.ok) {
      setPeriods(loaded.data);
      setPeriodId(loaded.data[0]?.id ?? "");
    }
  }

  function openCreate(): void {
    setError(null);
    setNotice(null);
    setJurisdiction("");
    setRate("");
    setRateSource("");
    setDescription("");
    setDescriptionAr("");
    setCreateOpen(true);
    void loadPeriods(yearId);
  }

  const createReady =
    periodId !== "" &&
    jurisdiction.trim().length === 2 &&
    rate.trim() !== "" &&
    rateSource.trim().length >= 3;

  async function refreshRuns(): Promise<void> {
    const refreshed = await bffFetch<readonly TaxProvisionRunRow[]>("tax/provisions");
    if (refreshed.ok) {
      setRuns(refreshed.data);
    }
  }

  async function createRun(): Promise<void> {
    setError(null);
    setNotice(null);
    if (!createReady) {
      setError(d.errorsValidation);
      return;
    }
    setBusy("create");
    const created = await bffFetch<TaxProvisionRunRow>("tax/provisions", {
      method: "POST",
      body: {
        fiscalPeriodId: periodId,
        jurisdiction: jurisdiction.trim().toUpperCase(),
        rate: rate.trim(),
        rateSource: rateSource.trim(),
        description: description.trim() === "" ? null : description.trim(),
        descriptionAr: descriptionAr.trim() === "" ? null : descriptionAr.trim(),
      },
    });
    setBusy(null);
    if (!created.ok) {
      setError(localizedTaxError(d, created.error, created.retryAfterSeconds));
      return;
    }
    setRuns((current) => [created.data, ...(current ?? [])]);
    setCreateOpen(false);
    setNotice(d.taxProvisionsCreatedToast);
    toast({ tone: "success", title: d.taxProvisionsCreatedToast });
  }

  async function openDetail(runId: string): Promise<void> {
    setError(null);
    setNotice(null);
    setBusy(runId);
    const loaded = await bffFetch<TaxProvisionDetail>(`tax/provisions/${runId}`);
    setBusy(null);
    if (!loaded.ok) {
      setError(localizedTaxError(d, loaded.error, loaded.retryAfterSeconds));
      return;
    }
    setDetail(loaded.data);
  }

  async function computeRun(runId: string): Promise<void> {
    setError(null);
    setNotice(null);
    setBusy(runId);
    const computed = await bffFetch<TaxProvisionDetail>(`tax/provisions/${runId}/compute`, {
      method: "POST",
      body: {},
    });
    setBusy(null);
    if (!computed.ok) {
      setError(localizedTaxError(d, computed.error, computed.retryAfterSeconds));
      return;
    }
    await refreshRuns();
    setDetail(computed.data);
    setNotice(d.taxProvisionsComputedToast);
    toast({ tone: "success", title: d.taxProvisionsComputedToast });
  }

  async function verifyRun(): Promise<void> {
    if (verifyId === null) {
      return;
    }
    setError(null);
    setNotice(null);
    if (evidence.trim().length < 3) {
      setError(d.errorsValidation);
      return;
    }
    setBusy(verifyId);
    const verified = await bffFetch<TaxProvisionRunRow>(`tax/provisions/${verifyId}/verify`, {
      method: "POST",
      body: { evidence: evidence.trim() },
    });
    setBusy(null);
    if (!verified.ok) {
      setError(localizedTaxError(d, verified.error, verified.retryAfterSeconds));
      return;
    }
    setVerifyId(null);
    setEvidence("");
    await refreshRuns();
    if (detail !== null && detail.run.id === verified.data.id) {
      setDetail({ ...detail, run: verified.data });
    }
    setNotice(d.taxProvisionsVerifiedToast);
    toast({ tone: "success", title: d.taxProvisionsVerifiedToast });
  }

  async function postRun(runId: string): Promise<void> {
    setError(null);
    setNotice(null);
    if (!window.confirm(d.taxProvisionsPostConfirm)) {
      return;
    }
    setBusy(runId);
    const posted = await bffFetch<TaxProvisionRunRow>(`tax/provisions/${runId}/post`, {
      method: "POST",
      body: {},
    });
    setBusy(null);
    if (!posted.ok) {
      setError(localizedTaxError(d, posted.error, posted.retryAfterSeconds));
      return;
    }
    await refreshRuns();
    if (detail !== null && detail.run.id === posted.data.id) {
      setDetail({ ...detail, run: posted.data });
    }
    setNotice(d.taxProvisionsPostedToast);
    toast({ tone: "success", title: d.taxProvisionsPostedToast });
  }

  const runColumns: DataTableColumn<TaxProvisionRunRow>[] = [
    {
      id: "runNo",
      header: activeLocaleHeader(d.taxProvisionsColRunNo),
      accessor: (row) => row.runNo,
      mono: true,
      sortable: true,
      render: (row) => (
        <span className="font-mono text-sm" dir="ltr">
          {row.runNo}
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
      id: "verification",
      header: activeLocaleHeader(d.taxProvisionsColVerification),
      accessor: (row) => row.verificationStatus,
      render: (row) =>
        row.verificationStatus === "VERIFIED" ? (
          <Badge tone="primary">{d.taxProvisionsVerificationVerified}</Badge>
        ) : (
          <Badge tone="neutral">{d.taxProvisionsVerificationRequires}</Badge>
        ),
    },
    {
      id: "computedBase",
      header: activeLocaleHeader(d.taxDeclarationsColBase),
      accessor: (row) => row.computedBase,
      numeric: true,
      sortable: true,
      render: (row) => moneyCell(row.computedBase),
    },
    {
      id: "provisionAmount",
      header: activeLocaleHeader(d.taxWithholdingColAmount),
      accessor: (row) => row.provisionAmount,
      numeric: true,
      sortable: true,
      render: (row) => moneyCell(row.provisionAmount),
    },
    {
      id: "status",
      header: activeLocaleHeader(d.colStatus),
      accessor: (row) => row.status,
      render: (row) => {
        if (row.status === "POSTED") {
          return <Badge tone="primary">{d.statusPosted}</Badge>;
        }
        if (row.status === "COMPUTED") {
          return <Badge tone="neutral">{d.taxProvisionsStatusComputed}</Badge>;
        }
        return <Badge tone="neutral">{d.statusDraft}</Badge>;
      },
    },
    {
      id: "description",
      header: activeLocaleHeader(d.colName),
      accessor: (row) => localizedName(row.description ?? "", row.descriptionAr, locale),
      render: (row) => localizedName(row.description ?? "", row.descriptionAr, locale),
    },
    {
      id: "actions",
      header: activeLocaleHeader(d.taxProvisionsDetailTitle),
      accessor: (row) => row.status,
      render: (row) => (
        <span className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => void openDetail(row.id)} disabled={busy !== null}>
            {d.taxProvisionsDetailTitle}
          </Button>
          {canAct && row.status !== "POSTED" ? (
            <>
              <Button
                variant="secondary"
                onClick={() => void computeRun(row.id)}
                disabled={busy !== null}
              >
                {d.taxProvisionsCompute}
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  setError(null);
                  setEvidence("");
                  setVerifyId(row.id);
                }}
                disabled={busy !== null}
              >
                {d.taxProvisionsVerify}
              </Button>
              {row.verificationStatus === "VERIFIED" && row.status === "COMPUTED" ? (
                <Button variant="primary" onClick={() => void postRun(row.id)} disabled={busy !== null}>
                  {d.taxProvisionsPost}
                </Button>
              ) : null}
            </>
          ) : null}
        </span>
      ),
    },
  ];

  const lineColumns: DataTableColumn<TaxProvisionLineRow>[] = [
    {
      id: "lineNo",
      header: activeLocaleHeader(d.taxProvisionsColLine),
      accessor: (row) => String(row.lineNo),
      numeric: true,
      render: (row) => (
        <span className="font-mono tabular-nums" dir="ltr">
          {row.lineNo}
        </span>
      ),
    },
    {
      id: "component",
      header: activeLocaleHeader(d.taxProvisionsColComponent),
      accessor: (row) => row.component,
      render: (row) => {
        const label =
          row.component === "REVENUE"
            ? d.taxProvisionsComponentRevenue
            : row.component === "EXPENSE"
              ? d.taxProvisionsComponentExpense
              : row.component === "DEDUCTION"
                ? d.taxProvisionsComponentDeduction
                : d.taxProvisionsComponentAdjustment;
        return <Badge tone="neutral">{label}</Badge>;
      },
    },
    {
      id: "accountId",
      header: activeLocaleHeader(d.taxProvisionsColAccount),
      accessor: (row) => row.accountId,
      mono: true,
      render: (row) => (
        <span className="font-mono text-xs" dir="ltr">
          {row.accountId}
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
      id: "amount",
      header: activeLocaleHeader(d.taxWithholdingColAmount),
      accessor: (row) => row.amount,
      numeric: true,
      render: (row) => moneyCell(row.amount),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {error !== null && <ErrorNotice>{error}</ErrorNotice>}
      {notice !== null && <SuccessNotice>{notice}</SuccessNotice>}

      {detail !== null && (
        <Card title={d.taxProvisionsDetailTitle} actions={<Button variant="ghost" onClick={() => setDetail(null)}>{d.commonCancel}</Button>}>
          <div className="flex flex-col gap-4">
            <DefList
              items={[
                {
                  term: d.taxProvisionsColRunNo,
                  children: (
                    <span className="font-mono text-sm" dir="ltr">
                      {detail.run.runNo}
                    </span>
                  ),
                },
                {
                  term: d.taxProvisionsColVerification,
                  children:
                    detail.run.verificationStatus === "VERIFIED" ? (
                      <Badge tone="primary">{d.taxProvisionsVerificationVerified}</Badge>
                    ) : (
                      <Badge tone="neutral">{d.taxProvisionsVerificationRequires}</Badge>
                    ),
                },
                {
                  term: d.taxDeclarationsColBase,
                  children: moneyCell(detail.run.computedBase),
                },
                {
                  term: d.taxWithholdingColAmount,
                  children: moneyCell(detail.run.provisionAmount),
                },
                {
                  term: d.taxProvisionsG71Journal,
                  children:
                    detail.run.journalEntryId !== null ? (
                      <span className="font-mono text-xs" dir="ltr">
                        {detail.run.journalEntryId}
                      </span>
                    ) : (
                      <span>—</span>
                    ),
                },
              ]}
            />
            <Card title={d.taxProvisionsLinesTitle}>
              <DataTable
                columns={lineColumns}
                rows={[...detail.lines]}
                rowKey={(row) => row.id}
                empty={{ title: d.taxProvisionsEmpty }}
              />
            </Card>
            <Card title={d.taxProvisionsAssetExtractTitle}>
              <div className="flex flex-col gap-3">
                <DataTable
                  columns={[
                    {
                      id: "category",
                      header: activeLocaleHeader(d.taxProvisionsColCategory),
                      accessor: (row) => row.categoryCode,
                      render: (row) => (
                        <span className="font-mono text-sm" dir="ltr">
                          {row.categoryCode}
                        </span>
                      ),
                    },
                    {
                      id: "class",
                      header: activeLocaleHeader(d.taxProvisionsColClass),
                      accessor: (row) => row.assetClass,
                      render: (row) => <Badge tone="neutral">{row.label}</Badge>,
                    },
                    {
                      id: "lines",
                      header: activeLocaleHeader(d.taxProvisionsColLines),
                      accessor: (row) => String(row.lineCount),
                      numeric: true,
                      render: (row) => (
                        <span className="font-mono tabular-nums" dir="ltr">
                          {row.lineCount}
                        </span>
                      ),
                    },
                    {
                      id: "periodAmount",
                      header: activeLocaleHeader(d.taxProvisionsColPeriodAmount),
                      accessor: (row) => row.periodAmount,
                      numeric: true,
                      render: (row) => moneyCell(row.periodAmount),
                    },
                  ]}
                  rows={[...detail.fixedAssetExtract.categories]}
                  rowKey={(row) => row.categoryId}
                  empty={{ title: d.taxProvisionsEmpty }}
                />
                <DefList
                  items={[
                    {
                      term: d.taxProvisionsTotalsDepreciation,
                      children: moneyCell(detail.fixedAssetExtract.totals.depreciation),
                    },
                    {
                      term: d.taxProvisionsTotalsAmortization,
                      children: moneyCell(detail.fixedAssetExtract.totals.amortization),
                    },
                  ]}
                />
                {detail.fixedAssetExtract.impairmentTestedMembers.length > 0 && (
                  <InfoNotice>{d.taxProvisionsImpairmentTested}</InfoNotice>
                )}
              </div>
            </Card>
          </div>
        </Card>
      )}

      <Card
        title={d.taxProvisionsTitle}
        actions={
          canAct ? (
            <Button variant="primary" onClick={openCreate}>
              {d.taxProvisionsCreateTitle}
            </Button>
          ) : null
        }
      >
        <DataTable
          columns={runColumns}
          rows={[...(runs ?? [])]}
          rowKey={(row) => row.id}
          empty={{ title: d.taxProvisionsEmpty }}
        />
      </Card>

      {createOpen ? (
        <Dialog open onOpenChange={(open) => setCreateOpen(open)} title={d.taxProvisionsCreateTitle}>
          <div className="mt-4 flex flex-col gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Select
                label={d.taxProvisionsPeriodYear}
                value={yearId}
                onValueChange={(value) => {
                  setYearId(value);
                  void loadPeriods(value);
                }}
                options={yearOptions}
              />
              <Select
                label={d.taxProvisionsPeriod}
                value={periodId}
                onValueChange={setPeriodId}
                placeholder="—"
                options={periods.map((period) => ({
                  value: period.id,
                  label: `${period.name} (${period.startDate} → ${period.endDate})`,
                }))}
                required
              />
              <Input
                label={d.taxProvisionsJurisdiction}
                value={jurisdiction}
                onValueChange={(value) => setJurisdiction(value)}
                hint="SA / EG — ISO 3166-1 alpha-2"
                required
                mono
                bidiIsolate
              />
              <Input
                label={d.taxProvisionsRate}
                value={rate}
                onValueChange={setRate}
                hint="20.0000"
                required
                mono
                bidiIsolate
              />
            </div>
            <Input
              label={d.taxProvisionsRateSource}
              value={rateSource}
              onValueChange={setRateSource}
              required
            />
            <InfoNotice>{d.taxProvisionsRateHint}</InfoNotice>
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
                onClick={() => void createRun()}
              >
                {d.commonCreate}
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}

      {verifyId !== null ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setVerifyId(null);
          }}
          title={d.taxProvisionsVerify}
        >
          <div className="mt-4 flex flex-col gap-3">
            <Input
              label={d.taxProvisionsVerifyEvidence}
              value={evidence}
              onValueChange={setEvidence}
              required
            />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setVerifyId(null)}>
                {d.commonCancel}
              </Button>
              <Button
                variant="primary"
                loading={busy === verifyId}
                disabled={evidence.trim().length < 3}
                onClick={() => void verifyRun()}
              >
                {d.taxProvisionsVerify}
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
