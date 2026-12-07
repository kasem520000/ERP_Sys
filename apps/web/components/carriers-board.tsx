"use client";

/**
 * PHASE-056 (W-110 — T-15, D-15, dated 2026-12-06) — the carriers board
 * (the 054/055 board conventions — the DATA-SLOT law: the shipment rows
 * render VERBATIM; the rate is the carrier API's own response — the
 * rateAmount/rateCurrency/serviceName columns render exactly as recorded,
 * never a recomputed figure, never a fabricated tariff).
 *
 * THE INVOICE-SHIPMENT PANEL (D-12's own shape): the register is the
 * invoice's own panel — the invoice UUID input loads its shipments (the
 * API's per-invoice register); the quote dialog creates the shipment
 * (QUOTED); the label act runs the LABEL_CREATED transition (the tracking
 * number + the label artifact recorded); the track act sweeps the carrier
 * milestones (the append-only ledger) and notifies the customer through
 * the 041 channels — S-13's own face.
 *
 * THE MILESTONES VIEW (the append-only ledger): each shipment's events
 * render in the expansion area — the occurred times, the notified-at
 * stamps (the 041-channel notification's own evidence).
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
import type { CarrierShipmentView } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import {
  formatDateTime,
  localizedCarrierShipmentStatus,
  localizedIntegrationsError,
} from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice, InfoNotice } from "./notices";

type Carrier = CarrierShipmentView["carrier"];
type ShipmentStatus = CarrierShipmentView["status"];

function carrierLabel(d: ReturnType<typeof getDictionary>, carrier: Carrier): string {
  if (carrier === "aramex") return d.carriersCarrierAramex;
  if (carrier === "smsa") return d.carriersCarrierSmsa;
  return d.carriersCarrierDhl;
}

function statusTone(status: ShipmentStatus): "primary" | "neutral" {
  if (status === "DELIVERED") return "primary";
  return "neutral";
}

export function CarriersBoard({
  locale,
  canManage,
}: {
  locale: Locale;
  /** integrations.carriers.manage — the quote/label/track family's gate. */
  canManage: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const router = useRouter();
  const { toast } = useToast();

  const [shipments, setShipments] = useState<readonly CarrierShipmentView[] | null>(null);
  const [sort, setSort] = useState<DataTableSort[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // The invoice-scoped register (D-12's own shape).
  const [invoiceId, setInvoiceId] = useState("");
  const [loadedInvoice, setLoadedInvoice] = useState<string | null>(null);

  // The quote dialog.
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [quoteInvoiceId, setQuoteInvoiceId] = useState("");
  const [carrier, setCarrier] = useState<Carrier>("aramex");
  const [weightGrams, setWeightGrams] = useState("");
  const [destinationCountry, setDestinationCountry] = useState("");
  const [quoteBusy, setQuoteBusy] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  // The label confirm.
  const [labelRow, setLabelRow] = useState<CarrierShipmentView | null>(null);
  const [labelBusy, setLabelBusy] = useState(false);
  const [labelError, setLabelError] = useState<string | null>(null);

  // The milestones view (one shipment's append-only ledger).
  const [eventsRow, setEventsRow] = useState<CarrierShipmentView | null>(null);

  async function loadShipments(targetInvoiceId: string): Promise<void> {
    setBusy("load");
    setError(null);
    const result = await bffFetch<readonly CarrierShipmentView[]>(
      `integrations/carriers/shipments?invoiceId=${encodeURIComponent(targetInvoiceId)}`,
    );
    setBusy(null);
    if (!result.ok) {
      setError(localizedIntegrationsError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setShipments(result.data);
    setLoadedInvoice(targetInvoiceId);
  }

  async function confirmQuote(): Promise<void> {
    const weight = Number.parseInt(weightGrams.trim(), 10);
    if (quoteInvoiceId.trim().length < 8 || !Number.isFinite(weight) || weight <= 0) {
      setQuoteError(d.errorsValidation);
      return;
    }
    setQuoteBusy(true);
    setQuoteError(null);
    const result = await bffFetch<CarrierShipmentView>("integrations/carriers/quotes", {
      method: "POST",
      body: {
        invoiceId: quoteInvoiceId.trim(),
        carrier,
        weightGrams: weight,
        ...(destinationCountry.trim() === "" ? {} : { destinationCountry: destinationCountry.trim() }),
      },
    });
    setQuoteBusy(false);
    if (!result.ok) {
      setQuoteError(localizedIntegrationsError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setQuoteOpen(false);
    setWeightGrams("");
    setDestinationCountry("");
    toast({ tone: "success", title: d.carriersQuoteToast });
    // The register loads through the invoice's own panel — if the quoted
    // invoice is the loaded one, re-read; otherwise load it.
    setInvoiceId(result.data.invoiceId);
    await loadShipments(result.data.invoiceId);
    router.refresh();
  }

  async function confirmLabel(): Promise<void> {
    if (labelRow === null) return;
    setLabelBusy(true);
    setLabelError(null);
    const result = await bffFetch<unknown>(
      `integrations/carriers/shipments/${labelRow.id}/create-label`,
      { method: "POST", body: {} },
    );
    setLabelBusy(false);
    if (!result.ok) {
      setLabelError(localizedIntegrationsError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setLabelRow(null);
    toast({ tone: "success", title: d.carriersLabelToast });
    if (loadedInvoice !== null) {
      await loadShipments(loadedInvoice);
    }
    router.refresh();
  }

  async function trackShipment(row: CarrierShipmentView): Promise<void> {
    setBusy(`track:${row.id}`);
    setError(null);
    const result = await bffFetch<unknown>(
      `integrations/carriers/shipments/${row.id}/track`,
      { method: "POST", body: {} },
    );
    setBusy(null);
    if (!result.ok) {
      setError(localizedIntegrationsError(d, result.error, result.retryAfterSeconds));
      return;
    }
    toast({ tone: "success", title: d.carriersTrackToast });
    if (loadedInvoice !== null) {
      await loadShipments(loadedInvoice);
    }
    router.refresh();
  }

  const columns = [
    {
      id: "shipmentNo",
      header: { ar: d.carriersColShipmentNo, en: d.carriersColShipmentNo },
      accessor: (row: CarrierShipmentView) => row.shipmentNo,
      mono: true,
      sortable: true,
      width: "9rem",
    },
    {
      id: "carrier",
      header: { ar: d.carriersColCarrier, en: d.carriersColCarrier },
      accessor: (row: CarrierShipmentView) => carrierLabel(d, row.carrier),
      sortable: true,
      render: (row: CarrierShipmentView) => (
        <span dir="ltr" className="font-mono text-xs">{carrierLabel(d, row.carrier)}</span>
      ),
    },
    {
      id: "rateAmount",
      header: { ar: d.carriersColRate, en: d.carriersColRate },
      accessor: (row: CarrierShipmentView) => row.rateAmount,
      sortable: true,
      render: (row: CarrierShipmentView) => (
        <span dir="ltr" className="font-mono text-xs">
          {row.rateAmount} {row.rateCurrency}
        </span>
      ),
    },
    {
      id: "serviceName",
      header: { ar: d.carriersColService, en: d.carriersColService },
      accessor: (row: CarrierShipmentView) => row.serviceName,
      sortable: true,
    },
    {
      id: "weightGrams",
      header: { ar: d.carriersColWeight, en: d.carriersColWeight },
      accessor: (row: CarrierShipmentView) => String(row.weightGrams),
      sortable: true,
      render: (row: CarrierShipmentView) => (
        <span dir="ltr" className="font-mono text-xs">{row.weightGrams}</span>
      ),
    },
    {
      id: "trackingNumber",
      header: { ar: d.carriersColTracking, en: d.carriersColTracking },
      accessor: (row: CarrierShipmentView) => row.trackingNumber ?? "",
      sortable: true,
      render: (row: CarrierShipmentView) =>
        row.trackingNumber === null ? (
          <span className="text-gray-500">{d.carriersNoTracking}</span>
        ) : (
          <code dir="ltr" className="font-mono text-xs">{row.trackingNumber}</code>
        ),
    },
    {
      id: "status",
      header: { ar: d.carriersColStatus, en: d.carriersColStatus },
      accessor: (row: CarrierShipmentView) => localizedCarrierShipmentStatus(d, row.status),
      sortable: true,
      render: (row: CarrierShipmentView) => (
        <Badge tone={statusTone(row.status)}>
          {localizedCarrierShipmentStatus(d, row.status)}
        </Badge>
      ),
    },
    {
      id: "createdAt",
      header: { ar: d.carriersColCreatedAt, en: d.carriersColCreatedAt },
      accessor: (row: CarrierShipmentView) => row.createdAt,
      sortable: true,
      render: (row: CarrierShipmentView) => formatDateTime(row.createdAt, locale),
    },
  ];

  const rowActions = [
    ...(canManage
      ? [
          {
            id: "label",
            label: d.carriersLabelButton,
            onSelect: (row: CarrierShipmentView) => {
              // The server's own ladder is the authority (only a QUOTED
              // shipment creates the label — a typed refusal on confirm).
              setLabelError(null);
              setLabelRow(row);
            },
          },
          {
            id: "track",
            label: d.carriersTrackButton,
            onSelect: (row: CarrierShipmentView) => {
              void trackShipment(row);
            },
          },
        ]
      : []),
    {
      id: "events",
      label: d.carriersEventsTitle,
      onSelect: (row: CarrierShipmentView) => {
        setEventsRow(row);
      },
    },
  ];

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">{d.carriersSubtitle}</p>

      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}

      <Card
        title={d.carriersTitle}
        actions={
          canManage ? (
            <Button
              size="sm"
              onClick={() => {
                setQuoteInvoiceId(invoiceId);
                setQuoteOpen(true);
              }}
            >
              {d.carriersQuoteButton}
            </Button>
          ) : null
        }
      >
        <div className="mb-3 flex flex-wrap items-end gap-2">
          <div className="min-w-64 flex-1">
            <label htmlFor="carriers-invoice" className="block text-sm font-medium">
              {d.carriersInvoiceLabel}
            </label>
            <input
              id="carriers-invoice"
              dir="ltr"
              className="mt-1 w-full rounded-md border border-subtle bg-surface-card px-3 py-2 font-mono text-xs"
              value={invoiceId}
              onChange={(event) => setInvoiceId(event.target.value)}
            />
          </div>
          <Button
            size="sm"
            loading={busy === "load"}
            onClick={() => {
              if (invoiceId.trim().length >= 8) {
                void loadShipments(invoiceId.trim());
              } else {
                setError(d.errorsValidation);
              }
            }}
          >
            {d.carriersLoadButton}
          </Button>
        </div>

        {shipments === null ? (
          <InfoNotice>{d.carriersNoInvoiceSelected}</InfoNotice>
        ) : (
          <DataTable
            columns={columns}
            rows={[...shipments]}
            rowKey={(row) => row.id}
            sort={sort}
            onSortChange={setSort}
            rowActions={rowActions}
            empty={{
              title: d.carriersEmptyTitle,
              description: d.carriersEmptyDescription,
            }}
          />
        )}
      </Card>

      {/* The quote dialog — the carrier's own rate, never a fabricated tariff. */}
      <Dialog
        open={quoteOpen}
        onOpenChange={(open) => {
          if (!open) setQuoteOpen(false);
        }}
        title={d.carriersQuoteTitle}
      >
        <div className="space-y-3">
          <Input
            id="carriers-quote-invoice"
            label={d.carriersFieldInvoice}
            value={quoteInvoiceId}
            onValueChange={setQuoteInvoiceId}
            mono
            bidiIsolate
            placeholder="018f6b2e-…"
            required
          />
          <div className="w-56">
            <Select
              label={d.carriersFieldCarrier}
              value={carrier}
              onValueChange={(value) => setCarrier((value as Carrier) ?? "aramex")}
              options={[
                { value: "aramex", label: d.carriersCarrierAramex },
                { value: "smsa", label: d.carriersCarrierSmsa },
                { value: "dhl", label: d.carriersCarrierDhl },
              ]}
            />
          </div>
          <Input
            id="carriers-quote-weight"
            label={d.carriersFieldWeight}
            value={weightGrams}
            onValueChange={setWeightGrams}
            mono
            bidiIsolate
            placeholder="1500"
            required
          />
          <Input
            id="carriers-quote-destination"
            label={d.carriersFieldDestination}
            value={destinationCountry}
            onValueChange={setDestinationCountry}
            mono
            bidiIsolate
            placeholder="SA"
          />
          {quoteError !== null ? <ErrorNotice>{quoteError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setQuoteOpen(false)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmQuote()} loading={quoteBusy}>
              {d.carriersQuoteConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The label confirm — the LABEL_CREATED transition. */}
      <Dialog
        open={labelRow !== null}
        onOpenChange={(open) => {
          if (!open) setLabelRow(null);
        }}
        title={d.carriersLabelTitle}
        description={
          labelRow === null ? undefined : (
            <span className="font-mono text-sm" dir="ltr">{labelRow.shipmentNo}</span>
          )
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-600">{d.carriersLabelBody}</p>
          {labelError !== null ? <ErrorNotice>{labelError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setLabelRow(null)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmLabel()} loading={labelBusy}>
              {d.carriersLabelConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The milestones view — the append-only ledger. */}
      <Dialog
        open={eventsRow !== null}
        onOpenChange={(open) => {
          if (!open) setEventsRow(null);
        }}
        title={d.carriersEventsTitle}
        description={
          eventsRow === null ? undefined : (
            <span className="font-mono text-sm" dir="ltr">{eventsRow.shipmentNo}</span>
          )
        }
      >
        <div className="space-y-3">
          {eventsRow !== null && eventsRow.events.length === 0 ? (
            <p className="text-sm text-gray-600">{d.carriersEmptyTitle}</p>
          ) : null}
          {eventsRow !== null ? (
            <ul className="max-h-96 space-y-2 overflow-y-auto">
              {eventsRow.events.map((event) => (
                <li
                  key={event.id}
                  className="rounded-md border border-subtle bg-surface-card px-3 py-2 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <code dir="ltr" className="font-mono text-xs">{event.milestone}</code>
                    <Badge tone={event.notifiedAt === null ? "neutral" : "primary"}>
                      {event.notifiedAt === null
                        ? d.carriersNotNotified
                        : d.carriersNotified}
                    </Badge>
                  </div>
                  <p className="mt-1 text-gray-700">{event.description}</p>
                  <p className="mt-1 text-xs text-gray-500">
                    {d.carriersEventsColOccurredAt}: {formatDateTime(event.occurredAt, locale)}
                    {event.notifiedAt === null ? null : (
                      <>
                        {" · "}
                        {d.carriersEventsColNotifiedAt}:{" "}
                        {formatDateTime(event.notifiedAt, locale)}
                      </>
                    )}
                  </p>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="flex justify-end">
            <Button variant="secondary" onClick={() => setEventsRow(null)}>
              {d.paymentEventsClose}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
