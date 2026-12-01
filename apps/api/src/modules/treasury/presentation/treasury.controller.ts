import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Inject, Param, Post, Put, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { envelope } from "../../../infra/http/envelope";
import { AccountService } from "../application/account-service";
import { AllocationService } from "../application/allocation-service";
import { ReceiptService } from "../application/receipt-service";
import { PaymentService } from "../application/payment-service";
import { PettyCashGuard } from "../application/petty-cash-service";
import { TransferService } from "../application/transfer-service";
import { ExpenseService } from "../application/expense-service";
import { ShiftService } from "../application/shift-service";
import { StatementImportService } from "../application/statement-import-service";
import * as parked from "../parsers/parked-lines";
import { BankRecService } from "../application/bank-rec-service";
import { TreasuryReconciliationService } from "../application/treasury-reconciliation-service";
import { ForecastService, type ManualLineInput } from "../application/forecast-service";
import { CashPositionService } from "../application/position-service";
import { GuaranteesService } from "../application/guarantees-service";
import { VaultsService } from "../application/vaults-service";
import { CustodyService } from "../application/custody-service";
import { SpendService } from "../application/spend-service";
import { CardsService } from "../application/cards-service";

/**
 * Treasury routes (PHASE-008 §4; matrix §3.4): every route is permission-
 * guarded, Idempotency-Key'd by the global POST guard, and returns the
 * success envelope; foreign/unknown ids are 404-shaped (A7 — the not-found
 * errors render identically). Risky approve keys are approval-separated
 * (SoD enforced server-side in the services + audited).
 */

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "ISO date");
const LIMIT = z.coerce.number().int().min(1).max(500).default(100);
const MONEY = z.string().regex(/^\d+(\.\d{1,8})?$/, "positive decimal");
const RATE = z.string().regex(/^\d+(\.\d{1,8})?$/, "positive rate").nullable().optional();
const UUID = z.string().uuid();
const METHOD = z.enum(["CASH", "BANK", "CHEQUE", "CARD", "TRANSFER"]);

const openAccountSchema = z.object({
  name: z.string().min(1).max(120),
  nameAr: z.string().min(1).max(160).nullable().optional(),
  // PHASE-053 (W-61 — T-11): the 0145 CARD widening — the corporate
  // cards' linked account opens through the same path.
  type: z.enum(["CASH", "BANK", "PETTY", "CARD"]),
  accountId: UUID,
  branchId: UUID.nullable().optional(),
  currencyCode: z.string().length(3),
  // PHASE-053 (W-60 — T-04): the 0139 banking family rides the open
  // path (all nullable — a petty-cash box carries none; the shapes
  // typed at the service BEFORE the migration's CHECKs).
  banking: z
    .object({
      iban: z.string().max(34).nullable().optional(),
      swift: z.string().max(11).nullable().optional(),
      bankName: z.string().max(200).nullable().optional(),
      branchName: z.string().max(200).nullable().optional(),
      bankAccountNo: z.string().max(60).nullable().optional(),
    })
    .nullable()
    .optional(),
});

// PHASE-053 (W-60 — T-04): the banking-update path's own schema (the
// full-family replace — null clears a member).
const bankingUpdateSchema = z.object({
  banking: z.object({
    iban: z.string().max(34).nullable().optional(),
    swift: z.string().max(11).nullable().optional(),
    bankName: z.string().max(200).nullable().optional(),
    branchName: z.string().max(200).nullable().optional(),
    bankAccountNo: z.string().max(60).nullable().optional(),
  }),
});

const moneyDocSchema = z.object({
  cashAccountId: UUID,
  partnerId: UUID,
  method: METHOD,
  counterpartyName: z.string().min(1).max(160).nullable().optional(),
  currencyCode: z.string().length(3),
  amount: MONEY,
  exchangeRate: RATE,
  valueDate: DATE,
  reference: z.string().min(1).max(80).nullable().optional(),
  description: z.string().min(1).max(2000).nullable().optional(),
  descriptionAr: z.string().min(1).max(2000).nullable().optional(),
  overridePettyLimit: z.boolean().optional(),
});

const allocationsSchema = z.object({
  allocations: z
    .array(z.object({ openItemId: UUID, amount: MONEY }))
    .max(200),
});

const expenseCategorySchema = z.object({
  code: z.string().min(2).max(30),
  name: z.string().min(1).max(160),
  nameAr: z.string().min(1).max(160),
  accountId: UUID,
  approvalMode: z.enum(["none", "single-approver"]).default("single-approver"),
});

const expenseSchema = z.object({
  categoryId: UUID,
  cashAccountId: UUID,
  payeeName: z.string().min(1).max(160),
  currencyCode: z.string().length(3),
  amount: MONEY,
  exchangeRate: RATE,
  taxCodeId: UUID.nullable().optional(),
  receiptFileId: UUID.nullable().optional(),
  valueDate: DATE,
  description: z.string().min(1).max(2000).nullable().optional(),
  descriptionAr: z.string().min(1).max(2000).nullable().optional(),
  overridePettyLimit: z.boolean().optional(),
  // PHASE-053 (W-61 — T-11, migration 0145): the claims' travel link
  // (the per-diem settlement reconciliation's own join).
  travelRequestId: UUID.nullable().optional(),
});

// PHASE-053 (W-61 — T-11 + items 13–15, D-13): the mileage claim kind —
// distance × the tenant's effective rate at the claim date (the amount
// COMPUTES server-side; the odometer pair is the evidence law).
const mileageClaimSchema = z.object({
  categoryId: UUID,
  cashAccountId: UUID,
  payeeName: z.string().min(1).max(160),
  exchangeRate: RATE,
  taxCodeId: UUID.nullable().optional(),
  receiptFileId: UUID.nullable().optional(),
  valueDate: DATE,
  description: z.string().min(1).max(2000).nullable().optional(),
  descriptionAr: z.string().min(1).max(2000).nullable().optional(),
  overridePettyLimit: z.boolean().optional(),
  travelRequestId: UUID.nullable().optional(),
  distanceKm: z.string().regex(/^\d+(\.\d{1})?$/, "distance in km (1-dp)"),
  vehicleKind: z.string().min(1).max(60).nullable().optional(),
  odometerStart: z.string().regex(/^\d+(\.\d{1})?$/).nullable().optional(),
  odometerEnd: z.string().regex(/^\d+(\.\d{1})?$/).nullable().optional(),
  vehicleId: UUID.nullable().optional(),
  routeEvidence: z.string().min(1).max(500).nullable().optional(),
});

const transferSchema = z.object({
  fromAccountId: UUID,
  toAccountId: UUID,
  currencyCode: z.string().length(3),
  amount: MONEY,
  feeAmount: MONEY.default("0"),
  exchangeRate: RATE,
  valueDate: DATE,
  reference: z.string().min(1).max(80).nullable().optional(),
  description: z.string().min(1).max(2000).nullable().optional(),
  descriptionAr: z.string().min(1).max(2000).nullable().optional(),
  overridePettyLimit: z.boolean().optional(),
});

const reasonSchema = z.object({ reason: z.string().min(3).max(2000) });

const parkedResolveSchema = z.object({
  lineDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "ISO date"),
  amount: z.string().regex(/^-?\d+(\.\d{1,8})?$/, "decimal string"),
  reference: z.string().min(1).max(120).nullish(),
  description: z.string().min(1).max(500).nullish(),
});

const parkedDiscardSchema = z.object({ note: z.string().min(3).max(500) });
const reverseSchema = z.object({ entryDate: DATE, reason: z.string().min(3).max(2000) });

const shiftOpenSchema = z.object({
  cashAccountId: UUID,
  openingAmount: MONEY.default("0"),
});

const shiftCaptureSchema = z.object({
  cashIn: MONEY.default("0"),
  cashOut: MONEY.default("0"),
});

