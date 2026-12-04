import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Patch, Post, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { envelope } from "../../../infra/http/envelope";
import { TaxCodesService } from "../application/codes-service";
import { RegistrationService } from "../application/registration-service";
import { TaxResolverService } from "../application/tax-resolver-service";
import { VatReturnService } from "../application/vat-return-service";
import { TaxProvisionService } from "../application/tax-provision-service";
import { TaxDeclarationService } from "../application/tax-declaration-service";
import { WithholdingService } from "../application/withholding-service";
import { TaxCalendarService } from "../application/tax-calendar-service";
import { SaftExportService } from "../application/saft-export-service";
// PHASE-054 (W-74 — R-05/IAS 33): the EPS service — the equity share
// register's write path + the weighted-average/basic-EPS fold (the
// diluted layer CLEANLY OMITTED until PHASE-067's instruments).
import { EpsService } from "../application/eps-service";
// PHASE-054 (W-76 — T-11, X-08/D-14): the CSID lifecycle service (the
// EIAS enrollment/renewal/status register — the private key sealed).
import { CsidService } from "../application/zatca/csid-service";
// PHASE-054 (W-77 — T-12, X-08/D-14): the clearance/reporting pipeline
// (the zatca_submissions state machine under the gated client).
import { ZatcaSubmissionService } from "../application/zatca/submission-service";
// PHASE-054 (W-78 — T-13, X-09/D-15): the Egypt ETA submission pipeline
// (the eta_submissions mirror state machine under the gated client over
// the documented stub — DR-003 standing).
import { EtaSubmissionService } from "../application/eta/eta-submission-service";
import { PackService } from "../application/pack-service";
import { EInvoicingService } from "../application/einvoicing-service";
import { TaxReconciliationService } from "../application/tax-reconciliation-service";
import { SubmissionRegistryService } from "../submissions/registry-service";
import { ZatcaPhase1Service } from "../application/zatca/zatca-phase1-service";
import * as certs from "../certs/certificate-service";
import * as rollout from "../rollout/adapter-settings";
import { FilesService } from "../../files/application/files.service";
import { requireTenantContext } from "../../../infra/db/tenant-context";
import { findTenantCountry } from "../infrastructure/tax.store";

/** The tenant's own country (the registration migration's anchor). */
async function currentTenantCountry(): Promise<string> {
  const tenantId = requireTenantContext().tenantId;
  return (await findTenantCountry(tenantId)) ?? "SA";
}

/**
 * Tax routes (PHASE-009 §4; matrix §3.7): every route is permission-guarded,
 * Idempotency-Key'd by the global POST guard, and returns the success
 * envelope; foreign/unknown ids are 404-shaped (A7). Risky keys
 * (`tax.registrations.manage`, `tax.returns.mark_filed`) are audited in the
 * services; pack data is global read-only (seed-only — no writes through
 * the API).
 */

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "ISO date");
const UUID = z.string().uuid();
const COUNTRY = z.string().length(2);
const MONEY = z.string().regex(/^-?\d+(\.\d{1,8})?$/, "decimal string");
const TREATMENT = z.enum([
  "STANDARD_RATED",
  "ZERO_RATED",
  "EXEMPT",
  "OUT_OF_SCOPE",
  "REVERSE_CHARGE",
  "NOT_SUBJECT",
]);

const taxCodeCreateSchema = z.object({
  code: z.string().min(1).max(20),
  name: z.string().min(1).max(160),
  nameAr: z.string().min(1).max(200).nullish(),
  countryCode: COUNTRY,
  defaultTreatment: TREATMENT,
});

const registrationUpsertSchema = z.object({
  countryCode: COUNTRY,
  status: z.enum(["REGISTERED", "NOT_REGISTERED", "DEREGISTERED"]),
  registrationNumber: z.string().min(3).max(50).nullish(),
  effectiveFrom: DATE,
  effectiveTo: DATE.nullish(),
  note: z.string().min(1).max(2000).nullish(),
});

const resolveLinesSchema = z.object({
  documentDate: DATE,
  countryCode: COUNTRY.optional(),
  pricingMode: z.enum(["EXCLUSIVE", "INCLUSIVE"]).optional(),
  lines: z
    .array(
      z.object({
        amount: MONEY,
        taxCodeId: UUID,
        currencyCode: z.string().length(3),
      }),
    )
    .min(1)
    .max(200),
});

const vatReturnCreateSchema = z.object({
  countryCode: COUNTRY,
  periodStart: DATE,
  periodEnd: DATE,
});

const markFiledSchema = z.object({
  filingReference: z.string().min(1).max(80).nullish(),
  filingNote: z.string().min(1).max(2000).nullish(),
});

const packApplySchema = z.object({ packVersion: z.string().min(1).max(40) });

// PHASE-054 (W-68 — T-03): the CIT provision schemas (matrix §3.7 — the
// 0152-seeded keys; the rate lands as tenant data with its source
// citation, D-05's own wire shape — never a shipped fact).
const PERCENTAGE = z.string().regex(/^\d+(\.\d{1,4})?$/, "percentage decimal string");
const taxProvisionCreateSchema = z.object({
  fiscalPeriodId: UUID,
  jurisdiction: COUNTRY,
  rate: PERCENTAGE,
  rateSource: z.string().min(3).max(2000),
  description: z.string().min(1).max(2000).nullish(),
  descriptionAr: z.string().min(1).max(2000).nullish(),
});
const taxProvisionComputeSchema = z.object({
  adjustments: z
    .array(
      z.object({
        component: z.enum(["DEDUCTION", "ADJUSTMENT"]),
        accountId: UUID,
        amount: z.string().regex(/^-?\d+(\.\d{1,4})?$/, "signed decimal string"),
        description: z.string().min(1).max(2000).nullish(),
        descriptionAr: z.string().min(1).max(2000).nullish(),
      }),
    )
    .max(100)
    .optional(),
});
const taxProvisionVerifySchema = z.object({
  evidence: z.string().min(3).max(2000),
});

// PHASE-054 (W-74 — R-05/IAS 33): the equity share register's write
// schema (the tenant-entered movements with source evidence — the
// REQUIRES_VERIFICATION law: the share data is tenant data, never a
// seed; the signed quantity rides the kind — the direction law).
const shareMovementCreateSchema = z.object({
  movementNo: z.string().regex(/^[A-Za-z0-9_.:/-]{1,60}$/, "movement number shape"),
  movementDate: DATE,
  movementKind: z.enum(["ISSUE", "BUYBACK", "CONVERSION", "OTHER"]),
  quantity: z.string().regex(/^-?\d+(\.\d{1,4})?$/, "signed decimal string (≤ 4dp)"),
  consideration: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/, "non-negative decimal string (≤ 4dp)")
    .nullish(),
  sourceRef: z.string().min(1).max(200),
  description: z.string().min(1).max(2000).nullish(),
  descriptionAr: z.string().min(1).max(2000).nullish(),
});

