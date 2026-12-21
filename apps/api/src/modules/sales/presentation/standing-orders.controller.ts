/**
 * PHASE-068 (W-326 — T-08, CR-44) — THE CUSTOMER STANDING-ORDER ENGINE'S
 * ROUTES (the W-325 recurring-controller pattern verbatim — the master
 * plan's W-326 row: «the standing-order register generating sales orders
 * per period with the release discipline mirroring `blanket_orders`
 * (max-commitment caps, over-release typed rejection) + idempotent per
 * period key + the API + the specs»; the 0268 §3 register's own writer
 * wave):
 *
 * - POST   /api/v1/sales/standing-orders — **THE AUTHORING ACT** (the
 *   register lands DRAFT: customer + the order template lines [the same
 *   line shape the order authoring consumes] + cycle + the validity
 *   window + the max-commitment cap + price_locked + currency; the
 *   next-release cursor through the house clipped-calendar law; the
 *   standing number through the numbering reserve — the blanket `BLK-`
 *   mirror)
 * - GET    /api/v1/sales/standing-orders?status=&customerId= — **THE
 *   REGISTER BOARD** (the commitment-cap console walk + the customer
 *   probe)
 * - GET    /api/v1/sales/standing-orders/:id — **THE STANDING-ORDER
 *   READ** (the register row + the commitment arithmetic fold: the
 *   released + the remaining headroom)
 * - POST   /api/v1/sales/standing-orders/:id/activate — **THE DRAFT →
 *   ACTIVE GATE** (the sweep's scan plane opens)
 * - POST   /api/v1/sales/standing-orders/:id/pause — **THE PAUSE (the
 *   suspend act)** (stops FUTURE releases, never the released
 *   commitment)
 * - POST   /api/v1/sales/standing-orders/:id/resume — the pause's
 *   counterpart (the missed periods catch up on the next sweep)
 * - POST   /api/v1/sales/standing-orders/:id/close — **THE CLOSED
 *   TERMINAL (the expire act)** (the blanket close mirror — only an
 *   ACTIVE order closes; an UPDATE never a delete, D-03)
 * - POST   /api/v1/sales/standing-orders/:id/retire — **THE RETIRED
 *   TERMINAL** (an UPDATE never a delete, D-03)
 * - POST   /api/v1/sales/standing-orders/:id/release — **THE
 *   SINGLE-ORDER RELEASE RUN** (the order's due periods fired THROUGH
 *   THE STANDARD ORDER AUTHORING PATH — a DRAFT that then follows the
 *   normal submit/approve/issue chain; the replay's standing cursor the
 *   graceful SKIPPED verdict; the over-release the typed rejection with
 *   the headroom)
 * - POST   /api/v1/sales/standing-order-releases — **THE TENANT SWEEP**
 *   (every ACTIVE standing order due at asOf — the catch-up loop fires
 *   every missed period in order, each exactly once; the concurrent
 *   double-fire the graceful skip on the guarded release claim, the
 *   blanket race-floor mirror; one order's over-release refusal never
 *   aborts the sweep — the headroom lands on that order's verdict
 *   board)
 *
 * THE RELEASE LAW: every generated order rides the STANDARD authoring
 * service (`SalesOrderService.create`) — a DRAFT, which then follows the
 * normal submit/approve/issue chain (the official SOR- number mints at
 * issue, BR-029; the engine monopoly untouched); the register's own
 * cursor (`last_release_period_key` + the guarded release claim) is the
 * exactly-once gate — the release ledger is NOT a second register (the
 * generated sales orders ARE the releases, migration 0268 §3's own
 * letter).
 *
 * THE GATES: every route rides the 0270-seeded family flag
 * sales.recurring_billing (the recurring-commerce family's closed-catalog
 * flag — business + enterprise, consumed never re-registered) + the
 * 0270-seeded family key sales.standing-orders.manage (the sales
 * namespace's own convention: the register's reads and acts ride the
 * family key — matrix §3.44; the keys CONSUMED, never re-registered, the
 * drift 512 stays). Foreign/unknown ids are 404-shaped (A7 — RLS makes
 * them indistinguishable).
 *
 * ROUTE_PERMISSIONS 2,004 → 2,014 (+10 — this wave's family, the dated
 * note at the rows; the standing count pin re-anchored in the SAME
 * increment).
 */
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

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { envelope } from "../../../infra/http/envelope";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { UnauthenticatedError } from "../../identity/api/identity";
// PHASE-068 (W-326 — T-08, CR-44): the customer standing-order engine's
// own service (the register + the release runs — the `blanket_orders`
// release discipline mirrored over the 0268 §3 register, never
// re-invented).
import { StandingOrderService } from "../application/standing-order-service";

