"use client";

/**
 * T13-UI (PHASE-012) — sales-invoice workspace (transaction-entry archetype):
 * create CASH/CREDIT invoices (item or account lines, per-line tax code),
 * submit → approve (the BR-001 credit decision rides the row's creditCheck
 * jsonb — BLOCK shows the override checkbox, gated by
 * sales.credit_check.override server-side) → post (G-01/G-02 + G-03 when
 * with-goods). Print stays honestly disabled until PHASE-013 (§7).
 */
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { JSX } from "react";

import { Badge, Button, Checkbox, DataTable, DatePicker, Input, Select } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  AccountRow,
  BranchRow,
  CashAccountRow,
  CustomFieldDefinitionRow,
  ItemRow,
  PartnerRow,
  SalesInvoiceRow,
  TaxCodeRow,
} from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import type { CalendarPreference } from "../lib/hijri-calendar";
import { formatNumerals, type NumeralsPreference } from "../lib/numerals";
import { localizedName, localizedSalesError, salesStatusLabel } from "../lib/messages";
import type { PasteGridSpec } from "../lib/grid-paste";
import { Card } from "./card";
import { CustomFieldSurface } from "./custom-field-surface";
import { DualDate } from "./dual-date";
import { ErrorNotice, SuccessNotice } from "./notices";
import { GridPasteDialog } from "./grid-paste-dialog";
import { WorklistCalendar, WorklistViewToggle } from "./worklist-calendar";
import { activeLocaleHeader } from "./table-header";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const QTY_RE = /^\d+(\.\d{1,6})?$/;
const PRICE_RE = /^\d+(\.\d{1,6})?$/;
const MONEY_RE = /^\d+(\.\d{1,4})?$/;
const RATE_RE = /^\d+(\.\d{1,8})?$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface DraftLine {
  itemId: string;
  accountId: string;
  qty: string;
  unitPrice: string;
  discount: string;
  taxCodeId: string;
}

const EMPTY_LINE: DraftLine = { itemId: "", accountId: "", qty: "", unitPrice: "", discount: "", taxCodeId: "" };

/** BR-001 decision chip (ALLOW/WARN/BLOCK) — semantic tokens per posture. */
function CreditDecisionChip({
  decision,
  allowLabel,
  warnLabel,
  blockLabel,
}: {
  decision: string;
  allowLabel: string;
  warnLabel: string;
  blockLabel: string;
}): JSX.Element {
  const style =
    decision === "BLOCK"
      ? "border-danger-border bg-danger-bg text-danger-text"
      : decision === "WARN"
        ? "border-warning-border bg-warning-bg text-warning-text"
        : "border-success-border bg-success-bg text-success-text";
  const label = decision === "BLOCK" ? blockLabel : decision === "WARN" ? warnLabel : allowLabel;
  return (
    <span className={`inline-flex w-fit items-center gap-1 rounded-sm border px-1.5 py-0.5 text-xs leading-4 ${style}`}>
      {label}
    </span>
  );
}

