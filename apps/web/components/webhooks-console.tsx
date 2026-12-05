"use client";

/**
 * PHASE-055 (W-91 — T-11, D-15, IN-21/UX-09, dated 2026-12-05) — the
 * webhooks console (the 054 board conventions — the DATA-SLOT law: the
 * endpoint register rows and the delivery-ledger rows render VERBATIM,
 * zero client-side recomputation; the event-type identifiers render as
 * the contract surface they are — mono, dir=ltr, never translated).
 *
 * THE SHOW-ONCE LAW (INV-040's own class): the raw signing secret exists
 * exactly once on the creation/rotation response — the warning reveal
 * panel is the ONLY surface it ever appears on; the sealed triple NEVER
 * leaves the server (the state-only display law, the communication
 * providers' precedent — secretRotatedAt alone is the display state).
 *
 * THE DELIVERY CONSOLE (UX-09): the per-endpoint history (the last 100
 * ledger rows VERBATIM — seq, attempts, HTTP status, the retry ladder) ·
 * the payload viewer (one delivery's own row — the payload JSON + the
 * response digest) · the manual resend (the console's own act, under
 * api.webhooks.manage — the SAME row re-fired: the attempts ladder
 * resets, the seq never moves).
 *
 * THE EVENT PICKER (D-12's eligibility floor): the eleven declared types
 * ONLY — the eight workflow.* topics + the three CDC entity events; an
 * undeclared type is never offered (the server re-asserts the floor on
 * every write).
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { JSX } from "react";

import {
  Badge,
  Button,
  Checkbox,
  DataTable,
  Dialog,
  Input,
  useToast,
  type DataTableSort,
} from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  WebhookDeliveryRow,
  WebhookEndpointView,
  WebhookResendResult,
  WebhookSecretShowOnceResult,
} from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import {
  formatDateTime,
  localizedApiPlatformError,
  localizedWebhookStatus,
} from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice, InfoNotice } from "./notices";

/** The declared subscription surface (D-12 — the eligibility floor's own
 * vocabulary; the server's WEBHOOK_EVENT_TYPES is the authority, this
 * picker offers exactly its members, never more). */
const WORKFLOW_TOPICS: readonly string[] = [
  "workflow.instance.started",
  "workflow.step.assigned",
  "workflow.step.approved",
  "workflow.step.rejected",
  "workflow.step.delegated",
  "workflow.step.escalated",
  "workflow.instance.completed",
  "workflow.instance.cancelled",
];

const CDC_EVENTS: readonly string[] = [
  "invoice.created",
  "payment.received",
  "partner.updated",
];

function StatusBadge({
  d,
  status,
}: {
  d: ReturnType<typeof getDictionary>;
  status: "ACTIVE" | "DISABLED";
}): JSX.Element {
  if (status === "ACTIVE") {
    return <Badge tone="primary">{d.webhooksStatusActive}</Badge>;
  }
  return <Badge>{d.webhooksStatusDisabled}</Badge>;
}

function DeliveryBadge({
  d,
  status,
}: {
  d: ReturnType<typeof getDictionary>;
  status: "PENDING" | "DELIVERED" | "EXHAUSTED";
}): JSX.Element {
  if (status === "DELIVERED") {
    return <Badge tone="primary">{d.webhooksDeliveryStatusDelivered}</Badge>;
  }
  if (status === "EXHAUSTED") {
    return <Badge>{d.webhooksDeliveryStatusExhausted}</Badge>;
  }
  return <Badge>{d.webhooksDeliveryStatusPending}</Badge>;
}

