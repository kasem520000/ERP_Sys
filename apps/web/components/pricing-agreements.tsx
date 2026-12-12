"use client";

/**
 * PHASE-060 (W-180 — T-07, MASTER-PLAN D-08) — the price-agreements
 * console at /pricing/agreements: the contract price register (the
 * customer axis — the named partner OR the tier family, the window, the
 * qty bounds, the priority, the channel axis) + the create dialog + the
 * lifecycle actions (activate/cancel) + THE RESOLUTION PROBE (D-08's
 * full ladder with the trace — every layer's candidate + rejection
 * rendered verbatim; the API derives, the surface never recomputes).
 */
import { useMemo, useState } from "react";
import type { JSX } from "react";

import { Badge, Button, DatePicker, Dialog, Input } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  ItemRow,
  PartnerRow,
  PriceAgreementWireRow,
  PriceResolutionTraceStep,
  ResolvedPriceWireRow,
} from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { localizedApiError } from "../lib/messages";
import { ErrorNotice, SuccessNotice } from "./notices";

type Axis = "PARTNER" | "TIER";

// PHASE-060 (W-181 — T-08, D-09): the FORMULA layer joins the ladder's
// vocabulary — the probe console renders it through the same record.
const LAYER_LABELS: Record<PriceResolutionTraceStep["layer"], { ar: string; en: string }> = {
  AGREEMENT: { ar: "اتفاقية التعاقد", en: "Contract agreement" },
  CHANNEL_PRICE: { ar: "سعر القناة", en: "Channel price" },
  FORMULA: { ar: "معادلة التسعير", en: "Price formula" },
  CUSTOMER_LIST: { ar: "قائمة العميل", en: "Customer list" },
  TIER_LIST: { ar: "قائمة الشريحة", en: "Tier list" },
  BASE_PRICE: { ar: "السعر الأساسي", en: "Base price" },
};

