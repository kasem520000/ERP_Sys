import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, ParseUUIDPipe, Post, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { envelope } from "../../../infra/http/envelope";
import { RebateService } from "../application/rebate-service";

/**
 * Rebate routes (PHASE-060 T-06; matrix §3.36 — the 0206-seeded
 * `sales.rebates` key): the append-only agreement register (the
 * yearly volume scales, the amendment ladder), the accrual register +
 * THE PERIOD CLOSE (the G-75 posting), and the credit-note settlement
 * with its preview. Every route is permission-guarded, feature-gated on
 * `crm.depth` (the depth family's own flag), and returns the success
 * envelope; foreign or unknown ids are 404-shaped (A7). The static
 * segments (`versions/:no`, `preview`) precede `:id` (the Nest
 * route-order law, the W-178 lesson).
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
const YEAR = z.coerce.number().int().min(2000).max(2100);
const MONTH = z.coerce.number().int().min(1).max(12);
const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const NOTE = z.string().min(1).max(2000).nullable().optional();
const AGREEMENT_NO = z.string().regex(/^[\w/-]{1,64}$/);

const TIER = z.object({
  min_qty: z.union([z.string().regex(/^\d+(\.\d{1,6})?$/), z.number().nonnegative()]),
  rate_percent: z.union([z.string().regex(/^\d+(\.\d{1,4})?$/), z.number().min(0).max(100)]),
});

const agreementSchema = z
  .object({
    agreementNo: AGREEMENT_NO,
    partnerId: UUID,
    itemId: UUID.nullable().optional(),
    itemCategoryId: UUID.nullable().optional(),
    startsOn: DATE,
    endsOn: DATE,
    scale: z.array(TIER).min(1).max(20),
    settlementTerms: NOTE,
    settlementTermsAr: NOTE,
    note: NOTE,
    noteAr: NOTE,
  })
  .superRefine((value, ctx) => {
    const hasItem = (value.itemId ?? null) !== null;
    const hasCategory = (value.itemCategoryId ?? null) !== null;
    if (hasItem === hasCategory) {
      ctx.addIssue({
        code: "custom",
        message: "the agreement scope requires EXACTLY ONE of itemId or itemCategoryId",
      });
    }
  });

const amendSchema = z.object({
  startsOn: DATE,
  endsOn: DATE,
  scale: z.array(TIER).min(1).max(20),
  settlementTerms: NOTE,
  settlementTermsAr: NOTE,
  note: NOTE,
  noteAr: NOTE,
});

const closeSchema = z.object({
  year: YEAR,
  month: MONTH,
});

const settleSchema = z.object({
  accrualIds: z.array(UUID).min(1),
  invoiceId: UUID,
  noteDate: DATE,
  note: NOTE,
  noteAr: NOTE,
});

@Controller("api/v1/sales")
export class RebatesController {
  constructor(@Inject(RebateService) private readonly rebates: RebateService) {}

  // -- the agreement register (the static `versions` before `:id`) -------------

  @Get("rebate-agreements")
  @RequirePermissions("sales.rebates")
  @RequireFeature("crm.depth")
  async listAgreements(
    @Query("partnerId") partnerId?: string,
    @Query("status") status?: string,
    @Query("limit") limit?: string,
  ) {
    return envelope(
      await this.rebates.list({
        partnerId: partnerId === undefined || partnerId === "" ? undefined : UUID.parse(partnerId),
        status,
        limit: LIMIT.parse(limit ?? 200),
      }),
    );
  }

  @Post("rebate-agreements")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("sales.rebates")
  @RequireFeature("crm.depth")
  async createAgreement(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = agreementSchema.parse(body);
    return envelope(
      await this.rebates.create({
        agreementNo: input.agreementNo,
        partnerId: input.partnerId,
        itemId: input.itemId ?? null,
        itemCategoryId: input.itemCategoryId ?? null,
        startsOn: input.startsOn,
        endsOn: input.endsOn,
        scale: input.scale,
        settlementTerms: input.settlementTerms ?? null,
        settlementTermsAr: input.settlementTermsAr ?? null,
        note: input.note ?? null,
        noteAr: input.noteAr ?? null,
        actorId: identity.userId,
      }),
    );
  }

  /** The append-only ladder of one agreement_no (the version history). */
  @Get("rebate-agreements/versions/:no")
  @RequirePermissions("sales.rebates")
  @RequireFeature("crm.depth")
  async versions(@Param("no") no: string) {
    return envelope(await this.rebates.versions(AGREEMENT_NO.parse(no)));
  }

  @Get("rebate-agreements/:id")
  @RequirePermissions("sales.rebates")
  @RequireFeature("crm.depth")
  async getAgreement(@Param("id", ParseUUIDPipe) id: string) {
    return envelope(await this.rebates.find(id));
  }

  @Post("rebate-agreements/:id/activate")
  @RequirePermissions("sales.rebates")
  @RequireFeature("crm.depth")
  async activate(@Req() request: Request, @Param("id", ParseUUIDPipe) id: string) {
    const identity = requireIdentity(request);
    return envelope(await this.rebates.activate(id, identity.userId));
  }

  /** THE AMENDMENT (the append-only law): a new version row; the previous
   * ACTIVE version flips SUPERSEDED (never an in-place rewrite). */
  @Post("rebate-agreements/:id/amend")
  @RequirePermissions("sales.rebates")
  @RequireFeature("crm.depth")
  async amend(@Req() request: Request, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = amendSchema.parse(body);
    return envelope(
      await this.rebates.amend(
        id,
        {
          startsOn: input.startsOn,
          endsOn: input.endsOn,
          scale: input.scale,
          settlementTerms: input.settlementTerms ?? null,
          settlementTermsAr: input.settlementTermsAr ?? null,
          note: input.note ?? null,
          noteAr: input.noteAr ?? null,
        },
        identity.userId,
      ),
    );
  }

  @Post("rebate-agreements/:id/cancel")
  @RequirePermissions("sales.rebates")
  @RequireFeature("crm.depth")
  async cancel(@Req() request: Request, @Param("id", ParseUUIDPipe) id: string) {
    const identity = requireIdentity(request);
    return envelope(await this.rebates.cancel(id, identity.userId));
  }

  // -- the accrual register + the close (the static `preview` before `:id`) ----

  @Get("rebate-accruals")
  @RequirePermissions("sales.rebates")
  @RequireFeature("crm.depth")
  async listAccruals(
    @Query("agreementNo") agreementNo?: string,
    @Query("year") year?: string,
    @Query("month") month?: string,
    @Query("status") status?: string,
    @Query("limit") limit?: string,
  ) {
    return envelope(
      await this.rebates.listAccruals({
        agreementNo: agreementNo === undefined || agreementNo === "" ? undefined : AGREEMENT_NO.parse(agreementNo),
        year: year === undefined ? undefined : YEAR.parse(year),
        month: month === undefined ? undefined : MONTH.parse(month),
        status,
        limit: LIMIT.parse(limit ?? 200),
      }),
    );
  }

  /** The close preview (read-only): the projection per in-force agreement —
   * the period volume, the cumulative yearly volume, the tier in force,
   * the projected accrual, the ALREADY_CLOSED/ZERO states. */
  @Get("rebate-accruals/preview")
  @RequirePermissions("sales.rebates")
  @RequireFeature("crm.depth")
  async previewClose(@Query("year") year?: string, @Query("month") month?: string) {
    return envelope(
      await this.rebates.previewClose({ year: YEAR.parse(year ?? ""), month: MONTH.parse(month ?? "") }),
    );
  }

  /** THE PERIOD CLOSE: the G-75 posting per in-force agreement (the
   * explicit operator-triggered close — the monthly job runs the same
   * service). */
  @Post("rebate-accruals/close")
  @RequirePermissions("sales.rebates")
  @RequireFeature("crm.depth")
  async close(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = closeSchema.parse(body);
    return envelope(await this.rebates.runClose({ year: input.year, month: input.month }, identity.userId));
  }

  @Get("rebate-accruals/:id")
  @RequirePermissions("sales.rebates")
  @RequireFeature("crm.depth")
  async getAccrual(@Param("id", ParseUUIDPipe) id: string) {
    return envelope(await this.rebates.findAccrual(id));
  }

  // -- the settlement (the existing credit-note plane) --------------------------

  /** The settlement preview BEFORE the posting (the phase doc §7's
   * mitigation): the rows, the total, the reference invoice's outstanding,
   * the return window, the chosen line — read-only. */
  @Post("rebate-settlements/preview")
  @RequirePermissions("sales.rebates")
  @RequireFeature("crm.depth")
  async settlePreview(@Body() body: unknown) {
    const input = settleSchema.parse(body);
    return envelope(
      await this.rebates.settlePreview({
        accrualIds: input.accrualIds,
        invoiceId: input.invoiceId,
        noteDate: input.noteDate,
      }),
    );
  }

  /** THE SETTLEMENT: the credit note through the existing plane + the
   * companion liability release + the rows flip SETTLED — one UoW. */
  @Post("rebate-settlements")
  @RequirePermissions("sales.rebates")
  @RequireFeature("crm.depth")
  async settle(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = settleSchema.parse(body);
    return envelope(
      await this.rebates.settle({
        accrualIds: input.accrualIds,
        invoiceId: input.invoiceId,
        noteDate: input.noteDate,
        note: input.note ?? null,
        noteAr: input.noteAr ?? null,
        actorId: identity.userId,
      }),
    );
  }
}
