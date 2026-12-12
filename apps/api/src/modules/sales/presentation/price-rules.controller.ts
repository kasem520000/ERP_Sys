import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, ParseUUIDPipe, Patch, Post, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { envelope } from "../../../infra/http/envelope";
import { PriceRuleService } from "../application/price-rule-service";

/**
 * Price-rule routes (PHASE-060 W-181 — T-08; matrix §3.36 — the 0206-seeded
 * `pricing.rules` key): the FORMULA REGISTER on the existing price lists
 * (D-09) + THE PREVIEW (the parity law: the same derivation the resolution
 * engine freezes into the quote/order line). Every route is
 * permission-guarded, feature-gated on `crm.depth`, and returns the
 * success envelope; the static `preview` segment precedes `:id` (the Nest
 * route-order law, the W-178 lesson).
 *
 * THE RULES CONSOLE surface rides W-188 (the remaining-screens wave per
 * the master plan's own ledger — the wave's row carries the API + the
 * preview parity only); the probe console at /pricing/agreements already
 * renders the FORMULA trace step through the shared api-types vocabulary.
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
const PERCENT = z.string().regex(/^\d+(\.\d{1,4})?$/);
const AMOUNT = z.string().regex(/^\d+(\.\d{1,4})?$/);
const ROUNDING = z.enum(["NONE", "UP", "DOWN", "NEAREST"]);
const KIND = z.enum(["COST_PLUS_MARGIN", "FIXED_MARKUP"]);

const shapeSchema = {
  priceListId: UUID,
  itemId: UUID.nullable().optional(),
  itemCategoryId: UUID.nullable().optional(),
  ruleKind: KIND,
  marginPercent: PERCENT.nullable().optional(),
  markupAmount: AMOUNT.nullable().optional(),
  rounding: ROUNDING.default("NONE"),
  roundingPrecision: z.coerce.number().int().min(0).max(6).default(2),
  position: z.coerce.number().int().min(0).default(0),
  note: NOTE,
  noteAr: NOTE,
};

const createSchema = z.object(shapeSchema);
const updateSchema = z.object(shapeSchema);
const previewSchema = z.object({
  priceListId: UUID,
  itemId: UUID,
});

@Controller("api/v1/pricing")
export class PriceRulesController {
  constructor(@Inject(PriceRuleService) private readonly rules: PriceRuleService) {}

  @Get("rules")
  @RequirePermissions("pricing.rules")
  @RequireFeature("crm.depth")
  async list(
    @Query("priceListId") priceListId?: string,
    @Query("activeOnly") activeOnly?: string,
    @Query("limit") limit?: string,
  ) {
    return envelope(
      await this.rules.list({
        priceListId: priceListId === undefined || priceListId === "" ? undefined : UUID.parse(priceListId),
        activeOnly: activeOnly === "true" || activeOnly === "1",
        limit: LIMIT.parse(limit ?? 200),
      }),
    );
  }

  @Post("rules")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("pricing.rules")
  @RequireFeature("crm.depth")
  async create(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = createSchema.parse(body);
    return envelope(
      await this.rules.create({
        priceListId: input.priceListId,
        itemId: input.itemId ?? null,
        itemCategoryId: input.itemCategoryId ?? null,
        ruleKind: input.ruleKind,
        marginPercent: input.marginPercent ?? null,
        markupAmount: input.markupAmount ?? null,
        rounding: input.rounding,
        roundingPrecision: input.roundingPrecision,
        position: input.position,
        note: input.note ?? null,
        noteAr: input.noteAr ?? null,
        actorId: identity.userId,
      }),
    );
  }

  /** THE PREVIEW (D-09's parity law — the same derivation the engine
   * freezes into the document; the static segment BEFORE :id). */
  @Get("rules/preview")
  @RequirePermissions("pricing.rules")
  @RequireFeature("crm.depth")
  async preview(@Query() raw: unknown) {
    const input = previewSchema.parse(raw);
    return envelope(await this.rules.preview({ priceListId: input.priceListId, itemId: input.itemId }));
  }

  @Get("rules/:id")
  @RequirePermissions("pricing.rules")
  @RequireFeature("crm.depth")
  async get(@Param("id", ParseUUIDPipe) id: string) {
    return envelope(await this.rules.find(id));
  }

  /** The configuration rewrite (the full shape — the version + 1 stamp). */
  @Patch("rules/:id")
  @RequirePermissions("pricing.rules")
  @RequireFeature("crm.depth")
  async update(@Req() request: Request, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = updateSchema.parse(body);
    return envelope(
      await this.rules.update(id, {
        priceListId: input.priceListId,
        itemId: input.itemId ?? null,
        itemCategoryId: input.itemCategoryId ?? null,
        ruleKind: input.ruleKind,
        marginPercent: input.marginPercent ?? null,
        markupAmount: input.markupAmount ?? null,
        rounding: input.rounding,
        roundingPrecision: input.roundingPrecision,
        position: input.position,
        note: input.note ?? null,
        noteAr: input.noteAr ?? null,
        actorId: identity.userId,
      }),
    );
  }

  @Post("rules/:id/activate")
  @RequirePermissions("pricing.rules")
  @RequireFeature("crm.depth")
  async activate(@Req() request: Request, @Param("id", ParseUUIDPipe) id: string) {
    const identity = requireIdentity(request);
    return envelope(await this.rules.activate(id, identity.userId));
  }

  @Post("rules/:id/deactivate")
  @RequirePermissions("pricing.rules")
  @RequireFeature("crm.depth")
  async deactivate(@Req() request: Request, @Param("id", ParseUUIDPipe) id: string) {
    const identity = requireIdentity(request);
    return envelope(await this.rules.deactivate(id, identity.userId));
  }
}