export function PricingAgreementsConsole({
  locale,
  initialRows,
  partners,
  items,
  tiers,
}: {
  locale: Locale;
  initialRows: readonly PriceAgreementWireRow[];
  partners: readonly PartnerRow[];
  items: readonly ItemRow[];
  tiers: readonly { id: string; code: string; name: string }[];
}): JSX.Element {
  const d = getDictionary(locale);
  const [rows, setRows] = useState<readonly PriceAgreementWireRow[]>(initialRows);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // The create dialog.
  const [createOpen, setCreateOpen] = useState(false);
  const [axis, setAxis] = useState<Axis>("PARTNER");
  const [partnerId, setPartnerId] = useState("");
  const [tierId, setTierId] = useState("");
  const [agreementNo, setAgreementNo] = useState("");
  const [itemId, setItemId] = useState("");
  const [unitPrice, setUnitPrice] = useState("");
  const [validFrom, setValidFrom] = useState(new Date().toISOString().slice(0, 10));
  const [validTo, setValidTo] = useState("");
  const [minQty, setMinQty] = useState("1");
  const [maxQty, setMaxQty] = useState("");
  const [priority, setPriority] = useState("100");

  // The resolve probe.
  const [probeCustomer, setProbeCustomer] = useState("");
  const [probeItem, setProbeItem] = useState("");
  const [probeQty, setProbeQty] = useState("1");
  const [probeDate, setProbeDate] = useState(new Date().toISOString().slice(0, 10));
  const [resolved, setResolved] = useState<ResolvedPriceWireRow | null>(null);

  const partnerLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const partner of partners) {
      map.set(partner.id, `${partner.code} — ${locale === "ar" ? partner.nameAr ?? partner.name : partner.name}`);
    }
    return map;
  }, [partners, locale]);

  const itemLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of items) {
      map.set(item.id, `${item.sku} — ${locale === "ar" ? item.nameAr ?? item.name : item.name}`);
    }
    return map;
  }, [items, locale]);

  async function refresh(): Promise<void> {
    const result = await bffFetch<readonly PriceAgreementWireRow[]>("pricing/agreements?limit=200");
    if (result.ok) {
      setRows(result.data);
    }
  }

  async function create(): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    const body: Record<string, unknown> = {
      agreementNo,
      itemId,
      unitPrice,
      currencyCode: "SAR",
      validFrom,
      validTo: validTo === "" ? null : validTo,
      minQty,
      maxQty: maxQty === "" ? null : maxQty,
      priority: Number(priority),
      partnerId: axis === "PARTNER" ? partnerId : null,
      customerTierId: axis === "TIER" ? tierId : null,
      salesChannelId: null,
      note: null,
      noteAr: null,
    };
    const result = await bffFetch<PriceAgreementWireRow>("pricing/agreements", {
      method: "POST",
      body,
    });
    setBusy(false);
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setCreateOpen(false);
    setNotice(d.pricingAgreementCreatedNotice);
    await refresh();
  }

  async function lifecycle(id: string, action: "activate" | "cancel"): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    const result = await bffFetch<PriceAgreementWireRow>(`pricing/agreements/${id}/${action}`, {
      method: "POST",
      body: {},
    });
    setBusy(false);
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setNotice(action === "activate" ? d.pricingAgreementActivatedNotice : d.pricingAgreementCancelledNotice);
    await refresh();
  }

  async function resolve(): Promise<void> {
    setBusy(true);
    setError(null);
    setResolved(null);
    const params = new URLSearchParams({
      customerId: probeCustomer,
      itemId: probeItem,
      qty: probeQty,
      date: probeDate,
    });
    const result = await bffFetch<ResolvedPriceWireRow>(`pricing/agreements/resolve?${params.toString()}`);
    setBusy(false);
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setResolved(result.data);
  }

  const customers = partners.filter((partner) => partner.kind === "CUSTOMER" && partner.deletedAt === null);

  return (
    <section className="flex flex-col gap-6">
      {error !== null && <ErrorNotice>{error}</ErrorNotice>}
      {notice !== null && <SuccessNotice>{notice}</SuccessNotice>}

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{d.pricingAgreementTitle}</h2>
        <Button onClick={() => setCreateOpen(true)}>{d.pricingAgreementCreate}</Button>
      </div>

      {rows.length === 0 ? (
        <p className="text-muted-foreground text-sm">{d.pricingAgreementEmpty}</p>
      ) : (
        <div className="border rounded-lg overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr>
                <th className="p-2 text-start">{d.pricingAgreementNoLabel}</th>
                <th className="p-2 text-start">{d.pricingAgreementPartnerLabel}</th>
                <th className="p-2 text-start">{d.pricingAgreementItemLabel}</th>
                <th className="p-2 text-start">{d.pricingAgreementPriceLabel}</th>
                <th className="p-2 text-start">{d.pricingAgreementFromLabel}</th>
                <th className="p-2 text-start">{d.pricingAgreementPriorityLabel}</th>
                <th className="p-2 text-start"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t">
                  <td className="p-2 font-mono">{row.agreementNo}</td>
                  <td className="p-2">
                    {row.partnerId !== null
                      ? partnerLabelById.get(row.partnerId) ?? row.partnerId
                      : `${d.pricingAgreementTierLabel}: ${row.customerTierId}`}
                  </td>
                  <td className="p-2">{itemLabelById.get(row.itemId) ?? row.itemId}</td>
                  <td className="p-2 font-mono">{row.unitPrice}</td>
                  <td className="p-2 font-mono">
                    {row.validFrom}{row.validTo !== null ? ` → ${row.validTo}` : ""}
                  </td>
                  <td className="p-2 font-mono">{row.priority}</td>
                  <td className="p-2 flex items-center gap-2">
                    <Badge tone={row.status === "ACTIVE" ? "primary" : "neutral"}>
                      {row.status === "ACTIVE"
                        ? d.pricingAgreementActive
                        : row.status === "DRAFT"
                          ? d.pricingAgreementDraft
                          : d.pricingAgreementCancelled}
                    </Badge>
                    {row.status === "DRAFT" && (
                      <Button variant="secondary" disabled={busy} onClick={() => lifecycle(row.id, "activate")}>
                        {d.pricingAgreementActivate}
                      </Button>
                    )}
                    {(row.status === "DRAFT" || row.status === "ACTIVE") && (
                      <Button variant="secondary" disabled={busy} onClick={() => lifecycle(row.id, "cancel")}>
                        {d.pricingAgreementCancel}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* THE RESOLUTION PROBE — D-08's full ladder with the trace. */}
      <div className="border rounded-lg p-4 flex flex-col gap-3">
        <h3 className="font-medium">{d.pricingAgreementResolveTitle}</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="flex flex-col gap-1 text-sm">
            <span>{d.pricingAgreementPartnerLabel}</span>
            <select
              className="border rounded p-2 bg-background"
              value={probeCustomer}
              onChange={(event) => setProbeCustomer(event.target.value)}
            >
              <option value="">—</option>
              {customers.map((partner) => (
                <option key={partner.id} value={partner.id}>
                  {partnerLabelById.get(partner.id)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span>{d.pricingAgreementItemLabel}</span>
            <select
              className="border rounded p-2 bg-background"
              value={probeItem}
              onChange={(event) => setProbeItem(event.target.value)}
            >
              <option value="">—</option>
              {items.map((item) => (
                <option key={item.id} value={item.id}>
                  {itemLabelById.get(item.id)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span>{d.pricingAgreementResolveQtyLabel}</span>
            <Input value={probeQty} onValueChange={setProbeQty} inputMode="decimal" />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span>{d.pricingAgreementResolveDateLabel}</span>
            <DatePicker value={probeDate} onSelect={setProbeDate} locale={locale} />
          </label>
          <div className="flex items-end">
            <Button
              disabled={busy || probeCustomer === "" || probeItem === ""}
              onClick={resolve}
            >
              {d.pricingAgreementResolveRun}
            </Button>
          </div>
        </div>
        {resolved !== null && (
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium">
              {d.pricingAgreementResolvedPrice}: <span className="font-mono">{resolved.unitPrice}</span>
            </p>
            <div className="border rounded-lg overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50">
                  <tr>
                    <th className="p-2 text-start">{d.pricingAgreementTraceLayer}</th>
                    <th className="p-2 text-start"></th>
                    <th className="p-2 text-start">{d.pricingAgreementPriceLabel}</th>
                    <th className="p-2 text-start">{d.pricingAgreementTraceTitle}</th>
                  </tr>
                </thead>
                <tbody>
                  {resolved.trace.map((step, index) => (
                    <tr key={`${step.layer}-${index}`} className="border-t">
                      <td className="p-2">{LAYER_LABELS[step.layer][locale === "ar" ? "ar" : "en"]}</td>
                      <td className="p-2">
                        <Badge tone={step.outcome === "WIN" ? "primary" : "neutral"}>
                          {step.outcome === "WIN" ? d.pricingAgreementTraceWin : d.pricingAgreementTraceSkip}
                        </Badge>
                      </td>
                      <td className="p-2 font-mono">{step.unitPrice ?? "—"}</td>
                      <td className="p-2 text-muted-foreground">{step.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* The create dialog. */}
      <Dialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title={d.pricingAgreementCreateTitle}
      >
        <div className="flex flex-col gap-3 min-w-80">
          <p className="text-xs text-muted-foreground">{d.pricingAgreementAxisHint}</p>
          <label className="flex flex-col gap-1 text-sm">
            <span>{d.pricingAgreementNoLabel}</span>
            <Input value={agreementNo} onValueChange={setAgreementNo} />
          </label>
          <div className="grid grid-cols-2 gap-2">
            {(["PARTNER", "TIER"] as const).map((option) => (
              <Button
                key={option}
                variant={axis === option ? "primary" : "secondary"}
                onClick={() => setAxis(option)}
              >
                {option === "PARTNER" ? d.pricingAgreementPartnerLabel : d.pricingAgreementTierLabel}
              </Button>
            ))}
          </div>
          {axis === "PARTNER" ? (
            <label className="flex flex-col gap-1 text-sm">
              <span>{d.pricingAgreementPartnerLabel}</span>
              <select
                className="border rounded p-2 bg-background"
                value={partnerId}
                onChange={(event) => setPartnerId(event.target.value)}
              >
                <option value="">—</option>
                {customers.map((partner) => (
                  <option key={partner.id} value={partner.id}>
                    {partnerLabelById.get(partner.id)}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label className="flex flex-col gap-1 text-sm">
              <span>{d.pricingAgreementTierLabel}</span>
              <select
                className="border rounded p-2 bg-background"
                value={tierId}
                onChange={(event) => setTierId(event.target.value)}
              >
                <option value="">—</option>
                {tiers.map((tier) => (
                  <option key={tier.id} value={tier.id}>
                    {tier.code} — {tier.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="flex flex-col gap-1 text-sm">
            <span>{d.pricingAgreementItemLabel}</span>
            <select
              className="border rounded p-2 bg-background"
              value={itemId}
              onChange={(event) => setItemId(event.target.value)}
            >
              <option value="">—</option>
              {items.map((item) => (
                <option key={item.id} value={item.id}>
                  {itemLabelById.get(item.id)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span>{d.pricingAgreementPriceLabel}</span>
            <Input value={unitPrice} onValueChange={setUnitPrice} inputMode="decimal" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-sm">
              <span>{d.pricingAgreementFromLabel}</span>
              <DatePicker value={validFrom} onSelect={setValidFrom} locale={locale} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span>{d.pricingAgreementToLabel}</span>
              <DatePicker value={validTo === "" ? undefined : validTo} onSelect={setValidTo} locale={locale} />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-sm">
              <span>{d.pricingAgreementMinQtyLabel}</span>
              <Input value={minQty} onValueChange={setMinQty} inputMode="decimal" />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span>{d.pricingAgreementMaxQtyLabel}</span>
              <Input value={maxQty} onValueChange={setMaxQty} inputMode="decimal" />
            </label>
          </div>
          <label className="flex flex-col gap-1 text-sm">
            <span>{d.pricingAgreementPriorityLabel}</span>
            <Input value={priority} onValueChange={setPriority} inputMode="numeric" />
          </label>
          <Button
            disabled={
              busy ||
              agreementNo === "" ||
              itemId === "" ||
              unitPrice === "" ||
              validFrom === "" ||
              (axis === "PARTNER" ? partnerId === "" : tierId === "")
            }
            onClick={create}
          >
            {d.pricingAgreementCreateSubmit}
          </Button>
        </div>
      </Dialog>
    </section>
  );
}