// PHASE-054 (W-76 — T-11): the CSID record schema (the recorded-enrollment
// surface — the portal-issued material with source evidence).
const csidRecordSchema = z.object({
  serialNo: z.string().regex(/^[A-Za-z0-9_.:/-]{1,120}$/, "serial number shape"),
  environment: z.enum(["SIMULATION", "PRODUCTION"]),
  notBefore: z.string().datetime(),
  notAfter: z.string().datetime(),
  certificatePem: z.string().startsWith("-----BEGIN"),
  privateKeyPem: z.string().startsWith("-----BEGIN"),
  enrollmentRequest: z.record(z.string(), z.unknown()).optional(),
  enrollmentResponse: z.record(z.string(), z.unknown()).optional(),
  renewedFrom: UUID.nullish(),
  description: z.string().min(1).max(2000).nullish(),
  descriptionAr: z.string().min(1).max(2000).nullish(),
});

// PHASE-054 (W-77 — T-12): the clearance/reporting submission schema —
// the invoice + the environment + the resubmission chain link (a NEW
// row chained to a REJECTED parent via retry_of; history append-only).
const zatcaSubmitSchema = z.object({
  invoiceId: UUID,
  environment: z.enum(["SIMULATION", "PRODUCTION"]).optional(),
  retryOf: UUID.nullish(),
});

// PHASE-054 (W-78 — T-13, X-09/D-15): the Egypt ETA submission schema —
// the invoice + the resubmission chain link (a NEW row chained to a
// REJECTED parent via retry_of; history append-only — the mirror's own
// shape; NO environment enum: the mirror carries no CSID enrollment).
const etaSubmitSchema = z.object({
  invoiceId: UUID,
  retryOf: UUID.nullish(),
});

// PHASE-054 (W-69 — T-04/T-06): the declaration family's schemas (the
// filing workflow prepare → verify → file → archive through the
// WorkflowGateway — the 0154 trigger; INV-039's immutability once FILED).
const zakatWorksheetSchema = z.object({
  fiscalPeriodId: UUID,
  adjustments: z
    .array(
      z.object({
        amount: z.string().regex(/^-?\d+(\.\d{1,4})?$/, "signed decimal string"),
        description: z.string().min(1).max(2000).nullish(),
      }),
    )
    .max(100)
    .optional(),
});
const citDeclarationSchema = z.object({
  provisionRunId: UUID,
  description: z.string().min(1).max(2000).nullish(),
});
const jurisdictionPeriodSchema = z.object({
  fiscalPeriodId: UUID,
  jurisdiction: COUNTRY,
});
const declarationCommentSchema = z.object({ comment: z.string().min(1).max(2000).nullish() });
const declarationReasonSchema = z.object({ reason: z.string().min(1).max(2000) });
const declarationFileSchema = z.object({
  filingReference: z.string().min(1).max(80),
});
const excisePositionSchema = z.object({
  itemId: UUID,
  jurisdiction: COUNTRY,
  rate: PERCENTAGE,
  effectiveFrom: DATE,
  effectiveTo: DATE.nullish(),
  description: z.string().min(1).max(2000).nullish(),
  descriptionAr: z.string().min(1).max(2000).nullish(),
});
const stampRegisterSchema = z.object({
  documentKind: z.string().min(1).max(80),
  jurisdiction: COUNTRY,
  rate: PERCENTAGE.nullish(),
  fixedAmount: z.string().regex(/^\d+(\.\d{1,4})?$/, "decimal string").nullish(),
  effectiveFrom: DATE,
  effectiveTo: DATE.nullish(),
  description: z.string().min(1).max(2000).nullish(),
  descriptionAr: z.string().min(1).max(2000).nullish(),
});

// PHASE-054 (W-70 — T-05): the WHT rule schemas (matrix §3.7 — the
// 0152-seeded tax.withholding.manage key; the rate lands as tenant data
// with its own source on the description, D-05's own wire shape — never
// a shipped fact).
const whtRuleCreateSchema = z.object({
  ruleNo: z.string().min(1).max(60),
  jurisdiction: COUNTRY,
  nature: z.string().regex(/^[A-Z_]{1,60}$/, "UPPERCASE_SNAKE nature"),
  partnerId: UUID.nullish(),
  rate: PERCENTAGE,
  accountId: UUID,
  effectiveFrom: DATE,
  effectiveTo: DATE.nullish(),
  description: z.string().min(1).max(2000).nullish(),
  descriptionAr: z.string().min(1).max(2000).nullish(),
});

// PHASE-054 (W-71 — T-07): the tax calendar schemas (matrix §3.7 — the
// 0152-seeded tax.calendar.view/manage keys; the due rule + the reminder
// lead as tenant data, never shipped facts).
const TAX_KINDS = ["CIT", "ZAKAT", "WHT", "EXCISE", "STAMP", "VAT"] as const;
const OBLIGATION_KINDS = ["RETURN", "RENEWAL", "INSTALMENT"] as const;
const taxCalendarCreateSchema = z.object({
  code: z.string().min(1).max(60),
  jurisdiction: COUNTRY,
  taxKind: z.enum(TAX_KINDS),
  obligationKind: z.enum(OBLIGATION_KINDS),
  title: z.string().min(1).max(300),
  titleAr: z.string().min(1).max(300),
  dueDay: z.number().int().min(1).max(28),
  monthsAfterPeriodEnd: z.number().int().min(0).max(12).nullish(),
  reminderLeadDays: z.number().int().min(1).max(120).nullish(),
  description: z.string().min(1).max(2000).nullish(),
  descriptionAr: z.string().min(1).max(2000).nullish(),
});
const obligationMaterializeSchema = z.object({
  calendarId: UUID,
  fiscalPeriodId: UUID,
});
const obligationCompleteSchema = z.object({
  declarationId: UUID.nullish(),
  completionNote: z.string().min(1).max(2000).nullish(),
});

const einvoicingSubmitSchema = z.object({
  countryCode: COUNTRY,
  sourceType: z.string().min(3).max(40),
  sourceId: UUID,
  document: z.record(z.string(), z.unknown()),
});

