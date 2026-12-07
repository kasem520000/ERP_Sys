"use client";

/**
 * PHASE-056 (W-110 — T-15, D-15, dated 2026-12-06) — the payment webhook
 * console (the 055 delivery console pattern's own reading for the INBOUND
 * provider events): the provider-events board renders the W-101 ingestion
 * ledger rows VERBATIM (the DATA-SLOT law — the provider ids, the event
 * types, the error details render as the contract/record surface they
 * are: mono, dir=ltr, never translated).
 *
 * THE APPEND-EVIDENCE LAW: the ledger is evidence, never a work queue —
 * no re-fire, no edit, no delete (the 055 console's manual resend has NO
 * place here: the provider is the inbound party; a replayed provider
 * delivery is proven inert by the (provider, event) dedup — INV-041's own
 * floor — and the console shows the ledger exactly as it stands).
 *
 * THE PAYLOAD VIEWER (one event's own row): the payload JSON — the
 * provider's own recorded bytes — rendered VERBATIM in a dialog.
 */
import { useState } from "react";
import type { JSX } from "react";

import { Badge, Button, DataTable, Dialog, Select, type DataTableSort } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { PaymentProviderEventRow } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import {
  formatDateTime,
  localizedIntegrationsError,
  localizedProviderEventStatus,
} from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice } from "./notices";

type EventStatus = PaymentProviderEventRow["status"];

function statusTone(status: EventStatus): "primary" | "neutral" {
  if (status === "PROCESSED") return "primary";
  return "neutral";
}

