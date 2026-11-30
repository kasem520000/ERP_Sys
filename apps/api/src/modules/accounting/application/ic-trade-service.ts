import { Inject, Injectable } from "@nestjs/common";

import { Decimal, generateUuidV7 } from "@erp/domain-core";

import {
  requireTenantContext,
  withPlatformScope,
  withTenant,
  withTenantOnTx,
} from "../../../infra/db/tenant-context";
import { readEffectiveSetting } from "../../../infra/settings/setting-reader";
import { AuditService } from "../../audit/api/audit";
import { listActiveGroupMembers, listGroups } from "../../consolidation/infrastructure/consolidation.store";
import { findSalesOrderById, listSalesOrderLines } from "../../sales/infrastructure/sales.store";
import { SalesOrderNotFoundError } from "../../sales/domain/sales-errors";
import { findItemById, findItemBySku } from "../../items/infrastructure/items.store";
import { insertPurchaseOrder } from "../../purchasing/infrastructure/purchasing.store";
import { findBranchById } from "../../tenancy/infrastructure/tenancy.store";
import {
  IcBranchUnmappedError,
  IcCounterpartyNotGroupedError,
  IcItemUnmappedError,
  IcPartnerUnmappedError,
  IcMatchToleranceExceededError,
  IcTradeLinkNotFoundError,
  IcTradeStateError,
} from "../domain/accounting-errors";
import * as icStore from "../infrastructure/intercompany.store";
import type { TenantDb } from "../../../infra/db/client";

/**
 * PHASE-053 (W-57 — item 18/R-07/D-15): THE IC TRADE SERVICE — the
 * PO↔SO matching between entities + THE INTERCOMPANY CLEARANCE
 * STATEMENT (كشف المقاصة):
 *
 * - THE PROPOSAL (the selling entity's act): an intercompany-flagged
 *   sales order proposes/mirrors the purchase order in the buying
 *   entity — ONE platform-scope UoW (NO journal entries here, so the
 *   deferred-trigger wall does not apply): the SELLING link row (its
 *   own plane) + THE MIRRORED DRAFT PO in the buying tenant (the
 *   purchasing module's own insert, under the buying tenant's
 *   per-operation scope — the supplier from its `ic_partner_map`, the
 *   branch from its `ic_default_branch`, the lines SKU-matched to ITS
 *   OWN item registry — every mapping fail-closed typed) + the BUYING
 *   link row; the pair shares the correlation key. The mirrored PO is
 *   a DRAFT the buying entity's own workflow confirms — never an
 *   autoposted document;
 * - THE MATCH (either side's act): the tolerance rules are TENANT DATA
 *   (`ic_qty_tolerance_pct` / `ic_price_tolerance_pct` — the ACTING
 *   tenant's thresholds, 0.00 = exact): the pair's figures compared
 *   across the two planes (the seller's row read in its scope, the
 *   buyer's in its own — the platform coordination again); within
 *   tolerance → BOTH rows MATCHED; beyond → the typed
 *   IC_MATCH_TOLERANCE_EXCEEDED (human review, never a silent match);
 * - THE IN-TRANSIT/RECEIVED TRANSITIONS: each side's own act on its
 *   own row (the store's own-plane update — no cross-tenant write at
 *   all on this path);
 * - THE CLEARANCE STATEMENT (the group owner's act): per entity pair
 *   over the posted voucher legs — the AR side (the counterparty's
 *   IC_AR base) netted against the AP side (the issuer's IC_AP base)
 *   with the difference line — + THE ELIMINATION EVIDENCE FEED (the
 *   matched SO↔PO document pairs, the charged-elimination machinery's
 *   own evidence trail — consumed by the authoring workspace, never
 *   auto-posted). Every member read rides the per-member coordination
 *   scope with its audit row (the reader's read-audit discipline
 *   carried to the clearance plane; the reader seam itself stays
 *   consolidation-internal — RISK-016).
 */

/** The mirrored PO's figure law: the link's `quantity` is the pair's
 * aggregate Σ line qty; `price` is the average unit price
 * (totalNet ÷ quantity) — the tolerance engine's own inputs
 * (declared; the full line detail lives on the orders themselves). */
