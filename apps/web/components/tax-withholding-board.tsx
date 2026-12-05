"use client";

/**
 * PHASE-054 (W-79 — T-14, D-16) THE WITHHOLDING TAX BOARD — the WHT
 * rules engine's register over the tax/withholding routes (the
 * 0152-seeded tax.withholding.manage key — the whole surface is
 * manage-gated): the rules table (the most-specific-wins resolution —
 * a partner rule beats the jurisdiction+nature general one, the hint
 * sentence states the law) + the certificates table (G-72's evidence
 * face — one per deduction, the payable balance = Σ deducted, always,
 * computed by the engine at posting, never here) + the register-rule
 * dialog + the deactivate act.
 *
 * THE DATA-SLOT SHAPE: the page server-fetches the rules + the
 * certificates; every act rides the bffFetch client path with the
 * typed-refusal surfaces; the deducted amounts render the engine's own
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
import type {
  ApiErrorBody,
  WithholdingCertificateRow,
  WithholdingRuleRow,
} from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { localizedTaxError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice, InfoNotice, SuccessNotice } from "./notices";
import { activeLocaleHeader } from "./table-header";

/** Rate strings travel as canonical decimals ("15.0000") — display trimmed + %. */
function percentLabel(rate: string): string {
  const trimmed = rate.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
  return `${trimmed === "" ? "0" : trimmed}%`;
}