/** The 0270-seeded family key (matrix §3.44; CONSUMED never
 * re-registered — the drift 512 stays). */
const SALES_STANDING_ORDERS_MANAGE_KEY = "sales.standing-orders.manage";
/** The 0270-seeded recurring-commerce family flag (the closed catalog —
 * business + enterprise; the standing orders ARE the family's second
 * register). */
const SALES_RECURRING_BILLING_FLAG = "sales.recurring_billing";

function requireTenantIdentity(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

const UUID = z.string().uuid();
const ISO_DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "an ISO date (YYYY-MM-DD)");
const AMOUNT = z.string().regex(/^\d+(\.\d{1,4})?$/, "a positive decimal string (≤ 4dp)");

/** The standing-order template line — **the same line shape the order
 * authoring consumes** (the sales order's item-only line; a null unit
 * price rides the standard price ladder at generation — only when the
 * register is not price-locked). */
const lineSchema = z.object({
  itemId: UUID,
  description: z.string().min(1).max(500).nullable(),
  descriptionAr: z.string().min(1).max(500).nullable(),
  qty: z.string().regex(/^\d+(\.\d{1,6})?$/, "a positive decimal string (≤ 6dp)"),
  unitPrice: z
    .string()
    .regex(/^\d+(\.\d{1,6})?$/, "a non-negative decimal string (≤ 6dp)")
    .nullable(),
  discountAmount: z.string().min(1).max(24).nullable(),
  taxCodeId: UUID.nullable(),
  note: z.string().min(1).max(1000).nullable(),
});

const authorSchema = z.object({
  customerId: UUID,
  title: z.string().min(1).max(160),
  titleAr: z.string().min(1).max(160).nullable().optional(),
  cycle: z.enum(["DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY"]),
  validFrom: ISO_DATE,
  validTo: ISO_DATE,
  nextReleaseDate: ISO_DATE.nullable().optional(),
  maxCommitmentAmount: AMOUNT,
  priceLocked: z.boolean(),
  currencyCode: z.string().length(3),
  lines: z.array(lineSchema).min(1),
});

const releaseSchema = z.object({ asOf: ISO_DATE.nullable().optional() });

@Controller("api/v1/sales")
export class StandingOrdersController {
  constructor(
    @Inject(StandingOrderService) private readonly standing: StandingOrderService,
  ) {}

  /** **THE AUTHORING ACT** — the register lands DRAFT (customer, the
   * template lines, cycle, the validity window, the max-commitment cap,
   * price_locked, currency; the next-release cursor through the house
   * clipped-calendar law). */
  @Post("standing-orders")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature(SALES_RECURRING_BILLING_FLAG)
  @RequirePermissions(SALES_STANDING_ORDERS_MANAGE_KEY)
  async author(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = authorSchema.parse(body);
    return envelope(
      await this.standing.author(identity.userId, {
        customerId: input.customerId,
        title: input.title,
        titleAr: input.titleAr ?? null,
        cycle: input.cycle,
        validFrom: input.validFrom,
        validTo: input.validTo,
        nextReleaseDate: input.nextReleaseDate ?? null,
        maxCommitmentAmount: input.maxCommitmentAmount,
        priceLocked: input.priceLocked,
        lines: input.lines.map((line) => ({
          itemId: line.itemId,
          description: line.description,
          descriptionAr: line.descriptionAr,
          qty: line.qty,
          unitPrice: line.unitPrice,
          discountAmount: line.discountAmount,
          taxCodeId: line.taxCodeId,
          note: line.note,
        })),
        currencyCode: input.currencyCode,
      }),
    );
  }

