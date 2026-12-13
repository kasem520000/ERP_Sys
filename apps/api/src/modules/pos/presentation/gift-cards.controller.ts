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
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { envelope } from "../../../infra/http/envelope";
import { GiftCardService } from "../application/gift-card-service";
// PHASE-061 (W-203 — T-13): the reporting registry's own query engine —
// the console's LIABILITY READ rides its G-78 tie (never a second SQL
// copy of the derivation).
import { PosQueriesService } from "../application/pos-queries";

/**
 * Gift-card admin routes (PHASE-061 W-196 — T-04; matrix §3.37): the card
 * register (issue/list/get), the per-card ledger drill, the top-up act,
 * and the VOID register act. Every route is permission-guarded (the
 * 0215-seeded `pos.gift_cards` key), feature-gated on `pos.retail_suite`
 * (the 0215-seeded flag), Idempotency-Key'd by the global POST guard, and
 * returns the success envelope. Foreign or unknown ids are 404-shaped
 * (A7 — no existence disclosure).
 *
 * THE CHECKOUT REDEEM is NOT here — it rides the sale path's own
 * `pos.sales.sell` inside the sale UoW (the least-privilege floor the
 * matrix §3.37 discloses; the 0213 shape law: every REDEEM row names its
 * sale — there is no standalone redemption act, by schema). THE EXPIRE
 * act + the breakage journal land with the W-197 sweep + G-78.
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
const MONEY = z.string().regex(/^\d+(\.\d{1,4})?$/);
const CODE = z.string().regex(/^[A-Za-z0-9._-]{1,60}$/);

const issueSchema = z.object({
  code: CODE,
  name: z.string().min(1).max(200).nullable().optional(),
  nameAr: z.string().min(1).max(300).nullable().optional(),
  initialAmount: MONEY,
  currencyCode: z.string().length(3).default("SAR"),
  expiresOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  partnerId: UUID.nullable().optional(),
  cashAccountId: UUID,
  note: z.string().max(2000).nullable().optional(),
  noteAr: z.string().max(3000).nullable().optional(),
});

const topUpSchema = z.object({
  amount: MONEY,
  cashAccountId: UUID,
});

@Controller("api/v1/pos/gift-cards")
export class GiftCardsController {
  constructor(
    @Inject(GiftCardService) private readonly giftCards: GiftCardService,
    // PHASE-061 (W-203 — T-13, D-14): the liability read's own engine (the
    // G-78 GL-vs-register tie — the same derivation the period-close golden
    // + the pos.gift-card-liability report assert; rendered verbatim by the
    // console, zero client-side recomputation — the DATA-SLOT law).
    @Inject(PosQueriesService) private readonly posQueries: PosQueriesService,
  ) {}

  @Post("cards")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("pos.retail_suite")
  @RequirePermissions("pos.gift_cards")
  async issue(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = issueSchema.parse(body);
    const result = await this.giftCards.issue({
      code: input.code,
      name: input.name ?? null,
      nameAr: input.nameAr ?? null,
      initialAmount: input.initialAmount,
      currencyCode: input.currencyCode,
      expiresOn: input.expiresOn ?? null,
      partnerId: input.partnerId ?? null,
      cashAccountId: input.cashAccountId,
      note: input.note ?? null,
      noteAr: input.noteAr ?? null,
      actorId: identity.userId,
    });
    return envelope({ card: result.card, ledger: result.ledger, journalEntryId: result.journalEntryId });
  }

  @Get("cards")
  @RequireFeature("pos.retail_suite")
  @RequirePermissions("pos.gift_cards")
  async listCards(
    @Query("limit") limit?: string,
    @Query("status") status?: string,
  ) {
    const parsedLimit = LIMIT.parse(limit ?? 100);
    const statusFilter =
      status === undefined
        ? undefined
        : z.enum(["ACTIVE", "EXPIRED", "VOID"]).parse(status);
    const cards = await this.giftCards.listCards({ status: statusFilter, limit: parsedLimit });
    return envelope({ cards });
  }

  @Get("cards/:id")
  @RequireFeature("pos.retail_suite")
  @RequirePermissions("pos.gift_cards")
  async getCard(@Param("id") id: string) {
    const card = await this.giftCards.findCard(UUID.parse(id));
    return envelope({ card });
  }

  @Get("cards/:id/ledger")
  @RequireFeature("pos.retail_suite")
  @RequirePermissions("pos.gift_cards")
  async cardLedger(@Param("id") id: string, @Query("limit") limit?: string) {
    const parsedLimit = LIMIT.parse(limit ?? 100);
    const ledger = await this.giftCards.cardLedger(UUID.parse(id), parsedLimit);
    return envelope({ ledger });
  }

  @Post("cards/:id/top-up")
  @RequireFeature("pos.retail_suite")
  @RequirePermissions("pos.gift_cards")
  async topUp(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = topUpSchema.parse(body);
    const result = await this.giftCards.topUp({
      cardId: UUID.parse(id),
      amount: input.amount,
      cashAccountId: input.cashAccountId,
      actorId: identity.userId,
    });
    return envelope({ card: result.card, ledger: result.ledger, journalEntryId: result.journalEntryId });
  }

  @Post("cards/:id/void")
  @RequireFeature("pos.retail_suite")
  @RequirePermissions("pos.gift_cards")
  async void(@Req() request: Request, @Param("id") id: string) {
    const identity = requireIdentity(request);
    const card = await this.giftCards.void({ cardId: UUID.parse(id), actorId: identity.userId });
    return envelope({ card });
  }

  // PHASE-061 (W-203 — T-13, D-14): THE LIABILITY READ — the console's own
  // roll (the register's ONE derivation): the GIFT_CARD_LIABILITY GL
  // balance (the purpose-mapped account) versus Σ the ACTIVE cards'
  // outstanding balances, with the tie flag — the SAME derivation the
  // period-close golden (G-78) + the pos.gift-card-liability report
  // assert; the console renders it verbatim (zero client-side
  // recomputation, the DATA-SLOT law). No body, no actor — a pure read.
  @Get("liability")
  @RequireFeature("pos.retail_suite")
  @RequirePermissions("pos.gift_cards")
  async liability() {
    const tie = await this.posQueries.giftCardG78Tie();
    return envelope({ liability: tie });
  }
}
