"use client";

/**
 * PHASE-056 (W-110 — T-15, D-15, dated 2026-12-06) — the payment-links
 * board (PAGE_ARCHETYPES §2 List+Search, the 054/055 board conventions —
 * the DATA-SLOT law: the register rows render VERBATIM, zero client-side
 * recomputation; the amounts render as the wire's major-unit strings, the
 * identifiers mono dir=ltr, never translated).
 *
 * THE LIFECYCLE ACTS (the 0169-seeded permission splits, gated in-board):
 * the ISSUE dialog (the invoice UUID + the provider — the server's own
 * floors re-asserted on every write) · the CANCEL confirm (the deliberate
 * act) · the DELIVER dialog (the 041 channels — EMAIL/WHATSAPP/SMS, the
 * outbox row IS the delivery evidence) · the REFUND dialog (omitted
 * amount = the full unrefunded remainder — the server's own law).
 *
 * THE COPY AFFORDANCE: the payer URL is the server-built shareable face
 * of the credential (the 64-hex token NEVER leaves the server — the 055
 * sealed-triple law's own class); the copy button copies it verbatim.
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
import type { PaymentLinkView } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import {
  formatDateTime,
  formatMessage,
  localizedIntegrationsError,
  localizedPaymentLinkStatus,
} from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice } from "./notices";

type LinkStatus = PaymentLinkView["status"];
type ProviderId = PaymentLinkView["providerId"];

function providerLabel(d: ReturnType<typeof getDictionary>, provider: ProviderId): string {
  if (provider === "moyasar") return d.paymentLinksProviderMoyasar;
  if (provider === "hyperpay") return d.paymentLinksProviderHyperpay;
  if (provider === "tap") return d.paymentLinksProviderTap;
  return d.paymentLinksProviderPaytabs;
}

function statusTone(status: LinkStatus): "primary" | "neutral" {
  if (status === "PAID") return "primary";
  return "neutral";
}

export function PaymentLinksBoard({
  locale,
  initialLinks,
  linksError,
  canManage,
  canRefund,
}: {
  locale: Locale;
  initialLinks: readonly PaymentLinkView[];
  linksError: string | null;
  /** billing.payment_links.manage — the issue/cancel/deliver family's gate. */
  canManage: boolean;
  /** billing.refunds.manage — the refund act's own gate. */
  canRefund: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const router = useRouter();
  const { toast } = useToast();

  const [links, setLinks] = useState<readonly PaymentLinkView[]>(initialLinks);
  const [sort, setSort] = useState<DataTableSort[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  // The issue dialog.
  const [issueOpen, setIssueOpen] = useState(false);
  const [invoiceId, setInvoiceId] = useState("");
  const [provider, setProvider] = useState<ProviderId>("moyasar");
  const [description, setDescription] = useState("");
  const [descriptionAr, setDescriptionAr] = useState("");
  const [issueBusy, setIssueBusy] = useState(false);
  const [issueError, setIssueError] = useState<string | null>(null);

  // The cancel confirm.
  const [cancelRow, setCancelRow] = useState<PaymentLinkView | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  // The deliver dialog (the 041 channels).
  const [deliverRow, setDeliverRow] = useState<PaymentLinkView | null>(null);
  const [deliverChannel, setDeliverChannel] = useState<"EMAIL" | "WHATSAPP" | "SMS">("EMAIL");
  const [deliverLocale, setDeliverLocale] = useState<"ar" | "en">("ar");
  const [deliverRecipient, setDeliverRecipient] = useState("");
  const [deliverBusy, setDeliverBusy] = useState(false);
  const [deliverError, setDeliverError] = useState<string | null>(null);

  // The refund dialog.
  const [refundRow, setRefundRow] = useState<PaymentLinkView | null>(null);
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [refundBusy, setRefundBusy] = useState(false);
  const [refundError, setRefundError] = useState<string | null>(null);

  async function copyPayerUrl(row: PaymentLinkView): Promise<void> {
    try {
      await navigator.clipboard.writeText(row.payerUrl);
      setNotice(formatMessage(d.paymentLinksCopyDone, { 0: row.linkNo }));
      toast({ tone: "success", title: d.paymentLinksCopyDone });
    } catch {
      setNotice(d.errorsGeneric);
    }
  }

  async function confirmIssue(): Promise<void> {
    if (invoiceId.trim().length < 8) {
      setIssueError(d.errorsValidation);
      return;
    }
    setIssueBusy(true);
    setIssueError(null);
    const result = await bffFetch<PaymentLinkView>("billing/payment-links", {
      method: "POST",
      body: {
        invoiceId: invoiceId.trim(),
        providerId: provider,
        ...(description.trim() === "" ? {} : { description: description.trim() }),
        ...(descriptionAr.trim() === "" ? {} : { descriptionAr: descriptionAr.trim() }),
      },
    });
    setIssueBusy(false);
    if (!result.ok) {
      setIssueError(localizedIntegrationsError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setLinks((rows) => [result.data, ...rows]);
    setIssueOpen(false);
    setInvoiceId("");
    setDescription("");
    setDescriptionAr("");
    toast({ tone: "success", title: d.paymentLinksIssueToast });
    router.refresh();
  }

  async function confirmCancel(): Promise<void> {
    if (cancelRow === null) return;
    setCancelBusy(true);
    setCancelError(null);
    const result = await bffFetch<PaymentLinkView>(`billing/payment-links/${cancelRow.id}/cancel`, {
      method: "POST",
      body: {},
    });
    setCancelBusy(false);
    if (!result.ok) {
      setCancelError(localizedIntegrationsError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setLinks((rows) => rows.map((row) => (row.id === result.data.id ? result.data : row)));
    setCancelRow(null);
    toast({ tone: "success", title: d.paymentLinksCancelToast });
    router.refresh();
  }

  async function confirmDeliver(): Promise<void> {
    if (deliverRow === null) return;
    setDeliverBusy(true);
    setDeliverError(null);
    const result = await bffFetch<{ link: PaymentLinkView; recipient: string; outboundId: string }>(
      `billing/payment-links/${deliverRow.id}/deliver`,
      {
        method: "POST",
        body: {
          channel: deliverChannel,
          locale: deliverLocale,
          ...(deliverRecipient.trim() === "" ? {} : { recipient: deliverRecipient.trim() }),
        },
      },
    );
    setDeliverBusy(false);
    if (!result.ok) {
      setDeliverError(localizedIntegrationsError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setLinks((rows) => rows.map((row) => (row.id === result.data.link.id ? result.data.link : row)));
    setDeliverRow(null);
    setDeliverRecipient("");
    toast({ tone: "success", title: d.paymentLinksDeliverToast });
    router.refresh();
  }

  async function confirmRefund(): Promise<void> {
    if (refundRow === null) return;
    setRefundBusy(true);
    setRefundError(null);
    const result = await bffFetch<unknown>(`billing/payment-links/${refundRow.id}/refund`, {
      method: "POST",
      body: {
        ...(refundAmount.trim() === "" ? {} : { amount: refundAmount.trim() }),
        ...(refundReason.trim() === "" ? {} : { reason: refundReason.trim() }),
      },
    });
    setRefundBusy(false);
    if (!result.ok) {
      setRefundError(localizedIntegrationsError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setRefundRow(null);
    setRefundAmount("");
    setRefundReason("");
    toast({ tone: "success", title: d.paymentLinksRefundToast });
    // The refund reflects on the register through the server's own state —
    // re-read rather than compute client-side.
    const refreshed = await bffFetch<readonly PaymentLinkView[]>("billing/payment-links");
    if (refreshed.ok) {
      setLinks(refreshed.data);
    }
    router.refresh();
  }

  const columns = [
    {
      id: "linkNo",
      header: { ar: d.paymentLinksColLinkNo, en: d.paymentLinksColLinkNo },
      accessor: (row: PaymentLinkView) => row.linkNo,
      mono: true,
      sortable: true,
      width: "9rem",
    },
    {
      id: "invoiceId",
      header: { ar: d.paymentLinksColInvoice, en: d.paymentLinksColInvoice },
      accessor: (row: PaymentLinkView) => row.invoiceId,
      mono: true,
      render: (row: PaymentLinkView) => (
        <code dir="ltr" className="font-mono text-xs">{row.invoiceId.slice(0, 8)}</code>
      ),
    },
    {
      id: "providerId",
      header: { ar: d.paymentLinksColProvider, en: d.paymentLinksColProvider },
      accessor: (row: PaymentLinkView) => providerLabel(d, row.providerId),
      sortable: true,
      render: (row: PaymentLinkView) => (
        <span dir="ltr" className="font-mono text-xs">{providerLabel(d, row.providerId)}</span>
      ),
    },
    {
      id: "amount",
      header: { ar: d.paymentLinksColAmount, en: d.paymentLinksColAmount },
      accessor: (row: PaymentLinkView) => row.amount,
      sortable: true,
      render: (row: PaymentLinkView) => (
        <span dir="ltr" className="font-mono text-xs">
          {row.amount} {row.currencyCode}
          {row.refundedAmount !== "0.0000" && row.refundedAmount !== "0.00" && row.refundedAmount !== "0" ? (
            <span className="text-gray-500">
              {" "}
              ({formatMessage(d.paymentLinksRefundedOf, { 0: row.refundedAmount, 1: row.amount })})
            </span>
          ) : null}
        </span>
      ),
    },
    {
      id: "status",
      header: { ar: d.paymentLinksColStatus, en: d.paymentLinksColStatus },
      accessor: (row: PaymentLinkView) => localizedPaymentLinkStatus(d, row.status),
      sortable: true,
      render: (row: PaymentLinkView) => (
        <Badge tone={statusTone(row.status)}>
          {localizedPaymentLinkStatus(d, row.status)}
        </Badge>
      ),
    },
    {
      id: "expiresAt",
      header: { ar: d.paymentLinksColExpiresAt, en: d.paymentLinksColExpiresAt },
      accessor: (row: PaymentLinkView) => row.expiresAt,
      sortable: true,
      render: (row: PaymentLinkView) => formatDateTime(row.expiresAt, locale),
    },
    {
      id: "lastDeliveryChannel",
      header: { ar: d.paymentLinksColLastDelivery, en: d.paymentLinksColLastDelivery },
      accessor: (row: PaymentLinkView) => row.lastDeliveryChannel ?? "",
      sortable: true,
      render: (row: PaymentLinkView) =>
        row.lastDeliveryChannel === null ? (
          <span className="text-gray-500">—</span>
        ) : (
          <span dir="ltr" className="font-mono text-xs">{row.lastDeliveryChannel}</span>
        ),
    },
    {
      id: "createdAt",
      header: { ar: d.paymentLinksColCreatedAt, en: d.paymentLinksColCreatedAt },
      accessor: (row: PaymentLinkView) => row.createdAt,
      sortable: true,
      render: (row: PaymentLinkView) => formatDateTime(row.createdAt, locale),
    },
  ];

  const rowActions = [
    {
      id: "copyUrl",
      label: d.paymentLinksCopyUrlButton,
      onSelect: (row: PaymentLinkView) => {
        void copyPayerUrl(row);
      },
    },
    ...(canManage
      ? [
          {
            id: "deliver",
            label: d.paymentLinksDeliverButton,
            onSelect: (row: PaymentLinkView) => {
              setDeliverError(null);
              setDeliverRow(row);
            },
          },
          {
            id: "cancel",
            label: d.paymentLinksCancelButton,
            danger: true,
            onSelect: (row: PaymentLinkView) => {
              // The server's own ladder is the authority (an effective
              // EXPIRED/PAID reading refuses typed on confirm) — the dialog
              // never invents a client-side state rule.
              setCancelError(null);
              setCancelRow(row);
            },
          },
        ]
      : []),
    ...(canRefund
      ? [
          {
            id: "refund",
            label: d.paymentLinksRefundButton,
            onSelect: (row: PaymentLinkView) => {
              setRefundError(null);
              setRefundRow(row);
            },
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">{d.paymentLinksSubtitle}</p>

      {linksError !== null ? <ErrorNotice>{linksError}</ErrorNotice> : null}
      {notice !== null ? <p className="text-sm text-gray-600">{notice}</p> : null}

      <Card
        title={d.paymentLinksTitle}
        actions={
          canManage ? (
            <Button size="sm" onClick={() => setIssueOpen(true)}>
              {d.paymentLinksIssueButton}
            </Button>
          ) : null
        }
      >
        <DataTable
          columns={columns}
          rows={[...links]}
          rowKey={(row) => row.id}
          sort={sort}
          onSortChange={setSort}
          rowActions={rowActions}
          empty={{
            title: d.paymentLinksEmptyTitle,
            description: d.paymentLinksEmptyDescription,
          }}
        />
      </Card>

      {/* The issue dialog — the server's floors re-asserted on confirm. */}
      <Dialog
        open={issueOpen}
        onOpenChange={(open) => {
          if (!open) setIssueOpen(false);
        }}
        title={d.paymentLinksIssueTitle}
      >
        <div className="space-y-3">
          <Input
            id="payment-link-invoice"
            label={d.paymentLinksFieldInvoice}
            value={invoiceId}
            onValueChange={setInvoiceId}
            mono
            bidiIsolate
            placeholder="018f6b2e-…"
            required
          />
          <div className="w-56">
            <Select
              label={d.paymentLinksFieldProvider}
              value={provider}
              onValueChange={(value) => setProvider((value as ProviderId) ?? "moyasar")}
              options={[
                { value: "moyasar", label: d.paymentLinksProviderMoyasar },
                { value: "hyperpay", label: d.paymentLinksProviderHyperpay },
                { value: "tap", label: d.paymentLinksProviderTap },
                { value: "paytabs", label: d.paymentLinksProviderPaytabs },
              ]}
            />
          </div>
          <Input
            id="payment-link-description"
            label={d.paymentLinksFieldDescription}
            value={description}
            onValueChange={setDescription}
          />
          <Input
            id="payment-link-description-ar"
            label={d.paymentLinksFieldDescriptionAr}
            value={descriptionAr}
            onValueChange={setDescriptionAr}
          />
          {issueError !== null ? <ErrorNotice>{issueError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setIssueOpen(false)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmIssue()} loading={issueBusy}>
              {d.paymentLinksIssueConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The cancel confirm — the deliberate act. */}
      <Dialog
        open={cancelRow !== null}
        onOpenChange={(open) => {
          if (!open) setCancelRow(null);
        }}
        title={d.paymentLinksCancelTitle}
        description={
          cancelRow === null ? undefined : (
            <span className="font-mono text-sm" dir="ltr">{cancelRow.linkNo}</span>
          )
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-600">{d.paymentLinksCancelBody}</p>
          {cancelError !== null ? <ErrorNotice>{cancelError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCancelRow(null)}>
              {d.commonCancel}
            </Button>
            <Button variant="danger" onClick={() => void confirmCancel()} loading={cancelBusy}>
              {d.paymentLinksCancelConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The deliver dialog — the 041 channels; the outbox row is the evidence. */}
      <Dialog
        open={deliverRow !== null}
        onOpenChange={(open) => {
          if (!open) setDeliverRow(null);
        }}
        title={d.paymentLinksDeliverTitle}
        description={
          deliverRow === null ? undefined : (
            <span className="font-mono text-sm" dir="ltr">{deliverRow.linkNo}</span>
          )
        }
      >
        <div className="space-y-3">
          <div className="w-56">
            <Select
              label={d.paymentLinksDeliverFieldChannel}
              value={deliverChannel}
              onValueChange={(value) =>
                setDeliverChannel((value as "EMAIL" | "WHATSAPP" | "SMS") ?? "EMAIL")
              }
              options={[
                { value: "EMAIL", label: "EMAIL" },
                { value: "WHATSAPP", label: "WHATSAPP" },
                { value: "SMS", label: "SMS" },
              ]}
            />
          </div>
          <div className="w-56">
            <Select
              label={d.paymentLinksDeliverFieldLocale}
              value={deliverLocale}
              onValueChange={(value) => setDeliverLocale((value as "ar" | "en") ?? "ar")}
              options={[
                { value: "ar", label: "العربية" },
                { value: "en", label: "English" },
              ]}
            />
          </div>
          <Input
            id="payment-link-recipient"
            label={d.paymentLinksDeliverFieldRecipient}
            value={deliverRecipient}
            onValueChange={setDeliverRecipient}
            bidiIsolate
          />
          <p className="text-xs text-gray-500">{d.paymentLinksDeliverRecipientHint}</p>
          {deliverError !== null ? <ErrorNotice>{deliverError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeliverRow(null)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmDeliver()} loading={deliverBusy}>
              {d.paymentLinksDeliverConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The refund dialog — omitted amount = the full remainder. */}
      <Dialog
        open={refundRow !== null}
        onOpenChange={(open) => {
          if (!open) setRefundRow(null);
        }}
        title={d.paymentLinksRefundTitle}
        description={
          refundRow === null ? undefined : (
            <span className="font-mono text-sm" dir="ltr">{refundRow.linkNo}</span>
          )
        }
      >
        <div className="space-y-3">
          <Input
            id="payment-link-refund-amount"
            label={d.paymentLinksRefundFieldAmount}
            value={refundAmount}
            onValueChange={setRefundAmount}
            mono
            bidiIsolate
            placeholder="150.00"
          />
          <p className="text-xs text-gray-500">{d.paymentLinksRefundAmountHint}</p>
          <Input
            id="payment-link-refund-reason"
            label={d.paymentLinksRefundFieldReason}
            value={refundReason}
            onValueChange={setRefundReason}
          />
          {refundError !== null ? <ErrorNotice>{refundError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRefundRow(null)}>
              {d.commonCancel}
            </Button>
            <Button variant="danger" onClick={() => void confirmRefund()} loading={refundBusy}>
              {d.paymentLinksRefundConfirm}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