function aggregateLines(
  lines: readonly { qty: string; netAmount: string }[],
): { quantity: string; price: string } {
  let quantity = new Decimal("0");
  let totalNet = new Decimal("0");
  for (const line of lines) {
    quantity = quantity.plus(new Decimal(line.qty));
    totalNet = totalNet.plus(new Decimal(line.netAmount));
  }
  const price = quantity.isZero() ? new Decimal("0") : totalNet.div(quantity);
  return { quantity: quantity.toFixed(4), price: price.toFixed(8) };
}

/** The percent delta |a − b| ÷ b × 100 at 2dp (b = the reference —
 * the selling side's figure, the proposal's own anchor). */
function pctDelta(current: string, reference: string): string {
  const currentDec = new Decimal(current);
  const referenceDec = new Decimal(reference);
  if (referenceDec.isZero()) {
    return currentDec.isZero() ? "0.00" : "99999999.00";
  }
  return currentDec.minus(referenceDec).abs().div(referenceDec).times(100).toFixed(2);
}

@Injectable()
export class IcTradeService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  /** The own plane's link rows (each side sees its own — the RLS law). */
  async listLinks(filter: { status?: string } = {}) {
    return icStore.listTradeLinks(filter);
  }

  /**
   * THE PROPOSAL: the selling entity's SO mirrors the buying entity's
   * DRAFT PO — one platform UoW, both link rows + the PO atomically
   * (no journal entries on this path; the deferred-trigger wall does
   * not apply).
   */
  async propose(
    actorId: string | null,
    input: {
      soId: string;
      counterpartyTenantId: string;
      note?: string | null;
    },
  ): Promise<{ selling: icStore.IcTradeLinkRow; buying: icStore.IcTradeLinkRow }> {
    const sellingTenantId = requireTenantContext().tenantId;
    // D-15 rides D-09's substrate: the counterparty resolution through
    // the selling tenant's OWN group registry.
    await requireCommonGroup(input.counterpartyTenantId);

    return withPlatformScope(async (tx: TenantDb) => {
      const correlationKey = generateUuidV7();
      // THE SELLING SIDE (its own plane): the SO validated + the mirror
      // payload (each line's SKU resolved in the SELLING registry — the
      // string the buying side matches on) + the link row.
      const sellingSide = await withTenantOnTx(sellingTenantId, tx, async () => {
        const order = await findSalesOrderById(input.soId);
        if (order === undefined) {
          throw new SalesOrderNotFoundError(input.soId);
        }
        if (order.status !== "APPROVED" && order.status !== "ISSUED") {
          throw new IcTradeStateError({
            correlationKey,
            from: `SO(${order.status})`,
            to: "PROPOSED",
            reason: "only a firm order (APPROVED or ISSUED) proposes an intercompany pair",
          });
        }
        const existing = await icStore.findTradeLinkByOrder({ soId: input.soId });
        if (existing !== undefined) {
          throw new IcTradeStateError({
            correlationKey,
            from: "PROPOSED",
            to: "PROPOSED",
            reason: `the sales order already participates in the intercompany pair ${existing.correlationKey} (one link per order — the 0141 partial unique's own law)`,
          });
        }
        const lines = await listSalesOrderLines(input.soId);
        if (lines.length === 0) {
          throw new IcTradeStateError({
            correlationKey,
            from: "PROPOSED",
            to: "PROPOSED",
            reason: "the sales order carries no lines to mirror",
          });
        }
        // Each line's SKU (the selling registry's own string — the
        // cross-plane join key the buying side matches on).
        const mirrorLines: { sku: string; qty: string; unitPrice: string }[] = [];
        for (const line of lines) {
          const item = await findItemById(line.itemId);
          if (item === undefined || item.sku === null || item.sku === "") {
            throw new IcItemUnmappedError({ sku: line.itemId });
          }
          mirrorLines.push({ sku: item.sku, qty: line.qty, unitPrice: line.unitPrice });
        }
        const figures = aggregateLines(lines);
        await icStore.insertTradeLink({
          correlationKey,
          side: "SELLING",
          counterpartyTenantId: input.counterpartyTenantId,
          soId: input.soId,
          poId: null,
          quantity: figures.quantity,
          price: figures.price,
          currencyCode: order.currencyCode.trim(),
          note: input.note ?? null,
        });
        return { figures, order, mirrorLines };
      });

      // THE BUYING SIDE (its own per-operation scope): the defaults +
      // the SKU-matched lines + THE MIRRORED DRAFT PO + the link row.
      const buying = await withTenantOnTx(input.counterpartyTenantId, tx, async () => {
        // The coordination read's audit (the reader's discipline).
        await this.audit.record({
          action: "accounting.ic_trade_coordination",
          entityType: "ic_trade_link",
          entityId: correlationKey,
          actorId: actorId ?? undefined,
          after: {
            pair: correlationKey,
            counterpartyTenantId: input.counterpartyTenantId,
            scope: "mirrored-po-creation",
            viaPlatformCoordination: true,
          },
        });
        const supplierId = await resolveIcPartner(sellingTenantId);
        const branchId = await requireDefaultBranch();
        // THE SKU MATCH (fail-closed per line — never a fabricated
        // item, never a silent skip): the selling lines' SKU strings
        // resolve in the BUYING tenant's OWN registry.
        const poLines: {
          itemId: string;
          qty: string;
          unitPrice: string;
          taxCodeId: string | null;
          netAmount: string;
          taxAmount: string;
          priceSource: string;
          requestLineId: string | null;
          note: string | null;
        }[] = [];
        for (const line of sellingSide.mirrorLines) {
          const item = await findItemBySku(line.sku);
          if (item === undefined) {
            throw new IcItemUnmappedError({ sku: line.sku });
          }
          const qty = new Decimal(line.qty);
          const unitPrice = new Decimal(line.unitPrice);
          poLines.push({
            itemId: item.id,
            qty: line.qty,
            unitPrice: line.unitPrice,
            taxCodeId: null,
            netAmount: qty.times(unitPrice).toFixed(4),
            taxAmount: "0.0000",
            // The mirrored line's price is the human-confirmed MANUAL
            // class (the 0016 CHECK's own vocabulary — 'ic_mirror' is
            // not a member; the mirror note rides the PO header).
            priceSource: "MANUAL",
            requestLineId: null,
            note: null,
          });
        }
        const totalNet = poLines
          .reduce((sum, line) => sum.plus(new Decimal(line.netAmount)), new Decimal("0.0000"))
          .toFixed(4);
        const po = await insertPurchaseOrder({
          branchId,
          supplierId,
          orderDate: sellingSide.order.orderDate,
          expectedDate: sellingSide.order.expectedDate,
          currencyCode: sellingSide.order.currencyCode.trim(),
          exchangeRate: sellingSide.order.exchangeRate,
          revisionOfId: null,
          revisionNo: 1,
          note: `Intercompany mirror of SO ${sellingSide.order.orderNo ?? sellingSide.order.id}`,
          noteAr: `مرآة بين الشركات لأمر البيع ${sellingSide.order.orderNo ?? sellingSide.order.id}`,
          actorId,
          totalNet,
          totalTax: "0.0000",
          totalGross: totalNet,
          taxSummary: null,
          lines: poLines,
        });
        const link = await icStore.insertTradeLink({
          correlationKey,
          side: "BUYING",
          counterpartyTenantId: sellingTenantId,
          soId: null,
          poId: po.id,
          quantity: sellingSide.figures.quantity,
          price: sellingSide.figures.price,
          currencyCode: sellingSide.order.currencyCode.trim(),
          note: input.note ?? null,
        });
        return link;
      });

      const selling = (await withTenantOnTx(sellingTenantId, tx, async () =>
        icStore.listTradeLinks(),
      )).find((row) => row.correlationKey === correlationKey)!;
      return { selling, buying };
    });
  }

  /**
   * THE MATCH: the tolerance rules (the ACTING tenant's DATA) compared
   * across the two planes; within tolerance → BOTH rows MATCHED (the
   * platform coordination); beyond → the typed refusal (human review).
   */
  async match(actorId: string | null, correlationKey: string): Promise<{ selling: icStore.IcTradeLinkRow; buying: icStore.IcTradeLinkRow }> {
    const actingTenantId = requireTenantContext().tenantId;
    const qtyTolerance = new Decimal(
      await readEffectiveSetting<string>("accounting.ic_qty_tolerance_pct"),
    );
    const priceTolerance = new Decimal(
      await readEffectiveSetting<string>("accounting.ic_price_tolerance_pct"),
    );
    return withPlatformScope(async (tx: TenantDb) => {
      const own = await withTenantOnTx(actingTenantId, tx, async () => {
        const rows = await icStore.listTradeLinks();
        return rows.find((row) => row.correlationKey === correlationKey);
      });
      if (own === undefined) {
        throw new IcTradeLinkNotFoundError(correlationKey);
      }
      if (own.status !== "PROPOSED") {
        throw new IcTradeStateError({
          correlationKey,
          from: own.status,
          to: "MATCHED",
        });
      }
      const counterpartyTenantId = own.counterpartyTenantId;
      const counterpart = await withTenantOnTx(counterpartyTenantId, tx, async () => {
        await this.audit.record({
          action: "accounting.ic_trade_coordination",
          entityType: "ic_trade_link",
          entityId: correlationKey,
          actorId: actorId ?? undefined,
          after: {
            pair: correlationKey,
            counterpartyTenantId,
            scope: "match-read",
            viaPlatformCoordination: true,
          },
        });
        const rows = await icStore.listTradeLinks();
        return rows.find((row) => row.correlationKey === correlationKey);
      });
      if (counterpart === undefined) {
        throw new IcTradeLinkNotFoundError(correlationKey);
      }
      // THE TOLERANCE LAW (the deltas named on refusal): the SELLING
      // side's figures are the reference (the proposal's own anchor).
      const sellingRow = own.side === "SELLING" ? own : counterpart;
      const buyingRow = own.side === "BUYING" ? own : counterpart;
      const qtyDelta = pctDelta(buyingRow.quantity, sellingRow.quantity);
      const priceDelta = pctDelta(buyingRow.price, sellingRow.price);
      if (
        new Decimal(qtyDelta).greaterThan(qtyTolerance) ||
        new Decimal(priceDelta).greaterThan(priceTolerance)
      ) {
        throw new IcMatchToleranceExceededError({
          correlationKey,
          qtyDeltaPct: qtyDelta,
          priceDeltaPct: priceDelta,
          qtyTolerancePct: qtyTolerance.toFixed(2),
          priceTolerancePct: priceTolerance.toFixed(2),
        });
      }
      const selling = await withTenantOnTx(sellingRow.side === own.side ? actingTenantId : counterpartyTenantId, tx, async () =>
        icStore.updateTradeLinkStatus(correlationKey, "MATCHED"),
      );
      const buying = await withTenantOnTx(buyingRow.side === own.side ? actingTenantId : counterpartyTenantId, tx, async () =>
        icStore.updateTradeLinkStatus(correlationKey, "MATCHED"),
      );
      await this.audit.record({
        action: "accounting.ic_trade_matched",
        entityType: "ic_trade_link",
        entityId: correlationKey,
        actorId: actorId ?? undefined,
        after: {
          pair: correlationKey,
          qtyDeltaPct: qtyDelta,
          priceDeltaPct: priceDelta,
          qtyTolerancePct: qtyTolerance.toFixed(2),
          priceTolerancePct: priceTolerance.toFixed(2),
        },
      });
      return { selling: selling!, buying: buying! };
    });
  }

  /** The per-side transitions (each tenant's own act on its own row —
   * no cross-tenant write at all on this path). */
  async markInTransit(actorId: string | null, correlationKey: string): Promise<icStore.IcTradeLinkRow> {
    return this.transitionOwn(actorId, correlationKey, "IN_TRANSIT", ["MATCHED"]);
  }

  async markReceived(actorId: string | null, correlationKey: string): Promise<icStore.IcTradeLinkRow> {
    return this.transitionOwn(actorId, correlationKey, "RECEIVED", ["MATCHED", "IN_TRANSIT"]);
  }

  async cancel(actorId: string | null, correlationKey: string): Promise<icStore.IcTradeLinkRow> {
    return this.transitionOwn(actorId, correlationKey, "CANCELLED", ["PROPOSED", "MATCHED"]);
  }

  private async transitionOwn(
    actorId: string | null,
    correlationKey: string,
    to: string,
    allowedFrom: readonly string[],
  ): Promise<icStore.IcTradeLinkRow> {
    const rows = await icStore.listTradeLinks();
    const own = rows.find((row) => row.correlationKey === correlationKey);
    if (own === undefined) {
      throw new IcTradeLinkNotFoundError(correlationKey);
    }
    if (!allowedFrom.includes(own.status)) {
      throw new IcTradeStateError({ correlationKey, from: own.status, to });
    }
    const updated = await icStore.updateTradeLinkStatus(correlationKey, to);
    await this.audit.record({
      action: "accounting.ic_trade_transitioned",
      entityType: "ic_trade_link",
      entityId: correlationKey,
      actorId: actorId ?? undefined,
      before: { status: own.status },
      after: { status: to },
    });
    return updated!;
  }

  /**
   * THE INTERCOMPANY CLEARANCE STATEMENT (كشف المقاصة) — the group
   * owner's act: per entity pair over the posted voucher legs (the AR
   * side netted against the AP side, the difference line named) + THE
   * ELIMINATION EVIDENCE FEED (the matched SO↔PO document pairs).
   * Every member read rides the per-member coordination scope with its
   * audit row (the reader's read-audit discipline carried to the
   * clearance plane).
   */
  async clearanceStatement(actorId: string | null, input: { groupId: string; asOf: string }) {
    const group = (await listGroups()).find((row) => row.id === input.groupId);
    if (group === undefined || group.status !== "ACTIVE") {
      throw new IcCounterpartyNotGroupedError({ counterpartyTenantId: input.groupId });
    }
    const members = await listActiveGroupMembers(input.groupId);
    const memberIds = members.map((member) => member.memberTenantId);
    const ownerTenantId = requireTenantContext().tenantId;

    // Every member's posted legs + matched links (the per-member
    // coordination reads, audited per member).
    const legsByMember = new Map<string, icStore.IcLegRow[]>();
    const linksByMember = new Map<string, icStore.IcTradeLinkRow[]>();
    for (const memberId of memberIds) {
      const { legs, links } = await withTenant(memberId, async () => {
        await this.audit.record({
          action: "accounting.ic_clearance_member_read",
          entityType: "tenant",
          entityId: memberId,
          actorId: actorId ?? undefined,
          after: {
            groupId: input.groupId,
            asOf: input.asOf,
            scope: "clearance-statement",
            viaPlatformCoordination: memberId !== ownerTenantId,
          },
        });
        return {
          legs: await icStore.listPostedLegs(),
          links: await icStore.listMatchedTradeLinks(),
        };
      });
      legsByMember.set(memberId, legs);
      linksByMember.set(memberId, links);
    }

    // THE PAIR MATRIX: per correlation key, the two legs from the two
    // members — the AR side (the COUNTERPARTY holder) against the AP
    // side (the ISSUER holder).
    const pairs: {
      correlationKey: string;
      issuerTenantId: string;
      counterpartyTenantId: string;
      apBase: string;
      arBase: string;
      net: string;
    }[] = [];
    const seenKeys = new Map<string, { issuer?: icStore.IcLegRow; counterparty?: icStore.IcLegRow; issuerTenant?: string; counterpartyTenant?: string }>();
    for (const [memberId, legs] of legsByMember) {
      for (const leg of legs) {
        const entry = seenKeys.get(leg.correlationKey) ?? {};
        if (leg.role === "ISSUER") {
          entry.issuer = leg;
          entry.issuerTenant = memberId;
        } else {
          entry.counterparty = leg;
          entry.counterpartyTenant = memberId;
        }
        seenKeys.set(leg.correlationKey, entry);
      }
    }
    for (const [correlationKey, entry] of seenKeys) {
      if (entry.issuer === undefined || entry.counterparty === undefined) {
        continue;
      }
      const apBase = new Decimal(entry.issuer.amountBase);
      const arBase = new Decimal(entry.counterparty.amountBase);
      pairs.push({
        correlationKey,
        issuerTenantId: entry.issuerTenant!,
        counterpartyTenantId: entry.counterpartyTenant!,
        apBase: apBase.toFixed(4),
        arBase: arBase.toFixed(4),
        net: arBase.minus(apBase).toFixed(4),
      });
    }

    // THE ELIMINATION EVIDENCE FEED: the matched document pairs per
    // member (the SO↔PO references the authoring workspace consumes —
    // human-confirmed, never auto-posted).
    const evidence: {
      correlationKey: string;
      sellingTenantId: string;
      buyingTenantId: string;
      soId: string | null;
      poId: string | null;
      quantity: string;
      price: string;
      currencyCode: string;
      status: string;
    }[] = [];
    // THE MERGE (both sides' rows united per correlation key: the SO
    // reference from the SELLING row, the PO reference from the BUYING
    // row — the document-level evidence trail).
    const evidenceByKey = new Map<
      string,
      {
        correlationKey: string;
        sellingTenantId: string;
        buyingTenantId: string;
        soId: string | null;
        poId: string | null;
        quantity: string;
        price: string;
        currencyCode: string;
        status: string;
      }
    >();
    for (const [memberId, links] of linksByMember) {
      for (const link of links) {
        const entry =
          evidenceByKey.get(link.correlationKey) ??
          {
            correlationKey: link.correlationKey,
            sellingTenantId: link.side === "SELLING" ? memberId : link.counterpartyTenantId,
            buyingTenantId: link.side === "BUYING" ? memberId : link.counterpartyTenantId,
            soId: null as string | null,
            poId: null as string | null,
            quantity: link.quantity,
            price: link.price,
            currencyCode: link.currencyCode.trim(),
            status: link.status,
          };
        if (link.side === "SELLING") {
          entry.sellingTenantId = memberId;
          entry.soId = link.soId;
        } else {
          entry.buyingTenantId = memberId;
          entry.poId = link.poId;
        }
        evidenceByKey.set(link.correlationKey, entry);
      }
    }
    evidence.push(...evidenceByKey.values());

    const arTotal = pairs.reduce((sum, pair) => sum.plus(new Decimal(pair.arBase)), new Decimal("0.0000"));
    const apTotal = pairs.reduce((sum, pair) => sum.plus(new Decimal(pair.apBase)), new Decimal("0.0000"));
    return {
      groupId: input.groupId,
      asOf: input.asOf,
      members: memberIds,
      pairs,
      totals: { arBase: arTotal.toFixed(4), apBase: apTotal.toFixed(4), net: arTotal.minus(apTotal).toFixed(4) },
      eliminationEvidence: evidence,
    };
  }
}

