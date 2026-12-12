import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, ParseUUIDPipe, Post, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { envelope } from "../../../infra/http/envelope";
import { DropShipService } from "../application/drop-ship-service";
import { DropShipInvalidError } from "../domain/sales-errors";

/**
 * Drop-ship routes (PHASE-060 W-184 — T-11; matrix §3.36 — the
 * 0210-seeded `sales.drop_ship` key): the chain console — the list, the
 * link creation (the act that mints the supplier PO through the EXISTING
 * purchasing plane), the read, THE G-76 SHIP-CONFIRM, and the customer
 * billing bind. Every route is permission-guarded, feature-gated on
 * `crm.depth`, and returns the success envelope; the static
 * `drop-ships` segment precedes `:id` (the Nest route-order law, the
 * W-178 lesson).
 *
 * THE FIVE ROUTES bind the key seeded at 0210 §3 (keys-seed-first — the
 * 0169 §3 precedent honored at its own service wave); the cancel law is
 * the store/service-level floor (the shipped history is immutable — the
 * golden suite proves the refusal; no HTTP surface flips history).
 */

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

const UUID = z.string().uuid();
const LIMIT = z.coerce.number().int().min(1).max(500);
const NOTE = z.string().min(1).max(2000).nullable().optional();
const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "ISO date");
const QTY = z.string().regex(/^\d+(\.\d{1,4})?$/, "positive decimal (≤ 4dp)");
const COST = z.string().regex(/^\d+(\.\d{1,6})?$/, "non-negative decimal (≤ 6dp)");

const createSchema = z.object({
  orderLineId: UUID,
  supplierId: UUID,
  qty: QTY,
  /** REQUIRED (D-12): the drop-ship PO line carries the supplier's cost. */
  supplierUnitCost: COST,
  expectedDate: DATE.nullable().optional(),
  note: NOTE,
  noteAr: NOTE,
});

const shipConfirmSchema = z.object({
  /** THE G-76 TIMESTAMP — the journal's entry date (the COGS moment). */
  confirmDate: DATE,
});

const bindBillingSchema = z.object({
  invoiceLineId: UUID,
});

@Controller("api/v1/sales")
export class DropShipController {
  constructor(@Inject(DropShipService) private readonly dropShip: DropShipService) {}

  @Get("drop-ships")
  @RequirePermissions("sales.drop_ship")
  @RequireFeature("crm.depth")
  async list(
    @Query("status") status?: string,
    @Query("orderId") orderId?: string,
    @Query("limit") limit?: string,
  ) {
    const statuses = ["PENDING", "PO_CREATED", "SHIPPED", "BILLED", "CANCELLED"] as const;
    const parsedStatus =
      status === undefined || status === ""
        ? undefined
        : statuses.find((candidate) => candidate === status);
    if (status !== undefined && status !== "" && parsedStatus === undefined) {
      throw new DropShipInvalidError(
        `status must be one of ${statuses.join(" | ")}: ${status}`,
      );
    }
    return envelope(
      await this.dropShip.list({
        status: parsedStatus,
        orderId: orderId === undefined || orderId === "" ? undefined : UUID.parse(orderId),
        limit: LIMIT.parse(limit ?? 200),
      }),
    );
  }

  @Post("drop-ships")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("sales.drop_ship")
  @RequireFeature("crm.depth")
  async create(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = createSchema.parse(body);
    return envelope(
      await this.dropShip.create({
        orderLineId: input.orderLineId,
        supplierId: input.supplierId,
        qty: input.qty,
        supplierUnitCost: input.supplierUnitCost,
        expectedDate: input.expectedDate ?? null,
        note: input.note ?? null,
        noteAr: input.noteAr ?? null,
        actorId: identity.userId,
      }),
    );
  }

  @Get("drop-ships/:id")
  @RequirePermissions("sales.drop_ship")
  @RequireFeature("crm.depth")
  async get(@Param("id", ParseUUIDPipe) id: string) {
    return envelope(await this.dropShip.find(id));
  }

  /** THE G-76 ACT: the ship-confirm — COGS recognized at exactly this
   * moment (the journal's entry date = the confirm event; never the
   * order, never the billing). */
  @Post("drop-ships/:id/ship-confirm")
  @RequirePermissions("sales.drop_ship")
  @RequireFeature("crm.depth")
  async shipConfirm(@Req() request: Request, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = shipConfirmSchema.parse(body);
    return envelope(
      await this.dropShip.shipConfirm({
        id,
        confirmDate: input.confirmDate,
        actorId: identity.userId,
      }),
    );
  }

  /** The chain's last slot: the customer billing bind (the POSTED
   * invoice line carrying the link's own item). */
  @Post("drop-ships/:id/bind-billing")
  @RequirePermissions("sales.drop_ship")
  @RequireFeature("crm.depth")
  async bindBilling(@Req() request: Request, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = bindBillingSchema.parse(body);
    return envelope(
      await this.dropShip.bindBilling({
        id,
        invoiceLineId: input.invoiceLineId,
        actorId: identity.userId,
      }),
    );
  }
}