  /** **THE REGISTER BOARD** — the commitment-cap console walk (the
   * status + customer filters riding the register's own vocabulary). */
  @Get("standing-orders")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(SALES_RECURRING_BILLING_FLAG)
  @RequirePermissions(SALES_STANDING_ORDERS_MANAGE_KEY)
  async board(@Query("status") status?: string, @Query("customerId") customerId?: string) {
    return envelope(
      await this.standing.board({
        ...(status === undefined || status === "" ? {} : { status }),
        ...(customerId === undefined || customerId === "" ? {} : { customerId }),
      }),
    );
  }

  /** **THE STANDING-ORDER READ** — the register row + the commitment
   * arithmetic fold (the released + the remaining headroom). */
  @Get("standing-orders/:id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(SALES_RECURRING_BILLING_FLAG)
  @RequirePermissions(SALES_STANDING_ORDERS_MANAGE_KEY)
  async find(@Param("id") id: unknown) {
    return envelope(await this.standing.find(UUID.parse(id)));
  }

  /** **THE DRAFT → ACTIVE GATE** — the sweep's scan plane opens. */
  @Post("standing-orders/:id/activate")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(SALES_RECURRING_BILLING_FLAG)
  @RequirePermissions(SALES_STANDING_ORDERS_MANAGE_KEY)
  async activate(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.standing.activate(identity.userId, UUID.parse(id)));
  }

  /** **THE PAUSE (the suspend act)** — stops FUTURE releases (never the
   * released commitment; the due cursor keeps its place). */
  @Post("standing-orders/:id/pause")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(SALES_RECURRING_BILLING_FLAG)
  @RequirePermissions(SALES_STANDING_ORDERS_MANAGE_KEY)
  async pause(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.standing.pause(identity.userId, UUID.parse(id)));
  }

  /** **THE RESUME** — the paused order's due cursor re-enters the scan
   * plane (the missed periods catch up on the next sweep). */
  @Post("standing-orders/:id/resume")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(SALES_RECURRING_BILLING_FLAG)
  @RequirePermissions(SALES_STANDING_ORDERS_MANAGE_KEY)
  async resume(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.standing.resume(identity.userId, UUID.parse(id)));
  }

  /** **THE CLOSED TERMINAL (the expire act)** — the blanket close mirror
   * (only an ACTIVE order closes; the released commitment stands); an
   * UPDATE, never a delete (D-03). */
  @Post("standing-orders/:id/close")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(SALES_RECURRING_BILLING_FLAG)
  @RequirePermissions(SALES_STANDING_ORDERS_MANAGE_KEY)
  async close(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.standing.close(identity.userId, UUID.parse(id)));
  }

  /** **THE RETIRED TERMINAL** — an UPDATE, never a delete (D-03). */
  @Post("standing-orders/:id/retire")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(SALES_RECURRING_BILLING_FLAG)
  @RequirePermissions(SALES_STANDING_ORDERS_MANAGE_KEY)
  async retire(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.standing.retire(identity.userId, UUID.parse(id)));
  }

  /** **THE SINGLE-ORDER RELEASE RUN** — the order's due periods fired
   * through the standard order authoring path, each exactly once (the
   * replay's standing cursor the graceful SKIPPED verdict — never a
   * duplicate order; the over-release the typed rejection with the
   * headroom). */
  @Post("standing-orders/:id/release")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(SALES_RECURRING_BILLING_FLAG)
  @RequirePermissions(SALES_STANDING_ORDERS_MANAGE_KEY)
  async release(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = releaseSchema.parse(body ?? {});
    return envelope(
      await this.standing.releaseStanding(identity.userId, UUID.parse(id), input.asOf ?? undefined),
    );
  }

  /** **THE TENANT SWEEP** — every ACTIVE standing order due at asOf (the
   * catch-up loop fires every missed period in order, each exactly once
   * — the guarded release claim is the exactly-once gate, the blanket
   * race-floor mirror; one order's over-release refusal never aborts
   * the sweep). */
  @Post("standing-order-releases")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(SALES_RECURRING_BILLING_FLAG)
  @RequirePermissions(SALES_STANDING_ORDERS_MANAGE_KEY)
  async sweep(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = releaseSchema.parse(body ?? {});
    return envelope(
      await this.standing.runSweep({ asOf: input.asOf ?? undefined, actorId: identity.userId }),
    );
  }
}
