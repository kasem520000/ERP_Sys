/**
 * /{locale}/inventory/items/[id] — item detail (generic-detail archetype), the
 * PHASE-062 W-215 (T-07, D-07) ENTITY CARD adoption: the shared
 * TabbedEntityCard (generalizing this page's own item-detail-tabs bridge —
 * retired by the shared card) carries the header (name + SKU + the FD-13 KPI
 * chips — on-hand · turnover, computed server-side over the EXISTING
 * contracts: the stock on-hand read + the moves ledger's OUT volume) and
 * the tab strip. The general tab keeps the existing surface verbatim (edit
 * form, barcodes, archive, attachments); the planning tab keeps the
 * PHASE-043 planning-policy editor; the related tab renders the FD-12
 * pattern's per-entity related read (the item's stock moves — the EXISTING
 * moves contract composed at the page). 404 → notFound; 401 → login;
 * reference-list 403s degrade.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { AppShell } from "../../../../../components/app-shell";
import { ArchiveAction } from "../../../../../components/archive-action";
import { AttachmentsSection } from "../../../../../components/attachments-section";
import { ErrorState } from "../../../../../components/client-ui";
import { type KpiChipDatum } from "../../../../../components/kpi-chip";
import { ItemBarcodes } from "../../../../../components/item-barcodes";
import { ItemForm } from "../../../../../components/item-form";
import { ItemPlanning } from "../../../../../components/item-planning";
import { RecordPlane } from "../../../../../components/record-plane";
import {
  RelatedRecordsPanel,
  type RelatedRecordGroup,
} from "../../../../../components/related-records-panel";
import { RetryButton } from "../../../../../components/retry-button";
import { TabbedEntityCard } from "../../../../../components/tabbed-entity-card";
import { getDictionary, isLocale, type Locale } from "../../../../../i18n/dictionaries";
import type {
  AttachmentView,
  BarcodeRow,
  CurrentSession,
  ItemCategoryRow,
  ItemRow,
  StockMoveRow,
  StockOnHandRow,
  UomRow,
} from "../../../../../lib/api-types";
import { localizedName, localizedApiError } from "../../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../../lib/server-api";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ItemDetailPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}): Promise<JSX.Element> {
  const { locale, id } = await params;
  if (!isLocale(locale)) {
    notFound();
  }
  if (!UUID_RE.test(id)) {
    notFound();
  }
  const localeValue = locale as Locale;
  const d = getDictionary(localeValue);

  await requireSessionToken(localeValue);

  const item = await fetchApi<ItemRow>(`items/items/${id}`);
  if (!item.ok && item.status === 401) {
    redirect(`/${locale}/login`);
  }
  if (!item.ok && item.status === 404) {
    notFound();
  }
  if (!item.ok) {
    const forbidden = item.status === 403 || item.error.code === "FORBIDDEN";
    return (
      <AppShell locale={localeValue} pagePath={`inventory/items/${id}`} title={d.navItems}>
        <ErrorState
          title={
            forbidden
              ? d.errorsForbidden
              : localizedApiError(d, item.error, item.retryAfterSeconds)
          }
          retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
        />
      </AppShell>
    );
  }

  const [uoms, categories, barcodes, attachments, stock, moves, session] = await Promise.all([
    fetchApi<readonly UomRow[]>("items/uoms"),
    fetchApi<readonly ItemCategoryRow[]>("items/item-categories"),
    fetchApi<readonly BarcodeRow[]>(`items/barcodes?itemId=${id}`),
    fetchApi<readonly AttachmentView[]>(`items/items/${id}/attachments`),
    // FD-13 — the chip reads (the EXISTING contracts): the stock on-hand
    // per warehouse + the moves ledger's OUT volume (the turnover proxy).
    // FD-12 — the related read: the item's own stock moves.
    fetchApi<readonly StockOnHandRow[]>(`inventory/stock?itemId=${id}`),
    fetchApi<readonly StockMoveRow[]>(`inventory/moves?itemId=${id}&limit=50`),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if (
    (!uoms.ok && uoms.status === 401) ||
    (!categories.ok && categories.status === 401) ||
    (!barcodes.ok && barcodes.status === 401) ||
    (!attachments.ok && attachments.status === 401) ||
    (!stock.ok && stock.status === 401) ||
    (!moves.ok && moves.status === 401) ||
    (!session.ok && session.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  const detail = item.data;
  const archived = detail.status === "ARCHIVED";

  // FD-13 — the KPI chips over the EXISTING reads: on-hand = the item's
  // total across warehouses; turnover = the OUT moves' qty volume. A denied
  // read (403) contributes no chip — never a fabricated zero.
  const chips: KpiChipDatum[] = [];
  if (stock.ok) {
    const onHand = stock.data.reduce((sum, row) => sum + Number(row.qty), 0);
    chips.push({
      id: "on-hand",
      label: d.entityCardKpiOnHand,
      value: String(onHand),
      tone: onHand < 0 ? "danger" : "neutral",
    });
    const negativeWarehouses = stock.data.filter((row) => row.negative).length;
    if (negativeWarehouses > 0) {
      chips.push({
        id: "negative-warehouses",
        label: d.entityCardKpiNegativeWarehouses,
        value: String(negativeWarehouses),
        tone: "warning",
      });
    }
  }
  if (moves.ok) {
    const outQty = moves.data
      .filter((row) => row.direction === "OUT")
      .reduce((sum, row) => sum + Number(row.qty), 0);
    chips.push({
      id: "turnover",
      label: d.entityCardKpiTurnover,
      value: String(outQty),
    });
  }

  // FD-12 — the item's related records: its own stock moves (the EXISTING
  // moves contract; each row is the ledger's own truth — direction, qty,
  // warehouse, date). No move detail surface exists → non-linked rows.
  const relatedGroups: RelatedRecordGroup[] = [];
  if (moves.ok) {
    relatedGroups.push({
      id: "moves",
      label: d.navInventoryMoves,
      emptyLabel: d.relatedRecordsEmpty,
      rows: moves.data.map((row) => ({
        id: row.id,
        title: `${row.direction === "OUT" ? "↓" : "↑"} ${row.qty}`,
        subtitle: row.warehouseCode,
        meta: `${row.movedAt} · ${row.moveKind}`,
      })),
    });
  }

  return (
    <AppShell
      locale={localeValue}
      pagePath={`inventory/items/${id}`}
      title={localizedName(detail.name, detail.nameAr, localeValue)}
    >
      <TabbedEntityCard
        title={localizedName(detail.name, detail.nameAr, localeValue)}
        subtitle={
          <span className="font-mono">
            {d.itemSkuLabel}: {detail.sku}
          </span>
        }
        badges={[
          { label: detail.kind, mono: true },
          ...(archived ? [{ label: d.statusArchived, tone: "primary" as const }] : []),
        ]}
        kpis={chips}
        kpiAriaLabel={d.entityCardKpiOnHand}
        items={[
          { value: "general", label: d.entityCardGeneralTab },
          { value: "planning", label: d.mfgPlanningTab },
          { value: "related", label: d.relatedRecordsTitle },
          { value: "record", label: d.entityCardRecordTab },
        ]}
      >
        <div data-slot="general" className="flex flex-col gap-6 pt-4">
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <ItemForm
              locale={localeValue}
              mode="edit"
              item={detail}
              uoms={uoms.ok ? uoms.data : []}
              categories={categories.ok ? categories.data : []}
            />
            <div className="flex flex-col gap-6">
              <ItemBarcodes
                locale={localeValue}
                itemId={id}
                defaultUomId={detail.uomId}
                uoms={uoms.ok ? uoms.data : []}
                rows={barcodes.ok ? barcodes.data : []}
              />
              <div className="flex items-center justify-end">
                <ArchiveAction
                  locale={localeValue}
                  archiveEndpoint={`items/items/${id}/archive`}
                  redirectTo={`/${locale}/inventory/items`}
                  disabled={archived}
                  labels={{
                    button: d.itemArchiveButton,
                    confirmTitle: d.itemArchiveConfirmTitle,
                    confirmBody: d.itemArchiveConfirmBody,
                    successToast: d.itemArchivedToast,
                  }}
                />
              </div>
            </div>
          </div>
          <AttachmentsSection
            locale={localeValue}
            issuePath={`items/items/${id}/attachments`}
            rows={attachments.ok ? attachments.data : []}
          />
        </div>
        <div data-slot="planning" className="pt-4">
          <ItemPlanning locale={localeValue} itemId={id} />
        </div>
        <div data-slot="related" className="pt-4">
          <RelatedRecordsPanel groups={relatedGroups} ariaLabel={d.relatedRecordsTitle} />
        </div>
        <div data-slot="record" className="pt-4">
          <RecordPlane
            locale={localeValue}
            recordType="item"
            recordId={id}
            canComment={session.ok ? session.data.permissions.includes("ux.comments.create") : false}
            canManageAttachments={
              session.ok ? session.data.permissions.includes("ux.attachments.manage") : false
            }
            currentUserId={session.ok ? session.data.user.id : ""}
          />
        </div>
      </TabbedEntityCard>
    </AppShell>
  );
}