export function WithholdingBoard({
  locale,
  initialRules,
  rulesError,
  initialCertificates,
  certificatesError,
  canManage,
}: {
  locale: Locale;
  initialRules: readonly WithholdingRuleRow[] | null;
  rulesError: ApiErrorBody | null;
  initialCertificates: readonly WithholdingCertificateRow[] | null;
  certificatesError: ApiErrorBody | null;
  canManage: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [error, setError] = useState<string | null>(
    rulesError !== null
      ? localizedTaxError(d, rulesError)
      : certificatesError !== null
        ? localizedTaxError(d, certificatesError)
        : null,
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [rules, setRules] = useState<readonly WithholdingRuleRow[] | null>(initialRules);
  const [certificates] = useState<readonly WithholdingCertificateRow[] | null>(
    initialCertificates,
  );

  // Register-rule dialog state.
  const [createOpen, setCreateOpen] = useState(false);
  const [ruleNo, setRuleNo] = useState("");
  const [jurisdiction, setJurisdiction] = useState("");
  const [nature, setNature] = useState("");
  const [partnerId, setPartnerId] = useState("");
  const [rate, setRate] = useState("");
  const [accountId, setAccountId] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState("");
  const [effectiveTo, setEffectiveTo] = useState("");
  const [description, setDescription] = useState("");
  const [descriptionAr, setDescriptionAr] = useState("");

  async function refreshRules(): Promise<void> {
    const refreshed = await bffFetch<readonly WithholdingRuleRow[]>("tax/withholding/rules");
    if (refreshed.ok) {
      setRules(refreshed.data);
    }
  }

  const createReady =
    ruleNo.trim() !== "" &&
    jurisdiction.trim().length === 2 &&
    nature.trim() !== "" &&
    rate.trim() !== "" &&
    accountId.trim().length >= 8 &&
    effectiveFrom.trim() !== "";

  async function createRule(): Promise<void> {
    setError(null);
    setNotice(null);
    if (!createReady) {
      setError(d.errorsValidation);
      return;
    }
    setBusy("create");
    const created = await bffFetch<WithholdingRuleRow>("tax/withholding/rules", {
      method: "POST",
      body: {
        ruleNo: ruleNo.trim(),
        jurisdiction: jurisdiction.trim().toUpperCase(),
        nature: nature.trim().toUpperCase(),
        partnerId: partnerId.trim() === "" ? null : partnerId.trim(),
        rate: rate.trim(),
        accountId: accountId.trim(),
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
    await refreshRules();
    setNotice(d.taxWithholdingCreatedToast);
    toast({ tone: "success", title: d.taxWithholdingCreatedToast });
  }

  async function deactivateRule(ruleId: string): Promise<void> {
    setError(null);
    setNotice(null);
    setBusy(ruleId);
    const deactivated = await bffFetch<WithholdingRuleRow>(
      `tax/withholding/rules/${ruleId}/deactivate`,
      { method: "POST", body: {} },
    );
    setBusy(null);
    if (!deactivated.ok) {
      setError(localizedTaxError(d, deactivated.error, deactivated.retryAfterSeconds));
      return;
    }
    await refreshRules();
    setNotice(d.taxWithholdingDeactivatedToast);
    toast({ tone: "success", title: d.taxWithholdingDeactivatedToast });
  }

  const ruleColumns: DataTableColumn<WithholdingRuleRow>[] = [
    {
      id: "ruleNo",
      header: activeLocaleHeader(d.taxWithholdingColRuleNo),
      accessor: (row) => row.ruleNo,
      mono: true,
      sortable: true,
      render: (row) => (
        <span className="font-mono text-sm" dir="ltr">
          {row.ruleNo}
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
      id: "nature",
      header: activeLocaleHeader(d.taxWithholdingColNature),
      accessor: (row) => row.nature,
      mono: true,
      render: (row) => (
        <span className="font-mono text-sm" dir="ltr">
          {row.nature}
        </span>
      ),
    },
    {
      id: "partner",
      header: activeLocaleHeader(d.taxWithholdingColPartner),
      accessor: (row) => row.partnerId ?? "",
      mono: true,
      render: (row) =>
        row.partnerId === null ? (
          <span>—</span>
        ) : (
          <span className="font-mono text-xs" dir="ltr">
            {row.partnerId}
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
      id: "actions",
      header: activeLocaleHeader(d.taxWithholdingDeactivate),
      accessor: (row) => row.status,
      render: (row) => (
        <span className="flex flex-wrap gap-2">
          {canManage && row.status === "ACTIVE" ? (
            <Button
              variant="danger"
              onClick={() => void deactivateRule(row.id)}
              disabled={busy !== null}
            >
              {d.taxWithholdingDeactivate}
            </Button>
          ) : null}
        </span>
      ),
    },
  ];

  const certificateColumns: DataTableColumn<WithholdingCertificateRow>[] = [
    {
      id: "certificateNo",
      header: activeLocaleHeader(d.taxWithholdingColCertificateNo),
      accessor: (row) => row.certificateNo,
      mono: true,
      sortable: true,
      render: (row) => (
        <span className="font-mono text-sm" dir="ltr">
          {row.certificateNo}
        </span>
      ),
    },
    {
      id: "partner",
      header: activeLocaleHeader(d.taxWithholdingColPartner),
      accessor: (row) => row.partnerId,
      mono: true,
      render: (row) => (
        <span className="font-mono text-xs" dir="ltr">
          {row.partnerId}
        </span>
      ),
    },
    {
      id: "source",
      header: activeLocaleHeader(d.taxWithholdingColSource),
      accessor: (row) => `${row.sourceType}:${row.sourceId}`,
      render: (row) => (
        <span className="font-mono text-xs" dir="ltr">
          {row.sourceType}:{row.sourceId}
        </span>
      ),
    },
    {
      id: "date",
      header: activeLocaleHeader(d.taxWithholdingColDate),
      accessor: (row) => row.certificateDate,
      sortable: true,
      render: (row) => (
        <span className="font-mono text-sm" dir="ltr">
          {row.certificateDate}
        </span>
      ),
    },
    {
      id: "amount",
      header: activeLocaleHeader(d.taxWithholdingColAmount),
      accessor: (row) => row.amountDeducted,
      numeric: true,
      render: (row) => (
        <span>
          <span className="font-mono tabular-nums" dir="ltr">
            {row.amountDeducted}
          </span>{" "}
          <span className="text-xs text-gray-500" dir="ltr">
            {row.currencyCode}
          </span>
        </span>
      ),
    },
    {
      id: "journal",
      header: activeLocaleHeader(d.taxWithholdingColJournal),
      accessor: (row) => row.journalEntryId ?? "",
      mono: true,
      render: (row) =>
        row.journalEntryId === null ? (
          <span>—</span>
        ) : (
          <span className="font-mono text-xs" dir="ltr">
            {row.journalEntryId}
          </span>
        ),
    },
    {
      id: "status",
      header: activeLocaleHeader(d.colStatus),
      accessor: (row) => row.status,
      render: (row) =>
        row.status === "ISSUED" ? (
          <Badge tone="primary">{d.statusIssued}</Badge>
        ) : (
          <Badge tone="neutral">{d.statusCancelled}</Badge>
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {error !== null && <ErrorNotice>{error}</ErrorNotice>}
      {notice !== null && <SuccessNotice>{notice}</SuccessNotice>}

      <Card
        title={d.taxWithholdingRulesTitle}
        actions={
          canManage ? (
            <Button
              variant="primary"
              onClick={() => {
                setError(null);
                setNotice(null);
                setRuleNo("");
                setJurisdiction("");
                setNature("");
                setPartnerId("");
                setRate("");
                setAccountId("");
                setEffectiveFrom("");
                setEffectiveTo("");
                setDescription("");
                setDescriptionAr("");
                setCreateOpen(true);
              }}
            >
              {d.taxWithholdingCreateTitle}
            </Button>
          ) : null
        }
      >
        <DataTable
          columns={ruleColumns}
          rows={[...(rules ?? [])]}
          rowKey={(row) => row.id}
          empty={{ title: d.taxWithholdingRulesEmpty }}
        />
      </Card>

      <Card title={d.taxWithholdingCertificatesTitle}>
        <DataTable
          columns={certificateColumns}
          rows={[...(certificates ?? [])]}
          rowKey={(row) => row.id}
          empty={{ title: d.taxWithholdingCertificatesEmpty }}
        />
      </Card>

      {createOpen ? (
        <Dialog open onOpenChange={(open) => setCreateOpen(open)} title={d.taxWithholdingCreateTitle}>
          <div className="mt-4 flex flex-col gap-3">
            <InfoNotice>{d.taxWithholdingNatureHint}</InfoNotice>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label={d.taxWithholdingRuleNo} value={ruleNo} onValueChange={setRuleNo} required mono bidiIsolate />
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
                label={d.taxWithholdingNature}
                value={nature}
                onValueChange={setNature}
                hint="UPPERCASE_SNAKE — e.g. RENT · DIVIDEND · SERVICE_FEES"
                required
                mono
                bidiIsolate
              />
              <Input
                label={d.taxProvisionsRate}
                value={rate}
                onValueChange={setRate}
                hint="15.0000"
                required
                mono
                bidiIsolate
              />
              <Input
                label={d.taxWithholdingPartnerId}
                value={partnerId}
                onValueChange={setPartnerId}
                mono
                bidiIsolate
              />
              <Input
                label={d.taxWithholdingAccountId}
                value={accountId}
                onValueChange={setAccountId}
                required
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
                onClick={() => void createRule()}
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