/** D-15 rides D-09: the counterparty resolution through the acting
 * tenant's OWN group registry (the consolidation module's owner-plane
 * reads; never the reader seam). */
async function requireCommonGroup(counterpartyTenantId: string): Promise<void> {
  const groups = await listGroups();
  for (const group of groups) {
    if (group.status !== "ACTIVE") {
      continue;
    }
    const members = await listActiveGroupMembers(group.id);
    if (members.some((member) => member.memberTenantId === counterpartyTenantId)) {
      return;
    }
  }
  throw new IcCounterpartyNotGroupedError({ counterpartyTenantId });
}

/** The buying tenant's IC partner for the selling entity (the settings
 * map — fail-closed typed; the mirrored PO's supplier). */
async function resolveIcPartner(counterpartyTenantId: string): Promise<string> {
  const context = requireTenantContext();
  const map = await readEffectiveSetting<Record<string, string>>("accounting.ic_partner_map");
  const partnerId = map?.[counterpartyTenantId];
  if (partnerId === undefined || partnerId === null || partnerId === "") {
    throw new IcPartnerUnmappedError({
      tenantId: context.tenantId,
      counterpartyTenantId,
    });
  }
  return partnerId;
}

/** The buying tenant's default branch (the settings key — fail-closed
 * typed: unset or not one of its active branches refuses). */
async function requireDefaultBranch(): Promise<string> {
  const context = requireTenantContext();
  const branchId = await readEffectiveSetting<string>("accounting.ic_default_branch");
  if (branchId === undefined || branchId === null || branchId === "") {
    throw new IcBranchUnmappedError({ tenantId: context.tenantId });
  }
  const branch = await findBranchById(branchId);
  if (branch === undefined || !branch.isActive) {
    throw new IcBranchUnmappedError({ tenantId: context.tenantId });
  }
  return branchId;
}
