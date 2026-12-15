/**
 * PHASE-063 (W-238 — T-08, D-06 + D-07 + DF-10): THE ISLAMIC FINANCE
 * ROUTES — the murabaha/tawarruq pack's own plane (the family's
 * SECOND route family — the authoring register + the SoD poster seam):
 *
 * - POST   /api/v1/localization/islamic-finance/products — the template create
 * - GET    /api/v1/localization/islamic-finance/products — the board (structure/status filters)
 * - GET    /api/v1/localization/islamic-finance/products/:id — the template detail
 * - PATCH  /api/v1/localization/islamic-finance/products/:id — the metadata update (labels/notes only)
 * - POST   /api/v1/localization/islamic-finance/products/:id/retire — active → retired
 * - POST   /api/v1/localization/islamic-finance/contracts — the AUTHORING act (the draft + the derived schedule)
 * - GET    /api/v1/localization/islamic-finance/contracts — the register (status/customer filters)
 * - GET    /api/v1/localization/islamic-finance/contracts/:id — the contract detail
 * - POST   /api/v1/localization/islamic-finance/contracts/:id/post — THE POSTING ACT (the SoD poster key)
 * - POST   /api/v1/localization/islamic-finance/contracts/:id/cancel — the draft abort
 * - GET    /api/v1/localization/islamic-finance/contracts/:id/installments — the deferred schedule
 * - POST   /api/v1/localization/islamic-finance/contracts/:id/installments/:seqNo/settle — the settle act (the poster plane)
 *
 * THE GATES: every route rides the family flag
 * localization.islamic_finance (W-230's closed catalog, CONSUMED never
 * re-registered — an unflagged tenant gets the typed feature refusal,
 * never a half-family) + the family's TWO 0231-seeded keys split by
 * the SOD LAW (the phase doc's own law: creator ≠ poster): the
 * AUTHORING plane rides localization.islamic-finance.manage (the
 * products/contracts/schedule authoring — "never the posting act");
 * the POSTING plane rides localization.islamic-finance.post (the
 * contract post + the installment settle — an accountant posting an
 * owner-authored contract is exactly the SoD shape). Foreign/unknown
 * ids are 404-shaped (A7 — RLS makes them indistinguishable).
 */
import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { envelope } from "../../../infra/http/envelope";
import { ISLAMIC_FINANCE_FEATURE_FLAG, ISLAMIC_FINANCE_MANAGE_KEY, ISLAMIC_FINANCE_POST_KEY } from "../domain/islamic-finance";
import { IslamicFinanceService } from "../application/islamic-finance-service";

function requireTenantIdentity(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

const UUID = z.string().uuid();
const STRUCTURE = z.enum(["murabaha", "tawarruq"]);
const NAME = z.string().min(1).max(200);
const TEXT = z.string().min(1).max(2_000).nullable().optional();
const MONEY = z.string().regex(/^\d+(\.\d{1,4})?$/, "a non-negative decimal (≤ 4dp)");
const ISO_DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "an ISO date (YYYY-MM-DD)");

const createProductSchema = z.object({
  code: NAME,
  name: NAME,
  nameAr: TEXT,
  structure: STRUCTURE,
  costAccountId: UUID,
  markupReceivableAccountId: UUID,
  profitAccountId: UUID,
  note: TEXT,
  noteAr: TEXT,
});

const updateProductSchema = z.object({
  name: NAME.optional(),
  nameAr: TEXT,
  note: TEXT,
  noteAr: TEXT,
});

const authorContractSchema = z.object({
  contractNo: NAME,
  customerId: UUID,
  productId: UUID,
  costAmount: MONEY,
  markupAmount: MONEY,
  installmentCount: z.coerce.number().int().min(1).max(480),
  startDate: ISO_DATE,
  note: TEXT,
  noteAr: TEXT,
});

const settleSchema = z.object({
  paidOn: ISO_DATE.optional(),
});

@Controller("api/v1/localization/islamic-finance")
export class IslamicFinanceController {
  constructor(private readonly islamicFinance: IslamicFinanceService) {}

  // -- the product templates (the AUTHORING plane) ------------------------------

  @Post("products")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature(ISLAMIC_FINANCE_FEATURE_FLAG)
  @RequirePermissions(ISLAMIC_FINANCE_MANAGE_KEY)
  async createProduct(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = createProductSchema.parse(body);
    return envelope(
      await this.islamicFinance.createProduct(
        {
          ...input,
          nameAr: input.nameAr ?? null,
          note: input.note ?? null,
          noteAr: input.noteAr ?? null,
        },
        identity.userId,
      ),
    );
  }