export function SalesInvoices({
  locale,
  initialInvoices,
  customers,
  items,
  revenueAccounts,
  taxCodes,
  cashAccounts,
  branches,
  baseCurrency,
  canCreate,
  canApprove,
  canOverrideCredit,
  canPost,
  calendar,
  numerals,
}: {
  locale: Locale;
  initialInvoices: readonly SalesInvoiceRow[];
  customers: readonly PartnerRow[];
  items: readonly ItemRow[];
  revenueAccounts: readonly AccountRow[];
  taxCodes: readonly TaxCodeRow[];
  cashAccounts: readonly CashAccountRow[];
  branches: readonly BranchRow[];
  baseCurrency: string;
  canCreate: boolean;
  canApprove: boolean;
  canOverrideCredit: boolean;
  canPost: boolean;
  /** PHASE-063 (W-232 — T-02, D-02): the calendar rendering preference
   * (the page resolves the flag-gated effective preference; the DEFAULT
   * 'gregorian' keeps an un-wired embed byte-identical to today — the
   * fail-closed floor). */
  calendar?: CalendarPreference;
  /** PHASE-063 (W-243 — T-13, OA-01; D-10): the per-user numerals
   * rendering preference (the 062-stored flag the page resolves
   * through resolveNumeralsPreference) — the LIST's money cells
   * render through formatNumerals; the DEFAULT 'western' keeps an
   * un-wired embed byte-identical to today (the column's own
   * DEFAULT; the fail-ASCII floor). */
  numerals?: NumeralsPreference;
}): JSX.Element {
  const d = getDictionary(locale);
  const router = useRouter();
  const [invoices, setInvoices] = useState<readonly SalesInvoiceRow[]>(initialInvoices);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  // PHASE-062 (W-224 — T-18; R-12): the due-dates calendar toggle.
  const [listMode, setListMode] = useState<"table" | "calendar">("table");
  const [busy, setBusy] = useState<string | null>(null);

  const [branchId, setBranchId] = useState("");
  const [kind, setKind] = useState<"CASH" | "CREDIT">("CREDIT");
  const [customerId, setCustomerId] = useState("");
  const [cashAccountId, setCashAccountId] = useState("");
  const [deliveryId, setDeliveryId] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState("");
  const [currencyCode, setCurrencyCode] = useState(baseCurrency === "" ? "SAR" : baseCurrency);
  const [exchangeRate, setExchangeRate] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([{ ...EMPTY_LINE }]);

  // Inline prompts: approve (credit-override checkbox) + cancel-with-reason.
  const [approveId, setApproveId] = useState<string | null>(null);
  const [overrideCredit, setOverrideCredit] = useState(false);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  // WEB-036 (PHASE-036): the sales-invoice custom-field surface (session
  // route; silent on failure) — rides the create form; the epoch remounts a
  // fresh surface after each successful create (inputs clear with the lines).
  const [fieldDefinitions, setFieldDefinitions] = useState<readonly CustomFieldDefinitionRow[]>([]);
  const [customPayload, setCustomPayload] = useState<Record<string, unknown> | null>(null);
  const [surfaceEpoch, setSurfaceEpoch] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void (async (): Promise<void> => {
      const surface = await bffFetch<readonly CustomFieldDefinitionRow[]>(
        "configuration/custom-fields/surface?entityType=sales_invoices",
      );
      if (!cancelled && surface.ok) {
        setFieldDefinitions(surface.data);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const customerNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const customer of customers) {
      map.set(customer.id, localizedName(customer.name, customer.nameAr, locale));
    }
    return map;
  }, [customers, locale]);

  const customersOnly = useMemo(
    () => customers.filter((p) => p.kind === "CUSTOMER" || p.kind === "BOTH"),
    [customers],
  );
  const activeBranches = useMemo(() => branches.filter((b) => b.isActive), [branches]);
  const activeCashAccounts = useMemo(
    () => cashAccounts.filter((a) => a.status === "ACTIVE"),
    [cashAccounts],
  );

  const effectiveCurrency = currencyCode.trim().toUpperCase();
  const isForeign = effectiveCurrency !== baseCurrency;

  // PHASE-062 (W-224 — T-18; R-14): the paste-from-Excel spec — the
  // grid's OWN validation machinery re-used verbatim (QTY_RE/PRICE_RE/
  // MONEY_RE + the picker's own options; the either/or item-account
  // law is the create() floor's own shape) — never a bypass.
  const pasteSpec: PasteGridSpec<DraftLine> = useMemo(
    () => ({
      fields: {
        itemId: {
          label: d.salesItem,
          kind: "option",
          required: false,
          options: items.map((item) => ({ value: item.id, label: item.sku })),
        },
        accountId: {
          label: d.salesAccount,
          kind: "option",
          required: false,
          options: revenueAccounts.map((a) => ({
            value: a.id,
            label: `${a.code} · ${localizedName(a.name, a.nameAr, locale)}`,
          })),
        },
        qty: { label: d.salesQty, kind: "decimal", required: true, pattern: QTY_RE },
        unitPrice: { label: d.salesUnitPrice, kind: "decimal", required: true, pattern: PRICE_RE },
        discount: { label: d.salesDiscount, kind: "decimal", required: false, pattern: MONEY_RE },
        taxCodeId: {
          label: d.salesTaxCode,
          kind: "option",
          required: false,
          options: taxCodes.map((code) => ({ value: code.id, label: code.code })),
        },
      },
      rowValidator: (cells) => {
        const hasItem = cells.itemId !== undefined && cells.itemId !== "";
        const hasAccount = cells.accountId !== undefined && cells.accountId !== "";
        return hasItem === hasAccount ? "item-or-account" : null;
      },
      makeLine: (cells) => ({
        itemId: cells.itemId ?? "",
        accountId: cells.accountId ?? "",
        qty: cells.qty ?? "",
        unitPrice: cells.unitPrice ?? "",
        discount: cells.discount ?? "",
        taxCodeId: cells.taxCodeId ?? "",
      }),
    }),
    [d, items, revenueAccounts, taxCodes, locale],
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
      setError(localizedSalesError(d, result.error ?? { code: "NETWORK_ERROR", message: "" }, result.retryAfterSeconds));
      return undefined;
    }
    router.refresh();
    return result.data;
  }

  async function create(): Promise<void> {
    const headerReady =
      branchId !== "" &&
      customerId !== "" &&
      DATE_RE.test(invoiceDate) &&
      (dueDate === "" || DATE_RE.test(dueDate)) &&
      effectiveCurrency.length === 3 &&
      (!isForeign || (exchangeRate !== "" && RATE_RE.test(exchangeRate))) &&
      (kind !== "CASH" || cashAccountId !== "");
    const flowOptionalOk =
      (deliveryId.trim() === "" || UUID_RE.test(deliveryId.trim())) &&
      (warehouseId.trim() === "" || UUID_RE.test(warehouseId.trim()));
    if (
      !headerReady ||
      !flowOptionalOk ||
      lines.length === 0 ||
      lines.some(
        (l) =>
          (l.itemId === "") === (l.accountId === "") ||
          !QTY_RE.test(l.qty) ||
          !PRICE_RE.test(l.unitPrice) ||
          (l.discount !== "" && !MONEY_RE.test(l.discount)),
      )
    ) {
      setError(d.errorsValidation);
      return;
    }
    const created = await call<SalesInvoiceRow>("create", () =>
      bffFetch<SalesInvoiceRow>("sales/sales-invoices", {
        method: "POST",
        body: {
          branchId,
          kind,
          customerId,
          invoiceDate,
          dueDate: dueDate === "" ? null : dueDate,
          currencyCode: effectiveCurrency,
          exchangeRate: exchangeRate === "" ? null : exchangeRate,
          deliveryId: deliveryId.trim() === "" ? null : deliveryId.trim(),
          warehouseId: warehouseId.trim() === "" ? null : warehouseId.trim(),
          cashAccountId: kind === "CASH" ? cashAccountId : null,
          lines: lines.map((l) => ({
            itemId: l.itemId === "" ? null : l.itemId,
            accountId: l.accountId === "" ? null : l.accountId,
            qty: l.qty,
            unitPrice: l.unitPrice,
            discountAmount: l.discount === "" ? null : l.discount,
            taxCodeId: l.taxCodeId === "" ? null : l.taxCodeId,
          })),
          ...(customPayload !== null && Object.keys(customPayload).length > 0
            ? { customFields: customPayload }
            : {}),
        },
      }),
    );
    if (created !== undefined) {
      setInvoices((rows) => [created, ...rows]);
      setNotice(d.salesNoticeCreated);
      setLines([{ ...EMPTY_LINE }]);
      setCustomPayload(null);
      setSurfaceEpoch((epoch) => epoch + 1);
    }
  }

  async function action(id: string, act: "submit" | "post"): Promise<void> {
    const updated = await call<SalesInvoiceRow>(`${act}-${id}`, () =>
      bffFetch<SalesInvoiceRow>(`sales/sales-invoices/${id}/${act}`, {
        method: "POST",
        body: {},
      }),
    );
    if (updated !== undefined) {
      setInvoices((rows) => rows.map((row) => (row.id === id ? updated : row)));
      if (act === "post") {
        setNotice(d.salesNoticePosted);
      }
    }
  }

  /** PHASE-062 (W-214 — T-06, FD-08/PP-19): THE COPY-AS-TEMPLATE ACT —
   * the source invoice's line draft copied server-side into a NEW
   * DRAFT (the one-shot links drop server-side — deliveryId/delivery-
   * LineId/serialIds — never a posted-row mutation); the copy joins
   * the list as its own DRAFT row ready for the edits. */
  async function duplicate(id: string): Promise<void> {
    const copy = await call<SalesInvoiceRow>(`duplicate-${id}`, () =>
      bffFetch<SalesInvoiceRow>(`sales/sales-invoices/${id}/duplicate`, {
        method: "POST",
        body: {},
      }),
    );
    if (copy !== undefined) {
      setInvoices((rows) => [copy, ...rows]);
      setNotice(d.salesNoticeDuplicated);
    }
  }

  async function approve(id: string, override: boolean): Promise<void> {
    const updated = await call<SalesInvoiceRow>(`approve-${id}`, () =>
      bffFetch<SalesInvoiceRow>(`sales/sales-invoices/${id}/approve`, {
        method: "POST",
        body: override ? { override: true } : {},
      }),
    );
    if (updated !== undefined) {
      setInvoices((rows) => rows.map((row) => (row.id === id ? updated : row)));
      setApproveId(null);
      setOverrideCredit(false);
    }
  }

  async function confirmCancel(): Promise<void> {
    if (cancelId === null || cancelReason.trim() === "") {
      setError(d.errorsValidation);
      return;
    }
    const id = cancelId;
    const reason = cancelReason.trim();
    setCancelId(null);
    setCancelReason("");
    const updated = await call<SalesInvoiceRow>(`cancel-${id}`, () =>
      bffFetch<SalesInvoiceRow>(`sales/sales-invoices/${id}/cancel`, {
        method: "POST",
        body: { reason },
      }),
    );
    if (updated !== undefined) {
      setInvoices((rows) => rows.map((row) => (row.id === id ? updated : row)));
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {error !== null && <ErrorNotice>{error}</ErrorNotice>}
      {notice !== null && <SuccessNotice>{notice}</SuccessNotice>}

      {canCreate && (
        <Card title={d.salesNewInvoice}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Select
              label={d.salesKind}
              value={kind}
              onValueChange={(value) => setKind(value === "CASH" ? "CASH" : "CREDIT")}
              options={[
                { value: "CASH", label: d.salesKindCash },
                { value: "CREDIT", label: d.salesKindCredit },
              ]}
            />
            <Select
              label={d.salesBranch}
              value={branchId}
              onValueChange={setBranchId}
              options={[
                { value: "", label: d.salesSelectBranch },
                ...activeBranches.map((b) => ({ value: b.id, label: localizedName(b.name, b.nameAr, locale) })),
              ]}
            />
            <Select
              label={d.salesCustomer}
              value={customerId}
              onValueChange={setCustomerId}
              options={[
                { value: "", label: d.salesSelectCustomer },
                ...customersOnly.map((c) => ({ value: c.id, label: customerNameById.get(c.id) ?? c.code })),
              ]}
            />
            {kind === "CASH" && (
              <Select
                label={d.salesCashAccount}
                value={cashAccountId}
                onValueChange={setCashAccountId}
                options={[
                  { value: "", label: d.salesSelectCashAccount },
                  ...activeCashAccounts.map((a) => ({
                    value: a.id,
                    label: `${localizedName(a.name, a.nameAr, locale)} · ${a.currencyCode}`,
                  })),
                ]}
              />
            )}
            <DatePicker
              label={d.salesInvoiceDate}
              value={invoiceDate}
              onSelect={setInvoiceDate}
              locale={locale}
            />
            <DatePicker label={d.salesDueDate} value={dueDate} onSelect={setDueDate} locale={locale} />
            <Input
              label={d.salesCurrency}
              value={currencyCode}
              onValueChange={setCurrencyCode}
              hint={baseCurrency === "" ? undefined : `${d.salesCurrency}: ${baseCurrency}`}
              mono
              bidiIsolate
            />
            {isForeign && (
              <Input
                label={d.salesExchangeRate}
                value={exchangeRate}
                onValueChange={setExchangeRate}
                inputMode="decimal"
                mono
                bidiIsolate
              />
            )}
            <Input
              label={d.salesDelivery}
              value={deliveryId}
              onValueChange={setDeliveryId}
              mono
              bidiIsolate
            />
            <Input
              label={d.salesWarehouse}
              value={warehouseId}
              onValueChange={setWarehouseId}
              mono
              bidiIsolate
            />
          </div>
          <div className="mt-4 space-y-3">
            {lines.map((line, index) => (
              <div key={index} className="grid gap-3 sm:grid-cols-[1.5fr_1.5fr_1fr_1fr_1fr_1fr_auto]">
                <Select
                  label={index === 0 ? d.salesItem : undefined}
                  value={line.itemId}
                  onValueChange={(value) =>
                    setLines((rows) => rows.map((r, i) => (i === index ? { ...r, itemId: value, accountId: "" } : r)))
                  }
                  options={[
                    { value: "", label: d.salesItem },
                    ...items.map((item) => ({ value: item.id, label: item.sku })),
                  ]}
                />
                <Select
                  label={index === 0 ? d.salesAccount : undefined}
                  value={line.accountId}
                  onValueChange={(value) =>
                    setLines((rows) => rows.map((r, i) => (i === index ? { ...r, accountId: value, itemId: "" } : r)))
                  }
                  options={[
                    { value: "", label: "—" },
                    ...revenueAccounts.map((a) => ({ value: a.id, label: `${a.code} · ${localizedName(a.name, a.nameAr, locale)}` })),
                  ]}
                />
                <Input
                  label={index === 0 ? d.salesQty : undefined}
                  value={line.qty}
                  onValueChange={(value) => setLines((rows) => rows.map((r, i) => (i === index ? { ...r, qty: value } : r)))}
                  inputMode="decimal"
                />
                <Input
                  label={index === 0 ? d.salesUnitPrice : undefined}
                  value={line.unitPrice}
                  onValueChange={(value) =>
                    setLines((rows) => rows.map((r, i) => (i === index ? { ...r, unitPrice: value } : r)))
                  }
                  inputMode="decimal"
                />
                <Input
                  label={index === 0 ? d.salesDiscount : undefined}
                  value={line.discount}
                  onValueChange={(value) =>
                    setLines((rows) => rows.map((r, i) => (i === index ? { ...r, discount: value } : r)))
                  }
                  inputMode="decimal"
                />
                <Select
                  label={index === 0 ? d.salesTaxCode : undefined}
                  value={line.taxCodeId}
                  onValueChange={(value) => setLines((rows) => rows.map((r, i) => (i === index ? { ...r, taxCodeId: value } : r)))}
                  options={[
                    { value: "", label: "—" },
                    ...taxCodes.map((code) => ({ value: code.id, label: code.code })),
                  ]}
                />
                <div className="flex items-end">
                  {lines.length > 1 && (
                    <Button
                      variant="secondary"
                      onClick={() => setLines((rows) => rows.filter((_, i) => i !== index))}
                    >
                      {d.salesRemoveLine}
                    </Button>
                  )}
                </div>
              </div>
            ))}
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" onClick={() => setLines((rows) => [...rows, { ...EMPTY_LINE }])}>
                {d.salesAddLine}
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
          <div className="mt-4">
            <CustomFieldSurface
              key={surfaceEpoch}
              locale={locale}
              entityType="sales_invoices"
              definitions={fieldDefinitions}
              values={{}}
              onChange={setCustomPayload}
            />
          </div>
          <div className="mt-4">
            <Button disabled={busy !== null} onClick={() => void create()}>
              {busy === "create" ? d.loading : d.commonSave}
            </Button>
          </div>
        </Card>
      )}

      <Card
        title={d.salesInvoicesTitle}
        actions={
          <WorklistViewToggle
            mode={listMode}
            onModeChange={setListMode}
            labels={{ table: d.calendarListView, calendar: d.calendarViewLabel }}
          />
        }
      >
        {listMode === "table" ? (
        <DataTable
          columns={[
            {
              id: "no",
              header: activeLocaleHeader(d.salesInvoiceNo),
              accessor: (row: SalesInvoiceRow) => row.invoiceNo ?? "—",
              mono: true,
              render: (row: SalesInvoiceRow) => (
                <span className="font-mono text-sm" dir="ltr">{row.invoiceNo ?? "—"}</span>
              ),
            },
            {
              id: "kind",
              header: activeLocaleHeader(d.salesKind),
              accessor: (row: SalesInvoiceRow) => row.kind,
              render: (row: SalesInvoiceRow) => (
                <Badge tone="primary">{row.kind === "CASH" ? d.salesKindCash : d.salesKindCredit}</Badge>
              ),
            },
            {
              id: "customer",
              header: activeLocaleHeader(d.salesCustomer),
              accessor: (row: SalesInvoiceRow) => customerNameById.get(row.customerId) ?? row.customerId,
            },
            {
              id: "date",
              header: activeLocaleHeader(d.salesInvoiceDate),
              accessor: (row: SalesInvoiceRow) => row.invoiceDate,
              // PHASE-063 (W-232 — T-02): the dual-calendar date cell
              // (the sampled LIST surface — the invoice + due dates
              // render per the calendar preference).
              render: (row: SalesInvoiceRow) => (
                <DualDate iso={row.invoiceDate} calendar={calendar} locale={locale} />
              ),
            },
            {
              id: "due",
              header: activeLocaleHeader(d.salesDueDate),
              accessor: (row: SalesInvoiceRow) => row.dueDate,
              render: (row: SalesInvoiceRow) => (
                <DualDate iso={row.dueDate} calendar={calendar} locale={locale} />
              ),
            },
            {
              id: "net",
              header: activeLocaleHeader(d.salesTotalNet),
              accessor: (row: SalesInvoiceRow) => row.totalNet,
              // PHASE-063 (W-243 — T-13, OA-01): the LIST money cell
              // renders through the per-user numerals preference (the
              // 062-stored flag; 'western' the identity floor).
              render: (row: SalesInvoiceRow) => (
                <span className="font-mono text-sm" dir="ltr">{formatNumerals(row.totalNet, numerals ?? "western")}</span>
              ),
            },
            {
              id: "gross",
              header: activeLocaleHeader(d.salesTotalGross),
              accessor: (row: SalesInvoiceRow) => row.totalGross,
              render: (row: SalesInvoiceRow) => (
                <span className="font-mono text-sm" dir="ltr">{formatNumerals(row.totalGross, numerals ?? "western")}</span>
              ),
            },
            {
              id: "creditCheck",
              header: activeLocaleHeader(d.salesCreditCheck),
              accessor: (row: SalesInvoiceRow) => row.creditCheck?.decision ?? "—",
              render: (row: SalesInvoiceRow) =>
                row.creditCheck?.decision !== undefined && row.creditCheck.decision !== "" ? (
                  <CreditDecisionChip
                    decision={row.creditCheck.decision}
                    allowLabel={d.salesCreditAllow}
                    warnLabel={d.salesCreditWarn}
                    blockLabel={d.salesCreditBlock}
                  />
                ) : (
                  "—"
                ),
            },
            {
              id: "status",
              header: activeLocaleHeader(d.salesStatus),
              accessor: (row: SalesInvoiceRow) => row.status,
              render: (row: SalesInvoiceRow) => salesStatusLabel(d, row.status),
            },
          ]}
          rows={[...invoices]}
          rowKey={(row) => row.id}
          rowActions={[
            ...(canCreate
              ? [
                  {
                    id: "open",
                    label: d.commonOpen,
                    onSelect: (row: SalesInvoiceRow) => {
                      router.push(`/${locale}/sales/invoices/${row.id}`);
                    },
                  },
                  {
                    id: "duplicate",
                    label: d.salesDuplicateAction,
                    onSelect: (row: SalesInvoiceRow) => {
                      if (row.status === "POSTED" || row.status === "CANCELLED") return;
                      void duplicate(row.id);
                    },
                  },
                  {
                    id: "submit",
                    label: d.salesSubmit,
                    onSelect: (row: SalesInvoiceRow) => {
                      if (row.status !== "DRAFT") return;
                      void action(row.id, "submit");
                    },
                  },
                  {
                    id: "cancel",
                    label: d.salesCancel,
                    onSelect: (row: SalesInvoiceRow) => {
                      if (row.status === "POSTED" || row.status === "CANCELLED") return;
                      setError(null);
                      setNotice(null);
                      setApproveId(null);
                      setCancelReason("");
                      setCancelId(row.id);
                    },
                  },
                ]
              : []),
            ...(canApprove
              ? [
                  {
                    id: "approve",
                    label: d.salesApprove,
                    onSelect: (row: SalesInvoiceRow) => {
                      if (row.status !== "PENDING_APPROVAL") return;
                      setError(null);
                      setNotice(null);
                      setCancelId(null);
                      setOverrideCredit(false);
                      setApproveId(row.id);
                    },
                  },
                ]
              : []),
            ...(canPost
              ? [
                  {
                    id: "post",
                    label: d.salesPost,
                    onSelect: (row: SalesInvoiceRow) => {
                      if (row.status !== "APPROVED") return;
                      void action(row.id, "post");
                    },
                  },
                ]
              : []),
          ]}
          empty={{ title: d.salesEmpty }}
        />
        ) : (
          <WorklistCalendar
            locale={locale}
            rows={invoices}
            datesOf={(row) => [row.dueDate]}
            eventOf={(row) => ({
              main: row.invoiceNo ?? row.id.slice(0, 8),
              secondary: customerNameById.get(row.customerId),
              tone: row.status === "POSTED" ? "primary" : "warning",
              href: `/${locale}/sales/invoices/${row.id}`,
            })}
          />
        )}
        {/* §7 constraint: print/PDF arrives with PHASE-013 — honest disabled
            state, never a dead button that pretends. */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button variant="secondary" disabled>
            {d.salesPrint}
          </Button>
          <p className="text-xs text-muted-foreground">{d.salesPrintDisabled}</p>
        </div>
      </Card>

      {approveId !== null && (
        <Card title={`${d.salesApprove} · ${invoices.find((i) => i.id === approveId)?.invoiceNo ?? approveId.slice(0, 8)}`}>
          {canOverrideCredit && (
            <Checkbox
              label={d.salesOverrideCredit}
              checked={overrideCredit}
              onCheckedChange={(checked) => setOverrideCredit(checked === true)}
            />
          )}
          <div className="mt-4 flex gap-2">
            <Button
              disabled={busy !== null}
              onClick={() => void approve(approveId, overrideCredit && canOverrideCredit)}
            >
              {busy === `approve-${approveId}` ? d.loading : d.salesApprove}
            </Button>
            <Button
              variant="secondary"
              disabled={busy !== null}
              onClick={() => {
                setApproveId(null);
                setOverrideCredit(false);
              }}
            >
              {d.commonCancel}
            </Button>
          </div>
        </Card>
      )}

      {cancelId !== null && (
        <Card title={d.salesCancelReason}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label={d.salesCancelReason} value={cancelReason} onValueChange={setCancelReason} />
          </div>
          <div className="mt-4 flex gap-2">
            <Button
              disabled={busy !== null || cancelReason.trim() === ""}
              onClick={() => void confirmCancel()}
            >
              {busy !== null ? d.loading : d.salesCancel}
            </Button>
            <Button
              variant="secondary"
              disabled={busy !== null}
              onClick={() => {
                setCancelId(null);
                setCancelReason("");
              }}
            >
              {d.commonCancel}
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