const certEnrollSchema = z.object({
  countryCode: COUNTRY,
  adapterId: z.string().min(2).max(40),
  label: z.string().min(1).max(120),
  keyVersion: z.string().min(1).max(40),
  pem: z.string().min(64).max(100_000),
  notBefore: z.string().min(10).max(40),
  notAfter: z.string().min(10).max(40),
  rotatedFromId: UUID.nullish(),
});

const adapterSettingSchema = z.object({
  countryCode: COUNTRY,
  enabled: z.boolean(),
});

// PHASE-037: the ZATCA EIAS device registry schemas (matrix §3.7 —
// tax.einvoicing.devices.manage). registrationStatus is READ-ONLY on the
// wire (BR-061: Phase-1 never registers; the Phase-2 lifecycle is 054's).
const zatcaDeviceCreateSchema = z.object({
  name: z.string().min(1).max(160),
  nameAr: z.string().min(1).max(200).nullish(),
  deviceUuid: z.string().min(8).max(64).nullish(),
  deviceSerial: z.string().min(1).max(64).nullish(),
  solutionProviderName: z.string().min(1).max(160).nullish(),
  solutionProviderVat: z.string().regex(/^\d{15}$/).nullish(),
  branchId: UUID.nullish(),
  note: z.string().min(1).max(2000).nullish(),
});

const zatcaDeviceUpdateSchema = z.object({
  name: z.string().min(1).max(160).nullish(),
  nameAr: z.string().min(1).max(200).nullish(),
  deviceUuid: z.string().min(8).max(64).nullish(),
  deviceSerial: z.string().min(1).max(64).nullish(),
  solutionProviderName: z.string().min(1).max(160).nullish(),
  solutionProviderVat: z.string().regex(/^\d{15}$/).nullish(),
  branchId: UUID.nullish(),
  note: z.string().min(1).max(2000).nullish(),
});

const zatcaBackfillSchema = z.object({
  limit: z.number().int().min(1).max(1000).optional(),
});

@Controller("api/v1/tax")
export class TaxController {
  constructor(
    @Inject(TaxCodesService) private readonly codes: TaxCodesService,
    @Inject(RegistrationService) private readonly registrations: RegistrationService,
    @Inject(TaxResolverService) private readonly resolver: TaxResolverService,
    @Inject(VatReturnService) private readonly vatReturns: VatReturnService,
    @Inject(PackService) private readonly packs: PackService,
    @Inject(EInvoicingService) private readonly einvoicing: EInvoicingService,
    @Inject(TaxReconciliationService) private readonly reconciliation: TaxReconciliationService,
    @Inject(SubmissionRegistryService) private readonly submissionRegistry: SubmissionRegistryService,
    @Inject(FilesService) private readonly files: FilesService,
    @Inject(ZatcaPhase1Service) private readonly zatca: ZatcaPhase1Service,
    @Inject(TaxProvisionService) private readonly taxProvisions: TaxProvisionService,
    @Inject(TaxDeclarationService) private readonly taxDeclarations: TaxDeclarationService,
    @Inject(WithholdingService) private readonly withholding: WithholdingService,
    @Inject(TaxCalendarService) private readonly taxCalendar: TaxCalendarService,
    @Inject(SaftExportService) private readonly saftExport: SaftExportService,
    // PHASE-054 (W-74 — R-05/IAS 33): the EPS service — the share
    // register's write path + the weighted-average/basic-EPS fold (the
    // diluted layer CLEANLY OMITTED until PHASE-067's instruments).
    @Inject(EpsService) private readonly eps: EpsService,
    // PHASE-054 (W-76 — T-11, X-08/D-14): the CSID lifecycle service.
    @Inject(CsidService) private readonly csid: CsidService,
    // PHASE-054 (W-77 — T-12, X-08/D-14): the clearance/reporting
    // pipeline (the zatca_submissions state machine under the gated
    // client).
    @Inject(ZatcaSubmissionService) private readonly zatcaSubmissions: ZatcaSubmissionService,
    // PHASE-054 (W-78 — T-13, X-09/D-15): the Egypt ETA submission
    // pipeline (the eta_submissions mirror state machine under the
    // gated client over the documented stub — the live submission
    // refuses until the verification log's ETA rows turn VERIFIED).
    @Inject(EtaSubmissionService) private readonly etaSubmissions: EtaSubmissionService,
  ) {}

  // -- reference data (read-only packs + treatments) ------------------------------

  @Get("packs")
  @RequirePermissions("tax.returns.view")
  async listPacks(): Promise<unknown> {
    return envelope(await this.packs.listPacks());
  }

  @Get("packs/:country")
  @RequirePermissions("tax.returns.view")
  async findPack(@Param("country") country: string): Promise<unknown> {
    return envelope(await this.packs.findPack(country.toUpperCase()));
  }

  @Get("packs/:country/versions")
  @RequirePermissions("tax.returns.view")
  async packVersions(@Param("country") country: string): Promise<unknown> {
    return envelope(await this.packs.versions(country.toUpperCase()));
  }

  @Get("packs/:country/preview")
  @RequirePermissions("tax.returns.view")
  async packPreview(
    @Param("country") country: string,
    @Query("target") target?: string,
  ): Promise<unknown> {
    return envelope(
      await this.packs.preview(country.toUpperCase(), target ?? "1.0.0-baseline"),
    );
  }

  @Post("packs/:country/apply")
  @RequirePermissions("tax.codes.manage")
  @HttpCode(HttpStatus.OK)
  async packApply(
    @Req() request: Request,
    @Param("country") country: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = packApplySchema.parse(body);
    return envelope(
      await this.packs.apply({
        countryCode: country.toUpperCase(),
        packVersion: input.packVersion,
        actorId: identity.userId,
      }),
    );
  }

  // -- tax codes (§2.2; tax.codes.manage — audited) ---------------------------------

  @Get("tax-codes")
  @RequirePermissions("tax.codes.manage")
  async listCodes(
    @Query("country") country?: string,
    @Query("status") status?: string,
  ): Promise<unknown> {
    return envelope(await this.codes.list({ countryCode: country, status }));
  }

  @Post("tax-codes")
  @RequirePermissions("tax.codes.manage")
  async createCode(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = taxCodeCreateSchema.parse(body);
    return envelope(
      await this.codes.create({
        code: input.code,
        name: input.name,
        nameAr: input.nameAr ?? null,
        countryCode: input.countryCode.toUpperCase(),
        defaultTreatment: input.defaultTreatment,
        actorId: identity.userId,
      }),
    );
  }

