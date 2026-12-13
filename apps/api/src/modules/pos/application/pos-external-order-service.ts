import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import { withTenant } from "../../../infra/db/tenant-context";
import { FeatureNotEntitledError } from "../../tenancy/domain/tenancy-errors";
import { tenantActiveEntitlements } from "../../tenancy/infrastructure/tenancy.store";
import { PosSaleService } from "../../sales/application/pos-channel/pos-sale-service";
import * as partnersStore from "../../partners/infrastructure/partners.store";
import * as posStore from "../infrastructure/pos.store";
import * as tokenStore from "../infrastructure/pos-api-token.store";
import {
  PosExternalBarcodeUnknownError,
  PosExternalCustomerUnknownError,
  PosExternalOrderInvalidError,
  PosExternalTerminalUnknownError,
} from "../domain/pos-external-errors";
import type { ResolvedPosToken } from "../infrastructure/pos-api-token.store";

/**
 * PHASE-061 (W-199 — T-07, D-07): THE EXTERNAL ORDER PUSH — the ONE
 * writer behind POST /api/v1/pos/external/orders. THE SAME-SEAM LAW
 * (D-07's own letter): an external order IS a POS sale — the push
 * resolves its payload onto the PosSaleService.submit/submitOffline
 * seam (NEVER a second sale path; the same terminal/line/tender/
 * posting/idempotence floors the counter + the offline drain ride).
 *
 * THE PAYLOAD CONTRACT (D-07): the terminal ref (the terminal CODE the
 * external register is configured against) · the lines (items/barcodes/
 * qty/prices OR the resolved item refs — a barcode line resolves through
 * the 0009 (tenant, code) register probe; an itemId line rides verbatim)
 * · the payments (CASH|CARD|GIFT_CARD|LOYALTY — the D-05 extended union;
 * the gift-card/loyalty legs re-validate server-side under the OFFLINE
 * floors: in-bounds posts atomically, an over-spend AUTO-REVERSES —
 * INV-044, the D-13 policy verbatim: the external register settled the
 * sale at its own counter; the server re-validates) · the discounts (the
 * per-line discountAmount) · the customer ref (the partner CODE,
 * optional — absent = the walk-in) · the external receipt number for
 * replay.
 *
 * THE INV-013 REPLAY (D-07: "the replay with the same key returns the
 * original result"): the (terminal, external receipt number) pair IS
 * the dedupe key — the SAME structural floor the offline drain rides
 * (findPosInvoiceByOfflineNo): a replay returns the original invoice
 * with `replay: true` and ZERO additional ledger effects (the Idempotency-Key
 * header is REQUIRED by the global POST guard's carve-out and recorded
 * on the audit row; the OFF-pair is the structural idempotence).
 *
 * THE PER-ACTION FEATURE FLOOR (BR-039's own letter — "server-side check
 * at request time AND per action"): the push re-reads the tenant's
 * materialized entitlements — `pos.retail_suite` off refuses typed
 * FeatureNotEntitledError (the anonymous guard cannot run on the
 * token-credentialed plane; the honest service-side floor, disclosed).
 */

/** The external line contract — itemId OR barcode (exactly one), qty,
 * unitPrice (the external register's settled price — the BR-003
 * staleness gate rides the sale path unchanged), the optional discount. */
export interface ExternalOrderLine {
  readonly itemId?: string | null;
  readonly barcode?: string | null;
  readonly qty: string;
  readonly unitPrice: string;
  readonly discountAmount?: string | null;
}

export interface ExternalOrderInput {
  readonly terminalRef: string;
  readonly lines: readonly ExternalOrderLine[];
  readonly payments: readonly {
    method: "CASH" | "CARD" | "GIFT_CARD" | "LOYALTY";
    amount: string;
    reference?: string | null;
    giftCardId?: string | null;
    loyaltyAccountId?: string | null;
    points?: number | null;
  }[];
  readonly customerRef?: string | null;
  readonly externalReceiptNo: string;
  readonly idempotencyKey: string;
  readonly eReceipt?: "NONE" | "EMAIL" | "WHATSAPP" | "BOTH" | null;
}

export interface ExternalOrderResult {
  readonly invoiceId: string;
  readonly invoiceNo: string | null;
  readonly totalGross: string;
  readonly postedJournalId: string | null;
  readonly replay: boolean;
}

