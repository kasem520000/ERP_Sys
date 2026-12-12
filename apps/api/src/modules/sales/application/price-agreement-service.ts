import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import * as store from "../infrastructure/price-agreement.store";
import type { PriceAgreementRow } from "../infrastructure/price-agreement.store";
import * as partnersStore from "../../partners/infrastructure/partners.store";
import * as itemsStore from "../../items/infrastructure/items.store";
import * as distributionStore from "../../distribution/infrastructure/distribution.store";
import { PriceAgreementInvalidError, PriceAgreementNotFoundError, PriceAgreementStateError } from "../domain/sales-errors";
import { resolveSalesPriceTraced, type ResolvedSalesPriceTraced } from "./pricing";

/**
 * Price-agreement service (PHASE-060 T-07; migration 0203 §1 — the master
 * plan's D-08 shape): the contract price register — the customer axis
 * (EXACTLY ONE of the named partner or the tier family per BR-003's
 * existing resolution order), the item axis, the optional channel axis,
 * the validity window, the qty bounds [min_qty, max_qty], the priority
 * (the higher wins inside the layer), and the unit price. The lifecycle:
 * DRAFT → ACTIVE (the probe's only in-force class) → EXPIRED/CANCELLED
 * (terminal; the priced fields FROZEN — corrections supersede, never
 * rewrite — the rebate ladder's own law class).
 *
 * THE RESOLUTION runs in the pricing seam (resolveSalesPriceTraced —
 * D-08's ladder: agreement > channel price > the BR-003 chain); this
 * service owns the register + the resolve PROBE route (the trace
 * preview the console renders before quoting).
 */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const PRICE_RE = /^\d+(\.\d{1,6})?$/;
const QTY_RE = /^\d+(\.\d{1,4})?$/;
const NO_RE = /^[\w/-]{1,64}$/;

