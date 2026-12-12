"use client";

/**
 * PHASE-060 (W-188 — T-15, MASTER-PLAN D-09) — the price-list
 * formula-rules console at /pricing/rules: the W-181 register surface
 * (the rules CRUD over the existing price lists — COST_PLUS_MARGIN with
 * the margin percent or FIXED_MARKUP with the markup amount + the
 * rounding rule NONE|UP|DOWN|NEAREST at the precision, the ordered
 * position, the soft active flag) + THE PREVIEW (the parity law's own
 * surface: the SAME derivation the resolution engine freezes into the
 * quote/order line — matched rule + cost + unit price, or the honest
 * unmatched reason).
 */
import { useMemo, useState } from "react";
import type { JSX } from "react";

import { Badge, Button, Dialog, Input, Select } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  ItemRow,
  PriceListRow,
  PriceRulePreviewWireRow,
  PriceRuleWireRow,
} from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { localizedApiError } from "../lib/messages";
import { ErrorNotice, SuccessNotice } from "./notices";

type RuleKind = "COST_PLUS_MARGIN" | "FIXED_MARKUP";
type Rounding = "NONE" | "UP" | "DOWN" | "NEAREST";

export function PriceRulesConsole({
  locale,
  initialRules,
  priceLists,
  items,
}: {
  locale: Locale;
  initialRules: readonly PriceRuleWireRow[];
  priceLists: readonly PriceListRow[];
  items: readonly ItemRow[];
}): JSX.Element {
  const d = getDictionary(locale);
  const [rows, setRows] = useState<readonly PriceRuleWireRow[]>(initialRules);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The list filter (the register reads per list).
  const [listFilter, setListFilter] = useState("");

  // The create dialog.
  const [createOpen, setCreateOpen] = useState(false);
  const [listId, setListId] = useState("");
  const [kind, setKind] = useState<RuleKind>("COST_PLUS_MARGIN");
  const [marginPercent, setMarginPercent] = useState("");
  const [markupAmount, setMarkupAmount] = useState("");
  const [rounding, setRounding] = useState<Rounding>("NONE");
  const [precision, setPrecision] = useState("2");
  const [position, setPosition] = useState("0");
  const [note, setNote] = useState("");

  // The preview dialog (the parity law's surface).
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewList, setPreviewList] = useState("");
  const [previewItem, setPreviewItem] = useState("");
  const [preview, setPreview] = useState<PriceRulePreviewWireRow | null>(null);

  const listLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const list of priceLists) {
      map.set(list.id, locale === "ar" && list.nameAr !== null ? list.nameAr : list.name);
    }
    return map;
  }, [priceLists, locale]);
  const itemLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of items) {
      map.set(item.id, `${item.sku} — ${item.name}`);
    }
    return map;
  }, [items]);

  const visible = useMemo(
    () => (listFilter === "" ? rows : rows.filter((row) => row.priceListId === listFilter)),
    [rows, listFilter],
  );

  async function refresh(): Promise<void> {
    const params = new URLSearchParams();
    if (listFilter !== "") params.set("priceListId", listFilter);
    const res = await bffFetch<readonly PriceRuleWireRow[]>(
      `pricing/rules?${params.toString()}`,
    );
    if (res.ok) setRows(res.data);
    else setError(localizedApiError(d, res.error));
  }

  async function submitCreate(): Promise<void> {
    setBusy(true);
    setError(null);
    const res = await bffFetch<PriceRuleWireRow>("pricing/rules", {
      method: "POST",
      body: {
        priceListId: listId,
        itemId: null,
        itemCategoryId: null,
        ruleKind: kind,
        marginPercent: kind === "COST_PLUS_MARGIN" ? marginPercent : null,
        markupAmount: kind === "FIXED_MARKUP" ? markupAmount : null,
        rounding,
        roundingPrecision: Number(precision),
        position: Number(position),
        note: note === "" ? null : note,
        noteAr: null,
      },
    });
    setBusy(false);
    if (!res.ok) {
      setError(localizedApiError(d, res.error));
      return;
    }
    setCreateOpen(false);
    setMarginPercent("");
    setMarkupAmount("");
    setNote("");
    setNotice(d.pricingRuleCreatedNotice);
    await refresh();
  }

  async function toggleActive(row: PriceRuleWireRow): Promise<void> {
    setBusy(true);
    setError(null);
    const res = await bffFetch<PriceRuleWireRow>(`pricing/rules/${row.id}/${row.isActive ? "deactivate" : "activate"}`, {
      method: "POST",
      body: {},
    });
    setBusy(false);
    if (!res.ok) {
      setError(localizedApiError(d, res.error));
      return;
    }
    setNotice(row.isActive ? d.pricingRuleDeactivatedNotice : d.pricingRuleActivatedNotice);
    await refresh();
  }

  async function submitPreview(): Promise<void> {
    setBusy(true);
    setError(null);
    setPreview(null);
    const params = new URLSearchParams({ priceListId: previewList, itemId: previewItem });
    const res = await bffFetch<PriceRulePreviewWireRow>(`pricing/rules/preview?${params.toString()}`);
    setBusy(false);
    if (!res.ok) {
      setError(localizedApiError(d, res.error));
      return;
    }
    setPreview(res.data);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">{d.pricingRuleTitle}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            label={d.pricingRuleListLabel}
            value={listFilter}
            onValueChange={(value) => {
              setListFilter(value);
            }}
            options={[
              { value: "", label: d.pricingRuleAllLists },
              ...priceLists.map((list) => ({
                value: list.id,
                label: listLabelById.get(list.id) ?? list.name,
              })),
            ]}
          />
          <Button
            disabled={busy}
            onClick={() => {
              setPreviewOpen(true);
              setPreview(null);
            }}
          >
            {d.pricingRulePreview}
          </Button>
          <Button
            disabled={busy}
            onClick={() => {
              setCreateOpen(true);
            }}
          >
            {d.pricingRuleCreate}
          </Button>
        </div>
      </div>
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}
      {notice !== null ? <SuccessNotice>{notice}</SuccessNotice> : null}

      <div className="overflow-x-auto rounded-xl border border-border bg-background shadow-e1">
        <table className="w-full min-w-180 text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/30 text-start">
              <th className="p-3 text-start font-semibold">{d.pricingRuleListLabel}</th>
              <th className="p-3 text-start font-semibold">{d.pricingRuleKindLabel}</th>
              <th className="p-3 text-end font-semibold">{d.pricingRuleValueLabel}</th>
              <th className="p-3 text-center font-semibold">{d.pricingRuleRoundingLabel}</th>
              <th className="p-3 text-end font-semibold">{d.pricingRulePositionLabel}</th>
              <th className="p-3 text-center font-semibold">{d.pricingRuleActiveLabel}</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-3 text-muted-foreground">
                  {d.pricingRuleEmpty}
                </td>
              </tr>
            ) : null}
            {visible.map((row) => (
              <tr key={row.id} className="border-b border-subtle">
                <td className="p-3">{listLabelById.get(row.priceListId) ?? row.priceListId}</td>
                <td className="p-3">
                  <Badge tone="neutral">
                    {row.ruleKind === "COST_PLUS_MARGIN"
                      ? d.pricingRuleKindCostPlus
                      : d.pricingRuleKindMarkup}
                  </Badge>
                  {row.itemId !== null ? (
                    <span className="ms-2 text-xs text-muted-foreground">
                      {itemLabelById.get(row.itemId) ?? row.itemId}
                    </span>
                  ) : null}
                </td>
                <td className="p-3 text-end tabular-nums">
                  {row.ruleKind === "COST_PLUS_MARGIN"
                    ? `${row.marginPercent ?? "—"}%`
                    : row.markupAmount ?? "—"}
                </td>
                <td className="p-3 text-center text-xs">
                  {row.rounding === "NONE" ? "—" : `${row.rounding} · ${row.roundingPrecision}`}
                </td>
                <td className="p-3 text-end tabular-nums">{row.position}</td>
                <td className="p-3 text-center">
                  <Badge tone={row.isActive ? "primary" : "neutral"}>
                    {row.isActive ? d.pricingRuleActiveBadge : d.pricingRuleInactiveBadge}
                  </Badge>
                </td>
                <td className="p-3 text-end">
                  <Button
                    variant="ghost"
                    disabled={busy}
                    onClick={() => {
                      void toggleActive(row);
                    }}
                  >
                    {row.isActive ? d.pricingRuleDeactivate : d.pricingRuleActivate}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">{d.pricingRuleHint}</p>

      <Dialog open={createOpen} onOpenChange={setCreateOpen} title={d.pricingRuleCreateTitle}>
        <div className="flex flex-col gap-3">
          <Select
            label={d.pricingRuleListLabel}
            value={listId}
            onValueChange={setListId}
            options={priceLists.map((list) => ({
              value: list.id,
              label: listLabelById.get(list.id) ?? list.name,
            }))}
          />
          <Select
            label={d.pricingRuleKindLabel}
            value={kind}
            onValueChange={(value) => {
              setKind(value === "FIXED_MARKUP" ? "FIXED_MARKUP" : "COST_PLUS_MARGIN");
            }}
            options={[
              { value: "COST_PLUS_MARGIN", label: d.pricingRuleKindCostPlus },
              { value: "FIXED_MARKUP", label: d.pricingRuleKindMarkup },
            ]}
          />
          {kind === "COST_PLUS_MARGIN" ? (
            <Input
              label={d.pricingRuleMarginLabel}
              value={marginPercent}
              onValueChange={setMarginPercent}
              inputMode="decimal"
            />
          ) : (
            <Input
              label={d.pricingRuleMarkupLabel}
              value={markupAmount}
              onValueChange={setMarkupAmount}
              inputMode="decimal"
            />
          )}
          <Select
            label={d.pricingRuleRoundingLabel}
            value={rounding}
            onValueChange={(value) => {
              setRounding(
                value === "UP" ? "UP" : value === "DOWN" ? "DOWN" : value === "NEAREST" ? "NEAREST" : "NONE",
              );
            }}
            options={[
              { value: "NONE", label: d.pricingRuleRoundingNone },
              { value: "UP", label: d.pricingRuleRoundingUp },
              { value: "DOWN", label: d.pricingRuleRoundingDown },
              { value: "NEAREST", label: d.pricingRuleRoundingNearest },
            ]}
          />
          <Input
            label={d.pricingRulePrecisionLabel}
            value={precision}
            onValueChange={setPrecision}
            inputMode="numeric"
          />
          <Input
            label={d.pricingRulePositionLabel}
            value={position}
            onValueChange={setPosition}
            inputMode="numeric"
          />
          <Input label={d.pricingRuleNoteLabel} value={note} onValueChange={setNote} />
          <Button
            disabled={
              busy ||
              listId === "" ||
              (kind === "COST_PLUS_MARGIN" && marginPercent === "") ||
              (kind === "FIXED_MARKUP" && markupAmount === "")
            }
            onClick={submitCreate}
          >
            {d.pricingRuleCreateSubmit}
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={previewOpen}
        onOpenChange={(open) => {
          if (!open) setPreviewOpen(false);
        }}
        title={d.pricingRulePreviewTitle}
      >
        <div className="flex flex-col gap-3">
          <Select
            label={d.pricingRuleListLabel}
            value={previewList}
            onValueChange={setPreviewList}
            options={priceLists.map((list) => ({
              value: list.id,
              label: listLabelById.get(list.id) ?? list.name,
            }))}
          />
          <Select
            label={d.pricingRuleItemLabel}
            value={previewItem}
            onValueChange={setPreviewItem}
            options={items.map((item) => ({
              value: item.id,
              label: itemLabelById.get(item.id) ?? item.sku,
            }))}
          />
          <Button
            disabled={busy || previewList === "" || previewItem === ""}
            onClick={submitPreview}
          >
            {d.pricingRulePreviewSubmit}
          </Button>
          {preview !== null ? (
            preview.matched ? (
              <div className="flex flex-col gap-2 rounded-lg border border-subtle p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm text-muted-foreground">{d.pricingRulePreviewCost}</span>
                  <span className="text-sm tabular-nums">{preview.cost}</span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium">{d.pricingRulePreviewPrice}</span>
                  <span className="text-sm font-semibold tabular-nums">{preview.unitPrice}</span>
                </div>
                <p className="text-xs text-muted-foreground">{d.pricingRuleParityHint}</p>
              </div>
            ) : (
              <div className="rounded-lg border border-subtle p-3">
                <p className="text-sm text-muted-foreground">{preview.reason}</p>
                <p className="mt-1 text-xs text-muted-foreground">{d.pricingRuleUnmatchedHint}</p>
              </div>
            )
          ) : null}
        </div>
      </Dialog>
    </div>
  );
}