@Injectable()
export class PosExternalOrderService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    // THE EXPLICIT @Inject (the standing discipline — the esbuild/tsx
    // plane never emits design:paramtypes; never a bare param).
    @Inject(PosSaleService) private readonly sales: PosSaleService,
  ) {}

  async push(resolved: ResolvedPosToken, input: ExternalOrderInput): Promise<ExternalOrderResult> {
    if (input.lines.length === 0) {
      throw new PosExternalOrderInvalidError("at least one order line is required");
    }
    if (input.externalReceiptNo.trim().length === 0) {
      throw new PosExternalOrderInvalidError("the external receipt number is required for replay");
    }

    return withTenant(resolved.tenantId, async () => {
      // THE PER-ACTION FEATURE FLOOR (BR-039 — the disclosed service-side
      // reading for the token-credentialed plane).
      const entitlements = await tenantActiveEntitlements(resolved.tenantId);
      if (!entitlements.some((row) => row.featureKey === "pos.retail_suite")) {
        throw new FeatureNotEntitledError("pos.retail_suite");
      }

      // THE TERMINAL REF — the external register's configured code.
      const terminal = await posStore.findTerminalByCode(input.terminalRef);
      if (terminal === undefined || terminal.status !== "ACTIVE") {
        // A7 parity: unknown, foreign, and inactive render identically.
        throw new PosExternalTerminalUnknownError(input.terminalRef);
      }

      // THE CUSTOMER REF — the partner CODE (optional; absent = walk-in).
      let customerId: string | null = null;
      if (input.customerRef !== null && input.customerRef !== undefined && input.customerRef !== "") {
        const partner = await partnersStore.findPartnerByCode(input.customerRef);
        if (partner === undefined) {
          throw new PosExternalCustomerUnknownError(input.customerRef);
        }
        customerId = partner.id;
      }

      // THE LINES — itemId verbatim OR the barcode probe (D-07's
      // "items/barcodes/qty/prices OR the resolved item refs").
      const lines = await Promise.all(
        input.lines.map(async (line) => {
          if (line.itemId !== undefined && line.itemId !== null && line.itemId !== "") {
            return {
              itemId: line.itemId,
              qty: line.qty,
              unitPrice: line.unitPrice,
              discountAmount: line.discountAmount ?? null,
              taxCodeId: null,
            };
          }
          if (line.barcode !== undefined && line.barcode !== null && line.barcode !== "") {
            const itemId = await tokenStore.findItemIdByBarcode(line.barcode);
            if (itemId === undefined) {
              throw new PosExternalBarcodeUnknownError(line.barcode);
            }
            return {
              itemId,
              qty: line.qty,
              unitPrice: line.unitPrice,
              discountAmount: line.discountAmount ?? null,
              taxCodeId: null,
            };
          }
          throw new PosExternalOrderInvalidError(
            "every order line carries an itemId or a barcode — exactly one",
          );
        }),
      );

      // THE SAME-SEAM PUSH (D-07: never a second sale path): the external
      // receipt number rides the OFFLINE provenance slot — the INV-013
      // replay's structural floor (the (terminal, number) pair) + the
      // OFFLINE redemption floors (the D-13 re-validation + the INV-044
      // over-spend auto-reversal) come with the submitOffline seam.
      const result = await this.sales.submitOffline({
        terminalId: terminal.id,
        customerId,
        lines,
        tenders: input.payments.map((payment) => ({
          method: payment.method,
          amount: payment.amount,
          reference: payment.reference ?? null,
          giftCardId: payment.giftCardId ?? null,
          loyaltyAccountId: payment.loyaltyAccountId ?? null,
          points: payment.points ?? null,
        })),
        orderType: "COUNTER",
        checkId: null,
        offlineReceiptNo: input.externalReceiptNo,
        eReceipt: input.eReceipt ?? null,
        actorId: null,
        idempotencyKey: input.idempotencyKey,
      });

      if (!result.replay) {
        await this.audit.record({
          action: "pos_external_order.pushed",
          entityType: "sales_invoice",
          entityId: result.invoice.id,
          after: {
            tokenId: resolved.id,
            tokenNo: resolved.tokenNo,
            terminalRef: input.terminalRef,
            externalReceiptNo: input.externalReceiptNo,
            idempotencyKey: input.idempotencyKey,
            invoiceNo: result.invoice.invoiceNo,
          },
        });
      }

      return {
        invoiceId: result.invoice.id,
        invoiceNo: result.invoice.invoiceNo,
        totalGross: result.invoice.totalGross,
        postedJournalId: result.invoice.postedJournalId ?? null,
        replay: result.replay,
      };
    });
  }
}