export function WebhooksConsole({
  locale,
  initialEndpoints,
  endpointsError,
  canManage,
  canViewDeliveries,
}: {
  locale: Locale;
  initialEndpoints: readonly WebhookEndpointView[];
  endpointsError: string | null;
  /** api.webhooks.manage — the endpoints family + the resend's gate. */
  canManage: boolean;
  /** api.deliveries.view — the console read family's gate. */
  canViewDeliveries: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const router = useRouter();
  const { toast } = useToast();

  const [endpoints, setEndpoints] = useState<readonly WebhookEndpointView[]>(initialEndpoints);
  const [sort, setSort] = useState<DataTableSort[]>([]);

  // The create dialog.
  const [createOpen, setCreateOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [description, setDescription] = useState("");
  const [descriptionAr, setDescriptionAr] = useState("");
  const [pickedEvents, setPickedEvents] = useState<ReadonlySet<string>>(new Set());
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // The show-once secret reveal (creation + rotation share the panel).
  const [revealed, setRevealed] = useState<string | null>(null);
  const [revealedCopied, setRevealedCopied] = useState(false);

  // The edit dialog.
  const [editRow, setEditRow] = useState<WebhookEndpointView | null>(null);
  const [editUrl, setEditUrl] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editPicked, setEditPicked] = useState<ReadonlySet<string>>(new Set());
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // The secret-rotation confirm.
  const [rotateRow, setRotateRow] = useState<WebhookEndpointView | null>(null);
  const [rotateBusy, setRotateBusy] = useState(false);
  const [rotateError, setRotateError] = useState<string | null>(null);

  // The delivery console (one endpoint's own history + the payload viewer).
  const [logRow, setLogRow] = useState<WebhookEndpointView | null>(null);
  const [deliveries, setDeliveries] = useState<readonly WebhookDeliveryRow[]>([]);
  const [logBusy, setLogBusy] = useState(false);
  const [logError, setLogError] = useState<string | null>(null);

  // The payload viewer (one delivery's own row).
  const [payloadRow, setPayloadRow] = useState<WebhookDeliveryRow | null>(null);

  // The manual resend (the console's own act).
  const [resendRow, setResendRow] = useState<WebhookDeliveryRow | null>(null);
  const [resendBusy, setResendBusy] = useState(false);
  const [resendError, setResendError] = useState<string | null>(null);

  async function copySecret(): Promise<void> {
    if (revealed === null) return;
    try {
      await navigator.clipboard.writeText(revealed);
      setRevealedCopied(true);
    } catch {
      setCreateError(d.errorsGeneric);
    }
  }

  function toggleEvent(set: ReadonlySet<string>, value: string): ReadonlySet<string> {
    const next = new Set(set);
    if (next.has(value)) {
      next.delete(value);
    } else {
      next.add(value);
    }
    return next;
  }

  async function confirmCreate(): Promise<void> {
    if (pickedEvents.size === 0) {
      setCreateError(d.webhooksErrEventTypesRequired);
      return;
    }
    setCreateBusy(true);
    setCreateError(null);
    const result = await bffFetch<WebhookSecretShowOnceResult>("platform/webhooks", {
      method: "POST",
      body: {
        url: url.trim(),
        eventTypes: [...pickedEvents],
        description: description.trim() === "" ? undefined : description.trim(),
        descriptionAr: descriptionAr.trim() === "" ? undefined : descriptionAr.trim(),
      },
    });
    setCreateBusy(false);
    if (!result.ok) {
      setCreateError(localizedApiPlatformError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setEndpoints((rows) => [result.data.endpoint, ...rows]);
    setCreateOpen(false);
    setUrl("");
    setDescription("");
    setDescriptionAr("");
    setPickedEvents(new Set());
    setRevealed(result.data.rawSecret);
    setRevealedCopied(false);
    toast({ tone: "success", title: d.webhooksCreateToast });
    router.refresh();
  }

  async function confirmEdit(): Promise<void> {
    if (editRow === null) return;
    if (editPicked.size === 0) {
      setEditError(d.webhooksErrEventTypesRequired);
      return;
    }
    setEditBusy(true);
    setEditError(null);
    const result = await bffFetch<WebhookEndpointView>(`platform/webhooks/${editRow.id}`, {
      method: "PUT",
      body: {
        url: editUrl.trim(),
        eventTypes: [...editPicked],
        description: editDescription.trim() === "" ? undefined : editDescription.trim(),
      },
    });
    setEditBusy(false);
    if (!result.ok) {
      setEditError(localizedApiPlatformError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setEndpoints((rows) => rows.map((row) => (row.id === result.data.id ? result.data : row)));
    setEditRow(null);
    toast({ tone: "success", title: d.webhooksUpdateToast });
    router.refresh();
  }

  async function toggleEndpoint(
    row: WebhookEndpointView,
    action: "disable" | "enable",
  ): Promise<void> {
    const result = await bffFetch<WebhookEndpointView>(`platform/webhooks/${row.id}/${action}`, {
      method: "POST",
      body: {},
    });
    if (!result.ok) {
      toast({
        tone: "danger",
        title: localizedApiPlatformError(d, result.error, result.retryAfterSeconds),
      });
      return;
    }
    setEndpoints((rows) => rows.map((r) => (r.id === result.data.id ? result.data : r)));
    toast({
      tone: "success",
      title: action === "disable" ? d.webhooksDisableToast : d.webhooksEnableToast,
    });
    router.refresh();
  }

  async function confirmRotateSecret(): Promise<void> {
    if (rotateRow === null) return;
    setRotateBusy(true);
    setRotateError(null);
    const result = await bffFetch<WebhookSecretShowOnceResult>(
      `platform/webhooks/${rotateRow.id}/rotate-secret`,
      { method: "POST", body: {} },
    );
    setRotateBusy(false);
    if (!result.ok) {
      setRotateError(localizedApiPlatformError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setEndpoints((rows) => rows.map((r) => (r.id === result.data.endpoint.id ? result.data.endpoint : r)));
    setRotateRow(null);
    setRevealed(result.data.rawSecret);
    setRevealedCopied(false);
    toast({ tone: "success", title: d.webhooksRotateSecretToast });
    router.refresh();
  }

  async function openLog(row: WebhookEndpointView): Promise<void> {
    setLogRow(row);
    setDeliveries([]);
    setLogError(null);
    setLogBusy(true);
    const result = await bffFetch<readonly WebhookDeliveryRow[]>(
      `platform/webhooks/${row.id}/deliveries`,
    );
    setLogBusy(false);
    if (!result.ok) {
      setLogError(localizedApiPlatformError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setDeliveries(result.data);
  }

  async function confirmResend(): Promise<void> {
    if (resendRow === null || logRow === null) return;
    setResendBusy(true);
    setResendError(null);
    const result = await bffFetch<WebhookResendResult>(
      `platform/webhooks/${logRow.id}/deliveries/${resendRow.id}/resend`,
      { method: "POST", body: {} },
    );
    setResendBusy(false);
    if (!result.ok) {
      setResendError(localizedApiPlatformError(d, result.error, result.retryAfterSeconds));
      return;
    }
    // The SAME row re-fired: the attempts ladder resets, the seq never
    // moves — the register row flips to PENDING with the digest cleared
    // (the ledger's own state, re-read on the next log open).
    setDeliveries((rows) =>
      rows.map((r) =>
        r.id === resendRow.id
          ? { ...r, status: "PENDING" as const, attempts: 0, nextRetryAt: null, httpStatus: null }
          : r,
      ),
    );
    setResendRow(null);
    toast({ tone: "success", title: d.webhooksResendToast });
    router.refresh();
  }

  const endpointColumns = [
    {
      id: "endpointNo",
      header: { ar: d.webhooksColEndpointNo, en: d.webhooksColEndpointNo },
      accessor: (row: WebhookEndpointView) => row.endpointNo,
      mono: true,
      sortable: true,
      width: "8rem",
    },
    {
      id: "url",
      header: { ar: d.webhooksColUrl, en: d.webhooksColUrl },
      accessor: (row: WebhookEndpointView) => row.url,
      sortable: true,
      render: (row: WebhookEndpointView) => (
        <code dir="ltr" className="font-mono text-xs break-all">{row.url}</code>
      ),
    },
    {
      id: "eventTypes",
      header: { ar: d.webhooksColEventTypes, en: d.webhooksColEventTypes },
      accessor: (row: WebhookEndpointView) => String(row.eventTypes.length),
      render: (row: WebhookEndpointView) => (
        <div className="flex flex-wrap gap-1" dir="ltr">
          {row.eventTypes.map((type) => (
            <Badge key={type} mono>{type}</Badge>
          ))}
        </div>
      ),
    },
    {
      id: "status",
      header: { ar: d.webhooksColStatus, en: d.webhooksColStatus },
      accessor: (row: WebhookEndpointView) => localizedWebhookStatus(d, row.status),
      sortable: true,
      render: (row: WebhookEndpointView) => <StatusBadge d={d} status={row.status} />,
    },
    {
      id: "lastSuccessAt",
      header: { ar: d.webhooksColLastSuccess, en: d.webhooksColLastSuccess },
      accessor: (row: WebhookEndpointView) => row.lastSuccessAt ?? "",
      sortable: true,
      render: (row: WebhookEndpointView) => formatDateTime(row.lastSuccessAt, locale),
    },
    {
      id: "lastFailureAt",
      header: { ar: d.webhooksColLastFailure, en: d.webhooksColLastFailure },
      accessor: (row: WebhookEndpointView) => row.lastFailureAt ?? "",
      sortable: true,
      render: (row: WebhookEndpointView) => formatDateTime(row.lastFailureAt, locale),
    },
    {
      id: "createdAt",
      header: { ar: d.webhooksColCreatedAt, en: d.webhooksColCreatedAt },
      accessor: (row: WebhookEndpointView) => row.createdAt,
      sortable: true,
      render: (row: WebhookEndpointView) => formatDateTime(row.createdAt, locale),
    },
  ];

  const endpointActions = [
    ...(canManage
      ? [
          {
            id: "edit",
            label: d.webhooksEditButton,
            onSelect: (row: WebhookEndpointView) => {
              setEditError(null);
              setEditUrl(row.url);
              setEditDescription(row.description ?? "");
              setEditPicked(new Set(row.eventTypes));
              setEditRow(row);
            },
          },
          // The ladder rides the accounting-recurring precedent: TWO
          // static actions (disable · enable) — the server's own ladder
          // is the authority, the register row re-renders from the
          // response (the state-only display law).
          {
            id: "disable",
            label: d.webhooksDisableButton,
            onSelect: (row: WebhookEndpointView) => {
              void toggleEndpoint(row, "disable");
            },
          },
          {
            id: "enable",
            label: d.webhooksEnableButton,
            onSelect: (row: WebhookEndpointView) => {
              void toggleEndpoint(row, "enable");
            },
          },
          {
            id: "rotate-secret",
            label: d.webhooksRotateSecretButton,
            onSelect: (row: WebhookEndpointView) => {
              setRotateError(null);
              setRotateRow(row);
            },
          },
        ]
      : []),
    ...(canViewDeliveries
      ? [
          {
            id: "deliveries",
            label: d.webhooksDeliveriesButton,
            onSelect: (row: WebhookEndpointView) => {
              void openLog(row);
            },
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">{d.webhooksSubtitle}</p>

      {endpointsError !== null ? <ErrorNotice>{endpointsError}</ErrorNotice> : null}

      {revealed !== null ? (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-md border border-warning-border bg-warning-bg px-3 py-2 text-sm text-warning-text"
        >
          <p className="font-semibold">{d.webhooksSecretShowOnceTitle}</p>
          <p>{d.webhooksSecretShowOnceBody}</p>
          <div className="flex flex-wrap items-center gap-2">
            <code
              dir="ltr"
              className="max-w-full overflow-x-auto rounded border border-warning-border bg-surface-card px-2 py-1 font-mono text-xs text-gray-900"
            >
              {revealed}
            </code>
            <Button variant="secondary" size="sm" onClick={() => void copySecret()}>
              {revealedCopied ? d.webhooksCopyDone : d.webhooksCopyAction}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setRevealed(null);
                setRevealedCopied(false);
              }}
            >
              {d.webhooksShowOnceDismiss}
            </Button>
          </div>
        </div>
      ) : null}

      <Card
        title={d.webhooksSettingsTitle}
        actions={
          canManage ? (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              {d.webhooksCreateButton}
            </Button>
          ) : null
        }
      >
        <DataTable
          columns={endpointColumns}
          rows={[...endpoints]}
          rowKey={(row) => row.id}
          sort={sort}
          onSortChange={setSort}
          rowActions={endpointActions.length > 0 ? endpointActions : undefined}

          empty={{
            title: d.webhooksEmptyTitle,
            description: d.webhooksEmptyDescription,
          }}
        />
      </Card>

      {/* The create dialog — the show-once secret is the response's face. */}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          if (!open) setCreateOpen(false);
        }}
        title={d.webhooksCreateTitle}
      >
        <div className="space-y-3">
          <Input
            id="webhook-url"
            label={d.webhooksFieldUrl}
            value={url}
            onValueChange={setUrl}
            mono
            bidiIsolate
            required
            placeholder="https://example.com/webhooks/erp"
          />
          <Input
            id="webhook-description"
            label={d.webhooksFieldDescription}
            value={description}
            onValueChange={setDescription}
          />
          <Input
            id="webhook-description-ar"
            label={d.webhooksFieldDescriptionAr}
            value={descriptionAr}
            onValueChange={setDescriptionAr}
          />
          <div className="space-y-1">
            <p className="text-sm font-medium">{d.webhooksFieldEventTypes}</p>
            <div className="max-h-72 overflow-y-auto rounded-md border border-subtle bg-surface-card p-3 space-y-1">
              <p className="text-xs font-medium text-gray-600">{d.webhooksEventsGroupWorkflow}</p>
              {WORKFLOW_TOPICS.map((type) => (
                <div key={type} className="flex items-center">
                  <Checkbox
                    label={<span className="font-mono text-xs" dir="ltr">{type}</span>}
                    checked={pickedEvents.has(type)}
                    onCheckedChange={() => setPickedEvents((prev) => toggleEvent(prev, type))}
                  />
                </div>
              ))}
              <p className="pt-2 text-xs font-medium text-gray-600">{d.webhooksEventsGroupCdc}</p>
              {CDC_EVENTS.map((type) => (
                <div key={type} className="flex items-center">
                  <Checkbox
                    label={<span className="font-mono text-xs" dir="ltr">{type}</span>}
                    checked={pickedEvents.has(type)}
                    onCheckedChange={() => setPickedEvents((prev) => toggleEvent(prev, type))}
                  />
                </div>
              ))}
            </div>
            <p className="text-xs text-gray-500">{d.webhooksEventTypesHint}</p>
          </div>
          {createError !== null ? <ErrorNotice>{createError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmCreate()} loading={createBusy}>
              {d.webhooksCreateConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The edit dialog (url + event types + description). */}
      <Dialog
        open={editRow !== null}
        onOpenChange={(open) => {
          if (!open) setEditRow(null);
        }}
        title={d.webhooksEditTitle}
        description={
          editRow === null ? undefined : (
            <span className="font-mono text-sm" dir="ltr">{editRow.endpointNo}</span>
          )
        }
      >
        <div className="space-y-3">
          <Input
            id="webhook-edit-url"
            label={d.webhooksFieldUrl}
            value={editUrl}
            onValueChange={setEditUrl}
            mono
            bidiIsolate
            required
          />
          <Input
            id="webhook-edit-description"
            label={d.webhooksFieldDescription}
            value={editDescription}
            onValueChange={setEditDescription}
          />
          <div className="space-y-1">
            <p className="text-sm font-medium">{d.webhooksFieldEventTypes}</p>
            <div className="max-h-72 overflow-y-auto rounded-md border border-subtle bg-surface-card p-3 space-y-1">
              <p className="text-xs font-medium text-gray-600">{d.webhooksEventsGroupWorkflow}</p>
              {WORKFLOW_TOPICS.map((type) => (
                <div key={type} className="flex items-center">
                  <Checkbox
                    label={<span className="font-mono text-xs" dir="ltr">{type}</span>}
                    checked={editPicked.has(type)}
                    onCheckedChange={() => setEditPicked((prev) => toggleEvent(prev, type))}
                  />
                </div>
              ))}
              <p className="pt-2 text-xs font-medium text-gray-600">{d.webhooksEventsGroupCdc}</p>
              {CDC_EVENTS.map((type) => (
                <div key={type} className="flex items-center">
                  <Checkbox
                    label={<span className="font-mono text-xs" dir="ltr">{type}</span>}
                    checked={editPicked.has(type)}
                    onCheckedChange={() => setEditPicked((prev) => toggleEvent(prev, type))}
                  />
                </div>
              ))}
            </div>
            <p className="text-xs text-gray-500">{d.webhooksEventTypesHint}</p>
          </div>
          {editError !== null ? <ErrorNotice>{editError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditRow(null)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmEdit()} loading={editBusy}>
              {d.webhooksEditConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The secret-rotation confirm — the show-once reveal follows. */}
      <Dialog
        open={rotateRow !== null}
        onOpenChange={(open) => {
          if (!open) setRotateRow(null);
        }}
        title={d.webhooksRotateSecretTitle}
        description={
          rotateRow === null ? undefined : (
            <span className="font-mono text-sm" dir="ltr">{rotateRow.endpointNo}</span>
          )
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-600">{d.webhooksRotateSecretBody}</p>
          {rotateError !== null ? <ErrorNotice>{rotateError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRotateRow(null)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmRotateSecret()} loading={rotateBusy}>
              {d.webhooksRotateSecretConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The delivery console — the per-endpoint history. */}
      <Dialog
        open={logRow !== null}
        onOpenChange={(open) => {
          if (!open) setLogRow(null);
        }}
        title={d.webhooksDeliveriesTitle}
        description={
          logRow === null ? undefined : (
            <span className="font-mono text-sm" dir="ltr">{logRow.endpointNo}</span>
          )
        }
      >
        <div className="w-full max-w-3xl space-y-3">
          {logBusy ? <p className="text-sm text-gray-600">{d.loading}</p> : null}
          {logError !== null ? <ErrorNotice>{logError}</ErrorNotice> : null}
          {logRow !== null && logRow.status === "DISABLED" && logRow.disabledReason !== null ? (
            <InfoNotice>
              {d.webhooksDisabledReasonLabel}: {logRow.disabledReason}
            </InfoNotice>
          ) : null}
          {!logBusy && logError === null ? (
            <div className="max-h-96 overflow-y-auto rounded-md border border-subtle">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-subtle bg-surface-muted">
                    <th className="px-3 py-2 text-start font-medium">{d.webhooksColSeq}</th>
                    <th className="px-3 py-2 text-start font-medium">{d.webhooksColEventType}</th>
                    <th className="px-3 py-2 text-start font-medium">{d.webhooksColStatus}</th>
                    <th className="px-3 py-2 text-end font-medium">{d.webhooksColAttempts}</th>
                    <th className="px-3 py-2 text-end font-medium">{d.webhooksColHttpStatus}</th>
                    <th className="px-3 py-2 text-start font-medium">{d.webhooksColDeliveredAt}</th>
                    <th className="px-3 py-2 text-start font-medium">{d.webhooksPayloadButton}</th>
                  </tr>
                </thead>
                <tbody>
                  {deliveries.map((row) => (
                    <tr key={row.id} className="border-b border-subtle last:border-b-0">
                      <td className="px-3 py-2 font-mono tabular-nums" dir="ltr">{row.seq}</td>
                      <td className="px-3 py-2">
                        <code dir="ltr" className="font-mono text-xs">{row.eventType}</code>
                      </td>
                      <td className="px-3 py-2"><DeliveryBadge d={d} status={row.status} /></td>
                      <td className="px-3 py-2 text-end font-mono tabular-nums" dir="ltr">
                        {row.attempts}
                      </td>
                      <td className="px-3 py-2 text-end font-mono tabular-nums" dir="ltr">
                        {row.httpStatus ?? "—"}
                      </td>
                      <td className="px-3 py-2">{formatDateTime(row.deliveredAt, locale)}</td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap items-center gap-1">
                          <Button variant="secondary" size="sm" onClick={() => setPayloadRow(row)}>
                            {d.webhooksPayloadButton}
                          </Button>
                          {canManage ? (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setResendError(null);
                                setResendRow(row);
                              }}
                            >
                              {d.webhooksResendButton}
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {deliveries.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-2 text-center text-gray-500">—</td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          ) : null}
          <div className="flex justify-end">
            <Button variant="secondary" onClick={() => setLogRow(null)}>
              {d.commonCancel}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The payload viewer — one delivery's own row. */}
      <Dialog
        open={payloadRow !== null}
        onOpenChange={(open) => {
          if (!open) setPayloadRow(null);
        }}
        title={d.webhooksPayloadTitle}
        description={
          payloadRow === null ? undefined : (
            <span className="font-mono text-sm" dir="ltr">
              #{payloadRow.seq} · {payloadRow.eventType}
            </span>
          )
        }
      >
        {payloadRow !== null ? (
          <div className="w-full max-w-2xl space-y-3">
            <p className="text-sm text-gray-600">
              {d.webhooksPayloadSeq}:{" "}
              <span className="font-mono tabular-nums" dir="ltr">{payloadRow.seq}</span>
              {" · "}
              {d.webhooksPayloadEventType}:{" "}
              <code dir="ltr" className="font-mono text-xs">{payloadRow.eventType}</code>
              {" · "}
              {d.webhooksPayloadEntity}:{" "}
              <span className="font-mono text-xs" dir="ltr">{payloadRow.entityType}</span>
            </p>
            <div>
              <p className="text-sm font-medium">{d.webhooksPayloadBody}</p>
              <pre
                dir="ltr"
                className="mt-1 max-h-72 overflow-auto rounded-md border border-subtle bg-surface-card p-3 font-mono text-xs text-gray-900"
              >
                {JSON.stringify(payloadRow.payload, null, 2)}
              </pre>
            </div>
            <p className="text-sm text-gray-600">
              {d.webhooksPayloadResponseDigest}:{" "}
              <span className="font-mono text-xs break-all" dir="ltr">
                {payloadRow.responseDigest ?? "—"}
              </span>
            </p>
            <div className="flex justify-end">
              <Button variant="secondary" onClick={() => setPayloadRow(null)}>
                {d.commonCancel}
              </Button>
            </div>
          </div>
        ) : null}
      </Dialog>

      {/* The manual resend — the console's own act. */}
      <Dialog
        open={resendRow !== null}
        onOpenChange={(open) => {
          if (!open) setResendRow(null);
        }}
        title={d.webhooksResendTitle}
        description={
          resendRow === null ? undefined : (
            <span className="font-mono text-sm" dir="ltr">
              #{resendRow.seq} · {resendRow.eventType}
            </span>
          )
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-600">{d.webhooksResendBody}</p>
          {resendError !== null ? <ErrorNotice>{resendError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setResendRow(null)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmResend()} loading={resendBusy}>
              {d.webhooksResendConfirm}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
