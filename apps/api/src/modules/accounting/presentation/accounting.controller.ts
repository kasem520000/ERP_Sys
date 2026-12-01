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
  Put,
  Query,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { envelope, paginatedEnvelope } from "../../../infra/http/envelope";
import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { UnauthenticatedError } from "../../identity/api/identity";
import { AuditService } from "../../audit/api/audit";
import { CoaService } from "../application/coa-service";
import { PeriodService } from "../application/period-service";
import { FxService } from "../application/fx-service";
import { NumberingService } from "../application/numbering-service";
import { ReconciliationService } from "../application/reconciliation-service";
// PHASE-053 (W-53 — T-03): the analytic dimension definitions' service.
import { DimensionDefinitionsService } from "../application/dimension-definitions-service";
// PHASE-053 (W-53 — T-04): the cost-center hierarchy service.
import { CostCenterHierarchyService } from "../application/cost-center-hierarchy.service";
// PHASE-053 (W-54 — T-05): the FX revaluation run service.
import { FxRevaluationService } from "../application/fx-revaluation-service";
// PHASE-053 (W-55 — T-06): the segment statements service (the picker +
// the per-branch P&L + the indirect cash-flow slice + the PP-05 compare).
import { SegmentStatementsService } from "../application/segment-statements.service";
// PHASE-053 (W-56 — T-07): the partner netting service (the AR/AP offset
// for dual-role partners — the paired applications + G-69 + the gate).
import { PartnerNettingService } from "../application/partner-netting-service";
// PHASE-053 (W-57 — T-08): the intercompany voucher service (the paired
// per-tenant journals — G-70, zero cross-tenant writes, the pair CAS).
import { IntercompanyVoucherService } from "../application/intercompany-voucher-service";
// PHASE-053 (W-57 — item 18): the IC trade service (the PO↔SO matching +
// the clearance statement + the elimination evidence feed).
import { IcTradeService } from "../application/ic-trade-service";
// PHASE-053 (W-58 — item 17): the dual-book service (the books register +
// the book-reconciliation report).
import { DualBookService } from "../application/dual-book.service";
// PHASE-053 (W-62 — T-12): the closing checklist + group close service
// (the persisted close plan driving the standing period machinery + the
// A-04 orchestration read).
import { ClosingChecklistService } from "../application/closing-checklist-service";
import { ProjectCodeTakenError, ProjectNotFoundError } from "../domain/accounting-errors";
import {
  attachValues,
  customFieldsPayloadSchema,
  mergeValuesInto,
  persistValues,
  validateValues,
} from "../../configuration/api";

/**
 * Accounting routes (PHASE-007 §4; matrix §3.1): CoA + purposes, fiscal
 * years + period actions, exchange rates, cost centers, numbering audit
 * view, reconciliation runs, and the close checklist. Journal drafts and
 * GL queries live in their sibling controllers.
 */

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "ISO date");
const MONEY = z.string().regex(/^\d{1,15}(\.\d{1,4})?$/, "decimal string");

const accountCreateSchema = z.object({
  code: z.string().min(1).max(8),
  name: z.string().min(1).max(200),
  nameAr: z.string().min(1).max(200).nullish(),
  type: z.enum(["ASSET", "LIABILITY", "EQUITY", "REVENUE", "EXPENSE"]),
  parentId: z.string().uuid().nullish(),
  currencyCode: z.string().length(3).nullish(),
  isGroup: z.boolean().optional(),
});

const accountPatchSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  nameAr: z.string().min(1).max(200).nullish(),
  parentId: z.string().uuid().nullish(),
  currencyCode: z.string().length(3).nullish(),
  code: z.string().min(1).max(8).optional(),
  version: z.number().int().positive().optional(),
});

const purposeMapSchema = z.object({
  purposeKey: z.string().min(3).max(40),
  accountId: z.string().uuid(),
  activeFrom: DATE,
});

const purposeSupersedeSchema = z.object({ activeTo: DATE });

const yearCreateSchema = z.object({
  name: z.string().min(1).max(50),
  startDate: DATE,
  endDate: DATE,
});

const reopenSchema = z.object({ reason: z.string().min(3).max(500) });

const rateUpsertSchema = z.object({
  currencyCode: z.string().length(3),
  rateDate: DATE,
  rate: z.string().regex(/^\d{1,12}(\.\d{1,8})?$/, "positive decimal"),
});

const costCenterCreateSchema = z.object({
  code: z.string().min(1).max(20),
  name: z.string().min(1).max(200),
  nameAr: z.string().min(1).max(200).nullish(),
  parentId: z.string().uuid().nullish(),
});

const costCenterPatchSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  nameAr: z.string().min(1).max(200).nullish(),
  isActive: z.boolean().optional(),
});

/** PHASE-053 (W-55 — T-06): the statement reads' window — both dates
 * REQUIRED (the statements are windowed by construction, the GL
 * controller's passthrough class deliberately NOT repeated here: the
 * segment statements refuse an unwindowed read at the edge). */
const STATEMENT_WINDOW = z.object({
  from: DATE,
  to: DATE,
}).refine((window) => window.from <= window.to, {
  message: "from must not be after to",
});

/** PHASE-053 (W-55 — T-06): the segment filter's query pair — both keys
 * come together or neither does (absent = the consolidated book; a lone
 * key is a 422 at the edge, never a silent half-filter). */
const SEGMENT_QUERY = z
  .object({
    dimensionCode: z.string().min(1).max(40).optional(),
    valueId: z.string().min(1).max(64).optional(),
  })
  .refine(
    (query) =>
      (query.dimensionCode === undefined) === (query.valueId === undefined),
    { message: "dimensionCode and valueId come together (both absent = the consolidated book)" },
  );

/** PHASE-053 (W-58 — item 17/R-02/D-14, the ruling (د)): THE BOOK
 * PICKER's edge shape — absent = IFRS, the DEFAULT base (the NULL tag
 * IS the IFRS pillar, no tenant act needed to see IFRS statements). */
const BOOK_QUERY = z
  .object({ book: z.enum(["IFRS", "ZAKAT"]).optional() })
  .transform((query) =>
    query.book === undefined ? undefined : { kind: query.book },
  );

/** PHASE-053 (W-62 — T-12, PP-09): the close-plan item's edge shape —
 * the 0146 kind↔shape law at the edge (a RECONCILIATION item names its
 * reconciliation kind; the other kinds carry none — a lone or foreign
 * kind is a 422, never a silent half-shape). */
const CLOSING_ITEM_KINDS = ["RECONCILIATION", "REPORT", "REVIEW", "CUSTOM"] as const;
const CLOSING_RECON_KINDS = [
  "AR",
  "AP",
  "CASH",
  "BANK_REC",
  "VAT",
  "INVENTORY",
  "GRNI",
  "WIP",
  "FIXED_ASSETS",
  "NOTES",
] as const;

