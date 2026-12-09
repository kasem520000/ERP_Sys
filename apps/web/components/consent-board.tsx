"use client";

/**
 * PHASE-058 (W-147 — T-14, D-21, dated 2026-12-09) — the consent board
 * (the DATA-SLOT law: the purpose × channel matrix renders VERBATIM — the
 * purposes are lowercase snake_case identifiers, mono dir=ltr, never
 * translated).
 *
 * THE FROZEN-EVIDENCE LAW (the 041 suppression seam's own register): the
 * withdrawal STAMPS the row (withdrawnAt) — never a delete; the evidence
 * source is REQUIRED on every grant (the GDPR demonstrability law).
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { JSX } from "react";

import {
  Badge,
  Button,
  DataTable,
  Dialog,
  Input,
  Select,
  useToast,
  type DataTableSort,
} from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { ConsentRowView } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { formatDateTime, localizedApiError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice } from "./notices";

export function ConsentBoard({
  locale,
  initialRecords,
  recordsError,
  canManage,
}: {
  locale: Locale;
  initialRecords: readonly ConsentRowView[];
  recordsError: string | null;
  /** governance.consent — the register family's gate. */
  canManage: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const router = useRouter();
  const { toast } = useToast();

  const [records, setRecords] = useState<readonly ConsentRowView[]>(initialRecords);
  const [sort, setSort] = useState<DataTableSort[]>([]);
  const [notice, setNotice] = useState<string | null>(recordsError);

  // The filters (the purpose + the channel).
  const [purposeFilter, setPurposeFilter] = useState("");
  const [channelFilter, setChannelFilter] = useState("ALL");

  // The grant dialog.
  const [grantOpen, setGrantOpen] = useState(false);
  const [contactId, setContactId] = useState("");
  const [purpose, setPurpose] = useState("");
  const [channel, setChannel] = useState<"EMAIL" | "WHATSAPP" | "SMS">("EMAIL");
  const [evidenceSource, setEvidenceSource] = useState("");
  const [grantBusy, setGrantBusy] = useState(false);
  const [grantError, setGrantError] = useState<string | null>(null);

  // The withdrawal confirm (the frozen evidence).
  const [withdrawRow, setWithdrawRow] = useState<ConsentRowView | null>(null);
  const [withdrawBusy, setWithdrawBusy] = useState(false);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);

  async function refresh(): Promise<void> {
    const query = new URLSearchParams();
    const trimmedPurpose = purposeFilter.trim();
    if (trimmedPurpose !== "") {
      query.set("purpose", trimmedPurpose);
    }
    if (channelFilter !== "ALL") {
      query.set("channel", channelFilter);
    }
    const suffix = query.size > 0 ? `?${query.toString()}` : "";
    const result = await bffFetch<readonly ConsentRowView[]>(`governance/consent${suffix}`);
    if (result.ok) {
      setRecords(result.data);
      setNotice(null);
    } else {
      setNotice(localizedApiError(d, result.error, result.retryAfterSeconds));
    }
  }

  async function confirmGrant(): Promise<void> {
    if (contactId.trim().length < 20 || purpose.trim().length < 2 || evidenceSource.trim().length < 1) {
      setGrantError(d.consentRegErrGrantInvalid);
      return;
    }
    setGrantBusy(true);
    setGrantError(null);
    const result = await bffFetch<ConsentRowView>("governance/consent", {
      method: "POST",
      body: {
        partnerContactId: contactId.trim(),
        purpose: purpose.trim(),
        channel,
        evidenceSource: evidenceSource.trim(),
      },
    });
    setGrantBusy(false);
    if (!result.ok) {
      setGrantError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    await refresh();
    setGrantOpen(false);
    setContactId("");
    setPurpose("");
    setEvidenceSource("");
    toast({ tone: "success", title: d.consentRegGrantToast });
    router.refresh();
  }

  async function confirmWithdraw(): Promise<void> {
    if (withdrawRow === null) return;
    setWithdrawBusy(true);
    setWithdrawError(null);
    const result = await bffFetch<ConsentRowView>(
      `governance/consent/${withdrawRow.id}/withdraw`,
      { method: "POST", body: {} },
    );
    setWithdrawBusy(false);
    if (!result.ok) {
      setWithdrawError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setRecords((rows) => rows.map((row) => (row.id === result.data.id ? result.data : row)));
    setWithdrawRow(null);
    toast({ tone: "success", title: d.consentRegWithdrawToast });
    router.refresh();
  }

  const columns = [
    {
      id: "contact",
      header: { ar: d.consentRegColContact, en: d.consentRegColContact },
      accessor: (row: ConsentRowView) => row.contactName ?? row.partnerContactId,
      sortable: true,
      render: (row: ConsentRowView) => (
        <div className="flex flex-col gap-1">
          <span>{row.contactName ?? "—"}</span>
          <code dir="ltr" className="font-mono text-xs">{row.partnerContactId.slice(0, 8)}</code>
        </div>
      ),
    },
    {
      id: "purpose",
      header: { ar: d.consentRegColPurpose, en: d.consentRegColPurpose },
      accessor: (row: ConsentRowView) => row.purpose,
      sortable: true,
      render: (row: ConsentRowView) => (
        <code dir="ltr" className="font-mono text-xs">{row.purpose}</code>
      ),
    },
    {
      id: "channel",
      header: { ar: d.consentRegColChannel, en: d.consentRegColChannel },
      accessor: (row: ConsentRowView) => row.channel,
      sortable: true,
      render: (row: ConsentRowView) => <Badge>{row.channel}</Badge>,
    },
    {
      id: "grantedAt",
      header: { ar: d.consentRegColGranted, en: d.consentRegColGranted },
      accessor: (row: ConsentRowView) => row.grantedAt,
      sortable: true,
      render: (row: ConsentRowView) => formatDateTime(row.grantedAt, locale),
    },
    {
      id: "withdrawnAt",
      header: { ar: d.consentRegColWithdrawn, en: d.consentRegColWithdrawn },
      accessor: (row: ConsentRowView) => row.withdrawnAt ?? "",
      sortable: true,
      render: (row: ConsentRowView) =>
        row.withdrawnAt === null ? (
          <Badge tone="primary">{d.consentRegStateActive}</Badge>
        ) : (
          <div className="flex flex-col gap-1">
            <Badge>{d.consentRegStateWithdrawn}</Badge>
            <span>{formatDateTime(row.withdrawnAt, locale)}</span>
          </div>
        ),
    },
    {
      id: "evidenceSource",
      header: { ar: d.consentRegColEvidence, en: d.consentRegColEvidence },
      accessor: (row: ConsentRowView) => row.evidenceSource ?? "",
      render: (row: ConsentRowView) =>
        row.evidenceSource === null ? (
          <span className="text-gray-500">—</span>
        ) : (
          <span dir="ltr" className="font-mono text-xs">{row.evidenceSource}</span>
        ),
    },
  ];

  const rowActions = [
    {
      id: "withdraw",
      label: d.consentRegActWithdraw,
      onSelect: (row: ConsentRowView) => {
        if (row.withdrawnAt === null) {
          setWithdrawRow(row);
        }
      },
    },
  ];

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">{d.consentRegSubtitle}</p>

      {notice !== null ? <ErrorNotice>{notice}</ErrorNotice> : null}

      <Card
        title={d.consentRegTitle}
        actions={
          <div className="flex items-end gap-2">
            <div className="w-44">
              <Select
                label={d.consentRegFilterChannel}
                value={channelFilter}
                onValueChange={(value) => setChannelFilter(value ?? "ALL")}
                options={[
                  { value: "ALL", label: d.consentRegFilterAll },
                  { value: "EMAIL", label: "EMAIL" },
                  { value: "WHATSAPP", label: "WHATSAPP" },
                  { value: "SMS", label: "SMS" },
                ]}
              />
            </div>
            <Button size="sm" variant="secondary" onClick={() => void refresh()}>
              {d.consentRegRefreshButton}
            </Button>
            {canManage ? (
              <Button size="sm" onClick={() => setGrantOpen(true)}>
                {d.consentRegGrantButton}
              </Button>
            ) : undefined}
          </div>
        }
      >
        <div className="mb-3">
          <label htmlFor="consent-purpose-filter" className="block text-sm font-medium">
            {d.consentRegFilterPurpose}
          </label>
          <input
            id="consent-purpose-filter"
            dir="ltr"
            className="mt-1 w-full max-w-md rounded-md border border-subtle bg-surface-card px-3 py-2 font-mono text-xs"
            value={purposeFilter}
            onChange={(event) => setPurposeFilter(event.target.value)}
          />
        </div>
        {canManage ? (
          <DataTable
            columns={columns}
            rows={[...records]}
            rowKey={(row) => row.id}
            sort={sort}
            onSortChange={setSort}
            rowActions={rowActions}
            empty={{
              title: d.consentRegEmptyTitle,
              description: d.consentRegEmptyDescription,
            }}
          />
        ) : (
          <p className="text-sm text-gray-600">{d.errorsForbidden}</p>
        )}
      </Card>

      {/* The grant dialog (the evidence source REQUIRED — the GDPR
          demonstrability law). */}
      <Dialog
        open={grantOpen}
        onOpenChange={(open) => {
          if (!open) {
            setGrantOpen(false);
            setGrantError(null);
          }
        }}
        title={d.consentRegGrantTitle}
      >
        <div className="space-y-3">
          <Input
            label={d.consentRegFieldContact}
            value={contactId}
            onValueChange={(value) => setContactId(value)}
            bidiIsolate
          />
          <Input
            label={d.consentRegFieldPurpose}
            value={purpose}
            onValueChange={(value) => setPurpose(value)}
            mono
          />
          <p className="text-xs text-gray-500">{d.consentRegPurposeHint}</p>
          <div className="w-56">
            <Select
              label={d.consentRegFieldChannel}
              value={channel}
              onValueChange={(value) => setChannel((value ?? "EMAIL") as typeof channel)}
              options={[
                { value: "EMAIL", label: "EMAIL" },
                { value: "WHATSAPP", label: "WHATSAPP" },
                { value: "SMS", label: "SMS" },
              ]}
            />
          </div>
          <Input
            label={d.consentRegFieldEvidence}
            value={evidenceSource}
            onValueChange={(value) => setEvidenceSource(value)}
          />
          <p className="text-xs text-gray-500">{d.consentRegEvidenceHint}</p>
          {grantError !== null ? <ErrorNotice>{grantError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setGrantOpen(false)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmGrant()} loading={grantBusy}>
              {d.consentRegGrantConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The withdrawal confirm (the frozen evidence — the row is stamped,
          never deleted). */}
      <Dialog
        open={withdrawRow !== null}
        onOpenChange={(open) => {
          if (!open) {
            setWithdrawRow(null);
            setWithdrawError(null);
          }
        }}
        title={d.consentRegWithdrawTitle}
        description={
          withdrawRow === null ? undefined : (
            <span dir="ltr" className="font-mono text-sm">
              {withdrawRow.purpose} · {withdrawRow.channel}
            </span>
          )
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-700">{d.consentRegWithdrawBody}</p>
          {withdrawError !== null ? <ErrorNotice>{withdrawError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setWithdrawRow(null)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmWithdraw()} loading={withdrawBusy}>
              {d.consentRegWithdrawConfirm}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