@Injectable()
export class PriceAgreementService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  async create(input: {
    agreementNo: string;
    partnerId: string | null;
    customerTierId: string | null;
    itemId: string;
    salesChannelId: string | null;
    unitPrice: string;
    currencyCode: string;
    validFrom: string;
    validTo: string | null;
    minQty: string;
    maxQty: string | null;
    priority: number;
    note: string | null;
    noteAr: string | null;
    actorId: string | null;
  }): Promise<PriceAgreementRow> {
    if (!NO_RE.test(input.agreementNo)) {
      throw new PriceAgreementInvalidError(
        `agreement_no ${JSON.stringify(input.agreementNo)} must be 1..64 word characters`,
      );
    }
    if ((input.partnerId === null) === (input.customerTierId === null)) {
      throw new PriceAgreementInvalidError(
        "the customer axis requires EXACTLY ONE of partnerId or customerTierId (the named partner OR the tier family)",
      );
    }
    if (!DATE_RE.test(input.validFrom) || (input.validTo !== null && !DATE_RE.test(input.validTo))) {
      throw new PriceAgreementInvalidError("valid_from/valid_to must be ISO dates (yyyy-mm-dd)");
    }
    if (input.validTo !== null && input.validTo < input.validFrom) {
      throw new PriceAgreementInvalidError("valid_to precedes valid_from");
    }
    if (!PRICE_RE.test(input.unitPrice) || Number(input.unitPrice) < 0) {
      throw new PriceAgreementInvalidError(`unit_price must be a non-negative decimal (≤ 6dp): ${input.unitPrice}`);
    }
    if (!QTY_RE.test(input.minQty) || Number(input.minQty) <= 0) {
      throw new PriceAgreementInvalidError(`min_qty must be positive (≤ 4dp): ${input.minQty}`);
    }
    if (input.maxQty !== null && (!QTY_RE.test(input.maxQty) || Number(input.maxQty) < Number(input.minQty))) {
      throw new PriceAgreementInvalidError(
        `max_qty must be a decimal ≥ min_qty (${input.minQty}): ${input.maxQty}`,
      );
    }
    if (!Number.isInteger(input.priority) || input.priority < 0) {
      throw new PriceAgreementInvalidError(`priority must be a non-negative integer: ${input.priority}`);
    }
    const item = await itemsStore.findItemById(input.itemId);
    if (item === undefined) {
      throw new PriceAgreementInvalidError(`item ${input.itemId} does not exist in this tenant`);
    }
    if (input.partnerId !== null) {
      const partner = await partnersStore.findPartnerById(input.partnerId);
      if (partner === undefined) {
        throw new PriceAgreementInvalidError(`partner ${input.partnerId} does not exist in this tenant`);
      }
    }
    if (input.customerTierId !== null) {
      const tier = await distributionStore.findTierById(input.customerTierId);
      if (tier === undefined) {
        throw new PriceAgreementInvalidError(`customer tier ${input.customerTierId} does not exist in this tenant`);
      }
    }
    const existing = await store.findAgreementByNo(input.agreementNo);
    if (existing !== undefined) {
      throw new PriceAgreementInvalidError(
        `agreement_no ${input.agreementNo} already exists — one register row per no (cancel + supersede with a new no)`,
      );
    }
    const created = await store.insertAgreement(input);
    await this.audit.record({
      action: "sales.price_agreement_created",
      entityType: "price_agreement",
      entityId: created.id,
      actorId: input.actorId ?? undefined,
      after: {
        agreementNo: created.agreementNo,
        partnerId: created.partnerId,
        customerTierId: created.customerTierId,
        itemId: created.itemId,
        salesChannelId: created.salesChannelId,
        unitPrice: created.unitPrice,
        validFrom: created.validFrom,
        validTo: created.validTo,
        minQty: created.minQty,
        maxQty: created.maxQty,
        priority: created.priority,
      },
    });
    return created;
  }

  async find(id: string): Promise<PriceAgreementRow> {
    const row = await store.findAgreementById(id);
    if (row === undefined) throw new PriceAgreementNotFoundError(id);
    return row;
  }

  async list(filter: { partnerId?: string; itemId?: string; status?: string; limit: number }) {
    return store.listAgreements({
      partnerId: filter.partnerId,
      itemId: filter.itemId,
      status: filter.status === undefined ? undefined : (filter.status as store.PriceAgreementStatus),
      limit: filter.limit,
    });
  }

  async activate(id: string, actorId: string | null) {
    const row = await this.find(id);
    if (row.status !== "DRAFT") {
      throw new PriceAgreementStateError(
        `price agreement ${id} (${row.agreementNo}) is ${row.status} — only DRAFT rows activate`,
      );
    }
    await store.flipAgreementStatus(id, "ACTIVE");
    await this.audit.record({
      action: "sales.price_agreement_activated",
      entityType: "price_agreement",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: "DRAFT" },
      after: { status: "ACTIVE", agreementNo: row.agreementNo },
    });
    return this.find(id);
  }

  async cancel(id: string, actorId: string | null) {
    const row = await this.find(id);
    if (row.status === "EXPIRED" || row.status === "CANCELLED") {
      throw new PriceAgreementStateError(
        `price agreement ${id} (${row.agreementNo}) is ${row.status} — history is immutable`,
      );
    }
    await store.flipAgreementStatus(id, "CANCELLED");
    await this.audit.record({
      action: "sales.price_agreement_cancelled",
      entityType: "price_agreement",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: row.status },
      after: { status: "CANCELLED", agreementNo: row.agreementNo },
    });
    return this.find(id);
  }

  /** The resolve PROBE (the trace preview the console renders): D-08's
   * full ladder over (customer, item, qty, channel?, date?) — the same
   * derivation the quote/order create paths freeze into their lines. */
  async resolve(input: {
    customerId: string;
    itemId: string;
    qty: string;
    salesChannelId?: string | null;
    date?: string;
  }): Promise<ResolvedSalesPriceTraced> {
    return resolveSalesPriceTraced(input);
  }
}