const closingPlanItemSchema = z
  .object({
    itemKind: z.enum(CLOSING_ITEM_KINDS),
    reconKind: z.enum(CLOSING_RECON_KINDS).optional(),
    title: z.string().min(1).max(300),
    titleAr: z.string().min(1).max(300).nullish(),
    detail: z.string().min(1).max(2000).nullish(),
    isBlocking: z.boolean().optional(),
  })
  .refine(
    (item) =>
      (item.itemKind === "RECONCILIATION") === (item.reconKind !== undefined),
    {
      message:
        "a RECONCILIATION item names its reconciliation kind; the other kinds carry none (the 0146 kind↔shape law)",
    },
  );

const CLOSING_CHECKLIST_CREATE = z.object({
  description: z.string().min(1).max(2000).nullish(),
  descriptionAr: z.string().min(1).max(2000).nullish(),
  items: z.array(closingPlanItemSchema).max(200).optional(),
});

const CLOSING_ITEM_ADD = closingPlanItemSchema.extend({
  checklistId: z.string().uuid(),
});

/** PHASE-019 (§8): the projects trio mirrors the cost-center trio — the
 * DB CHECK's code shape is enforced at the edge too, and the lifecycle is
 * a status flip (OPEN|CLOSED; a CLOSED project rejects NEW journal-line
 * stamps at the engine while posted history stays). */
const projectCreateSchema = z.object({
  code: z.string().min(1).max(20).regex(/^[A-Za-z0-9_-]{1,20}$/, "project code shape"),
  name: z.string().min(1).max(200),
  nameAr: z.string().min(1).max(200).nullish(),
  parentId: z.string().uuid().nullish(),
  // PHASE-036 (ADR-0019): typed custom-field values validate BEFORE the
  // insert (zero partial writes) and persist inside the same ambient UoW.
  customFields: customFieldsPayloadSchema.optional(),
});

const projectPatchSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  nameAr: z.string().min(1).max(200).nullish(),
  status: z.enum(["OPEN", "CLOSED"]).optional(),
  // PHASE-036 (ADR-0019): full-replace custom-field payload (absent keys
  // clear; `undefined` never touches the store).
  customFields: customFieldsPayloadSchema.optional(),
});

/** PHASE-053 (W-53 — T-03, A-01/D-05): the analytic dimension definitions'
 * edge schemas — the 0132 floors surfaced typed (the service layer's
 * own validation is the primary face; the DB CHECK set the backstop). */
const dimensionValueSchema = z.object({
  code: z.string().min(1).max(64),
  name: z.string().min(1).max(200),
  nameAr: z.string().min(1).max(200).nullish(),
});

const dimensionCreateSchema = z.object({
  code: z.string().regex(/^[a-z_][a-z0-9_]{0,39}$/, "dimension code shape ^[a-z_][a-z0-9_]{0,39}$"),
  name: z.string().min(1).max(200),
  nameAr: z.string().min(1).max(200),
  kind: z.enum(["HOT", "BAG"]),
  hotSlot: z.enum(["DEPARTMENT", "REGION", "CHANNEL", "EMPLOYEE"]).nullish(),
  values: z.array(dimensionValueSchema).max(500).default([]),
});

const dimensionPatchSchema = z.object({
  name: z.string().min(1).max(200),
  nameAr: z.string().min(1).max(200),
  kind: z.enum(["HOT", "BAG"]),
  hotSlot: z.enum(["DEPARTMENT", "REGION", "CHANNEL", "EMPLOYEE"]).nullish(),
  values: z.array(dimensionValueSchema).max(500).default([]),
  status: z.enum(["ACTIVE", "INACTIVE"]),
  version: z.number().int().positive().optional(),
});

const requiredDimensionsSchema = z.object({
  requiredDimensions: z.array(z.string().min(1).max(40)).max(20),
});

/** uq_projects_tenant_code surfaced typed: the natural-key 23505 (walk the
 * drizzle cause chain — the tier-service pattern). */
function isUniqueViolation(error: unknown): boolean {
  let candidate: unknown = error;
  for (let depth = 0; depth < 4 && candidate !== null && candidate !== undefined; depth += 1) {
    if (typeof candidate === "object" && (candidate as { code?: string }).code === "23505") {
      return true;
    }
    candidate = (candidate as { cause?: unknown }).cause;
  }
  return false;
}

@Controller("api/v1/accounting")
export class AccountingController {
  constructor(
    @Inject(CoaService) private readonly coa: CoaService,
    @Inject(PeriodService) private readonly periods: PeriodService,
    @Inject(FxService) private readonly fx: FxService,
    @Inject(NumberingService) private readonly numbering: NumberingService,
    @Inject(ReconciliationService) private readonly reconciliation: ReconciliationService,
    @Inject(AuditService) private readonly audit: AuditService,
    // PHASE-053 (W-53 — T-03): the analytic dimension definitions' service.
    @Inject(DimensionDefinitionsService) private readonly dimensions: DimensionDefinitionsService,
    // PHASE-053 (W-53 — T-04): the cost-center hierarchy service (the
    // closure maintenance + the rollup + the SNAPSHOT refresh).
    @Inject(CostCenterHierarchyService) private readonly hierarchy: CostCenterHierarchyService,
    // PHASE-053 (W-54 — T-05): the FX revaluation run service.
    @Inject(FxRevaluationService) private readonly fxRevaluation: FxRevaluationService,
    // PHASE-053 (W-55 — T-06): the segment statements service.
    @Inject(SegmentStatementsService) private readonly segmentStatements: SegmentStatementsService,
    // PHASE-053 (W-56 — T-07): the partner netting service.
    @Inject(PartnerNettingService) private readonly netting: PartnerNettingService,
    // PHASE-053 (W-57 — T-08): the intercompany voucher service.
    @Inject(IntercompanyVoucherService) private readonly intercompany: IntercompanyVoucherService,
    // PHASE-053 (W-57 — item 18): the IC trade service.
    @Inject(IcTradeService) private readonly icTrade: IcTradeService,
    // PHASE-053 (W-58 — item 17): the dual-book service.
    @Inject(DualBookService) private readonly dualBook: DualBookService,
    @Inject(ClosingChecklistService) private readonly closing: ClosingChecklistService,
  ) {}

  // -- CoA -------------------------------------------------------------------

  @Get("accounts")
  @RequirePermissions("accounting.accounts.view")
  async listAccounts(
    @Query("type") type?: string,
    @Query("status") status?: string,
    @Query("q") q?: string,
  ): Promise<unknown> {
    const rows = await this.coa.list({ type, status, q });
    return paginatedEnvelope(rows, { limit: rows.length, hasMore: false });
  }