  @Get("products")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(ISLAMIC_FINANCE_FEATURE_FLAG)
  @RequirePermissions(ISLAMIC_FINANCE_MANAGE_KEY)
  async listProducts(
    @Query("structure") structure?: string,
    @Query("status") status?: string,
  ) {
    return envelope(
      await this.islamicFinance.listProducts({
        structure: structure === undefined || structure === "" ? undefined : STRUCTURE.parse(structure),
        status: status === undefined || status === "" ? undefined : status,
      }),
    );
  }

  @Get("products/:id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(ISLAMIC_FINANCE_FEATURE_FLAG)
  @RequirePermissions(ISLAMIC_FINANCE_MANAGE_KEY)
  async getProduct(@Param("id") id: unknown) {
    return envelope(await this.islamicFinance.getProduct(UUID.parse(id)));
  }

  @Patch("products/:id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(ISLAMIC_FINANCE_FEATURE_FLAG)
  @RequirePermissions(ISLAMIC_FINANCE_MANAGE_KEY)
  async patchProduct(
    @Req() request: Request,
    @Param("id") id: unknown,
    @Body() body: unknown,
  ) {
    const identity = requireTenantIdentity(request);
    const input = updateProductSchema.parse(body);
    return envelope(
      await this.islamicFinance.updateProduct(
        UUID.parse(id),
        {
          name: input.name,
          nameAr: input.nameAr ?? null,
          note: input.note ?? null,
          noteAr: input.noteAr ?? null,
        },
        identity.userId,
      ),
    );
  }

  @Post("products/:id/retire")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(ISLAMIC_FINANCE_FEATURE_FLAG)
  @RequirePermissions(ISLAMIC_FINANCE_MANAGE_KEY)
  async retireProduct(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.islamicFinance.retireProduct(UUID.parse(id), identity.userId));
  }

  // -- the contracts (the authoring register + the SoD poster seam) --------------

  @Post("contracts")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature(ISLAMIC_FINANCE_FEATURE_FLAG)
  @RequirePermissions(ISLAMIC_FINANCE_MANAGE_KEY)
  async authorContract(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = authorContractSchema.parse(body);
    return envelope(
      await this.islamicFinance.authorContract(
        {
          ...input,
          note: input.note ?? null,
          noteAr: input.noteAr ?? null,
        },
        identity.userId,
      ),
    );
  }

  @Get("contracts")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(ISLAMIC_FINANCE_FEATURE_FLAG)
  @RequirePermissions(ISLAMIC_FINANCE_MANAGE_KEY)
  async listContracts(
    @Query("status") status?: string,
    @Query("customerId") customerId?: string,
  ) {
    return envelope(
      await this.islamicFinance.listContracts({
        status: status === undefined || status === "" ? undefined : status,
        customerId:
          customerId === undefined || customerId === "" ? undefined : UUID.parse(customerId),
      }),
    );
  }

  @Get("contracts/:id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(ISLAMIC_FINANCE_FEATURE_FLAG)
  @RequirePermissions(ISLAMIC_FINANCE_MANAGE_KEY)
  async getContract(@Param("id") id: unknown) {
    return envelope(await this.islamicFinance.getContract(UUID.parse(id)));
  }

  @Post("contracts/:id/post")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(ISLAMIC_FINANCE_FEATURE_FLAG)
  @RequirePermissions(ISLAMIC_FINANCE_POST_KEY)
  async postContract(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.islamicFinance.postContract(UUID.parse(id), identity.userId));
  }

  @Post("contracts/:id/cancel")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(ISLAMIC_FINANCE_FEATURE_FLAG)
  @RequirePermissions(ISLAMIC_FINANCE_MANAGE_KEY)
  async cancelContract(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.islamicFinance.cancelContract(UUID.parse(id), identity.userId));
  }

  // -- the installments (the deferred schedule) ---------------------------------

  @Get("contracts/:id/installments")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(ISLAMIC_FINANCE_FEATURE_FLAG)
  @RequirePermissions(ISLAMIC_FINANCE_MANAGE_KEY)
  async listInstallments(@Param("id") id: unknown) {
    return envelope(await this.islamicFinance.listInstallments(UUID.parse(id)));
  }

  @Post("contracts/:id/installments/:seqNo/settle")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(ISLAMIC_FINANCE_FEATURE_FLAG)
  @RequirePermissions(ISLAMIC_FINANCE_POST_KEY)
  async settleInstallment(
    @Req() request: Request,
    @Param("id") id: unknown,
    @Param("seqNo") seqNo: unknown,
    @Body() body: unknown,
  ) {
    const identity = requireTenantIdentity(request);
    const input = settleSchema.parse(body ?? {});
    return envelope(
      await this.islamicFinance.settleInstallment(
        UUID.parse(id),
        z.coerce.number().int().min(1).max(480).parse(seqNo),
        { paidOn: input.paidOn },
        identity.userId,
      ),
    );
  }
}