const shiftCloseSchema = z.object({
  countedAmount: MONEY,
  reason: z.string().min(3).max(2000).optional(),
  supervisorId: UUID.optional(),
  supervisorPin: z.string().min(4).max(8).optional(),
});

const importSchema = z.object({
  cashAccountId: UUID,
  fileName: z.string().min(1).max(200),
  contentBase64: z.string().min(1),
  periodStart: DATE.optional(),
  periodEnd: DATE.optional(),
  adapterId: z.string().min(2).max(60).optional(),
  mapping: z
    .object({
      date: z.string().optional(),
      amount: z.string().optional(),
      reference: z.string().optional(),
      description: z.string().optional(),
      openingBalance: z.string().optional(),
      closingBalance: z.string().optional(),
    })
    .optional(),
});

const matchSchema = z.object({
  lineId: UUID,
  movementId: UUID.nullable(),
});

const cashCheckSchema = z.object({ asOf: DATE });

// PHASE-053 (W-59 — T-09/T-02, A-08/D-11): the forecast family's input
// schemas (the assembly's three feeds ride the platform's own reads; the
// manual class + the horizon arrive with the create body).
const forecastAssembleSchema = z.object({
  name: z.string().min(1).max(200),
  nameAr: z.string().min(1).max(200).nullable().optional(),
  asOf: DATE,
  horizonEnd: DATE,
  note: z.string().max(2000).nullable().optional(),
  manual: z
    .array(
      z.object({
        bucketDate: DATE,
        direction: z.enum(["INFLOW", "OUTFLOW"]),
        amount: MONEY,
        currencyCode: z.string().length(3).optional(),
        exchangeRate: RATE,
        note: z.string().max(500).nullable().optional(),
      }),
    )
    .max(500)
    .optional(),
});

const forecastManualLineSchema = z.object({
  bucketDate: DATE,
  direction: z.enum(["INFLOW", "OUTFLOW"]),
  amount: MONEY,
  currencyCode: z.string().length(3).optional(),
  exchangeRate: RATE,
  note: z.string().max(500).nullable().optional(),
});

const forecastListSchema = z.object({
  status: z.enum(["DRAFT", "FINAL"]).optional(),
});

// PHASE-053 (W-60 — T-10, D-12): the guarantees register's schemas.
const GUARANTEE_KINDS = ["BID", "PERFORMANCE", "ADVANCE_PAYMENT", "CUSTOMS", "WARRANTY", "OTHER"] as const;

const guaranteeIssueSchema = z.object({
  guaranteeNo: z.string().regex(/^[A-Za-z0-9_.:/-]{1,60}$/),
  kind: z.enum(GUARANTEE_KINDS),
  beneficiary: z.string().min(1).max(200),
  issuerBank: z.string().min(1).max(200),
  issueDate: DATE,
  expiryDate: DATE,
  currencyCode: z.string().length(3).optional(),
  exchangeRate: RATE,
  amount: MONEY,
  marginAmount: z.string().regex(/^\d+(\.\d{1,4})?$/).optional(),
  note: z.string().max(500).nullable().optional(),
  noteAr: z.string().max(500).nullable().optional(),
});

// PHASE-053 (W-60 — T-07/T-08, D-12): the vault registers' schemas (the
// safes with custody assignment + the multi-currency cash boxes).
const vaultCreateSchema = z.object({
  code: z.string().regex(/^[A-Za-z0-9_.:/-]{1,60}$/),
  name: z.string().min(1).max(200),
  nameAr: z.string().min(1).max(200),
  location: z.string().max(200).nullable().optional(),
  custodianEmployeeId: UUID.nullable().optional(),
  note: z.string().max(500).nullable().optional(),
});

const vaultCloseSchema = z.object({
  note: z.string().max(500).nullable().optional(),
});

const vaultTransactionSchema = z.object({
  direction: z.enum(["IN", "OUT"]),
  cashAccountId: UUID,
  counterAccountId: UUID,
  amount: MONEY,
  currencyCode: z.string().length(3).optional(),
  exchangeRate: RATE,
  valueDate: DATE,
  memo: z.string().max(500).nullable().optional(),
  memoAr: z.string().max(500).nullable().optional(),
});

// PHASE-053 (W-61 — T-11, D-13): the employee custody/advance documents'
// schemas (the 038 pattern applied to employees).
const custodyIssueSchema = z.object({
  docNo: z.string().regex(/^[A-Za-z0-9_.:/-]{1,60}$/),
  employeeId: UUID,
  custodyKind: z.enum(["CUSTODY", "TRAVEL_ADVANCE"]),
  travelRequestId: UUID.nullable().optional(),
  cashAccountId: UUID,
  issuedDate: DATE,
  currencyCode: z.string().length(3).optional(),
  exchangeRate: RATE,
  amount: MONEY,
  description: z.string().min(1).max(2000).nullable().optional(),
  descriptionAr: z.string().min(1).max(2000).nullable().optional(),
});

const custodyApplyClaimSchema = z.object({
  expenseId: UUID,
  note: z.string().max(500).nullable().optional(),
});

const custodyRefundSchema = z.object({
  cashAccountId: UUID,
  amount: MONEY,
  valueDate: DATE,
  note: z.string().max(500).nullable().optional(),
});

const custodyCancelSchema = z.object({
  reason: z.string().min(1).max(500),
  valueDate: DATE,
});

// PHASE-053 (W-61 — T-11 + items 13–15, D-13): the employee-spend family's
// schemas (the travel requests' BR-023 bridged path + the rate registers).
const travelRequestSchema = z.object({
  requestNo: z.string().regex(/^[A-Za-z0-9_.:/-]{1,60}$/),
  employeeId: UUID,
  destination: z.string().min(1).max(200),
  destinationCountry: z.string().length(2).nullable().optional(),
  purpose: z.string().min(1).max(500),
  departureDate: DATE,
  returnDate: DATE,
  estimatedAmount: MONEY.nullable().optional(),
  estimatedCurrency: z.string().length(3).nullable().optional(),
  note: z.string().max(500).nullable().optional(),
});

const travelRejectSchema = z.object({
  reason: z.string().min(1).max(500),
});

const perDiemUpsertSchema = z.object({
  destinationCountry: z.string().length(2),
  grade: z.string().min(1).max(60),
  dailyRate: MONEY,
  currencyCode: z.string().length(3),
  effectiveFrom: DATE,
  effectiveTo: DATE.nullable().optional(),
  sourceDocument: z.string().min(1).max(500),
  note: z.string().max(500).nullable().optional(),
});

const mileageRateUpsertSchema = z.object({
  ratePerKm: MONEY,
  currencyCode: z.string().length(3),
  effectiveFrom: DATE,
  effectiveTo: DATE.nullable().optional(),
  vehicleKind: z.string().min(1).max(60).nullable().optional(),
  sourceDocument: z.string().min(1).max(500),
  note: z.string().max(500).nullable().optional(),
});

// PHASE-053 (W-61 — T-11 + items 13–15, D-13): the corporate cards' schemas
// (the register + the split act + the allocments).
const cardRegisterSchema = z.object({
  cardNoMasked: z.string().regex(/^[*Xx]{3,}[0-9]{4}$/),
  holderEmployeeId: UUID,
  issuerBank: z.string().min(1).max(200),
  limitAmount: MONEY,
  currencyCode: z.string().length(3).optional(),
  expiryMonth: z
    .string()
    .regex(/^2[0-9]{3}-(0[1-9]|1[0-2])$/)
    .nullable()
    .optional(),
  cashAccountId: UUID,
  note: z.string().max(500).nullable().optional(),
});