  @Get("accounts/:id")
  @RequirePermissions("accounting.accounts.view")
  async getAccount(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.coa.get(id));
  }

  @Post("accounts")
  @RequirePermissions("accounting.accounts.manage")
  @HttpCode(HttpStatus.OK)
  async createAccount(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = accountCreateSchema.parse(body);
    return envelope(
      await this.coa.create(identity.userId, {
        code: input.code,
        name: input.name,
        nameAr: input.nameAr ?? null,
        type: input.type,
        parentId: input.parentId ?? null,
        currencyCode: input.currencyCode ?? null,
        isGroup: input.isGroup ?? false,
      }),
    );
  }

  @Patch("accounts/:id")
  @RequirePermissions("accounting.accounts.manage")
  async patchAccount(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = accountPatchSchema.parse(body);
    return envelope(
      await this.coa.update(identity.userId, id, {
        name: input.name,
        nameAr: input.nameAr,
        parentId: input.parentId,
        currencyCode: input.currencyCode,
        code: input.code,
        version: input.version,
      }),
    );
  }

  @Post("accounts/:id/archive")
  @RequirePermissions("accounting.accounts.archive")
  @HttpCode(HttpStatus.OK)
  async archiveAccount(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.coa.archive(identity.userId, id));
  }

  @Get("purposes")
  @RequirePermissions("accounting.accounts.view")
  async listPurposes(): Promise<unknown> {
    return envelope(await this.coa.listPurposes());
  }

  @Post("purposes")
  @RequirePermissions("accounting.accounts.manage")
  @HttpCode(HttpStatus.OK)
  async mapPurpose(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = purposeMapSchema.parse(body);
    return envelope(
      await this.coa.mapPurpose(identity.userId, {
        purposeKey: input.purposeKey,
        accountId: input.accountId,
        activeFrom: input.activeFrom,
      }),
    );
  }

  @Post("purposes/:key/supersede")
  @RequirePermissions("accounting.accounts.manage")
  @HttpCode(HttpStatus.OK)
  async supersedePurpose(
    @Req() request: Request,
    @Param("key") key: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = purposeSupersedeSchema.parse(body);
    await this.coa.supersedePurpose(identity.userId, key, input.activeTo);
    return envelope({ superseded: true });
  }

  // -- fiscal calendar --------------------------------------------------------

  @Get("fiscal-years")
  @RequirePermissions("accounting.journal_entries.view")
  async listYears(): Promise<unknown> {
    return envelope(await this.periods.listYears());
  }

  @Get("fiscal-years/:id")
  @RequirePermissions("accounting.journal_entries.view")
  async getYear(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.periods.getYear(id));
  }

  @Get("fiscal-years/:id/periods")
  @RequirePermissions("accounting.journal_entries.view")
  async listPeriods(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.periods.listPeriods(id));
  }

  @Post("fiscal-years")
  @RequirePermissions("accounting.fiscal_years.manage")
  @HttpCode(HttpStatus.OK)
  async createYear(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = yearCreateSchema.parse(body);
    return envelope(
      await this.periods.createYear(identity.userId, {
        name: input.name,
        startDate: input.startDate,
        endDate: input.endDate,
      }),
    );
  }

  @Get("periods/:id")
  @RequirePermissions("accounting.journal_entries.view")
  async getPeriod(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.periods.getPeriod(id));
  }

  @Post("periods/:id/soft-close")
  @RequirePermissions("accounting.periods.soft_close")
  @HttpCode(HttpStatus.OK)
  async softClose(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.periods.softClose(identity.userId, id));
  }

  @Post("periods/:id/lock")
  @RequirePermissions("accounting.periods.lock")
  @HttpCode(HttpStatus.OK)
  async lock(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.periods.lock(identity.userId, id));
  }

  @Post("periods/:id/reopen")
  @RequirePermissions("accounting.periods.reopen")
  @HttpCode(HttpStatus.OK)
  async reopen(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = reopenSchema.parse(body);
    return envelope(await this.periods.reopen(identity.userId, id, input.reason));
  }

  @Post("periods/:id/checklist")
  @RequirePermissions("accounting.periods.soft_close")
  @HttpCode(HttpStatus.OK)
  async closeChecklist(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.reconciliation.closeChecklist(id));
  }

  // -- exchange rates -----------------------------------------------------------

  @Get("exchange-rates")
  @RequirePermissions("accounting.journal_entries.view")
  async listRates(
    @Query("currency") currency?: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
  ): Promise<unknown> {
    return envelope(
      await this.fx.list({ currencyCode: currency, fromDate: from, toDate: to }),
    );
  }

  @Post("exchange-rates")
  @RequirePermissions("accounting.exchange_rates.manage")
  @HttpCode(HttpStatus.OK)
  async upsertRate(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = rateUpsertSchema.parse(body);
    return envelope(
      await this.fx.upsert(identity.userId, {
        currencyCode: input.currencyCode,
        rateDate: input.rateDate,
        rate: input.rate,
      }),
    );
  }

  // -- cost centers ---------------------------------------------------------------

  @Get("cost-centers")
  @RequirePermissions("accounting.journal_entries.view")
  async listCostCenters(): Promise<unknown> {
    const { listCostCenters } = await import("../infrastructure/accounting.store");
    return envelope(await listCostCenters());
  }

  @Post("cost-centers")
  @RequirePermissions("accounting.cost_centers.manage")
  @HttpCode(HttpStatus.OK)
  async createCostCenter(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = costCenterCreateSchema.parse(body);
    // PHASE-053 (W-53 — T-04, A-02/D-06): the write routes through the
    // hierarchy service — the closure's pairs maintained in the SAME
    // transaction (the 0133 maintenance law, never a post-hoc rebuild).
    const created = await this.hierarchy.insertCostCenterWithClosure(identity.userId, {
      code: input.code,
      name: input.name,
      nameAr: input.nameAr ?? null,
      parentId: input.parentId ?? null,
    });
    return envelope(created);
  }

  @Patch("cost-centers/:id")
  @RequirePermissions("accounting.cost_centers.manage")
  async patchCostCenter(
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const input = costCenterPatchSchema.parse(body);
    const { updateCostCenter } = await import("../infrastructure/accounting.store");
    const updated = await updateCostCenter(id, {
      name: input.name,
      nameAr: input.nameAr,
      isActive: input.isActive,
    });
    return envelope(updated);
  }

  // -- cost-center hierarchy (PHASE-053 W-53 — T-04, A-02/D-06) --------------------

  /** THE ROLLUP READ (the acceptance #3 arm's own surface): per node the
   * OWN balance + the ROLLED-UP balance through the closure — the
   * recursive aggregation reads the precomputed pairs, never a runtime
   * walk. */
  @Get("cost-centers/rollup")
  @RequirePermissions("accounting.journal_entries.view")
  async costCenterRollup(): Promise<unknown> {
    return envelope(await this.hierarchy.costCenterRollup());
  }

  /** THE SNAPSHOT REFRESH (the close's own maintenance + the self-heal):
   * the full rebuild over the parentId forest + the diff applied — a
   * cycle refuses typed with the offending node named. */
  @Post("cost-centers/closure/refresh")
  @RequirePermissions("accounting.cost_centers.manage")
  @HttpCode(HttpStatus.OK)
  async refreshCostCenterClosure(@Req() request: Request): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.hierarchy.refreshCostCenterClosure(identity.userId));
  }

  // -- projects (PHASE-019 §8 — the cost-center trio mirror) ----------------------

  @Get("projects")
  @RequirePermissions("accounting.journal_entries.view")
  async listProjects(): Promise<unknown> {
    const { listProjects } = await import("../infrastructure/accounting.store");
    // PHASE-036: the batched custom-fields read merge.
    return envelope(await mergeValuesInto("projects", await listProjects()));
  }

  @Post("projects")
  @RequirePermissions("accounting.projects.manage")
  @HttpCode(HttpStatus.OK)
  async createProject(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = projectCreateSchema.parse(body);
    // PHASE-036 (ADR-0019): validate custom-field values BEFORE the insert
    // (zero partial writes); persistence + read merge ride the ambient UoW.
    const { customFields: customFieldsInput, ...entityInput } = input;
    const validated =
      customFieldsInput === undefined
        ? undefined
        : await validateValues("projects", customFieldsInput);
    void entityInput; // PHASE-036: customFields only — the insert input is explicit below
    const { insertProject } = await import("../infrastructure/accounting.store");
    let created: Awaited<ReturnType<typeof insertProject>>;
    try {
      created = await insertProject({
        code: input.code,
        name: input.name,
        nameAr: input.nameAr ?? null,
        parentId: input.parentId ?? null,
      });
    } catch (error) {
      // uq_projects_tenant_code is the source of truth; the 23505 surfaces
      // as the typed 409 (duplicate codes must never leak a 500).
      if (isUniqueViolation(error)) {
        throw new ProjectCodeTakenError(input.code);
      }
      throw error;
    }
    await this.audit.record({
      action: "accounting.project_created",
      entityType: "project",
      entityId: created.id,
      actorId: identity.userId,
      after: { code: created.code, name: created.name, status: created.status },
    });
    if (validated !== undefined) {
      await persistValues("projects", created.id, identity.userId, validated);
    }
    return envelope(await attachValues("projects", created));
  }

  @Patch("projects/:id")
  @RequirePermissions("accounting.projects.manage")
  async patchProject(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = projectPatchSchema.parse(body);
    const { customFields: customFieldsInput, ...entityPatch } = input;
    const validated =
      customFieldsInput === undefined
        ? undefined
        : await validateValues("projects", customFieldsInput);
    const { findProjectById, updateProject } = await import("../infrastructure/accounting.store");
    const before = await findProjectById(id);
    if (before === undefined) {
      throw new ProjectNotFoundError(id);
    }
    const updated = await updateProject(id, {
      name: entityPatch.name,
      nameAr: entityPatch.nameAr,
      status: entityPatch.status,
    });
    if (updated === undefined) {
      throw new ProjectNotFoundError(id);
    }
    await this.audit.record({
      action: "accounting.project_updated",
      entityType: "project",
      entityId: id,
      actorId: identity.userId,
      before: { name: before.name, status: before.status },
      after: { name: updated.name, status: updated.status },
    });
    // OPEN↔CLOSED both allowed; the reopen (CLOSED→OPEN) gets its own event
    // (the accounting.period_reopened naming precedent).
    if (before.status === "CLOSED" && updated.status === "OPEN") {
      await this.audit.record({
        action: "accounting.project_reopened",
        entityType: "project",
        entityId: id,
        actorId: identity.userId,
        before: { status: before.status },
        after: { status: updated.status },
      });
    }
    if (validated !== undefined) {
      await persistValues("projects", updated.id, identity.userId, validated);
    }
    return envelope(await attachValues("projects", updated));
  }

  // -- analytic dimension definitions (PHASE-053 W-53 — T-03, A-01/D-05) --------

  @Get("dimensions")
  @RequirePermissions("accounting.dimensions.manage")
  async listDimensionDefinitions(): Promise<unknown> {
    // PHASE-053 (W-63 — T-13): the admin's bilingual read face (the names
    // + the optimistic version — the W-55 picker precedent's own class;
    // the fold's name-free registry shape stays the engine's input).
    return envelope(await this.dimensions.listViews());
  }

  @Post("dimensions")
  @RequirePermissions("accounting.dimensions.manage")
  @HttpCode(HttpStatus.OK)
  async createDimensionDefinition(
    @Req() request: Request,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = dimensionCreateSchema.parse(body);
    const created = await this.dimensions.create(identity.userId, {
      code: input.code,
      name: input.name,
      nameAr: input.nameAr,
      kind: input.kind,
      hotSlot: input.hotSlot ?? null,
      values: input.values.map((value) => ({
        code: value.code,
        name: value.name,
        ...(value.nameAr !== undefined && value.nameAr !== null ? { nameAr: value.nameAr } : {}),
      })),
    });
    return envelope(created);
  }

  @Patch("dimensions/:id")
  @RequirePermissions("accounting.dimensions.manage")
  async patchDimensionDefinition(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = dimensionPatchSchema.parse(body);
    await this.dimensions.update(identity.userId, id, {
      name: input.name,
      nameAr: input.nameAr,
      kind: input.kind,
      hotSlot: input.hotSlot ?? null,
      values: input.values.map((value) => ({
        code: value.code,
        name: value.name,
        ...(value.nameAr !== undefined && value.nameAr !== null ? { nameAr: value.nameAr } : {}),
      })),
      status: input.status,
      version: input.version,
    });
    return envelope(await this.dimensions.listView(id));
  }

  /** The INV-038 configuration surface: an account's required_dimensions
   * array (the codes the posting engine enforces at 6c — the W-52 fold's
   * own resolution law). */
  @Put("accounts/:id/required-dimensions")
  @RequirePermissions("accounting.dimensions.manage")
  async setAccountRequiredDimensions(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = requiredDimensionsSchema.parse(body);
    await this.dimensions.setAccountRequiredDimensions(
      identity.userId,
      id,
      input.requiredDimensions,
    );
    const { findAccountById } = await import("../infrastructure/accounting.store");
    return envelope(await findAccountById(id));
  }

  // -- fx revaluation runs (PHASE-053 W-54 — T-05, A-03/D-07, G-68) ------------

  @Post("fx-revaluation/runs")
  @RequirePermissions("accounting.revaluation.run")
  @HttpCode(HttpStatus.OK)
  async createFxRevaluationRun(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = z
      .object({
        fiscalPeriodId: z.string().uuid(),
        description: z.string().min(1).max(2000).nullish(),
        descriptionAr: z.string().min(1).max(2000).nullish(),
      })
      .parse(body);
    return envelope(
      await this.fxRevaluation.create(identity.userId, {
        fiscalPeriodId: input.fiscalPeriodId,
        description: input.description ?? null,
        descriptionAr: input.descriptionAr ?? null,
      }),
    );
  }

  @Get("fx-revaluation/runs")
  @RequirePermissions("accounting.revaluation.run")
  async listFxRevaluationRuns(): Promise<unknown> {
    return envelope(await this.fxRevaluation.list());
  }

  @Get("fx-revaluation/runs/:id")
  @RequirePermissions("accounting.revaluation.run")
  async getFxRevaluationRun(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.fxRevaluation.get(id));
  }

  @Post("fx-revaluation/runs/:id/submit")
  @RequirePermissions("accounting.revaluation.run")
  @HttpCode(HttpStatus.OK)
  async submitFxRevaluationRun(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.fxRevaluation.submit(identity.userId, id));
  }

  @Post("fx-revaluation/runs/:id/approve")
  @RequirePermissions("accounting.revaluation.run")
  @HttpCode(HttpStatus.OK)
  async approveFxRevaluationRun(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = z.object({ comment: z.string().min(1).max(500).nullish() }).parse(body ?? {});
    return envelope(await this.fxRevaluation.approve(identity.userId, id, input.comment ?? null));
  }

  @Post("fx-revaluation/runs/:id/reject")
  @RequirePermissions("accounting.revaluation.run")
  @HttpCode(HttpStatus.OK)
  async rejectFxRevaluationRun(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = z.object({ reason: z.string().min(3).max(500) }).parse(body);
    return envelope(await this.fxRevaluation.reject(identity.userId, id, input.reason));
  }

  @Post("fx-revaluation/runs/:id/post")
  @RequirePermissions("accounting.revaluation.run")
  @HttpCode(HttpStatus.OK)
  async postFxRevaluationRun(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.fxRevaluation.post(identity.userId, id));
  }

  @Post("fx-revaluation/runs/:id/cancel")
  @RequirePermissions("accounting.revaluation.run")
  @HttpCode(HttpStatus.OK)
  async cancelFxRevaluationRun(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.fxRevaluation.cancel(identity.userId, id));
  }

  @Get("fx-revaluation/hedges")
  @RequirePermissions("accounting.revaluation.run")
  async listFxHedges(): Promise<unknown> {
    return envelope(await this.fxRevaluation.listHedges());
  }

  @Post("fx-revaluation/hedges")
  @RequirePermissions("accounting.revaluation.run")
  @HttpCode(HttpStatus.OK)
  async createFxHedge(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = z
      .object({
        contractNo: z.string().min(1).max(60),
        currencyCode: z.string().length(3),
        notionalAmount: MONEY,
        notionalBase: MONEY,
        rate: z.string().regex(/^\d{1,12}(\.\d{1,8})?$/),
        direction: z.enum(["LONG", "SHORT"]),
        startDate: DATE,
        maturityDate: DATE,
        counterparty: z.string().min(1).max(200).nullish(),
      })
      .parse(body);
    return envelope(
      await this.fxRevaluation.createHedge(identity.userId, {
        contractNo: input.contractNo,
        currencyCode: input.currencyCode.toUpperCase(),
        notionalAmount: input.notionalAmount,
        notionalBase: input.notionalBase,
        rate: input.rate,
        direction: input.direction,
        startDate: input.startDate,
        maturityDate: input.maturityDate,
        counterparty: input.counterparty ?? null,
      }),
    );
  }

  @Post("fx-revaluation/hedges/:id/cancel")
  @RequirePermissions("accounting.revaluation.run")
  @HttpCode(HttpStatus.OK)
  async cancelFxHedge(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.fxRevaluation.cancelHedge(identity.userId, id));
  }

  @Get("fx-revaluation/exposure")
  @RequirePermissions("accounting.revaluation.run")
  async fxExposure(): Promise<unknown> {
    return envelope(await this.fxRevaluation.exposure());
  }

  // -- numbering audit view + reconciliation ----------------------------------------

  @Get("numbering/assignments")
  @RequirePermissions("accounting.journal_entries.view")
  async listAssignments(@Query("docType") docType?: string): Promise<unknown> {
    return envelope(await this.numbering.listAssignments({ docType }));
  }

  @Post("reconciliation/run")
  @RequirePermissions("accounting.journal_entries.view")
  @HttpCode(HttpStatus.OK)
  async runReconciliation(
    @Req() request: Request,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = z
      .object({ kind: z.enum(["AR", "AP"]), asOf: DATE.optional() })
      .parse(body ?? {});
    const asOf = input.asOf ?? new Date().toISOString().slice(0, 10);
    const run =
      input.kind === "AR"
        ? await this.reconciliation.runArCheck({ asOf, runMode: "ON_DEMAND", checkedBy: identity.userId })
        : await this.reconciliation.runApCheck({ asOf, runMode: "ON_DEMAND", checkedBy: identity.userId });
    return envelope(run);
  }

  @Get("reconciliation/runs")
  @RequirePermissions("accounting.journal_entries.view")
  async listRuns(@Query("asOf") asOf?: string): Promise<unknown> {
    return envelope(
      await this.reconciliation.latestRuns(asOf ?? new Date().toISOString().slice(0, 10)),
    );
  }

  // -- segment statements (PHASE-053 W-55 — T-06, A-06/A-07/D-16, PP-05) ----

  /** THE SEGMENT REPORT PICKER on the financial statements: the ACTIVE
   * dimension definitions with their registered values (the EMPLOYEE
   * slot's values ride the employees registry — valueSource declares
   * the source; the surface binds the employee picker). */
  @Get("statements/segments")
  @RequirePermissions("accounting.journal_entries.view")
  async segmentPicker(): Promise<unknown> {
    return envelope(await this.segmentStatements.picker());
  }

  /** THE BOOK PICKER's data source (PHASE-053 W-58 — item 17/R-02/D-14):
   * the tenant's two books (IFRS the default + ZAKAT the alternate —
   * the 0141 register; IFRS THE DEFAULT: the NULL tag IS the IFRS
   * pillar, no tenant act needed to see IFRS statements). */
  @Get("statements/books")
  @RequirePermissions("accounting.journal_entries.view")
  async bookPicker(): Promise<unknown> {
    return envelope(await this.dualBook.listBooks());
  }

  /** THE BOOK-RECONCILIATION REPORT (PHASE-053 W-58 — item 17): every
   * difference line between the two bases — the ZAKAT-tagged reconciling
   * entries' lines with the per-account signed deltas. */
  @Get("statements/book-reconciliation")
  @RequirePermissions("accounting.journal_entries.view")
  async bookReconciliation(
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("asOf") asOf?: string,
  ): Promise<unknown> {
    const window = STATEMENT_WINDOW.parse({ from, to });
    return envelope(
      await this.dualBook.reconciliationReport({
        fromDate: window.from,
        toDate: window.to,
        asOf: asOf ?? null,
      }),
    );
  }

  /** The segment (or consolidated) income statement — the per-branch P&L
   * (A-06): the dimension engine's own windows sliced to the segment's
   * stamped lines. dimensionCode+valueId absent = the consolidated book
   * (the picker's own "all" choice). */
  @Get("statements/segment-pnl")
  @RequirePermissions("accounting.journal_entries.view")
  async segmentIncomeStatement(
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("asOf") asOf?: string,
    @Query("dimensionCode") dimensionCode?: string,
    @Query("valueId") valueId?: string,
    @Query("book") book?: string,
  ): Promise<unknown> {
    const window = STATEMENT_WINDOW.parse({ from, to });
    const segment = SEGMENT_QUERY.parse({ dimensionCode, valueId });
    const bookClause = BOOK_QUERY.parse({ book });
    return envelope(
      await this.segmentStatements.incomeStatement({
        fromDate: window.from,
        toDate: window.to,
        asOf: asOf ?? null,
        dimensionCode: segment.dimensionCode,
        valueId: segment.valueId,
        book: bookClause?.kind,
      }),
    );
  }

  /** The segment (or consolidated) indirect-method cash-flow statement
   * (A-07): the SAME §5 machinery over the dimension slice — net income
   * ± the working-capital deltas ± the identified adjustments, tied to
   * the segment's own cash Δ (INV-019). */
  @Get("statements/cash-flow")
  @RequirePermissions("accounting.journal_entries.view")
  async segmentCashFlow(
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("asOf") asOf?: string,
    @Query("dimensionCode") dimensionCode?: string,
    @Query("valueId") valueId?: string,
    @Query("book") book?: string,
  ): Promise<unknown> {
    const window = STATEMENT_WINDOW.parse({ from, to });
    const segment = SEGMENT_QUERY.parse({ dimensionCode, valueId });
    const bookClause = BOOK_QUERY.parse({ book });
    return envelope(
      await this.segmentStatements.cashFlow({
        fromDate: window.from,
        toDate: window.to,
        asOf: asOf ?? null,
        dimensionCode: segment.dimensionCode,
        valueId: segment.valueId,
        book: bookClause?.kind,
      }),
    );
  }

  /** THE ONE-CLICK PERIOD-VS-PERIOD COMPARISON (PP-05): one call — the
   * current window's P&L + the prior window's P&L + the per-line and
   * per-total variance, over the same optional segment slice. */
  @Get("statements/compare")
  @RequirePermissions("accounting.journal_entries.view")
  async periodComparison(
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("priorFrom") priorFrom?: string,
    @Query("priorTo") priorTo?: string,
    @Query("asOf") asOf?: string,
    @Query("dimensionCode") dimensionCode?: string,
    @Query("valueId") valueId?: string,
    @Query("book") book?: string,
  ): Promise<unknown> {
    const window = STATEMENT_WINDOW.parse({ from, to });
    const prior = STATEMENT_WINDOW.parse({ from: priorFrom, to: priorTo });
    const segment = SEGMENT_QUERY.parse({ dimensionCode, valueId });
    const bookClause = BOOK_QUERY.parse({ book });
    return envelope(
      await this.segmentStatements.periodComparison({
        current: { fromDate: window.from, toDate: window.to },
        prior: { fromDate: prior.from, toDate: prior.to },
        asOf: asOf ?? null,
        dimensionCode: segment.dimensionCode,
        valueId: segment.valueId,
        book: bookClause?.kind,
      }),
    );
  }

  // -- partner netting (PHASE-053 W-56 — T-07, A-09/D-08, G-69) ----------

  /** The dual-role partner's AR/AP open items (the subledger's own
   * grouping + the netting register's remaining — the partial carry's
   * read face). */
  @Get("netting/open-items")
  @RequirePermissions("accounting.netting.manage")
  async nettingOpenItems(@Query("partnerId") partnerId?: string): Promise<unknown> {
    const partner = z.string().uuid().parse(partnerId);
    return envelope(await this.netting.listOpenItems(partner));
  }

  @Post("netting/documents")
  @RequirePermissions("accounting.netting.manage")
  @HttpCode(HttpStatus.OK)
  async createNettingDocument(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = z
      .object({
        partnerId: z.string().uuid(),
        entryDate: DATE,
        currencyCode: z.string().length(3).optional(),
        exchangeRate: z.string().regex(/^\d{1,12}(\.\d{1,8})?$/).optional(),
        description: z.string().min(1).max(2000).nullish(),
        descriptionAr: z.string().min(1).max(2000).nullish(),
        pairs: z
          .array(
            z.object({
              ar: z.object({
                sourceType: z.string().regex(/^[a-z_]{2,40}$/),
                sourceId: z.string().uuid(),
                appliedAmount: MONEY,
              }),
              ap: z.object({
                sourceType: z.string().regex(/^[a-z_]{2,40}$/),
                sourceId: z.string().uuid(),
                appliedAmount: MONEY,
              }),
            }),
          )
          .min(1),
      })
      .parse(body);
    return envelope(
      await this.netting.create(identity.userId, {
        partnerId: input.partnerId,
        entryDate: input.entryDate,
        currencyCode: input.currencyCode?.toUpperCase(),
        exchangeRate: input.exchangeRate,
        description: input.description ?? null,
        descriptionAr: input.descriptionAr ?? null,
        pairs: input.pairs,
      }),
    );
  }

  @Get("netting/documents")
  @RequirePermissions("accounting.netting.manage")
  async listNettingDocuments(
    @Query("partnerId") partnerId?: string,
    @Query("status") status?: string,
  ): Promise<unknown> {
    return envelope(await this.netting.list({ partnerId, status }));
  }

  @Get("netting/documents/:id")
  @RequirePermissions("accounting.netting.manage")
  async getNettingDocument(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.netting.get(id));
  }

  @Post("netting/documents/:id/submit")
  @RequirePermissions("accounting.netting.manage")
  @HttpCode(HttpStatus.OK)
  async submitNettingDocument(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.netting.submit(identity.userId, id));
  }

  @Post("netting/documents/:id/approve")
  @RequirePermissions("accounting.netting.manage")
  @HttpCode(HttpStatus.OK)
  async approveNettingDocument(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = z.object({ comment: z.string().min(1).max(500).nullish() }).parse(body ?? {});
    return envelope(await this.netting.approve(identity.userId, id, input.comment ?? null));
  }

  @Post("netting/documents/:id/reject")
  @RequirePermissions("accounting.netting.manage")
  @HttpCode(HttpStatus.OK)
  async rejectNettingDocument(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = z.object({ reason: z.string().min(3).max(500) }).parse(body);
    return envelope(await this.netting.reject(identity.userId, id, input.reason));
  }

  @Post("netting/documents/:id/post")
  @RequirePermissions("accounting.netting.manage")
  @HttpCode(HttpStatus.OK)
  async postNettingDocument(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.netting.post(identity.userId, id));
  }

  @Post("netting/documents/:id/cancel")
  @RequirePermissions("accounting.netting.manage")
  @HttpCode(HttpStatus.OK)
  async cancelNettingDocument(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.netting.cancel(identity.userId, id));
  }

  // -- intercompany vouchers (PHASE-053 W-57 — T-08, A-10/D-09, G-70) ----

  @Post("intercompany/vouchers")
  @RequirePermissions("accounting.intercompany.manage")
  @HttpCode(HttpStatus.OK)
  async createIntercompanyVoucher(
    @Req() request: Request,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = z
      .object({
        counterpartyTenantId: z.string().uuid(),
        entryDate: DATE,
        currencyCode: z.string().length(3).optional(),
        exchangeRate: z.string().regex(/^\d{1,12}(\.\d{1,8})?$/).optional(),
        amount: MONEY,
        description: z.string().min(1).max(2000).nullish(),
        descriptionAr: z.string().min(1).max(2000).nullish(),
      })
      .parse(body);
    return envelope(
      await this.intercompany.create(identity.userId, {
        counterpartyTenantId: input.counterpartyTenantId,
        entryDate: input.entryDate,
        currencyCode: input.currencyCode?.toUpperCase(),
        exchangeRate: input.exchangeRate,
        amount: input.amount,
        description: input.description ?? null,
        descriptionAr: input.descriptionAr ?? null,
      }),
    );
  }

  @Get("intercompany/vouchers")
  @RequirePermissions("accounting.intercompany.manage")
  async listIntercompanyVouchers(
    @Query("counterpartyTenantId") counterpartyTenantId?: string,
    @Query("status") status?: string,
  ): Promise<unknown> {
    return envelope(
      await this.intercompany.list({ counterpartyTenantId, status }),
    );
  }

  @Get("intercompany/vouchers/:id")
  @RequirePermissions("accounting.intercompany.manage")
  async getIntercompanyVoucher(@Param("id") id: string): Promise<unknown> {
    return envelope(await this.intercompany.get(id));
  }

  @Post("intercompany/vouchers/:id/submit")
  @RequirePermissions("accounting.intercompany.manage")
  @HttpCode(HttpStatus.OK)
  async submitIntercompanyVoucher(
    @Req() request: Request,
    @Param("id") id: string,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.intercompany.submit(identity.userId, id));
  }

  @Post("intercompany/vouchers/:id/approve")
  @RequirePermissions("accounting.intercompany.manage")
  @HttpCode(HttpStatus.OK)
  async approveIntercompanyVoucher(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = z.object({ comment: z.string().min(1).max(500).nullish() }).parse(body ?? {});
    return envelope(await this.intercompany.approve(identity.userId, id, input.comment ?? null));
  }

  @Post("intercompany/vouchers/:id/reject")
  @RequirePermissions("accounting.intercompany.manage")
  @HttpCode(HttpStatus.OK)
  async rejectIntercompanyVoucher(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = z.object({ reason: z.string().min(3).max(500) }).parse(body);
    return envelope(await this.intercompany.reject(identity.userId, id, input.reason));
  }

  /**
   * THE PAIR POST: both legs in one platform-scope UoW coordinated by the
   * pair record's CAS — the issuer's IC AP journal + the counterparty's
   * IC AR journal, mirrored and sign-inverted (G-70), zero cross-tenant
   * session writes.
   */
  @Post("intercompany/vouchers/:id/post")
  @RequirePermissions("accounting.intercompany.manage")
  @HttpCode(HttpStatus.OK)
  async postIntercompanyVoucher(
    @Req() request: Request,
    @Param("id") id: string,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.intercompany.post(identity.userId, id));
  }

  @Post("intercompany/vouchers/:id/cancel")
  @RequirePermissions("accounting.intercompany.manage")
  @HttpCode(HttpStatus.OK)
  async cancelIntercompanyVoucher(
    @Req() request: Request,
    @Param("id") id: string,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.intercompany.cancel(identity.userId, id));
  }

  // -- intercompany trade (PHASE-053 W-57 — item 18/R-07/D-15) ----------

  /**
   * THE PROPOSAL: the selling entity's sales order mirrors the buying
   * entity's DRAFT purchase order — one platform UoW, both link rows +
   * the PO atomically; the mirrored PO is a DRAFT the buying entity's
   * own workflow confirms.
   */
  @Post("intercompany/trade/propose")
  @RequirePermissions("accounting.intercompany.manage")
  @HttpCode(HttpStatus.OK)
  async proposeIcTrade(
    @Req() request: Request,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = z
      .object({
        soId: z.string().uuid(),
        counterpartyTenantId: z.string().uuid(),
        note: z.string().min(1).max(2000).nullish(),
      })
      .parse(body);
    return envelope(
      await this.icTrade.propose(identity.userId, {
        soId: input.soId,
        counterpartyTenantId: input.counterpartyTenantId,
        note: input.note ?? null,
      }),
    );
  }

  @Get("intercompany/trade/links")
  @RequirePermissions("accounting.intercompany.manage")
  async listIcTradeLinks(@Query("status") status?: string): Promise<unknown> {
    return envelope(await this.icTrade.listLinks({ status }));
  }

  /** THE MATCH: the tolerance rules (the acting tenant's DATA) compared
   * across the two planes; within tolerance → BOTH rows MATCHED. */
  @Post("intercompany/trade/links/:correlationKey/match")
  @RequirePermissions("accounting.intercompany.manage")
  @HttpCode(HttpStatus.OK)
  async matchIcTradeLink(
    @Req() request: Request,
    @Param("correlationKey") correlationKey: string,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.icTrade.match(identity.userId, correlationKey));
  }

  @Post("intercompany/trade/links/:correlationKey/in-transit")
  @RequirePermissions("accounting.intercompany.manage")
  @HttpCode(HttpStatus.OK)
  async markIcTradeInTransit(
    @Req() request: Request,
    @Param("correlationKey") correlationKey: string,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.icTrade.markInTransit(identity.userId, correlationKey));
  }

  @Post("intercompany/trade/links/:correlationKey/received")
  @RequirePermissions("accounting.intercompany.manage")
  @HttpCode(HttpStatus.OK)
  async markIcTradeReceived(
    @Req() request: Request,
    @Param("correlationKey") correlationKey: string,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.icTrade.markReceived(identity.userId, correlationKey));
  }

  @Post("intercompany/trade/links/:correlationKey/cancel")
  @RequirePermissions("accounting.intercompany.manage")
  @HttpCode(HttpStatus.OK)
  async cancelIcTradeLink(
    @Req() request: Request,
    @Param("correlationKey") correlationKey: string,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    return envelope(await this.icTrade.cancel(identity.userId, correlationKey));
  }

  /**
   * THE INTERCOMPANY CLEARANCE STATEMENT (كشف المقاصة): per entity pair
   * over the posted voucher legs (the AR side netted against the AP
   * side, the difference line named) + the elimination evidence feed
   * (the matched SO↔PO document pairs).
   */
  @Get("intercompany/trade/clearance")
  @RequirePermissions("accounting.intercompany.manage")
  async icClearanceStatement(
    @Req() request: Request,
    @Query("groupId") groupId?: string,
    @Query("asOf") asOf?: string,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const group = z.string().uuid().parse(groupId);
    const date = DATE.parse(asOf);
    return envelope(await this.icTrade.clearanceStatement(identity.userId, { groupId: group, asOf: date }));
  }

  // -- closing checklist + the group close (PHASE-053 W-62 — T-12, PP-09/A-04)
  // Every route binds the W-52-seeded accounting.periods.compare key (the
  // period close/compare plane — zero new keys, the drift stays 380 = 380).

  /** The plan's console read: the persisted plan + the LIVE overlay (the
   * same latest-run read the PC-04 lock gate uses). */
  @Get("periods/:periodId/closing-checklist")
  @RequirePermissions("accounting.periods.compare")
  async getClosingChecklist(@Param("periodId") periodId: string): Promise<unknown> {
    const period = z.string().uuid().parse(periodId);
    return envelope(await this.closing.getChecklist(period));
  }

  /** The plan's create act: ONE close plan per period, seeded from the
   * template (the live close checklist's own family) or the caller's
   * own items; refused over a LOCKED period — the plan PRECEDES the
   * lock. */
  @Post("periods/:periodId/closing-checklist")
  @RequirePermissions("accounting.periods.compare")
  @HttpCode(HttpStatus.OK)
  async createClosingChecklist(
    @Req() request: Request,
    @Param("periodId") periodId: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const period = z.string().uuid().parse(periodId);
    const input = CLOSING_CHECKLIST_CREATE.parse(body ?? {});
    return envelope(
      await this.closing.createChecklist(identity.userId, {
        periodId: period,
        description: input.description ?? null,
        descriptionAr: input.descriptionAr ?? null,
        items: input.items?.map((item) => ({
          itemKind: item.itemKind,
          reconKind: item.reconKind ?? null,
          title: item.title,
          titleAr: item.titleAr ?? null,
          detail: item.detail ?? null,
          isBlocking: item.isBlocking ?? true,
        })),
      }),
    );
  }

  /** The plan's own task append — the reports to freeze, the accruals to
   * review, the custom tasks; only while the plan is OPEN. */
  @Post("closing-checklist/items")
  @RequirePermissions("accounting.periods.compare")
  @HttpCode(HttpStatus.OK)
  async addClosingChecklistItem(
    @Req() request: Request,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const input = CLOSING_ITEM_ADD.parse(body);
    return envelope(
      await this.closing.addItem(identity.userId, {
        checklistId: input.checklistId,
        itemKind: input.itemKind,
        reconKind: input.reconKind ?? null,
        title: input.title,
        titleAr: input.titleAr ?? null,
        detail: input.detail ?? null,
        isBlocking: input.isBlocking ?? true,
      }),
    );
  }

  /** The verify act: a RECONCILIATION item stamps ONLY over a green live
   * run (NOT_RUN and BROKEN refuse typed); the other kinds stamp the
   * actor's attestation. */
  @Post("closing-checklist/items/:itemId/verify")
  @RequirePermissions("accounting.periods.compare")
  @HttpCode(HttpStatus.OK)
  async verifyClosingChecklistItem(
    @Req() request: Request,
    @Param("itemId") itemId: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const item = z.string().uuid().parse(itemId);
    const input = z
      .object({ note: z.string().max(2000).nullish() })
      .parse(body ?? {});
    return envelope(
      await this.closing.verifyItem(identity.userId, { itemId: item, note: input.note ?? null }),
    );
  }

  /** The waive act: the reason is MANDATORY — never a silent pass. */
  @Post("closing-checklist/items/:itemId/waive")
  @RequirePermissions("accounting.periods.compare")
  @HttpCode(HttpStatus.OK)
  async waiveClosingChecklistItem(
    @Req() request: Request,
    @Param("itemId") itemId: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const item = z.string().uuid().parse(itemId);
    const input = z
      .object({ reason: z.string().min(1).max(2000) })
      .parse(body);
    return envelope(
      await this.closing.waiveItem(identity.userId, { itemId: item, reason: input.reason }),
    );
  }

  /** THE CLOSE ACT (PP-09): the ladder refuses over an unverified
   * blocking item; the LIVE PC-04 gate re-verifies the core checks;
   * the drive runs through the STANDING fiscal ladder (soft-close then
   * lock); the plan lands COMPLETED with its stamps. */
  @Post("closing-checklist/:checklistId/close")
  @RequirePermissions("accounting.periods.compare")
  @HttpCode(HttpStatus.OK)
  async closePeriodThroughChecklist(
    @Req() request: Request,
    @Param("checklistId") checklistId: string,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const checklist = z.string().uuid().parse(checklistId);
    return envelope(
      await this.closing.closePeriod(identity.userId, { checklistId: checklist }),
    );
  }

  /** THE GROUP PERIOD-CLOSE ORCHESTRATION READ (A-04): every member's
   * own close state through the per-member coordination scope (an
   * audit row per read), the G-70 pairing plane's own reads feeding
   * the elimination readiness, the subsidiaries-before-the-parent
   * order — zero cross-tenant writes. */
  @Get("closing/group-status")
  @RequirePermissions("accounting.periods.compare")
  async groupCloseStatus(
    @Req() request: Request,
    @Query("groupId") groupId?: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const group = z.string().uuid().parse(groupId);
    const window = STATEMENT_WINDOW.parse({ from, to });
    return envelope(
      await this.closing.groupCloseStatus(identity.userId, {
        groupId: group,
        windowStart: window.from,
        windowEnd: window.to,
      }),
    );
  }
}