  @Get("tax-codes/:id")
  @RequirePermissions("tax.codes.manage")
  async findCode(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.codes.find(id));
  }

  @Post("tax-codes/:id/archive")
  @RequirePermissions("tax.codes.manage")
  @HttpCode(HttpStatus.OK)
  async archiveCode(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.codes.archive(id, identity.userId));
  }

  // -- registrations (§2.3; tax.registrations.manage — RISKY, audited) ----------------

  @Get("tax-registrations")
  @RequirePermissions("tax.registrations.manage")
  async listRegistrations(): Promise<unknown> {
    // The expand step's migration anchor: the tenant's own country row (from
    // tenants.country_code via the settings-free context) migrates first.
    const tenantCountry = await currentTenantCountry();
    await this.registrations.ensureMigrated(tenantCountry);
    return envelope(await this.registrations.list());
  }

  @Post("tax-registrations")
  @RequirePermissions("tax.registrations.manage")
  async upsertRegistration(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = registrationUpsertSchema.parse(body);
    return envelope(
      await this.registrations.upsert({
        countryCode: input.countryCode.toUpperCase(),
        status: input.status,
        registrationNumber: input.registrationNumber ?? null,
        effectiveFrom: input.effectiveFrom,
        effectiveTo: input.effectiveTo ?? null,
        note: input.note ?? null,
        actorId: identity.userId,
      }),
    );
  }

  // -- resolution preview (§2.5; deterministic, side-effect-free) ----------------------

  @Post("resolve-lines")
  @RequirePermissions("tax.codes.manage")
  async resolveLines(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    requireIdentity(request);
    const input = resolveLinesSchema.parse(body);
    return envelope(
      await this.resolver.resolve({
        documentDate: input.documentDate,
        pricingModeOverride: input.pricingMode,
        lines: input.lines,
      }),
    );
  }

  // -- VAT returns (§2.9; statuses + INV-012 cross-check + export) ----------------------

  @Get("vat-returns")
  @RequirePermissions("tax.returns.view")
  async listReturns(@Query("country") country?: string): Promise<unknown> {
    return envelope(await this.vatReturns.list(country));
  }

  @Post("vat-returns")
  @RequirePermissions("tax.returns.prepare")
  async createReturn(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = vatReturnCreateSchema.parse(body);
    return envelope(
      await this.vatReturns.createDraft({
        countryCode: input.countryCode.toUpperCase(),
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        actorId: identity.userId,
      }),
    );
  }

  @Get("vat-returns/:id")
  @RequirePermissions("tax.returns.view")
  async findReturn(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.vatReturns.find(id));
  }

  @Post("vat-returns/:id/prepare")
  @RequirePermissions("tax.returns.prepare")
  @HttpCode(HttpStatus.OK)
  async prepareReturn(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.vatReturns.prepare(id, identity.userId));
  }

  @Post("vat-returns/:id/mark-filed")
  @RequirePermissions("tax.returns.mark_filed")
  @HttpCode(HttpStatus.OK)
  async markFiled(@Req() request: Request, @Param("id") id: string, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = markFiledSchema.parse(body);
    return envelope(
      await this.vatReturns.markFiled({
        id,
        filingReference: input.filingReference ?? null,
        filingNote: input.filingNote ?? null,
        actorId: identity.userId,
      }),
    );
  }

  @Post("vat-returns/:id/export")
  @RequirePermissions("tax.returns.prepare")
  @HttpCode(HttpStatus.OK)
  async exportReturn(
    @Req() request: Request,
    @Param("id") id: string,
    @Query("format") format?: string,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const resolved = format === "XLSX" ? "XLSX" : "CSV";
    return envelope(await this.vatReturns.export({ id, format: resolved, actorId: identity.userId }));
  }

  // -- CIT provisions (PHASE-054 W-68 — X-01/G-71; matrix §3.7 — the 0152-seeded keys) ------

  @Get("provisions")
  @RequirePermissions("tax.provisions.view")
  async listProvisionRuns(
    @Query("periodId") periodId?: string,
    @Query("jurisdiction") jurisdiction?: string,
  ): Promise<unknown> {
    return envelope(
      await this.taxProvisions.list({
        fiscalPeriodId: periodId,
        jurisdiction: jurisdiction?.toUpperCase(),
      }),
    );
  }

  @Post("provisions")
  @RequirePermissions("tax.provisions.run")
  async createProvisionRun(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = taxProvisionCreateSchema.parse(body);
    return envelope(
      await this.taxProvisions.create(identity.userId, {
        fiscalPeriodId: input.fiscalPeriodId,
        jurisdiction: input.jurisdiction,
        rate: input.rate,
        rateSource: input.rateSource,
        description: input.description ?? null,
        descriptionAr: input.descriptionAr ?? null,
      }),
    );
  }

  @Get("provisions/:id")
  @RequirePermissions("tax.provisions.view")
  async findProvisionRun(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.taxProvisions.get(id));
  }

  @Post("provisions/:id/compute")
  @RequirePermissions("tax.provisions.run")
  @HttpCode(HttpStatus.OK)
  async computeProvisionRun(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = taxProvisionComputeSchema.parse(body);
    return envelope(await this.taxProvisions.compute(identity.userId, id, input));
  }

  @Post("provisions/:id/verify")
  @RequirePermissions("tax.provisions.run")
  @HttpCode(HttpStatus.OK)
  async verifyProvisionRun(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = taxProvisionVerifySchema.parse(body);
    return envelope(await this.taxProvisions.recordVerification(identity.userId, id, input));
  }

  @Post("provisions/:id/post")
  @RequirePermissions("tax.provisions.run")
  @HttpCode(HttpStatus.OK)
  async postProvisionRun(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.taxProvisions.post(identity.userId, id));
  }

  // -- tax declarations (PHASE-054 W-69 — X-06/X-07 + X-04/X-05; matrix §3.7 — the 0152-seeded keys) --

  @Post("declarations/zakat-worksheet")
  @RequirePermissions("tax.declarations.file")
  @HttpCode(HttpStatus.OK)
  async createZakatWorksheet(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = zakatWorksheetSchema.parse(body);
    return envelope(await this.taxDeclarations.createZakatWorksheet(identity.userId, input));
  }

  @Post("declarations/cit")
  @RequirePermissions("tax.declarations.file")
  @HttpCode(HttpStatus.OK)
  async createCitDeclaration(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = citDeclarationSchema.parse(body);
    return envelope(
      await this.taxDeclarations.createCitDeclaration(identity.userId, {
        provisionRunId: input.provisionRunId,
        description: input.description ?? null,
      }),
    );
  }

  @Post("declarations/excise")
  @RequirePermissions("tax.declarations.file")
  @HttpCode(HttpStatus.OK)
  async createExciseDeclaration(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = jurisdictionPeriodSchema.parse(body);
    return envelope(await this.taxDeclarations.createExciseDeclaration(identity.userId, input));
  }

  @Post("declarations/stamp")
  @RequirePermissions("tax.declarations.file")
  @HttpCode(HttpStatus.OK)
  async createStampDeclaration(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = jurisdictionPeriodSchema.parse(body);
    return envelope(await this.taxDeclarations.createStampDeclaration(identity.userId, input));
  }

  @Get("declarations")
  @RequirePermissions("tax.declarations.view")
  async listDeclarations(
    @Query("kind") kind?: string,
    @Query("status") status?: string,
  ): Promise<unknown> {
    return envelope(await this.taxDeclarations.list({ taxKind: kind, status }));
  }

  @Get("declarations/:id")
  @RequirePermissions("tax.declarations.view")
  async findDeclaration(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.taxDeclarations.get(id));
  }

  @Post("declarations/:id/prepare")
  @RequirePermissions("tax.declarations.file")
  @HttpCode(HttpStatus.OK)
  async prepareDeclaration(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.taxDeclarations.prepare(identity.userId, id));
  }

  @Post("declarations/:id/verify")
  @RequirePermissions("tax.declarations.file")
  @HttpCode(HttpStatus.OK)
  async verifyDeclaration(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = declarationCommentSchema.parse(body);
    return envelope(await this.taxDeclarations.verify(identity.userId, id, input.comment ?? null));
  }

  @Post("declarations/:id/reject")
  @RequirePermissions("tax.declarations.file")
  @HttpCode(HttpStatus.OK)
  async rejectDeclaration(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = declarationReasonSchema.parse(body);
    return envelope(await this.taxDeclarations.reject(identity.userId, id, input.reason));
  }

  @Post("declarations/:id/file")
  @RequirePermissions("tax.declarations.file")
  @HttpCode(HttpStatus.OK)
  async fileDeclaration(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = declarationFileSchema.parse(body);
    return envelope(
      await this.taxDeclarations.file(identity.userId, id, { filingReference: input.filingReference }),
    );
  }

  @Post("declarations/:id/archive")
  @RequirePermissions("tax.declarations.file")
  @HttpCode(HttpStatus.OK)
  async archiveDeclaration(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.taxDeclarations.archive(identity.userId, id));
  }

  @Get("excise/positions")
  @RequirePermissions("tax.excise.manage")
  async listExcisePositions(): Promise<unknown> {
    return envelope(await this.taxDeclarations.listExcisePositions());
  }

  @Post("excise/positions")
  @RequirePermissions("tax.excise.manage")
  async registerExcisePosition(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = excisePositionSchema.parse(body);
    return envelope(await this.taxDeclarations.registerExcisePosition(identity.userId, input));
  }

  @Post("excise/positions/:id/deactivate")
  @RequirePermissions("tax.excise.manage")
  @HttpCode(HttpStatus.OK)
  async deactivateExcisePosition(
    @Req() request: Request,
    @Param("id") id: string,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.taxDeclarations.deactivateExcisePosition(identity.userId, id));
  }

  @Get("stamp/registers")
  @RequirePermissions("tax.stamp.manage")
  async listStampRegisters(): Promise<unknown> {
    return envelope(await this.taxDeclarations.listStampRegisters());
  }

  @Post("stamp/registers")
  @RequirePermissions("tax.stamp.manage")
  async registerStampDuty(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = stampRegisterSchema.parse(body);
    return envelope(await this.taxDeclarations.registerStampDuty(identity.userId, input));
  }

  @Post("stamp/registers/:id/deactivate")
  @RequirePermissions("tax.stamp.manage")
  @HttpCode(HttpStatus.OK)
  async deactivateStampRegister(
    @Req() request: Request,
    @Param("id") id: string,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.taxDeclarations.deactivateStampRegister(identity.userId, id));
  }

  // -- the WHT rules engine (PHASE-054 W-70 — X-03/G-72; matrix §3.7 — the 0152-seeded key) --

  @Get("withholding/rules")
  @RequirePermissions("tax.withholding.manage")
  async listWithholdingRules(): Promise<unknown> {
    return envelope(await this.withholding.listRules());
  }

  @Post("withholding/rules")
  @RequirePermissions("tax.withholding.manage")
  async registerWithholdingRule(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = whtRuleCreateSchema.parse(body);
    return envelope(
      await this.withholding.registerRule(identity.userId, {
        ruleNo: input.ruleNo,
        jurisdiction: input.jurisdiction,
        nature: input.nature,
        partnerId: input.partnerId ?? null,
        rate: input.rate,
        accountId: input.accountId,
        effectiveFrom: input.effectiveFrom,
        effectiveTo: input.effectiveTo ?? null,
        description: input.description ?? null,
        descriptionAr: input.descriptionAr ?? null,
      }),
    );
  }

  @Post("withholding/rules/:id/deactivate")
  @RequirePermissions("tax.withholding.manage")
  @HttpCode(HttpStatus.OK)
  async deactivateWithholdingRule(
    @Req() request: Request,
    @Param("id") id: string,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.withholding.deactivateRule(identity.userId, id));
  }

  @Get("withholding/certificates")
  @RequirePermissions("tax.withholding.manage")
  async listWithholdingCertificates(
    @Query("partnerId") partnerId?: string,
    @Query("sourceType") sourceType?: string,
    @Query("sourceId") sourceId?: string,
  ): Promise<unknown> {
    return envelope(
      await this.withholding.listCertificates({
        partnerId,
        sourceType,
        sourceId,
      }),
    );
  }

  // -- the tax calendar + the obligations tracker (PHASE-054 W-71 — X-11/G-08; matrix §3.7 — the 0152-seeded keys) --

  @Get("calendar/definitions")
  @RequirePermissions("tax.calendar.view")
  async listCalendarDefinitions(): Promise<unknown> {
    return envelope(await this.taxCalendar.listDefinitions());
  }

  @Post("calendar/definitions")
  @RequirePermissions("tax.calendar.manage")
  async registerCalendarDefinition(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = taxCalendarCreateSchema.parse(body);
    return envelope(
      await this.taxCalendar.registerDefinition(identity.userId, {
        code: input.code,
        jurisdiction: input.jurisdiction,
        taxKind: input.taxKind,
        obligationKind: input.obligationKind,
        title: input.title,
        titleAr: input.titleAr,
        dueDay: input.dueDay,
        monthsAfterPeriodEnd: input.monthsAfterPeriodEnd ?? null,
        reminderLeadDays: input.reminderLeadDays ?? null,
        description: input.description ?? null,
        descriptionAr: input.descriptionAr ?? null,
      }),
    );
  }

  @Post("calendar/definitions/:id/deactivate")
  @RequirePermissions("tax.calendar.manage")
  @HttpCode(HttpStatus.OK)
  async deactivateCalendarDefinition(
    @Req() request: Request,
    @Param("id") id: string,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.taxCalendar.deactivateDefinition(identity.userId, id));
  }

  @Get("calendar/obligations")
  @RequirePermissions("tax.calendar.view")
  async listObligations(
    @Query("calendarId") calendarId?: string,
    @Query("status") status?: string,
  ): Promise<unknown> {
    return envelope(await this.taxCalendar.listObligations({ calendarId, status }));
  }

  @Post("calendar/obligations/materialize")
  @RequirePermissions("tax.calendar.manage")
  async materializeObligation(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = obligationMaterializeSchema.parse(body);
    return envelope(
      await this.taxCalendar.materializeObligation(identity.userId, input),
    );
  }

  @Post("calendar/obligations/:id/complete")
  @RequirePermissions("tax.calendar.manage")
  @HttpCode(HttpStatus.OK)
  async completeObligation(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = obligationCompleteSchema.parse(body);
    return envelope(
      await this.taxCalendar.completeObligation(identity.userId, id, {
        declarationId: input.declarationId ?? null,
        completionNote: input.completionNote ?? null,
      }),
    );
  }

  @Post("calendar/obligations/:id/cancel")
  @RequirePermissions("tax.calendar.manage")
  @HttpCode(HttpStatus.OK)
  async cancelObligation(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.taxCalendar.cancelObligation(identity.userId, id));
  }

  // -- the SAF-T-style audit-file export wizard (PHASE-054 W-73 — X-12/D-11; matrix §3.7 — the 0152-seeded key) --

  @Post("audit-file/exports")
  @RequirePermissions("tax.audit_file.export")
  @HttpCode(HttpStatus.OK)
  async exportAuditFile(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = z.object({ fromDate: DATE, toDate: DATE }).parse(body);
    const result = await this.saftExport.exportAuditFile(identity.userId, {
      fromDate: input.fromDate,
      toDate: input.toDate,
    });
    return envelope({
      schemaVersion: result.schemaVersion,
      url: result.url,
      expiresInSeconds: result.expiresInSeconds,
      sha256: result.sha256,
      bytes: result.bytes,
    });
  }

  // -- the equity share register + the EPS (PHASE-054 W-74 — R-05/IAS 33, the v3.2/CR-50 addition; matrix §3.7 — the 0152-seeded keys, zero new keys) --

  @Get("equity/share-movements")
  @RequirePermissions("tax.provisions.view")
  async listShareMovements(
    @Query("fromDate") fromDate?: string,
    @Query("toDate") toDate?: string,
  ): Promise<unknown> {
    const from = fromDate !== undefined ? DATE.parse(fromDate) : undefined;
    const to = toDate !== undefined ? DATE.parse(toDate) : undefined;
    return envelope(await this.eps.listMovements({ fromDate: from, toDate: to }));
  }

  @Post("equity/share-movements")
  @RequirePermissions("tax.provisions.run")
  @HttpCode(HttpStatus.CREATED)
  async recordShareMovement(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = shareMovementCreateSchema.parse(body);
    return envelope(
      await this.eps.recordMovement(identity.userId, {
        movementNo: input.movementNo,
        movementDate: input.movementDate,
        movementKind: input.movementKind,
        quantity: input.quantity,
        consideration: input.consideration ?? null,
        sourceRef: input.sourceRef,
        description: input.description ?? null,
        descriptionAr: input.descriptionAr ?? null,
      }),
    );
  }

  @Get("equity/share-movements/:id")
  @RequirePermissions("tax.provisions.view")
  async findShareMovement(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.eps.getMovement(id));
  }

  /** THE EPS READ (IAS 33): the weighted-average shares from the
   * register + the window's net income from the statements' own read —
   * the basic figure + the CLEANLY-OMITTED diluted layer (the PHASE-067
   * instruments interface). An empty register is omitted honestly
   * (computed: false), never a zero-share guess. */
  @Get("equity/eps")
  @RequirePermissions("tax.provisions.view")
  async readEps(@Query("fromDate") fromDate: string, @Query("toDate") toDate: string) {
    const window = z.object({ fromDate: DATE, toDate: DATE }).parse({ fromDate, toDate });
    return envelope(await this.eps.eps({ dateFrom: window.fromDate, dateTo: window.toDate }));
  }

  // -- the ZATCA-2 CSID lifecycle (PHASE-054 W-76 — T-11, X-08/D-14; matrix §3.7 — the 0152-seeded key) --

  /** RECORD (ENROLLING): the portal-issued CSID material with source
   * evidence (the recorded-enrollment surface under the GATE law — the
   * live EIAS API enrollment rides W-77's regimeVerified-gated client,
   * never here). The private key is SEALED at rest (the secrets
   * baseline) — never a column, never a log. */
  @Post("zatca/csid")
  @RequirePermissions("tax.zatca.manage")
  @HttpCode(HttpStatus.CREATED)
  async recordCsid(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = csidRecordSchema.parse(body);
    return envelope(
      await this.csid.record(this.files, {
        serialNo: input.serialNo,
        environment: input.environment,
        notBefore: input.notBefore,
        notAfter: input.notAfter,
        certificatePem: input.certificatePem,
        privateKeyPem: input.privateKeyPem,
        enrollmentRequest: input.enrollmentRequest ?? {},
        enrollmentResponse: input.enrollmentResponse ?? {},
        renewedFrom: input.renewedFrom ?? null,
        description: input.description ?? null,
        descriptionAr: input.descriptionAr ?? null,
        actorId: identity.userId,
      }),
    );
  }

  @Get("zatca/csid")
  @RequirePermissions("tax.zatca.manage")
  async listCsid(
    @Query("environment") environment?: string,
    @Query("status") status?: string,
  ): Promise<unknown> {
    const envEnum = z.enum(["SIMULATION", "PRODUCTION"]).optional();
    const statusEnum = z.enum(["ENROLLING", "ACTIVE", "EXPIRED", "REVOKED"]).optional();
    return envelope(
      await this.csid.list({
        environment: envEnum.parse(environment),
        status: statusEnum.parse(status),
      }),
    );
  }

  @Get("zatca/csid/:id")
  @RequirePermissions("tax.zatca.manage")
  async findCsid(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.csid.find(id));
  }

  @Post("zatca/csid/:id/activate")
  @RequirePermissions("tax.zatca.manage")
  @HttpCode(HttpStatus.OK)
  async activateCsid(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.csid.activate(identity.userId, id));
  }

  @Post("zatca/csid/:id/revoke")
  @RequirePermissions("tax.zatca.manage")
  @HttpCode(HttpStatus.OK)
  async revokeCsid(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = z.object({ reason: z.string().min(1).max(2000) }).parse(body);
    return envelope(await this.csid.revoke(identity.userId, id, input.reason));
  }

  // -- the ZATCA-2 clearance/reporting pipeline (PHASE-054 W-77 — T-12, X-08/D-14; matrix §3.7 — the 0152-seeded key) --

  /**
   * THE SUBMISSION ACT: the invoice → the gated client → the REAL
   * artifacts (the XAdES-EPES signature over the UBL document, SEALED
   * at rest) → the zatca_submissions row (SUBMITTED → CLEARED ·
   * REPORTED · REJECTED with the structured triage · FAILED
   * re-drivable). The live call refuses with the explicit UNVERIFIED
   * error naming the unmet gate items while the regime stays
   * unverified (zero residue — no row, no counter consumed).
   */
  @Post("zatca/submissions")
  @RequirePermissions("tax.zatca.submit")
  @HttpCode(HttpStatus.CREATED)
  async submitZatca(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = zatcaSubmitSchema.parse(body);
    return envelope(
      await this.zatcaSubmissions.submit({
        invoiceId: input.invoiceId,
        environment: input.environment,
        retryOf: input.retryOf ?? null,
        actorId: identity.userId,
      }),
    );
  }

  @Get("zatca/submissions")
  @RequirePermissions("tax.zatca.submit")
  async listZatcaSubmissions(@Query("status") status?: string): Promise<unknown> {
    const statusEnum = z
      .enum(["SUBMITTED", "CLEARED", "REPORTED", "REJECTED", "FAILED"])
      .optional();
    return envelope(await this.zatcaSubmissions.list({ status: statusEnum.parse(status) }));
  }

  @Get("zatca/submissions/:id")
  @RequirePermissions("tax.zatca.submit")
  async findZatcaSubmission(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.zatcaSubmissions.find(id));
  }

  // -- the Egypt ETA submission pipeline (PHASE-054 W-78 — T-13, X-09/D-15; matrix §3.7 — the 0152-seeded key) --

  /**
   * THE SUBMISSION ACT (the mirror): the POSTED EG invoice → the gated
   * client (the documented stub refuses the live submission with the
   * explicit UNVERIFIED error naming DR-003's unmet gate items while the
   * regime stays unverified — zero residue) → the ADAPTER-NEUTRAL
   * artifact (the canonical submission document, SEALED at rest — NO
   * ETA wire format is fabricated) → the eta_submissions row (SUBMITTED
   * → ACCEPTED · REJECTED with the structured triage · FAILED
   * re-drivable on the same row).
   */
  @Post("eta/submissions")
  @RequirePermissions("tax.eta.manage")
  @HttpCode(HttpStatus.CREATED)
  async submitEta(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = etaSubmitSchema.parse(body);
    return envelope(
      await this.etaSubmissions.submit({
        invoiceId: input.invoiceId,
        retryOf: input.retryOf ?? null,
        actorId: identity.userId,
      }),
    );
  }

  @Get("eta/submissions")
  @RequirePermissions("tax.eta.manage")
  async listEtaSubmissions(@Query("status") status?: string): Promise<unknown> {
    const statusEnum = z
      .enum(["SUBMITTED", "ACCEPTED", "REJECTED", "FAILED"])
      .optional();
    return envelope(await this.etaSubmissions.list({ status: statusEnum.parse(status) }));
  }

  @Get("eta/submissions/:id")
  @RequirePermissions("tax.eta.manage")
  async findEtaSubmission(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.etaSubmissions.find(id));
  }

  // -- INV-012 reconciliation (T11 — the framework registration) -----------------------

  @Post("reconciliation/vat-check")
  @RequirePermissions("tax.returns.view")
  @HttpCode(HttpStatus.OK)
  async vatCheck(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = z.object({ asOf: DATE }).parse(body);
    return envelope(
      await this.reconciliation.runVatCheck({
        asOf: input.asOf,
        runMode: "ON_DEMAND",
        checkedBy: identity.userId,
      }),
    );
  }

  // -- e-invoicing registry (T10 — queries; fake-adapter actions are test-only) ---------

  @Get("einvoicing/submissions")
  @RequirePermissions("tax.einvoicing.manage")
  async listSubmissions(
    @Query("country") country?: string,
    @Query("status") status?: string,
  ): Promise<unknown> {
    return envelope(await this.einvoicing.listSubmissions({ countryCode: country, status }));
  }

  @Get("einvoicing/submissions/:id")
  @RequirePermissions("tax.einvoicing.manage")
  async findSubmission(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.einvoicing.findSubmission(id));
  }

  @Get("einvoicing/adapters")
  @RequirePermissions("tax.einvoicing.manage")
  async listAdapters(): Promise<unknown> {
    return envelope(this.einvoicing.listAdapters());
  }

  @Post("einvoicing/submissions")
  @RequirePermissions("tax.einvoicing.manage")
  async submit(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = einvoicingSubmitSchema.parse(body);
    return envelope(
      await this.einvoicing.submit({
        payload: {
          countryCode: input.countryCode.toUpperCase(),
          sourceType: input.sourceType,
          sourceId: input.sourceId,
          document: input.document,
        },
        actorId: identity.userId,
      }),
    );
  }

  // -- PHASE-023: the operational registry surface (T1/T5/T10/T13) ------------------

  /** Registry queries feed from the operational store (funnel/dashboard). */
  @Get("einvoicing/registry/submissions")
  @RequirePermissions("tax.einvoicing.manage")
  async registrySubmissions(
    @Query("country") country?: string,
    @Query("adapter") adapter?: string,
    @Query("status") status?: string,
    @Query("sourceType") sourceType?: string,
    @Query("sourceId") sourceId?: string,
  ): Promise<unknown> {
    return envelope(
      await this.submissionRegistry.listSubmissions({
        countryCode: country,
        adapterId: adapter,
        status,
        sourceType,
        sourceId,
      }),
    );
  }

  /** The per-tenant funnel aggregate (MONITORING §1 — the tenant surface). */
  @Get("einvoicing/funnel")
  @RequirePermissions("tax.einvoicing.manage")
  async funnel(): Promise<unknown> {
    return envelope(await this.submissionRegistry.funnel());
  }

  /** Resubmission after REJECTED/FAILED (TROUBLESHOOTING §10 — new row, history intact). */
  @Post("einvoicing/submissions/:id/resubmit")
  @RequirePermissions("tax.einvoicing.manage")
  async resubmit(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(
      await this.submissionRegistry.resubmit({ submissionId: id, actorId: identity.userId }),
    );
  }

  /** Certificate metadata + countdowns (NO key material — SECRETS §6.2). */
  @Get("einvoicing/certificates")
  @RequirePermissions("tax.einvoicing.manage")
  async listCertificates(): Promise<unknown> {
    return envelope({
      certificates: await certs.listCertificates(),
      signingVolume: await certs.signingVolume(),
    });
  }

  /** Enrollment trigger (admin workflow — the blob ships out-of-band; sealed at rest). */
  @Post("einvoicing/certificates/enroll")
  @RequirePermissions("tax.einvoicing.manage")
  async enrollCertificate(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = certEnrollSchema.parse(body);
    return envelope(
      await certs.enrollCertificate(this.files, {
        countryCode: input.countryCode.toUpperCase(),
        adapterId: input.adapterId,
        label: input.label,
        keyVersion: input.keyVersion,
        pem: input.pem,
        notBefore: input.notBefore,
        notAfter: input.notAfter,
        actorId: identity.userId,
        rotatedFromId: input.rotatedFromId ?? null,
      }),
    );
  }

  /** The tenant's adapter rollout flags (T13 — default OFF; enablement gated). */
  @Get("einvoicing/settings")
  @RequirePermissions("tax.einvoicing.manage")
  async adapterSettings(): Promise<unknown> {
    return envelope(await rollout.listAdapterSettings());
  }

  @Post("einvoicing/settings/:adapterId")
  @RequirePermissions("tax.einvoicing.manage")
  async setAdapterSetting(
    @Req() request: Request,
    @Param("adapterId") adapterId: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = adapterSettingSchema.parse(body);
    return envelope(
      await rollout.setAdapterEnabled({
        adapterId,
        countryCode: input.countryCode.toUpperCase(),
        enabled: input.enabled,
        actorId: identity.userId,
      }),
    );
  }

  // -- PHASE-037: the ZATCA EIAS device registry + chain + backfill -------
  // (matrix §3.7 — tax.einvoicing.devices.manage; BR-061: the registration
  // status is the NOT_REGISTERED placeholder, never writable here).

  /** List the tenant's devices (chain status included). */
  @Get("zatca/devices")
  @RequirePermissions("tax.einvoicing.devices.manage")
  async listZatcaDevices(@Query("status") status?: string): Promise<unknown> {
    return envelope({ devices: await this.zatca.listDevices({ registrationStatus: status }) });
  }

  /** Create a device (the registration placeholder — status NOT_REGISTERED). */
  @Post("zatca/devices")
  @RequirePermissions("tax.einvoicing.devices.manage")
  async createZatcaDevice(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = zatcaDeviceCreateSchema.parse(body);
    return envelope(
      await this.zatca.createDevice({
        name: input.name,
        nameAr: input.nameAr ?? null,
        deviceUuid: input.deviceUuid ?? null,
        deviceSerial: input.deviceSerial ?? null,
        solutionProviderName: input.solutionProviderName ?? null,
        solutionProviderVat: input.solutionProviderVat ?? null,
        branchId: input.branchId ?? null,
        note: input.note ?? null,
        actorId: identity.userId,
      }),
    );
  }

  /** One device. */
  @Get("zatca/devices/:id")
  @RequirePermissions("tax.einvoicing.devices.manage")
  async findZatcaDevice(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.zatca.findDevice(id));
  }

  /** Update the descriptive/placeholder fields (never the status). */
  @Patch("zatca/devices/:id")
  @RequirePermissions("tax.einvoicing.devices.manage")
  async updateZatcaDevice(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = zatcaDeviceUpdateSchema.parse(body);
    return envelope(
      await this.zatca.updateDevice({
        id,
        name: input.name ?? null,
        nameAr: input.nameAr === undefined ? undefined : input.nameAr,
        deviceUuid: input.deviceUuid === undefined ? undefined : input.deviceUuid,
        deviceSerial: input.deviceSerial === undefined ? undefined : input.deviceSerial,
        solutionProviderName:
          input.solutionProviderName === undefined ? undefined : input.solutionProviderName,
        solutionProviderVat:
          input.solutionProviderVat === undefined ? undefined : input.solutionProviderVat,
        branchId: input.branchId === undefined ? undefined : input.branchId,
        note: input.note === undefined ? undefined : input.note,
        actorId: identity.userId,
      }),
    );
  }

  /** The device's chain view (ICV order — the settings screen's chain status). */
  @Get("zatca/devices/:id/chain")
  @RequirePermissions("tax.einvoicing.devices.manage")
  async zatcaChain(@Param("id") id: string): Promise<unknown> {
    return envelope({
      chain: await this.zatca.deviceChain(id),
      verification: await this.zatca.verifyDeviceChain(id),
    });
  }

  /** INV-027 verification (fails closed — typed ZATCA_CHAIN_BROKEN). */
  @Post("zatca/devices/:id/verify")
  @RequirePermissions("tax.einvoicing.devices.manage")
  @HttpCode(HttpStatus.OK)
  async verifyZatcaChain(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.zatca.verifyDeviceChain(id));
  }

  /** The backfill DRY-RUN report (the job's step 1 — zero writes). */
  @Get("zatca/devices/:id/backfill/plan")
  @RequirePermissions("tax.einvoicing.devices.manage")
  async zatcaBackfillPlan(
    @Param("id") id: string,
    @Query("limit") limit?: string,
  ): Promise<unknown> {
    const bound = Math.min(Math.max(Number(limit ?? 200) || 200, 1), 1000);
    return envelope(await this.zatca.backfillPlan(id, bound));
  }

  /** The backfill RUN (idempotent, resumable, issuance-ordered). */
  @Post("zatca/devices/:id/backfill")
  @RequirePermissions("tax.einvoicing.devices.manage")
  async zatcaBackfillRun(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = zatcaBackfillSchema.parse(body ?? {});
    const tenantName = await (async () => {
      const { ownTenantName } = await import("../../../infra/settings/setting-reader");
      return ownTenantName();
    })();
    return envelope(
      await this.zatca.backfillRun({
        deviceId: id,
        limit: input.limit ?? 200,
        sellerName: tenantName.nameAr?.trim() || tenantName.name,
        actorId: identity.userId,
      }),
    );
  }
}
