import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { envelope } from "../../../infra/http/envelope";
import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { PlatformScope } from "../../../infra/auth/platform-scope.decorator";
import { UnauthenticatedError } from "../../identity/api/identity";
import { PartnerService } from "../application/partner-service";

/**
 * PHASE-065 (W-270 — T-03, CR-35/D-09, dated 2026-12-17): THE PARTNER
 * PROGRAM CONSOLE — the platform-OPERATOR plane over the 0236
 * partner registers: the partners board (list + search), the create
 * act (the ONE-TIME portal credential returns in the response and
 * NEVER again — only its sha256 digest persists), the update act (the
 * margin band + the ACTIVE/SUSPENDED/RETIRED ladder + the contact),
 * the attribution + RECORDED-CONSENT board (the acceptance #3 write
 * side; the read-side floor is the 0241 consent-gated portal
 * projection), and the commission statements (the D-04 fold through
 * the definer aggregate; statements, NEVER payouts — CR-29).
 *
 * Every route on the 0239-seeded `growth.partners.manage` key (matrix
 * §3.41; the phase doc §4 law: platform_admin template ONLY — a
 * tenant user is 403 on every route here, by design). ROUTE_PERMISSIONS
 * 1,793 → 1,800 (the seven session-plane rows; zero new keys — the
 * 0239 seed already owns the key). Reads carry no audit row (the SLO
 * precedent — only state changes do); the store rows' own stamps are
 * the acts' evidence this wave (the statement's computed_by + the
 * consent's granted_by carry the operator's attested identity).
 *
 * THE WAVE BOUNDARY (the work order's own fence): api only — NO web
 * surface, NO portal login route (W-271's own wave: the public token
 * login + the partner-plane views). The finalize act is the service's
 * own floor this wave (proven by the specs); its console route rides a
 * later wave per the order's exact +7.
 */

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

const partnerParamSchema = z.object({ id: z.string().uuid() });

const createPartnerSchema = z.object({
  /** Absent/empty = the service generates the code (the unambiguous
   * alphabet inside the ^[A-Z0-9]{4,20}$ floor). */
  code: z.string().max(20).nullable().optional(),
  name: z.string().min(1).max(120),
  contactName: z.string().max(120).nullable().optional(),
  contactEmail: z.string().email().max(254),
  marginPercent: z.number(),
});

const updatePartnerSchema = z.object({
  marginPercent: z.number().optional(),
  status: z.enum(["ACTIVE", "SUSPENDED", "RETIRED"]).optional(),
  contactName: z.string().max(120).nullable().optional(),
  contactEmail: z.string().email().max(254).optional(),
  /** PHASE-065 (W-271 — D-10): the white-label brand patch — the loose
   * wire shape here; the SERVICE's own zod + typed floors own the real
   * validation (the HEX color, the enabled floor "a color or a
   * logo" — the PartnerBrandInvalidError 422, never a raw zod error). */
  brand: z
    .object({
      primaryColor: z.string().max(7).nullable().optional(),
      logoUrl: z.string().max(300).nullable().optional(),
      tagline: z.string().max(200).nullable().optional(),
    })
    .strict()
    .nullable()
    .optional(),
});

const attributeSchema = z.object({
  tenantId: z.string().uuid(),
  /** The optional consent carried WITH the attribution (the operator's
   * attestation — granted_by carries the attested identity). */
  consent: z
    .object({
      grantedBy: z.string().min(1).max(100),
      scope: z.literal("STATUS_ONLY"),
    })
    .nullable()
    .optional(),
});

const computeStatementSchema = z.object({
  periodStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  periodEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

@Controller("api/v1/platform/growth")
@PlatformScope()
export class PartnerConsoleController {
  constructor(
    @Inject(PartnerService) private readonly partners: PartnerService,
  ) {}

  /** The partners board (list + search over code/name/contact email). */
  @Get("partners")
  @RequirePermissions("growth.partners.manage")
  async list(@Query("search") search?: string): Promise<{ data: unknown; meta: { requestId: string } }> {
    return envelope(await this.partners.listPartners(search ?? undefined));
  }

  /**
   * THE CREATE ACT — the response carries the ONE-TIME portal
   * credential ("{salt}.{secret}"): it is shown here and NEVER again
   * (only its sha256 digest persists on the row).
   */
  @Post("partners")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("growth.partners.manage")
  async create(
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const input = createPartnerSchema.parse(body);
    const created = await this.partners.createPartner({
      code: input.code ?? null,
      name: input.name,
      contactName: input.contactName ?? null,
      contactEmail: input.contactEmail,
      marginPercent: input.marginPercent,
    });
    return envelope(created);
  }

  /** THE UPDATE ACT — margin/status (the ladder) /contact/brand (the
   * white-label patch — D-10, W-271's extension on the CONSOLE plane
   * only; the partner portal is read-only by law). */
  @Patch("partners/:id")
  @RequirePermissions("growth.partners.manage")
  async update(
    @Param() params: unknown,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const { id } = partnerParamSchema.parse(params);
    const input = updatePartnerSchema.parse(body);
    return envelope(
      await this.partners.updatePartner(id, {
        marginPercent: input.marginPercent,
        status: input.status,
        contactName: input.contactName,
        contactEmail: input.contactEmail,
        brand: input.brand,
      }),
    );
  }

  /** THE ATTRIBUTION + CONSENT BOARD (the operator's whole-board view:
   * every link — consented or not; the PARTNER's own view is the
   * consent-gated 0241 projection, W-271's plane). */
  @Get("partners/:id/links")
  @RequirePermissions("growth.partners.manage")
  async links(
    @Param() params: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const { id } = partnerParamSchema.parse(params);
    return envelope(await this.partners.listLinks(id));
  }

  /** THE ATTRIBUTE/CONSENT ACT (idempotent per partner × tenant; the
   * optional consent lands with the link — or on a consent-less
   * existing link). */
  @Post("partners/:id/links")
  @HttpCode(HttpStatus.OK)
  @RequirePermissions("growth.partners.manage")
  async attribute(
    @Param() params: unknown,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const { id } = partnerParamSchema.parse(params);
    const input = attributeSchema.parse(body);
    return envelope(
      await this.partners.attributeTenant({
        partnerId: id,
        tenantId: input.tenantId,
        consent: input.consent ?? null,
      }),
    );
  }

  /** THE COMPUTE ACT — the attributed revenue fold (the 0241 definer
   * aggregate) × the partner's margin → ONE DRAFT statement on the uq
   * (partner, period) pair. */
  @Post("partners/:id/statements")
  @HttpCode(HttpStatus.OK)
  @RequirePermissions("growth.partners.manage")
  async compute(
    @Req() request: Request,
    @Param() params: unknown,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const { id } = partnerParamSchema.parse(params);
    const input = computeStatementSchema.parse(body);
    return envelope(
      await this.partners.computeStatement({
        partnerId: id,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        computedBy: identity.userId,
      }),
    );
  }

  /** The partner's statements board (newest period first). */
  @Get("partners/:id/statements")
  @RequirePermissions("growth.partners.manage")
  async statements(
    @Param() params: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const { id } = partnerParamSchema.parse(params);
    return envelope(await this.partners.listStatements(id));
  }
}
