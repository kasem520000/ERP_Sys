/**
 * PHASE-056 (W-110 — T-15, D-15): the provider-events register read — the
 * payment webhook console's OWN session plane (the 055 delivery console
 * pattern: the console renders the ledger rows VERBATIM, zero client-side
 * recomputation — the payload is the provider's own recorded bytes, the
 * signature/status/receipt columns the ledger's own display state):
 *
 * - GET /api/v1/billing/payment-webhook-events — the register read
 *   (filters by linkId/status; the newest first, the capped read);
 *
 * The ledger is APPEND-EVIDENCE (the W-101 ingestion discipline): the
 * console NEVER re-fires, never edits, never deletes — an REJECTED row is
 * the signature floor's own record, an IGNORED row the no-op's own record,
 * a PROCESSED row carries the posted receipt's own join. The read is
 * permission-guarded (billing.payment_links.manage — the 0169 seeded key,
 * owner + accountant per the 0142 finance-plane class; the console is the
 * links rail's own ledger face) and feature-gated (billing.payment_links
 * — the 0169 seeded flag). ROUTE_PERMISSIONS 1,427 → 1,428.
 */
import { Controller, Get, Inject, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { envelope } from "../../../infra/http/envelope";
import { PaymentReconciliationService } from "../application/payment-reconciliation";

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

const listQuerySchema = z.object({
  linkId: z.string().uuid().optional(),
  status: z.enum(["RECEIVED", "PROCESSED", "IGNORED", "REJECTED"]).optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
});

@Controller("/api/v1/billing")
export class ProviderEventsController {
  constructor(
    @Inject(PaymentReconciliationService)
    private readonly reconciliation: PaymentReconciliationService,
  ) {}

  @Get("payment-webhook-events")
  @RequireFeature("billing.payment_links")
  @RequirePermissions("billing.payment_links.manage")
  async list(
    @Req() request: Request,
    @Query("linkId") linkId?: string,
    @Query("status") status?: string,
    @Query("limit") limit?: string,
  ) {
    requireIdentity(request);
    const input = listQuerySchema.parse({
      ...(linkId === undefined || linkId === "" ? {} : { linkId }),
      ...(status === undefined || status === "" ? {} : { status }),
      ...(limit === undefined || limit === "" ? {} : { limit }),
    });
    return envelope(
      await this.reconciliation.listEvents({
        linkId: input.linkId,
        status: input.status,
        limit: input.limit ?? 200,
      }),
    );
  }
}
