"use client";

/**
 * T13-UI (PHASE-011) — purchase orders workspace (transaction-entry
 * archetype §4): the PR list (approval routing) + the PO list (issue →
 * close lifecycle, linked revisions) with a multi-line create form
 * (supplier, dates, items with qty/price). Lifecycle actions carry the
 * creator-≠-approver SoD (BR-034) and threshold routing (BR-010) — both
 * enforced server-side.
 */
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { JSX } from "react";

import { Button, DataTable, DatePicker, Input, Select } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  CustomFieldDefinitionRow,
  ItemRow,
  PartnerRow,
  PurchaseOrderRow,
  PurchaseRequestRow,
  TradeIncotermRow,
} from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { localizedName, localizedPurchasingError, purchasingStatusLabel } from "../lib/messages";
import { IncotermSelector } from "./incoterm-selector";
import { Card } from "./card";
import { CustomFieldSurface } from "./custom-field-surface";
import { GridPasteDialog } from "./grid-paste-dialog";
import { ErrorNotice, SuccessNotice } from "./notices";
import { activeLocaleHeader } from "./table-header";
import { WorkflowTimeline } from "./workflow-timeline";
import type { PasteGridSpec } from "../lib/grid-paste";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const QTY_RE = /^\d+(\.\d{1,6})?$/;
const PRICE_RE = /^\d+(\.\d{1,6})?$/;

interface DraftLine {
  itemId: string;
  qty: string;
  unitPrice: string;
}