const cardSplitSchema = z.object({
  businessAmount: z.string().regex(/^\d+(\.\d{1,4})?$/),
  personalAmount: z.string().regex(/^\d+(\.\d{1,4})?$/),
  categoryId: UUID,
  taxCodeId: UUID.nullable().optional(),
  receiptFileId: UUID.nullable().optional(),
  description: z.string().min(1).max(2000).nullable().optional(),
  descriptionAr: z.string().min(1).max(2000).nullable().optional(),
  note: z.string().max(500).nullable().optional(),
});

const allocmentSchema = z.object({
  sourceType: z.string().regex(/^[a-z_]{2,40}$/),
  sourceId: UUID,
  tender: z.enum(["CASH", "CARD", "BANK_TRANSFER", "CHEQUE", "DIGITAL_WALLET", "OTHER"]),
  cashAccountId: UUID,
  amount: MONEY,
  currencyCode: z.string().length(3).optional(),
  exchangeRate: RATE,
  reference: z
    .string()
    .regex(/^[A-Za-z0-9_.:/-]{1,120}$/)
    .nullable()
    .optional(),
  note: z.string().max(500).nullable().optional(),
});

@Controller("api/v1/treasury")
export class TreasuryController {
  constructor(
    @Inject(AccountService) private readonly accounts: AccountService,
    @Inject(AllocationService) private readonly allocations: AllocationService,
    @Inject(ReceiptService) private readonly receipts: ReceiptService,
    @Inject(PaymentService) private readonly payments: PaymentService,
    @Inject(PettyCashGuard) private readonly pettyCash: PettyCashGuard,
    @Inject(TransferService) private readonly transfers: TransferService,
    @Inject(ExpenseService) private readonly expenses: ExpenseService,
    @Inject(ShiftService) private readonly shifts: ShiftService,
    @Inject(StatementImportService) private readonly statements: StatementImportService,
    @Inject(BankRecService) private readonly bankRec: BankRecService,
    @Inject(TreasuryReconciliationService)
    private readonly treasuryReconciliation: TreasuryReconciliationService,
    @Inject(ForecastService) private readonly forecasts: ForecastService,
    @Inject(CashPositionService) private readonly positions: CashPositionService,
    @Inject(GuaranteesService) private readonly guarantees: GuaranteesService,
    @Inject(VaultsService) private readonly vaults: VaultsService,
    @Inject(CustodyService) private readonly custody: CustodyService,
    @Inject(SpendService) private readonly spend: SpendService,
    @Inject(CardsService) private readonly cards: CardsService,
  ) {}

  // -- cash accounts (§2.1) ------------------------------------------------------

  @Get("cash-accounts")
  @RequirePermissions("treasury.accounts.view")
  async listAccounts(
    @Query("type") type?: string,
    @Query("status") status?: string,
  ): Promise<unknown> {
    return envelope(await this.accounts.list({ type, status }));
  }

  @Post("cash-accounts")
  @RequirePermissions("treasury.accounts.manage")
  async openAccount(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = openAccountSchema.parse(body);
    return envelope(
      await this.accounts.open({
        name: input.name,
        nameAr: input.nameAr ?? null,
        type: input.type,
        accountId: input.accountId,
        branchId: input.branchId ?? null,
        currencyCode: input.currencyCode,
        actorId: identity.userId,
        banking: input.banking ?? undefined,
      }),
    );
  }