export function PaymentWebhookConsole({
  locale,
  initialEvents,
  eventsError,
  canView,
}: {
  locale: Locale;
  initialEvents: readonly PaymentProviderEventRow[];
  eventsError: string | null;
  /** billing.payment_links.manage — the console read family's gate. */
  canView: boolean;
}): JSX.Element {
  const d = getDictionary(locale);

  const [events, setEvents] = useState<readonly PaymentProviderEventRow[]>(initialEvents);
  const [sort, setSort] = useState<DataTableSort[]>([]);

  // The filters (the status ladder + the link id).
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [linkFilter, setLinkFilter] = useState("");

  // The refresh (the register re-read).
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(eventsError);

  // The payload viewer (one event's own row).
  const [payloadRow, setPayloadRow] = useState<PaymentProviderEventRow | null>(null);

  async function refresh(): Promise<void> {
    setBusy(true);
    setError(null);
    const query = new URLSearchParams();
    if (statusFilter !== "ALL") {
      query.set("status", statusFilter);
    }
    const trimmedLink = linkFilter.trim();
    if (trimmedLink !== "") {
      query.set("linkId", trimmedLink);
    }
    const suffix = query.size > 0 ? `?${query.toString()}` : "";
    const result = await bffFetch<readonly PaymentProviderEventRow[]>(
      `billing/payment-webhook-events${suffix}`,
    );
    setBusy(false);
    if (!result.ok) {
      setError(localizedIntegrationsError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setEvents(result.data);
  }

  const columns = [
    {
      id: "providerId",
      header: { ar: d.paymentEventsColProvider, en: d.paymentEventsColProvider },
      accessor: (row: PaymentProviderEventRow) => row.providerId,
      sortable: true,
      render: (row: PaymentProviderEventRow) => (
        <span dir="ltr" className="font-mono text-xs">{row.providerId}</span>
      ),
    },
    {
      id: "providerEventId",
      header: { ar: d.paymentEventsColEventId, en: d.paymentEventsColEventId },
      accessor: (row: PaymentProviderEventRow) => row.providerEventId,
      mono: true,
      render: (row: PaymentProviderEventRow) => (
        <code dir="ltr" className="font-mono text-xs">{row.providerEventId}</code>
      ),
    },
    {
      id: "eventType",
      header: { ar: d.paymentEventsColType, en: d.paymentEventsColType },
      accessor: (row: PaymentProviderEventRow) => row.eventType,
      mono: true,
    },
    {
      id: "signatureValid",
      header: { ar: d.paymentEventsColSignature, en: d.paymentEventsColSignature },
      accessor: (row: PaymentProviderEventRow) =>
        row.signatureValid ? d.paymentEventsSignatureValid : d.paymentEventsSignatureInvalid,
      sortable: true,
      render: (row: PaymentProviderEventRow) =>
        row.signatureValid ? (
          <span dir="ltr" className="font-mono text-xs">{d.paymentEventsSignatureValid}</span>
        ) : (
          <Badge>{d.paymentEventsSignatureInvalid}</Badge>
        ),
    },
    {
      id: "status",
      header: { ar: d.paymentEventsColStatus, en: d.paymentEventsColStatus },
      accessor: (row: PaymentProviderEventRow) => localizedProviderEventStatus(d, row.status),
      sortable: true,
      render: (row: PaymentProviderEventRow) => (
        <Badge tone={statusTone(row.status)}>
          {localizedProviderEventStatus(d, row.status)}
        </Badge>
      ),
    },
    {
      id: "receiptId",
      header: { ar: d.paymentEventsColReceipt, en: d.paymentEventsColReceipt },
      accessor: (row: PaymentProviderEventRow) => row.receiptId ?? "",
      render: (row: PaymentProviderEventRow) =>
        row.receiptId === null ? (
          <span className="text-gray-500">—</span>
        ) : (
          <code dir="ltr" className="font-mono text-xs">{row.receiptId.slice(0, 8)}</code>
        ),
    },
    {
      id: "processedAt",
      header: { ar: d.paymentEventsColProcessedAt, en: d.paymentEventsColProcessedAt },
      accessor: (row: PaymentProviderEventRow) => row.processedAt ?? "",
      sortable: true,
      render: (row: PaymentProviderEventRow) => formatDateTime(row.processedAt, locale),
    },
    {
      id: "createdAt",
      header: { ar: d.paymentEventsColCreatedAt, en: d.paymentEventsColCreatedAt },
      accessor: (row: PaymentProviderEventRow) => row.createdAt,
      sortable: true,
      render: (row: PaymentProviderEventRow) => formatDateTime(row.createdAt, locale),
    },
  ];

  const rowActions = [
    {
      id: "viewPayload",
      label: d.paymentEventsViewPayload,
      onSelect: (row: PaymentProviderEventRow) => {
        setPayloadRow(row);
      },
    },
  ];

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">{d.paymentEventsSubtitle}</p>

      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}

      <Card
        title={d.paymentEventsTitle}
        actions={
          <div className="flex items-end gap-2">
            <div className="w-44">
              <Select
                label={d.paymentEventsFilterLabel}
                value={statusFilter}
                onValueChange={(value) => setStatusFilter(value ?? "ALL")}
                options={[
                  { value: "ALL", label: d.paymentEventsFilterAll },
                  { value: "RECEIVED", label: d.paymentEventsStatusReceived },
                  { value: "PROCESSED", label: d.paymentEventsStatusProcessed },
                  { value: "IGNORED", label: d.paymentEventsStatusIgnored },
                  { value: "REJECTED", label: d.paymentEventsStatusRejected },
                ]}
              />
            </div>
            <Button size="sm" onClick={() => void refresh()} loading={busy}>
              {d.paymentEventsRefreshButton}
            </Button>
          </div>
        }
      >
        <div className="mb-3">
          <label htmlFor="payment-events-link-filter" className="block text-sm font-medium">
            {d.paymentEventsLinkFilterLabel}
          </label>
          <input
            id="payment-events-link-filter"
            dir="ltr"
            className="mt-1 w-full max-w-md rounded-md border border-subtle bg-surface-card px-3 py-2 font-mono text-xs"
            value={linkFilter}
            onChange={(event) => setLinkFilter(event.target.value)}
          />
        </div>
        {canView ? (
          <DataTable
            columns={columns}
            rows={[...events]}
            rowKey={(row) => row.id}
            sort={sort}
            onSortChange={setSort}
            rowActions={rowActions}
            empty={{
              title: d.paymentEventsEmptyTitle,
              description: d.paymentEventsEmptyDescription,
            }}
          />
        ) : (
          <p className="text-sm text-gray-600">{d.errorsForbidden}</p>
        )}
      </Card>

      {/* The payload viewer — one event's own row, the recorded bytes. */}
      <Dialog
        open={payloadRow !== null}
        onOpenChange={(open) => {
          if (!open) setPayloadRow(null);
        }}
        title={d.paymentEventsPayloadTitle}
        description={
          payloadRow === null ? undefined : (
            <span className="font-mono text-sm" dir="ltr">
              {payloadRow.providerId}/{payloadRow.providerEventId}
            </span>
          )
        }
      >
        <div className="space-y-3">
          {payloadRow !== null && payloadRow.errorDetail !== null ? (
            <p
              role="note"
              className="rounded-md border border-danger-border bg-danger-bg px-3 py-2 text-sm text-danger-text"
            >
              {payloadRow.errorDetail}
            </p>
          ) : null}
          <pre
            dir="ltr"
            className="max-h-96 overflow-auto rounded-md border border-subtle bg-surface-card p-3 font-mono text-xs text-gray-900"
          >
            {payloadRow === null ? "" : JSON.stringify(payloadRow.payload, null, 2)}
          </pre>
          <div className="flex justify-end">
            <Button variant="secondary" onClick={() => setPayloadRow(null)}>
              {d.paymentEventsClose}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
