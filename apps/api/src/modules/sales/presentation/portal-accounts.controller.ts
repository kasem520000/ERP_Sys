import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, ParseUUIDPipe, Patch, Post, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { envelope } from "../../../infra/http/envelope";
import { PortalService } from "../application/portal-service";

/**
 * Portal-accounts admin console (PHASE-060 W-186 — T-13; matrix §3.36 —
 * the 0206-seeded `portal.customer_accounts` key): the staff-side
 * register for the contact-scoped customer-portal logins — the invite
 * (the SHOW-ONCE credential — the P-05 sealed pattern), the console
 * list, the status ladder (INVITED → ACTIVE → SUSPENDED + the
 * re-activation), the locale preference, and the credential ROTATION.
 * Every route is permission-guarded, feature-gated on
 * `sales.customer_portal`, and returns the success envelope; foreign or
 * unknown ids are 404-shaped (A7). THE SHOW-ONCE LAW: the invite and
 * the rotation return the credential exactly ONCE — only the sha256 +
 * salt mirror persists on the row.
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

const inviteSchema = z.object({
  partnerId: UUID,
  contactId: UUID.nullable().optional(),
  displayName: z.string().min(1).max(200),
  email: z.string().email().max(200).nullable().optional(),
  locale: z.enum(["ar", "en"]).default("ar"),
  note: NOTE,
  noteAr: NOTE,
});

const statusSchema = z.object({
  status: z.enum(["INVITED", "ACTIVE", "SUSPENDED"]).refine(
    (value) => value !== "INVITED",
    { message: "no transition ever re-enters INVITED — a fresh credential is a rotation" },
  ),
});

const localeSchema = z.object({ locale: z.enum(["ar", "en"]) });

@Controller("api/v1/sales")
export class PortalAccountsController {
  constructor(@Inject(PortalService) private readonly portal: PortalService) {}

  @Get("portal-accounts")
  @RequirePermissions("portal.customer_accounts")
  @RequireFeature("sales.customer_portal")
  async list(
    @Query("partnerId") partnerId?: string,
    @Query("limit") limit?: string,
  ) {
    return envelope(
      await this.portal.list({
        partnerId: partnerId === undefined ? undefined : UUID.parse(partnerId),
        limit: LIMIT.parse(limit ?? 200),
      }),
    );
  }

  @Post("portal-accounts")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("portal.customer_accounts")
  @RequireFeature("sales.customer_portal")
  async invite(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = inviteSchema.parse(body);
    return envelope(
      await this.portal.invite({
        partnerId: input.partnerId,
        contactId: input.contactId ?? null,
        displayName: input.displayName,
        email: input.email ?? null,
        locale: input.locale,
        note: input.note ?? null,
        noteAr: input.noteAr ?? null,
        actorId: identity.userId,
      }),
    );
  }

  @Patch("portal-accounts/:id/status")
  @RequirePermissions("portal.customer_accounts")
  @RequireFeature("sales.customer_portal")
  async setStatus(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    const identity = requireIdentity(request);
    const input = statusSchema.parse(body);
    return envelope(
      await this.portal.setStatus({ id, status: input.status, actorId: identity.userId }),
    );
  }

  @Patch("portal-accounts/:id/locale")
  @RequirePermissions("portal.customer_accounts")
  @RequireFeature("sales.customer_portal")
  async setLocale(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    const identity = requireIdentity(request);
    const input = localeSchema.parse(body);
    return envelope(
      await this.portal.setLocale({ id, locale: input.locale, actorId: identity.userId }),
    );
  }

  @Post("portal-accounts/:id/rotate")
  @RequirePermissions("portal.customer_accounts")
  @RequireFeature("sales.customer_portal")
  async rotate(@Req() request: Request, @Param("id", ParseUUIDPipe) id: string) {
    const identity = requireIdentity(request);
    return envelope(await this.portal.rotateToken({ id, actorId: identity.userId }));
  }
}