export function PurchasingOrders({
  locale,
  initialRequests,
  initialOrders,
  suppliers,
  items,
  incoterms,
  canCreate,
  canApprove,
  initialChainDocId,
}: {
  locale: Locale;
  initialRequests: readonly PurchaseRequestRow[];
  initialOrders: readonly PurchaseOrderRow[];
  suppliers: readonly PartnerRow[];
  items: readonly ItemRow[];
  incoterms: readonly TradeIncotermRow[];
  canCreate: boolean;
  canApprove: boolean;
  /** PHASE-052 (W-48 — T-12): the ?doc= landing's own chain view (the
   * engine's docDetailPath law points the assignee here — the timeline
   * Card renders for the linked document when the param carries it). */
  initialChainDocId?: string | null;
}): JSX.Element {
  const d = getDictionary(locale);
  const router = useRouter();
  const [requests] = useState<readonly PurchaseRequestRow[]>(initialRequests);
  const [orders, setOrders] = useState<readonly PurchaseOrderRow[]>(initialOrders);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [mode, setMode] = useState<"request" | "order">("order");
  // PHASE-052 (W-48 — T-12, PP-17): the PO chain view — the ?doc= landing
  // or the register's own rowAction opens the timeline Card (the engine's
  // docDetailPath law lands the assignee here).
  const [chainDocId, setChainDocId] = useState<string | null>(initialChainDocId ?? null);

  // Shared form state.
  const [supplierId, setSupplierId] = useState("");
  const [orderDate, setOrderDate] = useState(new Date().toISOString().slice(0, 10));
  const [expectedDate, setExpectedDate] = useState("");
  const [neededBy, setNeededBy] = useState("");
  // PHASE-051 (W-39 — T-14, D-17): the incoterm selection rides the ORDER
  // create form (BR-106's mandate is enforced at the order's own posting —
  // the server-side gate; the selector renders the risk-hint matrix at
  // selection time VERBATIM, the API's own output).
  const [incotermCode, setIncotermCode] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([{ itemId: "", qty: "", unitPrice: "" }]);

  // WEB-036 (PHASE-036): the purchase-order custom-field surface (session
  // route; silent on failure) — rides the ORDER create form only (purchase
  // requests are not a registered custom-field entity); the epoch remounts a
  // fresh surface after each successful create.
  const [fieldDefinitions, setFieldDefinitions] = useState<readonly CustomFieldDefinitionRow[]>([]);
  const [customPayload, setCustomPayload] = useState<Record<string, unknown> | null>(null);
  const [surfaceEpoch, setSurfaceEpoch] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void (async (): Promise<void> => {
      const surface = await bffFetch<readonly CustomFieldDefinitionRow[]>(
        "configuration/custom-fields/surface?entityType=purchase_orders",
      );
      if (!cancelled && surface.ok) {
        setFieldDefinitions(surface.data);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const supplierNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const supplier of suppliers) {
      map.set(supplier.id, localizedName(supplier.name, supplier.nameAr, locale));
    }
    return map;
  }, [suppliers, locale]);

  // PHASE-062 (W-224 — T-18; R-14): the paste-from-Excel spec — the
  // PO grid's OWN machinery (QTY_RE/PRICE_RE + the item picker's own
  // options) — never a bypass.
  const pasteSpec: PasteGridSpec<DraftLine> = useMemo(
    () => ({
      fields: {
        itemId: {
          label: d.purchasingItem,
          kind: "option",
          required: true,
          options: items.map((item) => ({ value: item.id, label: item.sku })),
        },
        qty: { label: d.purchasingQty, kind: "decimal", required: true, pattern: QTY_RE },
        unitPrice: { label: d.purchasingUnitPrice, kind: "decimal", required: true, pattern: PRICE_RE },
      },
      makeLine: (cells) => ({
        itemId: cells.itemId ?? "",
        qty: cells.qty ?? "",
        unitPrice: cells.unitPrice ?? "",
      }),
    }),
    [d, items],
  );

  const suppliersOnly = useMemo(
    () => suppliers.filter((p) => p.kind === "SUPPLIER" || p.kind === "BOTH"),
    [suppliers],
  );

  async function call<T>(
    key: string,
    fn: () => Promise<{ ok: boolean; data?: T; error?: { code: string; message: string }; retryAfterSeconds?: number }>,
  ): Promise<T | undefined> {
    setBusy(key);
    setError(null);
    setNotice(null);
    const result = await fn();
    setBusy(null);
    if (!result.ok) {
      setError(localizedPurchasingError(d, result.error ?? { code: "NETWORK_ERROR", message: "" }, result.retryAfterSeconds));
      return undefined;
    }
    router.refresh();
    return result.data;
  }

  async function submitRequest(): Promise<void> {
    if (!DATE_RE.test(neededBy) || lines.length === 0 || lines.some((l) => l.itemId === "" || !QTY_RE.test(l.qty))) {
      setError(d.errorsValidation);
      return;
    }
    const created = await call<PurchaseRequestRow>("request", () =>
      bffFetch<PurchaseRequestRow>("purchasing/purchase-requests", {
        method: "POST",
        body: {
          neededBy,
          note: null,
          lines: lines.map((l) => ({ itemId: l.itemId, qty: l.qty })),
        },
      }),
    );
    if (created !== undefined) {
      setNotice(d.purchasingNoticeCreated);
      setLines([{ itemId: "", qty: "", unitPrice: "" }]);
    }
  }

  async function submitOrder(): Promise<void> {
    if (
      supplierId === "" ||
      !DATE_RE.test(orderDate) ||
      lines.length === 0 ||
      lines.some((l) => l.itemId === "" || !QTY_RE.test(l.qty) || !PRICE_RE.test(l.unitPrice))
    ) {
      setError(d.errorsValidation);
      return;
    }
    const created = await call<PurchaseOrderRow>("order", () =>
      bffFetch<PurchaseOrderRow>("purchasing/purchase-orders", {
        method: "POST",
        body: {
          supplierId,
          orderDate,
          expectedDate: expectedDate === "" ? null : expectedDate,
          currencyCode: "SAR",
          // PHASE-051 (W-39 — T-14): the incoterm rides the create body when
          // picked (BR-106's gate reads it at the posting — the typed
          // ORDER_INCOTERM_REQUIRED refusal names the order when the trade
          // flag demands it and the selection is absent).
          ...(incotermCode !== "" ? { incotermCode } : {}),
          lines: lines.map((l) => ({ itemId: l.itemId, qty: l.qty, unitPrice: l.unitPrice })),
          ...(customPayload !== null && Object.keys(customPayload).length > 0
            ? { customFields: customPayload }
            : {}),
        },
      }),
    );
    if (created !== undefined) {
      setNotice(d.purchasingNoticeCreated);
      setOrders((rows) => [created, ...rows]);
      setLines([{ itemId: "", qty: "", unitPrice: "" }]);
      setCustomPayload(null);
      setSurfaceEpoch((epoch) => epoch + 1);
    }
  }

  async function orderAction(id: string, action: "submit" | "approve" | "issue" | "close" | "cancel"): Promise<void> {
    await call<PurchaseOrderRow>(`${action}-${id}`, () =>
      bffFetch<PurchaseOrderRow>(`purchasing/purchase-orders/${id}/${action}`, {
        method: "POST",
        body: action === "cancel" ? { reason: "UI cancel" } : {},
      }),
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {error !== null && <ErrorNotice>{error}</ErrorNotice>}
      {notice !== null && <SuccessNotice>{notice}</SuccessNotice>}

      {canCreate && (
        <Card title={mode === "request" ? d.purchasingNewRequest : d.purchasingNewOrder}>
          <div className="mb-4 flex gap-2">
            <Button variant={mode === "request" ? "primary" : "secondary"} onClick={() => setMode("request")}>
              {d.purchasingRequestsSection}
            </Button>
            <Button variant={mode === "order" ? "primary" : "secondary"} onClick={() => setMode("order")}>
              {d.purchasingOrdersSection}
            </Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {mode === "order" && (
              <Select
                label={d.purchasingSupplier}
                value={supplierId}
                onValueChange={setSupplierId}
                options={[
                  { value: "", label: d.purchasingSelectSupplier },
                  ...suppliersOnly.map((s) => ({ value: s.id, label: supplierNameById.get(s.id) ?? s.code })),
                ]}
              />
            )}
            {mode === "order" && (
              <IncotermSelector
                locale={locale}
                incoterms={incoterms}
                value={incotermCode}
                onValueChange={setIncotermCode}
              />
            )}
            {mode === "request" ? (
              <DatePicker
                label={d.purchasingNeededBy}
                value={neededBy}
                onSelect={setNeededBy}
                locale={locale}
                />
            ) : (
              <>
                <DatePicker
                  label={d.purchasingOrderDate}
                  value={orderDate}
                  onSelect={setOrderDate}
                  locale={locale}
                  />
                <DatePicker
                  label={d.purchasingExpectedDate}
                  value={expectedDate}
                  onSelect={setExpectedDate}
                  locale={locale}
                  />
              </>
            )}
          </div>
          <div className="mt-4 space-y-3">
            {lines.map((line, index) => (
              <div key={index} className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr_auto]">
                <Select
                  label={index === 0 ? d.purchasingItem : undefined}
                  value={line.itemId}
                  onValueChange={(value) =>
                    setLines((rows) => rows.map((r, i) => (i === index ? { ...r, itemId: value } : r)))
                  }
                  options={[
                    { value: "", label: d.purchasingItem },
                    ...items.map((item) => ({ value: item.id, label: item.sku })),
                  ]}
                />
                <Input
                  label={index === 0 ? d.purchasingQty : undefined}
                  value={line.qty}
                  onValueChange={(value) =>
                    setLines((rows) => rows.map((r, i) => (i === index ? { ...r, qty: value } : r)))
                  }
                  inputMode="decimal"
                />
                {mode === "order" && (
                  <Input
                    label={index === 0 ? d.purchasingUnitPrice : undefined}
                    value={line.unitPrice}
                    onValueChange={(value) => setLines((rows) => rows.map((r, i) => (i === index ? { ...r, unitPrice: value} : r)))
                    }
                    inputMode="decimal"
                  />
                )}
                <div className="flex items-end">
                  {lines.length > 1 && (
                    <Button
                      variant="secondary"
                      onClick={() => setLines((rows) => rows.filter((_, i) => i !== index))}
                    >
                      {d.purchasingRemoveLine}
                    </Button>
                  )}
                </div>
              </div>
            ))}
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" onClick={() => setLines((rows) => [...rows, { itemId: "", qty: "", unitPrice: "" }])}>
                {d.purchasingAddLine}
              </Button>
              <Button variant="secondary" onClick={() => setPasteOpen(true)}>
                {d.pasteFromExcel}
              </Button>
            </div>
          </div>
          <GridPasteDialog
            locale={locale}
            open={pasteOpen}
            onClose={() => setPasteOpen(false)}
            spec={pasteSpec}
            onApply={(outcome) => {
              setLines((rows) => [...rows, ...outcome.accepted]);
              setNotice(d.pasteNoticeApplied.replace("{count}", String(outcome.accepted.length)));
            }}
          />
          {mode === "order" && (
            <div className="mt-4">
              <CustomFieldSurface
                key={surfaceEpoch}
                locale={locale}
                entityType="purchase_orders"
                definitions={fieldDefinitions}
                values={{}}
                onChange={setCustomPayload}
              />
            </div>
          )}
          <div className="mt-4">
            <Button
              disabled={busy !== null}
              onClick={() => (mode === "request" ? void submitRequest() : void submitOrder())}
            >
              {busy === mode ? d.loading : d.commonSave}
            </Button>
          </div>
        </Card>
      )}

      <Card title={d.purchasingOrdersSection}>
        <DataTable
          columns={[
            {
              id: "no",
              header: activeLocaleHeader(d.purchasingOrderNo),
              accessor: (row: PurchaseOrderRow) => row.orderNo ?? "—",
              mono: true,
              render: (row: PurchaseOrderRow) => (
                <span className="font-mono text-sm" dir="ltr">{row.orderNo ?? "—"}</span>
              ),
            },
            {
              id: "supplier",
              header: activeLocaleHeader(d.purchasingSupplier),
              accessor: (row: PurchaseOrderRow) => supplierNameById.get(row.supplierId) ?? row.supplierId,
            },
            {
              id: "date",
              header: activeLocaleHeader(d.purchasingOrderDate),
              accessor: (row: PurchaseOrderRow) => row.orderDate,
            },
            {
              id: "gross",
              header: activeLocaleHeader(d.purchasingTotalGross),
              accessor: (row: PurchaseOrderRow) => row.totalGross,
              render: (row: PurchaseOrderRow) => (
                <span className="font-mono text-sm" dir="ltr">{row.totalGross}</span>
              ),
            },
            {
              id: "status",
              header: activeLocaleHeader(d.purchasingStatus),
              accessor: (row: PurchaseOrderRow) => row.status,
              render: (row: PurchaseOrderRow) => purchasingStatusLabel(d, row.status),
            },
          ]}
          rows={[...orders]}
          rowKey={(row) => row.id}
          rowActions={
            canApprove || canCreate
              ? [
                  {
                    id: "submit",
                    label: d.purchasingSubmit,
                    onSelect: (row: PurchaseOrderRow) => {
                      if (row.status !== "DRAFT") return;
                      void orderAction(row.id, "submit");
                    },
                  },
                  {
                    id: "approve",
                    label: d.purchasingApprove,
                    onSelect: (row: PurchaseOrderRow) => {
                      if (row.status !== "PENDING_APPROVAL") return;
                      void orderAction(row.id, "approve");
                    },
                  },
                  {
                    id: "issue",
                    label: d.purchasingIssue,
                    onSelect: (row: PurchaseOrderRow) => {
                      if (row.status !== "APPROVED") return;
                      void orderAction(row.id, "issue");
                    },
                  },
                  {
                    id: "close",
                    label: d.purchasingClose,
                    onSelect: (row: PurchaseOrderRow) => {
                      if (row.status !== "ISSUED") return;
                      void orderAction(row.id, "close");
                    },
                  },
                  {
                    id: "chain",
                    label: d.workflowTimelineTitle,
                    onSelect: (row: PurchaseOrderRow) => {
                      setChainDocId(row.id);
                    },
                  },
                ]
              : [
                  {
                    id: "chain",
                    label: d.workflowTimelineTitle,
                    onSelect: (row: PurchaseOrderRow) => {
                      setChainDocId(row.id);
                    },
                  },
                ]
          }
          empty={{ title: d.purchasingEmpty }}
        />
      </Card>

      {/* PHASE-052 (W-48 — T-12, PP-17): the PO chain view — the timeline
       * Card (the read gates on workflow.history.view at the API; the
       * unentitled reader takes the typed refusal, the unbound document
       * its honest no-chain notice). */}
      {chainDocId !== null ? (
        <WorkflowTimeline locale={locale} triggerEntity="purchase_order" documentId={chainDocId} />
      ) : null}

      <Card title={d.purchasingRequestsSection}>
        <DataTable
          columns={[
            {
              id: "no",
              header: activeLocaleHeader(d.purchasingRequestNo),
              accessor: (row: PurchaseRequestRow) => row.requestNo ?? "—",
              mono: true,
            },
            {
              id: "needed",
              header: activeLocaleHeader(d.purchasingNeededBy),
              accessor: (row: PurchaseRequestRow) => row.neededBy ?? "—",
            },
            {
              id: "status",
              header: activeLocaleHeader(d.purchasingStatus),
              accessor: (row: PurchaseRequestRow) => row.status,
              render: (row: PurchaseRequestRow) => purchasingStatusLabel(d, row.status),
            },
          ]}
          rows={[...requests]}
          rowKey={(row) => row.id}
          rowActions={
            canApprove
              ? [
                  {
                    id: "req-submit",
                    label: d.purchasingSubmit,
                    onSelect: (row: PurchaseRequestRow) => {
                      if (row.status !== "DRAFT") return;
                      void call<PurchaseRequestRow>(`req-submit-${row.id}`, () =>
                        bffFetch<PurchaseRequestRow>(`purchasing/purchase-requests/${row.id}/submit`, {
                          method: "POST",
                          body: {},
                        }),
                      );
                    },
                  },
                  {
                    id: "req-approve",
                    label: d.purchasingApprove,
                    onSelect: (row: PurchaseRequestRow) => {
                      if (row.status !== "PENDING_APPROVAL") return;
                      void call<PurchaseRequestRow>(`req-approve-${row.id}`, () =>
                        bffFetch<PurchaseRequestRow>(`purchasing/purchase-requests/${row.id}/approve`, {
                          method: "POST",
                          body: {},
                        }),
                      );
                    },
                  },
                ]
              : []
          }
          empty={{ title: d.purchasingEmpty }}
        />
      </Card>
    </div>
  );
}
