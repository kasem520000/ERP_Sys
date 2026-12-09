import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { envelope } from "../../../infra/http/envelope";
import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { ConsentService } from "../application/consent-service";

/**
 * PHASE-058 (W-141 — T-09, CR-28/G-02, dated 2026-12-09): the
 * marketing-consent register's session-plane routes — the governance
 * board's own family (`/governance/consent`, the W-147 web plane's
 * backend):
 *
 * - GET  /api/v1/governance/consent — the register read (the purpose ×
 *   channel matrix, the granted/withdrawn timestamps, the evidence
 *   source — the whole register in one honest render);
 * - POST /api/v1/governance/consent — THE GRANT (the idempotent upsert:
 *   the (contact, purpose, channel) row replaces its own record; the
 *   evidence source REQUIRED — the GDPR demonstrability law);
 * - POST /api/v1/governance/consent/:id/withdraw — THE WITHDRAWAL (the
 *   frozen evidence: withdrawn_at stamps the row, never a delete;
 *   idempotent on an already-withdrawn row);
 * - GET  /api/v1/governance/consent/contacts/:contactId — the contact's
 *   own matrix read (the per-contact board the suppression check reads).
 *
 * Every route is permission-guarded (`governance.consent` — the
 * 0187-seeded key, matrix §3.34) and feature-gated (`governance.suite` —
 * the entitlement plane, business/enterprise per 0187 §2).
 */

const grantSchema = z.object({
  partnerContactId: z.string().uuid(),
  purpose: z
    .string()
    .regex(/^[a-z][a-z0-9_]{1,63}$/, "the purpose must be lowercase snake_case (2..64)"),
  channel: z.enum(["EMAIL", "WHATSAPP", "SMS"]),
  evidenceSource: z.string().min(1).max(500),
  notes: z.string().max(4_000).nullable().optional(),
});

const listQuerySchema = z.object({
  contactId: z.string().uuid().optional(),
  purpose: z.string().max(64).optional(),
  channel: z.enum(["EMAIL", "WHATSAPP", "SMS"]).optional(),
});

const UUID = z.string().uuid();

/** The active-tenant-narrowed session (the UnauthenticatedError floor for
 * the anonymous + the tenant-less shapes — the module's own pattern). */
function sessionOf(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

@Controller("api/v1/governance/consent")
export class ConsentController {
  constructor(@Inject(ConsentService) private readonly consent: ConsentService) {}

  @Get()
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.consent")
  async list(@Req() request: Request, @Query() query: unknown): Promise<unknown> {
    const identity = sessionOf(request);
    const filter = listQuerySchema.parse(query);
    return envelope(
      await this.consent.list(identity.activeTenantId, {
        partnerContactId: filter.contactId,
        purpose: filter.purpose,
        channel: filter.channel,
      }),
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.consent")
  async grant(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = sessionOf(request);
    const input = grantSchema.parse(body);
    const row = await this.consent.grant(identity.userId, identity.activeTenantId, {
      partnerContactId: input.partnerContactId,
      purpose: input.purpose,
      channel: input.channel,
      evidenceSource: input.evidenceSource,
      notes: input.notes ?? null,
    });
    return envelope(row);
  }

  @Post(":id/withdraw")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.consent")
  async withdraw(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(
      await this.consent.withdraw(identity.userId, identity.activeTenantId, UUID.parse(id)),
    );
  }

  @Get("contacts/:contactId")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.consent")
  async matrix(
    @Req() request: Request,
    @Param("contactId") contactId: string,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(
      await this.consent.listForContact(identity.activeTenantId, UUID.parse(contactId)),
    );
  }
}