  @Get("cash-accounts/:id")
  @RequirePermissions("treasury.accounts.view")
  async findAccount(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.accounts.find(id));
  }

  // PHASE-053 (W-60 — T-04): THE BANKING-UPDATE PATH — the 0139 family
  // maintained on an existing account (treasury.accounts.manage).
  @Post("cash-accounts/:id/banking")
  @RequirePermissions("treasury.accounts.manage")
  @HttpCode(HttpStatus.OK)
  async updateAccountBanking(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = bankingUpdateSchema.parse(body);
    return envelope(
      await this.accounts.updateBanking({
        id,
        actorId: identity.userId,
        banking: input.banking,
      }),
    );
  }

  @Post("cash-accounts/:id/close")
  @RequirePermissions("treasury.accounts.manage")
  @HttpCode(HttpStatus.OK)
  async closeAccount(@Req() request: Request, @Param("id") id: string, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = reasonSchema.parse(body);
    return envelope(await this.accounts.close({ id, reason: input.reason, actorId: identity.userId }));
  }

  @Get("cash-accounts/:id/movements")
  @RequirePermissions("treasury.accounts.view")
  async accountMovements(
    @Param("id") id: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("limit") limit?: string,
  ): Promise<unknown> {
    return envelope(
      await this.accounts.movements({ id, fromDate: from, toDate: to, limit: LIMIT.parse(limit ?? undefined) }),
    );
  }

  @Get("petty-cash/:id")
  @RequirePermissions("treasury.petty_cash.manage")
  async pettyFund(@Param("id") id: string): Promise<unknown> {
    const overview = await this.pettyCash.fundOverview(id);
    return envelope(overview ?? { error: "not a petty account" });
  }

  // -- receipts (§2.3; G-05/G-06) ---------------------------------------------------

  @Get("receipts")
  @RequirePermissions("sales.receipts.view")
  async listReceipts(
    @Query("status") status?: string,
    @Query("partnerId") partnerId?: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("limit") limit?: string,
  ): Promise<unknown> {
    return envelope(
      await this.receipts.list({
        status,
        partnerId,
        fromDate: from,
        toDate: to,
        limit: LIMIT.parse(limit ?? undefined),
      }),
    );
  }

  @Post("receipts")
  @RequirePermissions("sales.receipts.create")
  async createReceipt(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = moneyDocSchema.parse(body);
    return envelope(
      await this.receipts.create({
        cashAccountId: input.cashAccountId,
        partnerId: input.partnerId,
        method: input.method,
        payerName: input.counterpartyName ?? null,
        currencyCode: input.currencyCode,
        amount: input.amount,
        exchangeRate: input.exchangeRate ?? null,
        valueDate: input.valueDate,
        reference: input.reference ?? null,
        description: input.description ?? null,
        descriptionAr: input.descriptionAr ?? null,
        actorId: identity.userId,
      }),
    );
  }

  @Get("receipts/:id")
  @RequirePermissions("sales.receipts.view")
  async findReceipt(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.receipts.find(id));
  }

  @Post("receipts/:id/submit")
  @RequirePermissions("sales.receipts.create")
  @HttpCode(HttpStatus.OK)
  async submitReceipt(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.receipts.submit(id, identity.userId));
  }

  @Post("receipts/:id/approve")
  @RequirePermissions("sales.receipts.approve")
  @HttpCode(HttpStatus.OK)
  async approveReceipt(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.receipts.approve(id, identity.userId));
  }

  @Post("receipts/:id/post")
  @RequirePermissions("sales.receipts.approve")
  @HttpCode(HttpStatus.OK)
  async postReceipt(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.receipts.post(id, identity.userId));
  }

  @Post("receipts/:id/reverse")
  @RequirePermissions("sales.receipts.approve")
  @HttpCode(HttpStatus.OK)
  async reverseReceipt(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = reverseSchema.parse(body);
    return envelope(
      await this.receipts.reverse({ id, entryDate: input.entryDate, reason: input.reason, actorId: identity.userId }),
    );
  }

  @Post("receipts/:id/cancel")
  @RequirePermissions("sales.receipts.create")
  @HttpCode(HttpStatus.OK)
  async cancelReceipt(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = reasonSchema.parse(body);
    return envelope(await this.receipts.cancel({ id, reason: input.reason, actorId: identity.userId }));
  }

  @Get("receipts/:id/allocations")
  @RequirePermissions("sales.receipts.view")
  async receiptAllocations(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.allocations.listForDoc("receipt", id));
  }

  @Put("receipts/:id/allocations")
  @RequirePermissions("sales.receipts.create")
  async setReceiptAllocations(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = allocationsSchema.parse(body);
    await this.allocations.setAllocations({
      docType: "receipt",
      docId: id,
      allocations: input.allocations,
      actorId: identity.userId,
    });
    return envelope(await this.allocations.listForDoc("receipt", id));
  }

  // -- payments (§2.3; G-10) ----------------------------------------------------------

  @Get("payments")
  @RequirePermissions("purchasing.payments.view")
  async listPayments(
    @Query("status") status?: string,
    @Query("partnerId") partnerId?: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("limit") limit?: string,
  ): Promise<unknown> {
    return envelope(
      await this.payments.list({
        status,
        partnerId,
        fromDate: from,
        toDate: to,
        limit: LIMIT.parse(limit ?? undefined),
      }),
    );
  }

  @Post("payments")
  @RequirePermissions("purchasing.payments.create")
  async createPayment(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = moneyDocSchema.parse(body);
    return envelope(
      await this.payments.create({
        cashAccountId: input.cashAccountId,
        partnerId: input.partnerId,
        method: input.method,
        payeeName: input.counterpartyName ?? null,
        currencyCode: input.currencyCode,
        amount: input.amount,
        exchangeRate: input.exchangeRate ?? null,
        valueDate: input.valueDate,
        reference: input.reference ?? null,
        description: input.description ?? null,
        descriptionAr: input.descriptionAr ?? null,
        actorId: identity.userId,
        overridePettyLimit: input.overridePettyLimit,
      }),
    );
  }

  @Get("payments/:id")
  @RequirePermissions("purchasing.payments.view")
  async findPayment(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.payments.find(id));
  }

  @Post("payments/:id/submit")
  @RequirePermissions("purchasing.payments.create")
  @HttpCode(HttpStatus.OK)
  async submitPayment(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.payments.submit(id, identity.userId));
  }

  @Post("payments/:id/approve")
  @RequirePermissions("purchasing.payments.approve")
  @HttpCode(HttpStatus.OK)
  async approvePayment(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.payments.approve(id, identity.userId));
  }

  @Post("payments/:id/post")
  @RequirePermissions("purchasing.payments.approve")
  @HttpCode(HttpStatus.OK)
  async postPayment(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.payments.post(id, identity.userId));
  }

  @Post("payments/:id/reverse")
  @RequirePermissions("purchasing.payments.approve")
  @HttpCode(HttpStatus.OK)
  async reversePayment(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = reverseSchema.parse(body);
    return envelope(
      await this.payments.reverse({ id, entryDate: input.entryDate, reason: input.reason, actorId: identity.userId }),
    );
  }

  @Post("payments/:id/cancel")
  @RequirePermissions("purchasing.payments.create")
  @HttpCode(HttpStatus.OK)
  async cancelPayment(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = reasonSchema.parse(body);
    return envelope(await this.payments.cancel({ id, reason: input.reason, actorId: identity.userId }));
  }

  @Get("payments/:id/allocations")
  @RequirePermissions("purchasing.payments.view")
  async paymentAllocations(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.allocations.listForDoc("payment", id));
  }

  @Put("payments/:id/allocations")
  @RequirePermissions("purchasing.payments.create")
  async setPaymentAllocations(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = allocationsSchema.parse(body);
    await this.allocations.setAllocations({
      docType: "payment",
      docId: id,
      allocations: input.allocations,
      actorId: identity.userId,
    });
    return envelope(await this.allocations.listForDoc("payment", id));
  }

  // -- open items + FIFO suggestion (§2.3) ----------------------------------------------

  @Get("open-items")
  @RequirePermissions("sales.receipts.view")
  async openItems(
    @Query("partnerId") partnerId?: string,
    @Query("side") side?: string,
  ): Promise<unknown> {
    return envelope(
      await this.allocations.openItems({
        partnerId,
        side: side === "AP" ? "AP" : "AR",
      }),
    );
  }

  @Get("allocations/suggest")
  @RequirePermissions("sales.receipts.view")
  async suggestAllocations(
    @Query("partnerId") partnerId: string,
    @Query("side") side?: string,
    @Query("amount") amount: string = "0",
  ): Promise<unknown> {
    return envelope(
      await this.allocations.suggest({
        partnerId,
        side: side === "AP" ? "AP" : "AR",
        amount,
      }),
    );
  }

  // -- expense categories + expenses (§2.6; BR-023) ---------------------------------------

  @Get("expense-categories")
  @RequirePermissions("treasury.expenses.view")
  async listCategories(@Query("includeInactive") includeInactive?: string): Promise<unknown> {
    return envelope(await this.expenses.listCategories(includeInactive === "true"));
  }

  @Post("expense-categories")
  @RequirePermissions("treasury.expenses.create")
  async createCategory(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = expenseCategorySchema.parse(body);
    return envelope(
      await this.expenses.createCategory({
        code: input.code,
        name: input.name,
        nameAr: input.nameAr,
        accountId: input.accountId,
        approvalMode: input.approvalMode,
        actorId: identity.userId,
      }),
    );
  }

  @Get("expenses")
  @RequirePermissions("treasury.expenses.view")
  async listExpenses(
    @Query("status") status?: string,
    @Query("categoryId") categoryId?: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("limit") limit?: string,
  ): Promise<unknown> {
    return envelope(
      await this.expenses.list({
        status,
        categoryId,
        fromDate: from,
        toDate: to,
        limit: LIMIT.parse(limit ?? undefined),
      }),
    );
  }

  @Post("expenses")
  @RequirePermissions("treasury.expenses.create")
  async createExpense(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = expenseSchema.parse(body);
    return envelope(
      await this.expenses.create({
        categoryId: input.categoryId,
        cashAccountId: input.cashAccountId,
        payeeName: input.payeeName,
        currencyCode: input.currencyCode,
        amount: input.amount,
        exchangeRate: input.exchangeRate ?? null,
        taxCodeId: input.taxCodeId ?? null,
        receiptFileId: input.receiptFileId ?? null,
        valueDate: input.valueDate,
        description: input.description ?? null,
        descriptionAr: input.descriptionAr ?? null,
        actorId: identity.userId,
        overridePettyLimit: input.overridePettyLimit,
        // PHASE-053 (W-61 — T-11, migration 0145): the claims' travel link.
        travelRequestId: input.travelRequestId ?? null,
      }),
    );
  }

  // PHASE-053 (W-61 — T-11 + items 13–15, D-13): THE MILEAGE CLAIM KIND —
  // distance × the tenant's effective rate at the claim date; the amount
  // COMPUTES server-side (the rate register's own snapshot rides the
  // claim); the submit/approve/post acts ride the standing expenses
  // routes unchanged (the G-11 posting is identical).
  @Post("expenses/mileage")
  @RequirePermissions("treasury.expenses.create")
  async createMileageClaim(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = mileageClaimSchema.parse(body);
    return envelope(
      await this.expenses.createMileageClaim({
        categoryId: input.categoryId,
        cashAccountId: input.cashAccountId,
        payeeName: input.payeeName,
        exchangeRate: input.exchangeRate ?? null,
        taxCodeId: input.taxCodeId ?? null,
        receiptFileId: input.receiptFileId ?? null,
        valueDate: input.valueDate,
        description: input.description ?? null,
        descriptionAr: input.descriptionAr ?? null,
        actorId: identity.userId,
        overridePettyLimit: input.overridePettyLimit,
        travelRequestId: input.travelRequestId ?? null,
        distanceKm: input.distanceKm,
        vehicleKind: input.vehicleKind ?? null,
        odometerStart: input.odometerStart ?? null,
        odometerEnd: input.odometerEnd ?? null,
        vehicleId: input.vehicleId ?? null,
        routeEvidence: input.routeEvidence ?? null,
      }),
    );
  }

  @Get("expenses/:id")
  @RequirePermissions("treasury.expenses.view")
  async findExpense(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.expenses.find(id));
  }

  @Post("expenses/:id/submit")
  @RequirePermissions("treasury.expenses.create")
  @HttpCode(HttpStatus.OK)
  async submitExpense(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.expenses.submit(id, identity.userId));
  }

  @Post("expenses/:id/approve")
  @RequirePermissions("treasury.expenses.approve")
  @HttpCode(HttpStatus.OK)
  async approveExpense(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.expenses.approve(id, identity.userId));
  }

  @Post("expenses/:id/post")
  @RequirePermissions("treasury.expenses.approve")
  @HttpCode(HttpStatus.OK)
  async postExpense(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.expenses.post(id, identity.userId));
  }

  @Post("expenses/:id/cancel")
  @RequirePermissions("treasury.expenses.create")
  @HttpCode(HttpStatus.OK)
  async cancelExpense(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = reasonSchema.parse(body);
    return envelope(await this.expenses.cancel({ id, reason: input.reason, actorId: identity.userId }));
  }

  // -- transfers (§2.5; G-12) ---------------------------------------------------------------

  // PHASE-053 (W-60 — T-06): the in-transit clearing legs (the
  // purpose-mapped CoA slot's own plane; on treasury.transfers.clearing).
  // Declared BEFORE the :id routes — the static segment beats the param
  // (NestJS matches in declaration order).
  @Get("cash-transfers/clearing-outstanding")
  @RequirePermissions("treasury.transfers.clearing")
  async clearingOutstanding(): Promise<unknown> {
    return envelope(await this.transfers.clearingOutstanding());
  }

  @Get("cash-transfers")
  @RequirePermissions("treasury.transfers.create")
  async listTransfers(
    @Query("status") status?: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("limit") limit?: string,
  ): Promise<unknown> {
    return envelope(
      await this.transfers.list({
        status,
        fromDate: from,
        toDate: to,
        limit: LIMIT.parse(limit ?? undefined),
      }),
    );
  }

  @Post("cash-transfers")
  @RequirePermissions("treasury.transfers.create")
  async createTransfer(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = transferSchema.parse(body);
    return envelope(
      await this.transfers.create({
        fromAccountId: input.fromAccountId,
        toAccountId: input.toAccountId,
        currencyCode: input.currencyCode,
        amount: input.amount,
        feeAmount: input.feeAmount,
        exchangeRate: input.exchangeRate ?? null,
        valueDate: input.valueDate,
        reference: input.reference ?? null,
        description: input.description ?? null,
        descriptionAr: input.descriptionAr ?? null,
        actorId: identity.userId,
        overridePettyLimit: input.overridePettyLimit,
      }),
    );
  }

  @Get("cash-transfers/:id")
  @RequirePermissions("treasury.transfers.create")
  async findTransfer(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.transfers.find(id));
  }

  @Post("cash-transfers/:id/submit")
  @RequirePermissions("treasury.transfers.create")
  @HttpCode(HttpStatus.OK)
  async submitTransfer(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.transfers.submit(id, identity.userId));
  }

  @Post("cash-transfers/:id/approve")
  @RequirePermissions("treasury.transfers.approve")
  @HttpCode(HttpStatus.OK)
  async approveTransfer(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.transfers.approve(id, identity.userId));
  }

  @Post("cash-transfers/:id/post")
  @RequirePermissions("treasury.transfers.approve")
  @HttpCode(HttpStatus.OK)
  async postTransfer(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    // PHASE-053 (W-60 -- T-06): the optional viaClearing -- the DISPATCH
    // leg through the in-transit clearing slot (the settle leg completes
    // it); absent = the direct G-12 shape, unchanged.
    const input = z.object({ viaClearing: z.boolean().optional() }).parse(body ?? {});
    return envelope(await this.transfers.post(id, requireIdentity(request).userId, input));
  }

  // PHASE-053 (W-60 -- T-06): the settlement leg (the money arrives).
  @Post("cash-transfers/:id/settle-clearing")
  @RequirePermissions("treasury.transfers.clearing")
  @HttpCode(HttpStatus.OK)
  async settleTransferClearing(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = z.object({ settleDate: DATE }).parse(body ?? {});
    return envelope(
      await this.transfers.settleClearing({ id, settleDate: input.settleDate, actorId: identity.userId }),
    );
  }

  @Post("cash-transfers/:id/cancel")
  @RequirePermissions("treasury.transfers.create")
  @HttpCode(HttpStatus.OK)
  async cancelTransfer(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = reasonSchema.parse(body);
    return envelope(await this.transfers.cancel({ id, reason: input.reason, actorId: identity.userId }));
  }

  // -- shifts (§2.7; BR-021) -------------------------------------------------------------------

  @Get("shifts")
  @RequirePermissions("treasury.shifts.manage")
  async listShifts(@Query("status") status?: string, @Query("limit") limit?: string): Promise<unknown> {
    return envelope(await this.shifts.list({ status, limit: LIMIT.parse(limit ?? undefined) }));
  }

  @Post("shifts")
  @RequirePermissions("treasury.shifts.manage")
  async openShift(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = shiftOpenSchema.parse(body);
    return envelope(
      await this.shifts.open({
        cashAccountId: input.cashAccountId,
        openingAmount: input.openingAmount,
        actorId: identity.userId,
      }),
    );
  }

  @Get("shifts/:id")
  @RequirePermissions("treasury.shifts.manage")
  async findShift(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.shifts.find(id));
  }

  @Post("shifts/:id/capture")
  @RequirePermissions("treasury.shifts.manage")
  @HttpCode(HttpStatus.OK)
  async captureShift(@Req() request: Request, @Param("id") id: string, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = shiftCaptureSchema.parse(body);
    return envelope(
      await this.shifts.capture({ id, cashIn: input.cashIn, cashOut: input.cashOut, actorId: identity.userId }),
    );
  }

  @Post("shifts/:id/close")
  @RequirePermissions("treasury.shifts.manage")
  @HttpCode(HttpStatus.OK)
  async closeShift(@Req() request: Request, @Param("id") id: string, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = shiftCloseSchema.parse(body);
    return envelope(
      await this.shifts.close({
        id,
        countedAmount: input.countedAmount,
        reason: input.reason,
        supervisorId: input.supervisorId,
        supervisorPin: input.supervisorPin,
        actorId: identity.userId,
      }),
    );
  }

  @Post("shifts/:id/cancel")
  @RequirePermissions("treasury.shifts.manage")
  @HttpCode(HttpStatus.OK)
  async cancelShift(@Req() request: Request, @Param("id") id: string, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = reasonSchema.parse(body);
    return envelope(await this.shifts.cancel({ id, reason: input.reason, actorId: identity.userId }));
  }

  // -- bank statements + reconciliation (§2.8; BR-022) -------------------------------------------

  @Get("import-adapters")
  @RequirePermissions("treasury.bank_reconciliation.manage")
  async listAdapters(): Promise<unknown> {
    return envelope(await this.statements.listAdapters());
  }

  @Get("bank-statements")
  @RequirePermissions("treasury.bank_reconciliation.manage")
  async listStatements(
    @Query("cashAccountId") cashAccountId?: string,
    @Query("status") status?: string,
    @Query("limit") limit?: string,
  ): Promise<unknown> {
    return envelope(
      await this.statements.list({
        cashAccountId,
        status,
        limit: LIMIT.parse(limit ?? undefined),
      }),
    );
  }

  @Post("bank-statements/import")
  @RequirePermissions("treasury.bank_reconciliation.manage")
  async importStatement(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = importSchema.parse(body);
    return envelope(await this.statements.import({ ...input, actorId: identity.userId }));
  }

  @Get("bank-statements/:id")
  @RequirePermissions("treasury.bank_reconciliation.manage")
  async findStatement(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.statements.find(id));
  }

  @Get("bank-statements/:id/lines")
  @RequirePermissions("treasury.bank_reconciliation.manage")
  async statementLines(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.statements.lines(id));
  }

  // -- PHASE-023 T7: parked lines (manual mapping — never guessed amounts) --------------------

  @Get("bank-statements/parked-lines")
  @RequirePermissions("treasury.bank_reconciliation.manage")
  async parkedLines(
    @Query("statementId") statementId?: string,
    @Query("status") status?: string,
  ): Promise<unknown> {
    return envelope(await parked.listParkedLines({ statementId, status }));
  }

  @Post("bank-statements/parked-lines/:id/resolve")
  @RequirePermissions("treasury.bank_reconciliation.manage")
  @HttpCode(HttpStatus.OK)
  async resolveParkedLine(@Req() request: Request, @Param("id") id: string, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = parkedResolveSchema.parse(body);
    return envelope(
      await parked.resolveParkedLine({
        parkedLineId: id,
        lineDate: input.lineDate,
        amount: input.amount,
        reference: input.reference ?? null,
        description: input.description ?? null,
        actorId: identity.userId,
      }),
    );
  }

  @Post("bank-statements/parked-lines/:id/discard")
  @RequirePermissions("treasury.bank_reconciliation.manage")
  @HttpCode(HttpStatus.OK)
  async discardParkedLine(@Req() request: Request, @Param("id") id: string, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = parkedDiscardSchema.parse(body);
    return envelope(
      await parked.discardParkedLine({ parkedLineId: id, note: input.note, actorId: identity.userId }),
    );
  }

  @Post("bank-statements/:id/auto-match")
  @RequirePermissions("treasury.bank_reconciliation.manage")
  @HttpCode(HttpStatus.OK)
  async autoMatch(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.bankRec.autoMatch({ statementId: id, actorId: identity.userId }));
  }

  @Post("bank-statements/:id/match")
  @RequirePermissions("treasury.bank_reconciliation.manage")
  @HttpCode(HttpStatus.OK)
  async manualMatch(@Req() request: Request, @Param("id") _id: string, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = matchSchema.parse(body);
    await this.bankRec.manualMatch({ lineId: input.lineId, movementId: input.movementId, actorId: identity.userId });
    return envelope({ matched: input.movementId !== null });
  }

  @Post("bank-statements/:id/reconcile")
  @RequirePermissions("treasury.bank_reconciliation.manage")
  @HttpCode(HttpStatus.OK)
  async reconcile(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.bankRec.reconcile({ statementId: id, actorId: identity.userId }));
  }

  @Get("unmatched-aging")
  @RequirePermissions("treasury.bank_reconciliation.manage")
  async unmatchedAging(
    @Query("cashAccountId") cashAccountId?: string,
    @Query("asOf") asOf?: string,
  ): Promise<unknown> {
    if (cashAccountId === undefined) return envelope({ unmatchedLines: [], unmatchedMovements: [] });
    return envelope(await this.bankRec.unmatchedAging({ cashAccountId, asOf }));
  }

  // -- INV-019 reconciliation check (§2.10; RC-08/PC-04) ------------------------------------------

  @Post("reconciliation/cash-check")
  @RequirePermissions("treasury.accounts.view")
  @HttpCode(HttpStatus.OK)
  async runCashCheck(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = cashCheckSchema.parse(body);
    return envelope(
      await this.treasuryReconciliation.runCashCheck({
        asOf: input.asOf,
        runMode: "ON_DEMAND",
        checkedBy: identity.userId,
      }),
    );
  }
  // -- cash-flow forecasts + the daily position (PHASE-053 W-59 — T-09/T-02, A-08/D-11) ------------

  @Post("forecasts")
  @RequirePermissions("treasury.forecasts.manage")
  async assembleForecast(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = forecastAssembleSchema.parse(body);
    return envelope(
      await this.forecasts.assemble(identity.userId, {
        name: input.name,
        nameAr: input.nameAr ?? null,
        asOf: input.asOf,
        horizonEnd: input.horizonEnd,
        note: input.note ?? null,
        manual: (input.manual ?? []) as readonly ManualLineInput[],
      }),
    );
  }

  @Get("forecasts")
  @RequirePermissions("treasury.forecasts.manage")
  async listForecasts(@Query("status") status?: string): Promise<unknown> {
    const filter = forecastListSchema.parse({ status });
    return envelope(await this.forecasts.list(filter));
  }

  @Get("forecasts/:id")
  @RequirePermissions("treasury.forecasts.manage")
  async getForecast(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.forecasts.get(id));
  }

  @Post("forecasts/:id/manual-lines")
  @RequirePermissions("treasury.forecasts.manage")
  async addForecastManualLine(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = forecastManualLineSchema.parse(body);
    return envelope(
      await this.forecasts.addManualLine(identity.userId, id, input as ManualLineInput),
    );
  }

  @Post("forecasts/:id/finalize")
  @RequirePermissions("treasury.forecasts.manage")
  async finalizeForecast(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.forecasts.finalize(identity.userId, id));
  }

  @Delete("forecasts/:id")
  @RequirePermissions("treasury.forecasts.manage")
  async removeForecast(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    await this.forecasts.remove(identity.userId, id);
    return envelope({ removed: true });
  }

  @Get("forecasts/:id/variance")
  @RequirePermissions("treasury.forecasts.manage")
  async forecastVariance(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.forecasts.variance(id));
  }

  @Get("cash-position")
  @RequirePermissions("treasury.position.view")
  async cashPosition(@Query("asOf") asOf?: string): Promise<unknown> {
    const parsed = z.object({ asOf: DATE }).parse({ asOf });
    return envelope(await this.positions.cashPosition({ asOf: parsed.asOf }));
  }
  // -- bank guarantees (PHASE-053 W-60 — T-10, D-12) ---------------------------------------------

  @Post("guarantees")
  @RequirePermissions("treasury.guarantees.manage")
  async issueGuarantee(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = guaranteeIssueSchema.parse(body);
    return envelope(
      await this.guarantees.issue(identity.userId, {
        guaranteeNo: input.guaranteeNo,
        kind: input.kind,
        beneficiary: input.beneficiary,
        issuerBank: input.issuerBank,
        issueDate: input.issueDate,
        expiryDate: input.expiryDate,
        currencyCode: input.currencyCode,
        exchangeRate: input.exchangeRate ?? undefined,
        amount: input.amount,
        marginAmount: input.marginAmount,
        note: input.note ?? null,
        noteAr: input.noteAr ?? null,
      }),
    );
  }

  @Get("guarantees")
  @RequirePermissions("treasury.guarantees.manage")
  async listGuarantees(
    @Query("status") status?: string,
    @Query("kind") kind?: string,
  ): Promise<unknown> {
    return envelope(
      await this.guarantees.list({
        status: status === undefined ? undefined : z.enum(["ACTIVE", "RELEASED", "EXPIRED", "CANCELLED"]).parse(status),
        kind: kind === undefined ? undefined : z.enum(GUARANTEE_KINDS).parse(kind),
      }),
    );
  }

  @Get("guarantees/:id")
  @RequirePermissions("treasury.guarantees.manage")
  async getGuarantee(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.guarantees.get(id));
  }

  @Post("guarantees/:id/release")
  @RequirePermissions("treasury.guarantees.manage")
  async releaseGuarantee(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.guarantees.release(identity.userId, id));
  }

  @Post("guarantees/:id/cancel")
  @RequirePermissions("treasury.guarantees.manage")
  async cancelGuarantee(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.guarantees.cancel(identity.userId, id));
  }

  @Post("guarantees/sweep")
  @RequirePermissions("treasury.guarantees.manage")
  @HttpCode(HttpStatus.OK)
  async runGuaranteesSweep(): Promise<unknown> {
    return envelope(await this.guarantees.runSweep());
  }

  // -- vault registers (PHASE-053 W-60 — T-07/T-08, D-12) ----------------------------------------

  @Post("vaults")
  @RequirePermissions("treasury.vaults.manage")
  async createVault(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = vaultCreateSchema.parse(body);
    return envelope(
      await this.vaults.create(identity.userId, {
        code: input.code,
        name: input.name,
        nameAr: input.nameAr,
        location: input.location ?? null,
        custodianEmployeeId: input.custodianEmployeeId ?? null,
        note: input.note ?? null,
      }),
    );
  }

  @Get("vaults")
  @RequirePermissions("treasury.vaults.manage")
  async listVaults(@Query("status") status?: string): Promise<unknown> {
    return envelope(
      await this.vaults.list({
        status: status === undefined ? undefined : z.enum(["ACTIVE", "CLOSED"]).parse(status),
      }),
    );
  }

  @Get("vaults/:id")
  @RequirePermissions("treasury.vaults.manage")
  async getVault(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.vaults.get(id));
  }

  @Post("vaults/:id/close")
  @RequirePermissions("treasury.vaults.manage")
  @HttpCode(HttpStatus.OK)
  async closeVault(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = vaultCloseSchema.parse(body ?? {});
    return envelope(await this.vaults.close(identity.userId, id, input.note ?? null));
  }

  @Post("vaults/:id/transactions")
  @RequirePermissions("treasury.vaults.manage")
  async recordVaultTransaction(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = vaultTransactionSchema.parse(body);
    return envelope(
      await this.vaults.recordTransaction(identity.userId, {
        vaultId: id,
        direction: input.direction,
        cashAccountId: input.cashAccountId,
        counterAccountId: input.counterAccountId,
        amount: input.amount,
        currencyCode: input.currencyCode,
        exchangeRate: input.exchangeRate ?? undefined,
        valueDate: input.valueDate,
        memo: input.memo ?? null,
        memoAr: input.memoAr ?? null,
      }),
    );
  }

  @Get("vaults/:id/transactions")
  @RequirePermissions("treasury.vaults.manage")
  async listVaultTransactions(
    @Param("id") id: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("direction") direction?: string,
    @Query("limit") limit?: string,
  ): Promise<unknown> {
    return envelope(
      await this.vaults.transactions({
        vaultId: id,
        fromDate: from,
        toDate: to,
        direction:
          direction === undefined ? undefined : z.enum(["IN", "OUT"]).parse(direction),
        limit: LIMIT.parse(limit ?? undefined),
      }),
    );
  }

  @Get("vaults/:id/balances")
  @RequirePermissions("treasury.vaults.manage")
  async vaultBalances(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.vaults.balances(id));
  }

  // -- the employee custody/advance documents (PHASE-053 W-61 — T-11, D-13) ----------------------

  @Post("custody-documents")
  @RequirePermissions("treasury.custody.manage")
  async issueCustody(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = custodyIssueSchema.parse(body);
    return envelope(
      await this.custody.issue(identity.userId, {
        docNo: input.docNo,
        employeeId: input.employeeId,
        custodyKind: input.custodyKind,
        travelRequestId: input.travelRequestId ?? null,
        cashAccountId: input.cashAccountId,
        issuedDate: input.issuedDate,
        currencyCode: input.currencyCode,
        exchangeRate: input.exchangeRate ?? null,
        amount: input.amount,
        description: input.description ?? null,
        descriptionAr: input.descriptionAr ?? null,
      }),
    );
  }

  @Get("custody-documents")
  @RequirePermissions("treasury.custody.manage")
  async listCustody(
    @Query("employeeId") employeeId?: string,
    @Query("custodyKind") custodyKind?: string,
    @Query("status") status?: string,
  ): Promise<unknown> {
    return envelope(
      await this.custody.list({
        employeeId,
        custodyKind:
          custodyKind === undefined
            ? undefined
            : z.enum(["CUSTODY", "TRAVEL_ADVANCE"]).parse(custodyKind),
        status:
          status === undefined
            ? undefined
            : z.enum(["OPEN", "SETTLED", "CANCELLED"]).parse(status),
      }),
    );
  }

  @Get("custody-documents/:id")
  @RequirePermissions("treasury.custody.manage")
  async getCustody(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.custody.get(id));
  }

  @Get("custody-documents/:id/settlements")
  @RequirePermissions("treasury.custody.manage")
  async custodySettlements(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.custody.settlements(id));
  }

  @Post("custody-documents/:id/apply-claim")
  @RequirePermissions("treasury.custody.manage")
  @HttpCode(HttpStatus.OK)
  async applyClaimToCustody(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = custodyApplyClaimSchema.parse(body);
    return envelope(
      await this.custody.applyClaim(identity.userId, id, {
        expenseId: input.expenseId,
        note: input.note ?? null,
      }),
    );
  }

  @Post("custody-documents/:id/refund")
  @RequirePermissions("treasury.custody.manage")
  @HttpCode(HttpStatus.OK)
  async refundCustody(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = custodyRefundSchema.parse(body);
    return envelope(
      await this.custody.recordRefund(identity.userId, id, {
        cashAccountId: input.cashAccountId,
        amount: input.amount,
        valueDate: input.valueDate,
        note: input.note ?? null,
      }),
    );
  }

  @Post("custody-documents/:id/cancel")
  @RequirePermissions("treasury.custody.manage")
  @HttpCode(HttpStatus.OK)
  async cancelCustody(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = custodyCancelSchema.parse(body);
    return envelope(
      await this.custody.cancel(identity.userId, id, {
        reason: input.reason,
        valueDate: input.valueDate,
      }),
    );
  }

  // -- the employee-spend family (PHASE-053 W-61 — T-11 + items 13–15, D-13) -------------------

  @Post("travel-requests")
  @RequirePermissions("treasury.employee_spend.manage")
  async createTravelRequest(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = travelRequestSchema.parse(body);
    return envelope(
      await this.spend.createTravel(identity.userId, {
        requestNo: input.requestNo,
        employeeId: input.employeeId,
        destination: input.destination,
        destinationCountry: input.destinationCountry?.toUpperCase() ?? null,
        purpose: input.purpose,
        departureDate: input.departureDate,
        returnDate: input.returnDate,
        estimatedAmount: input.estimatedAmount ?? null,
        estimatedCurrency: input.estimatedCurrency ?? null,
        note: input.note ?? null,
      }),
    );
  }

  @Get("travel-requests")
  @RequirePermissions("treasury.employee_spend.manage")
  async listTravelRequests(
    @Query("employeeId") employeeId?: string,
    @Query("status") status?: string,
  ): Promise<unknown> {
    return envelope(
      await this.spend.listTravel({
        employeeId,
        status:
          status === undefined
            ? undefined
            : z
                .enum(["DRAFT", "PENDING_APPROVAL", "APPROVED", "REJECTED", "CANCELLED", "COMPLETED"])
                .parse(status),
      }),
    );
  }

  @Get("travel-requests/:id")
  @RequirePermissions("treasury.employee_spend.manage")
  async getTravelRequest(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.spend.getTravel(id));
  }

  @Post("travel-requests/:id/submit")
  @RequirePermissions("treasury.employee_spend.manage")
  @HttpCode(HttpStatus.OK)
  async submitTravelRequest(
    @Req() request: Request,
    @Param("id") id: string,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.spend.submitTravel(identity.userId, id));
  }

  @Post("travel-requests/:id/approve")
  @RequirePermissions("treasury.employee_spend.manage")
  @HttpCode(HttpStatus.OK)
  async approveTravelRequest(
    @Req() request: Request,
    @Param("id") id: string,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.spend.approveTravel(identity.userId, id));
  }

  @Post("travel-requests/:id/reject")
  @RequirePermissions("treasury.employee_spend.manage")
  @HttpCode(HttpStatus.OK)
  async rejectTravelRequest(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = travelRejectSchema.parse(body);
    return envelope(await this.spend.rejectTravel(identity.userId, id, input.reason));
  }

  @Post("travel-requests/:id/cancel")
  @RequirePermissions("treasury.employee_spend.manage")
  @HttpCode(HttpStatus.OK)
  async cancelTravelRequest(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = travelRejectSchema.parse(body);
    return envelope(await this.spend.cancelTravel(identity.userId, id, input.reason));
  }

  @Post("travel-requests/:id/complete")
  @RequirePermissions("treasury.employee_spend.manage")
  @HttpCode(HttpStatus.OK)
  async completeTravelRequest(
    @Req() request: Request,
    @Param("id") id: string,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.spend.completeTravel(identity.userId, id));
  }

  @Get("travel-requests/:id/settlement")
  @RequirePermissions("treasury.employee_spend.manage")
  async travelSettlement(
    @Param("id") id: string,
    @Query("grade") grade?: string,
  ): Promise<unknown> {
    const parsed = z.object({ grade: z.string().min(1).max(60) }).parse({ grade });
    return envelope(await this.spend.travelSettlement(id, { grade: parsed.grade }));
  }

  @Post("per-diem-policies")
  @RequirePermissions("treasury.employee_spend.manage")
  async upsertPerDiemPolicy(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = perDiemUpsertSchema.parse(body);
    return envelope(
      await this.spend.upsertPerDiem(identity.userId, {
        destinationCountry: input.destinationCountry.toUpperCase(),
        grade: input.grade,
        dailyRate: input.dailyRate,
        currencyCode: input.currencyCode,
        effectiveFrom: input.effectiveFrom,
        effectiveTo: input.effectiveTo ?? null,
        sourceDocument: input.sourceDocument,
        note: input.note ?? null,
      }),
    );
  }

  @Get("per-diem-policies")
  @RequirePermissions("treasury.employee_spend.manage")
  async listPerDiemPolicies(
    @Query("destinationCountry") destinationCountry?: string,
    @Query("grade") grade?: string,
  ): Promise<unknown> {
    return envelope(
      await this.spend.listPerDiem({
        destinationCountry: destinationCountry?.toUpperCase(),
        grade,
      }),
    );
  }

  @Post("mileage-rates")
  @RequirePermissions("treasury.employee_spend.manage")
  async upsertMileageRate(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = mileageRateUpsertSchema.parse(body);
    return envelope(
      await this.spend.upsertMileage(identity.userId, {
        ratePerKm: input.ratePerKm,
        currencyCode: input.currencyCode,
        effectiveFrom: input.effectiveFrom,
        effectiveTo: input.effectiveTo ?? null,
        vehicleKind: input.vehicleKind ?? null,
        sourceDocument: input.sourceDocument,
        note: input.note ?? null,
      }),
    );
  }

  @Get("mileage-rates")
  @RequirePermissions("treasury.employee_spend.manage")
  async listMileageRates(): Promise<unknown> {
    return envelope(await this.spend.listMileage());
  }

  // -- the corporate cards (PHASE-053 W-61 — T-11 + items 13–15, D-13) -------------------------

  @Post("cards")
  @RequirePermissions("treasury.employee_spend.manage")
  async registerCard(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = cardRegisterSchema.parse(body);
    return envelope(
      await this.cards.register(identity.userId, {
        cardNoMasked: input.cardNoMasked,
        holderEmployeeId: input.holderEmployeeId,
        issuerBank: input.issuerBank,
        limitAmount: input.limitAmount,
        currencyCode: input.currencyCode,
        expiryMonth: input.expiryMonth ?? null,
        cashAccountId: input.cashAccountId,
        note: input.note ?? null,
      }),
    );
  }

  // THE RECONCILIATION SURFACES (declared BEFORE the :id routes — the
  // path-order law).
  @Get("cards/reconciliation")
  @RequirePermissions("treasury.card_reconciliation.manage")
  async cardReconciliation(@Query("cashAccountId") cashAccountId: string): Promise<unknown> {
    const parsed = z.object({ cashAccountId: UUID }).parse({ cashAccountId });
    return envelope(await this.cards.cardReconciliation(parsed.cashAccountId));
  }

  @Get("cards")
  @RequirePermissions("treasury.employee_spend.manage")
  async listCards(
    @Query("holderEmployeeId") holderEmployeeId?: string,
    @Query("status") status?: string,
  ): Promise<unknown> {
    return envelope(
      await this.cards.list({
        holderEmployeeId,
        status:
          status === undefined
            ? undefined
            : z.enum(["ACTIVE", "SUSPENDED", "CANCELLED"]).parse(status),
      }),
    );
  }

  @Get("cards/:id")
  @RequirePermissions("treasury.employee_spend.manage")
  async getCard(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.cards.get(id));
  }

  @Post("cards/:id/suspend")
  @RequirePermissions("treasury.employee_spend.manage")
  @HttpCode(HttpStatus.OK)
  async suspendCard(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.cards.suspend(identity.userId, id));
  }

  @Post("cards/:id/cancel")
  @RequirePermissions("treasury.employee_spend.manage")
  @HttpCode(HttpStatus.OK)
  async cancelCard(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.cards.cancel(identity.userId, id));
  }

  @Post("cards/statement-lines/:lineId/split")
  @RequirePermissions("treasury.employee_spend.manage")
  @HttpCode(HttpStatus.OK)
  async splitCardCharge(
    @Req() request: Request,
    @Param("lineId") lineId: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = cardSplitSchema.parse(body);
    return envelope(
      await this.cards.splitStatementLine(identity.userId, {
        lineId,
        businessAmount: input.businessAmount,
        personalAmount: input.personalAmount,
        categoryId: input.categoryId,
        taxCodeId: input.taxCodeId ?? null,
        receiptFileId: input.receiptFileId ?? null,
        description: input.description ?? null,
        descriptionAr: input.descriptionAr ?? null,
        note: input.note ?? null,
      }),
    );
  }

  // -- the card/gateway settlement reconciliation (T-09/T-10 — the acquiring side) ---------------

  @Get("card-reconciliation/settlements")
  @RequirePermissions("treasury.card_reconciliation.manage")
  async settlementMatches(@Query("cashAccountId") cashAccountId: string): Promise<unknown> {
    const parsed = z.object({ cashAccountId: UUID }).parse({ cashAccountId });
    return envelope(await this.cards.settlementMatches(parsed.cashAccountId));
  }

  // -- the split-payment allocments (T-13) ------------------------------------------------------

  @Post("allocments")
  @RequirePermissions("treasury.card_reconciliation.manage")
  async recordAllocment(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = allocmentSchema.parse(body);
    return envelope(
      await this.cards.recordAllocment(identity.userId, {
        sourceType: input.sourceType,
        sourceId: input.sourceId,
        tender: input.tender,
        cashAccountId: input.cashAccountId,
        amount: input.amount,
        currencyCode: input.currencyCode,
        exchangeRate: input.exchangeRate ?? null,
        reference: input.reference ?? null,
        note: input.note ?? null,
      }),
    );
  }

  @Get("allocments")
  @RequirePermissions("treasury.card_reconciliation.manage")
  async listAllocments(
    @Query("sourceType") sourceType?: string,
    @Query("sourceId") sourceId?: string,
  ): Promise<unknown> {
    return envelope(await this.cards.listAllocments({ sourceType, sourceId }));
  }

  @Get("allocments/by-reference")
  @RequirePermissions("treasury.card_reconciliation.manage")
  async listAllocmentsByReference(
    @Query("tender") tender?: string,
    @Query("reference") reference?: string,
  ): Promise<unknown> {
    return envelope(await this.cards.listAllocmentsByReference({ tender, reference }));
  }
}
