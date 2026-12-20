import { Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";

import {
  requireTenantContext,
  type TenantContext,
} from "../../../../infra/db/tenant-context";
import type { CombinationWorksheet } from "../../../ifrs/application/combination-service";
import { CombinationService } from "../../../ifrs/application/combination-service";
import { ContingentConsiderationService } from "../../../ifrs/application/contingent-consideration-service";
import { GoodwillService } from "../../../ifrs/application/goodwill-service";
import type { SbpScheduleView } from "../../../ifrs/application/sbp-service";
import { SbpService } from "../../../ifrs/application/sbp-service";
import type { DbPlanPositionView } from "../../../ifrs/application/db-plans-service";
import { DbPlansService } from "../../../ifrs/application/db-plans-service";
import { ActuarialService } from "../../../ifrs/application/actuarial-service";
import type {
  NciGoodwillConsistencyRow,
  NciSplitPresentation,
} from "../../../ifrs/application/nci-service";
import { NciService } from "../../../ifrs/application/nci-service";
import { XbrlService } from "../../../ifrs/application/xbrl-service";

/**
 * PHASE-067 (W-312 — T-11, D-14, dated 2026-12-20) · the ownership
 * disclosure query surface for the FIVE 067 report contracts
 * (registry/ifrs/): the IFRS-ownership disclosure pack —
 * `ifrs.combination-note` · `ifrs.sbp.expense` ·
 * `ifrs.db-plan-position` · `ifrs.nci.statement` ·
 * `ifrs.xbrl.validation` (the registry query-service convention, the
 * 066 W-295 disclosure-queries pattern verbatim): read-only over the
 * ambient tenant transaction, composing the ifrs module's own
 * services + registers VERBATIM (the DATA-SLOT law — zero parallel
 * computation), the module services injected by the reporting locator
 * (the same direct-construction graph the __db__ fixtures build),
 * RLS preserved by construction.
 *
 * THE WINDOW LAW (the W-295 letter verbatim): dateFrom ≤ dateTo,
 * inclusive on both edges — the date-axis registers (the combinations'
 * acquisition_date · the grants' grant_date) on the inclusive day
 * window; the timestamptz registers (db_plans.created_at ·
 * group_entities.created_at · xbrl run created_at) on the
 * created_at.slice(0, 10) day window; the XBRL export postures fold
 * the LATEST in-window run per statement (the window's own current
 * posture, disclosed in the note).
 *
 * THE DECIMAL LAW: every money figure renders from the register's own
 * numeric text — never a JavaScript float on any axis; the
 * render-time folds are Decimal-exact at 4dp ROUND_HALF_UP (the W-295
 * disclosure law verbatim).
 *
 * THE BOUNDED REGISTER LAW: the raw register walks render at the
 * disclosed LIMIT 500 cap (the W-295 law verbatim — the board never
 * fabricates a full-register fold over a bounded read).
 */

/** One combination-note row — the W-303/W-304/W-305 registers' own
 * projection: the header (the consideration breakdown) + the PPA
 * fold (the W-304 engine's own feed) + the contingent-consideration
 * carrying (the 0260 contingent fields + the IFRS 3.32 class) + the
 * D-07 goodwill landing (the 066 register's own gross, null = the
 * bargain arm) + the consolidation entry's own journal entry no. */
export interface CombinationNoteRow {
  readonly id: string;
  readonly code: string;
  readonly acquisitionDate: string;
  readonly status: string;
  readonly acquirerEntityId: string;
  readonly acquirerName: string | null;
  readonly acquireeEntityId: string;
  readonly acquireeName: string | null;
  readonly currencyCode: string;
  readonly cashConsideration: string;
  readonly equityConsideration: string;
  readonly otherConsideration: string;
  readonly contingentConsiderationFv: string;
  readonly contingentClass: string | null;
  readonly considerationTotal: string;
  readonly assetsFv: string;
  readonly liabilitiesFv: string;
  readonly netIdentifiableAssets: string;
  readonly liveLineCount: number;
  readonly requiresVerification: boolean;
  /** The contingent instrument's CURRENT carrying (the acquisition-date
   * fair value + Σ the posted remeasurement movements — the store's own
   * fold over the engine's journals). */
  readonly contingentCarrying: string | null;
  readonly contingentRemeasurementRuns: number;
  /** The D-07 landing — the 066 register's own gross (null = no record:
   * the bargain-purchase arm never creates one). */
  readonly goodwillRegisterGross: string | null;
  /** The acquisition-time consolidation entry's own entry no (the W-304
   * engine's journal through the standing engine; null = not yet
   * posted). */
  readonly consolidationEntryNo: string | null;
  readonly goodwillMethod: string | null;
  readonly nciPercentageAtAcquisition: string | null;
}

/** The combination-note read (the register walk at the acquisition-date
 * axis). */
export interface CombinationNoteRead {
  readonly combinations: readonly CombinationNoteRow[];
}

/** One SBP expense row — the W-306 registers' own projection: the
 * grant board's own row BESIDE the schedule's own recognized/remaining
 * split (the engine's OWN journals) + the vesting-conditions counts +
 * the cash-settled liability carrying + the remeasurement runs count. */
export interface SbpExpenseRow {
  readonly id: string;
  readonly grantCode: string;
  readonly planCode: string;
  readonly planName: string;
  readonly settlementType: string;
  readonly grantStatus: string;
  readonly grantDate: string;
  readonly vestingStartDate: string | null;
  readonly vestingEndDate: string | null;
  readonly vestingMonths: number;
  readonly units: string;
  readonly fairValuePerUnit: string;
  readonly grantFairValue: string;
  readonly recognizedTotal: string;
  readonly remainingTotal: string;
  readonly complete: boolean;
  readonly postedSlices: number;
  readonly scheduleRows: number;
  readonly conditionsMet: number;
  readonly conditionsTotal: number;
  /** The cash-settled liability fold (the cash class only — the
   * remeasurement plane's own carrying; null = the equity class). */
  readonly liabilityCarrying: string | null;
  readonly remeasurementRunCount: number;
}

/** The SBP expense read (the grants walk at the grant-date axis). */
export interface SbpExpenseRead {
  readonly grants: readonly SbpExpenseRow[];
}

/** One DB-plan position row — the W-307/W-308 registers' own
 * projection: the plan register's own row + the module's own
 * planPosition computation (the net-DB-liability fold + the
 * service/interest P&L split + the OCI-style remeasurement reserve +
 * the read-only payroll EOS feed + the reconciliation delta) + the
 * ACTIVE assumption version's own rates (every rate sourced, D-05). */
export interface DbPlanPositionRow {
  readonly id: string;
  readonly planCode: string;
  readonly benefitFormula: string;
  readonly currencyCode: string;
  readonly status: string;
  readonly netDbLiability: string;
  readonly serviceRecognized: string;
  readonly interestRecognized: string;
  readonly remeasurementReserve: string;
  readonly runCount: number;
  readonly latestRun: {
    readonly code: string;
    readonly asOf: string;
    readonly serviceCost: string;
    readonly netInterest: string;
    readonly remeasurement: string;
  } | null;
  readonly activeAssumption: {
    readonly code: string;
    readonly effectiveFrom: string;
    readonly discountRate: string;
    readonly salaryGrowthRate: string;
    readonly mortalityTable: string;
    readonly turnoverRate: string;
    readonly sourceEvidence: string;
  } | null;
  readonly payrollEosFeed: {
    readonly employeeCount: number;
    readonly entitlementTotal: string;
    readonly provisionTotal: string;
  };
  readonly reconciliationDelta: string;
}

/** The DB-plan position read (the plan register walk at the
 * created_at axis — the register-walk law, the W-295 going-concern
 * precedent verbatim). */
export interface DbPlanPositionRead {
  readonly plans: readonly DbPlanPositionRow[];
}

/** One ownership-register row — the 0264 §3 additive columns' own
 * projection (the 034 machinery's own membership + the formalized NCI
 * complement, DR-006). */
export interface NciOwnershipWalkRow {
  readonly id: string;
  readonly groupId: string;
  readonly groupName: string;
  readonly memberTenantId: string;
  readonly memberName: string | null;
  readonly ownershipPercent: string;
  readonly nciPercentage: string | null;
  readonly ownershipEvidence: string | null;
  readonly ownershipFormalizedAt: string | null;
  readonly includeFrom: string | null;
  readonly status: string;
}

/** The NCI statement read: the ownership register walk (created_at
 * axis) + the partial-goodwill consistency board (the W-304 fold's
 * recomputed goodwill reconciled against the 066 register — the
 * read-only probe, acquisition-date axis) + the optional consolidated
 * split (the 034 machinery's own latest COMPLETED snapshot — the
 * ADDITIVE presentation fold, rendered when the caller anchors the
 * group + the fiscal period). */
export interface NciStatementRead {
  readonly ownership: readonly NciOwnershipWalkRow[];
  readonly consistency: readonly NciGoodwillConsistencyRow[];
  readonly split: NciSplitPresentation | null;
}

/** One XBRL validation-report row — the append-only tagged-fact run
 * ledger's own projection (the W-311 validation report: the
 * mapped/tagged + unmapped + failing counts + the export-gate status,
 * the 0264 §2 CHECK's own shape). */
export interface XbrlValidationRow {
  readonly id: string;
  readonly code: string;
  readonly statementKey: string;
  readonly taxonomy: string;
  readonly periodId: string;
  readonly status: string;
  readonly factCount: number;
  readonly taggedCount: number;
  readonly unmappedCount: number;
  readonly failedCount: number;
  readonly createdAt: string;
}

/** The export posture — the LATEST in-window run per statement (the
 * tenant's current posture per the W-311 export law: COMPLETED ⇔ the
 * statement exports; REFUSED carries its failure counts; NO_RUN = no
 * in-window run for a mapped statement). */
export interface XbrlExportPostureRow {
  readonly statementKey: string;
  readonly runCode: string;
  readonly status: string;
  readonly unmappedCount: number;
  readonly failedCount: number;
}

/** The XBRL validation read (the run ledger walk at the created_at
 * axis + the export postures). */
export interface XbrlValidationRead {
  readonly runs: readonly XbrlValidationRow[];
  readonly postures: readonly XbrlExportPostureRow[];
}

@Injectable()
export class IfrsOwnershipDisclosureQueriesService {
  constructor(
    // THE W-303/W-304/W-305 COMBINATION REGISTER — the module's own
    // header/worksheet reads + the posting engine's own links,
    // injected by the reporting locator (the W-295 precedent).
    private readonly combinations: CombinationService,
    // THE W-305 CONTINGENT-CONSIDERATION REGISTER — the module's own
    // board read (the IFRS 3.32 class + the carrying fold).
    private readonly contingent: ContingentConsiderationService,
    // THE 066 GOODWILL REGISTER — the D-07 landing zone's own read
    // (the register's own gross — never a fabricated balance).
    private readonly goodwill: GoodwillService,
    // THE W-306 SBP REGISTER — the module's own plans/grants boards +
    // the per-grant schedule read (the engine's OWN journals).
    private readonly sbp: SbpService,
    // THE W-307/W-308 DB-PLAN + ACTUARIAL REGISTERS — the module's own
    // plan board + the planPosition computation + the versioned
    // assumption register's own ACTIVE read.
    private readonly dbPlans: DbPlansService,
    private readonly actuarial: ActuarialService,
    // THE W-310 NCI REGISTER — the module's own ownership board + the
    // partial-goodwill consistency board + the 034 presentation split.
    private readonly nci: NciService,
    // THE W-311 XBRL LAYER — the module's own append-only run board
    // (the validation-report ledger's read-only walk).
    private readonly xbrl: XbrlService,
  ) {}

  private requireTx(): NonNullable<TenantContext["tx"]> {
    const context = requireTenantContext();
    if (context.tx === undefined) {
      throw new Error("ifrs ownership disclosure queries require an ambient tenant scope");
    }
    return context.tx;
  }

  /**
   * `ifrs.combination-note` — the IFRS 3 combination note: the header
   * register's own walk at the acquisition-date axis (inclusive) with
   * each combination's own worksheet fold (the W-304 engine's feed
   * VERBATIM — the totals' own SUMs over the LIVE ORIGINAL lines) +
   * the contingent-consideration carrying + the D-07 goodwill landing
   * (the 066 register's own gross) + the consolidation entry's own
   * journal entry no (one bounded probe over the engine's journals).
   * The walk renders at the disclosed LIMIT 500 bound.
   */
  async combinationNote(input: {
    readonly dateFrom: string;
    readonly dateTo: string;
  }): Promise<CombinationNoteRead> {
    this.requireTx();

    // (a) the header walk — the register's own rows, the acquisition
    // date in-window inclusive (the combination's own date axis).
    const all = await this.combinations.listCombinations({});
    const inWindow = all.filter(
      (row) => row.acquisitionDate >= input.dateFrom && row.acquisitionDate <= input.dateTo,
    );
    const headers = inWindow.slice(0, 500);

    // (b) the PPA folds + the contingent board + the goodwill landing
    // — the module's own reads composed per rendered combination (the
    // DATA-SLOT law, zero parallel computation).
    const worksheets = new Map<string, CombinationWorksheet>();
    for (const header of headers) {
      worksheets.set(header.id, await this.combinations.worksheet(header.id));
    }
    const contingentBoard = await this.contingent.listContingentConsiderations();
    const contingentByCombination = new Map(contingentBoard.map((row) => [row.combinationId, row]));
    const goodwillRows = await this.goodwill.listGoodwill({});
    const goodwillById = new Map(goodwillRows.map((row) => [row.id, row]));

    // (c) the consolidation entries' own entry nos — one bounded probe
    // over the engine's journals (the register-walk brief law).
    const tx = this.requireTx();
    const tenantId = requireTenantContext().tenantId;
    const journalIds = [
      ...new Set(headers.map((row) => row.journalId).filter((id): id is string => id !== null)),
    ];
    const entryNos = new Map<string, string | null>();
    if (journalIds.length > 0) {
      const probed = (await tx.execute(sql`
        SELECT e.id, e.entry_no AS "entryNo" FROM journal_entries e
         WHERE e.tenant_id = ${tenantId}
           AND e.id = ANY(ARRAY[${sql.join(
             journalIds.map((id) => sql`${id}::uuid`),
             sql`, `,
           )}])
      `)) as unknown as { rows: { id: string; entryNo: string | null }[] };
      for (const row of probed.rows) {
        entryNos.set(row.id, row.entryNo);
      }
    }

    // (d) the parties' briefs — the 034 machinery's OWN group_entities
    // register joined to the tenants' own names (display briefs only,
    // the W-295 target-brief precedent verbatim).
    const entityIds = [
      ...new Set(headers.flatMap((row) => [row.acquirerEntityId, row.acquireeEntityId])),
    ];
    const entityNames = new Map<string, string>();
    if (entityIds.length > 0) {
      const probed = (await tx.execute(sql`
        SELECT ge.id, t.name AS "memberName" FROM group_entities ge
         JOIN tenants t ON t.id = ge.member_tenant_id
        WHERE ge.tenant_id = ${tenantId}
          AND ge.id = ANY(ARRAY[${sql.join(
            entityIds.map((id) => sql`${id}::uuid`),
            sql`, `,
          )}])
      `)) as unknown as { rows: { id: string; memberName: string }[] };
      for (const row of probed.rows) {
        entityNames.set(row.id, row.memberName);
      }
    }

    const combinations: CombinationNoteRow[] = headers.map((header) => {
      const worksheet = worksheets.get(header.id)!;
      const contingent = contingentByCombination.get(header.id);
      const goodwillRow =
        header.goodwillRecordId === null ? undefined : goodwillById.get(header.goodwillRecordId);
      return {
        id: header.id,
        code: header.code,
        acquisitionDate: header.acquisitionDate,
        status: header.status,
        acquirerEntityId: header.acquirerEntityId,
        acquirerName: entityNames.get(header.acquirerEntityId) ?? null,
        acquireeEntityId: header.acquireeEntityId,
        acquireeName: entityNames.get(header.acquireeEntityId) ?? null,
        currencyCode: header.currencyCode,
        cashConsideration: header.cashConsideration,
        equityConsideration: header.equityConsideration,
        otherConsideration: header.otherConsideration,
        contingentConsiderationFv: header.contingentConsiderationFv,
        contingentClass: contingent?.contingentClass ?? header.contingentClass,
        considerationTotal: worksheet.considerationTotal,
        assetsFv: worksheet.totals.assetsFv,
        liabilitiesFv: worksheet.totals.liabilitiesFv,
        netIdentifiableAssets: worksheet.totals.netIdentifiableAssets,
        liveLineCount: worksheet.totals.originalCount - worksheet.totals.reversedCount,
        requiresVerification: worksheet.requiresVerification,
        contingentCarrying: contingent?.currentCarrying ?? null,
        contingentRemeasurementRuns: contingent?.runCount ?? 0,
        goodwillRegisterGross: goodwillRow?.grossAmount ?? null,
        consolidationEntryNo:
          header.journalId === null ? null : (entryNos.get(header.journalId) ?? null),
        goodwillMethod: header.goodwillMethod,
        nciPercentageAtAcquisition: header.nciPercentageAtAcquisition,
      };
    });
    return { combinations };
  }

  /**
   * `ifrs.sbp.expense` — the grants board's own walk at the
   * grant-date axis (inclusive) BESIDE each grant's own schedule read
   * (the recognized/remaining split over the engine's OWN journals +
   * the vesting-conditions counts + the cash-settled liability fold +
   * the remeasurement runs count — SbpService.grantSchedule VERBATIM,
   * zero parallel computation). The walk renders at the disclosed
   * LIMIT 500 bound.
   */
  async sbpExpense(input: {
    readonly dateFrom: string;
    readonly dateTo: string;
  }): Promise<SbpExpenseRead> {
    this.requireTx();

    // (a) the grants board — the register's own rows with the plan
    // join + the posted-slice progress fold.
    const all = await this.sbp.listGrants();
    const inWindow = all.filter(
      (row) => row.grantDate >= input.dateFrom && row.grantDate <= input.dateTo,
    );
    const grants = inWindow.slice(0, 500);

    // (b) the schedule reads — the module's own per-grant view (the
    // engine's OWN journals folded by the module itself).
    const schedules = new Map<string, SbpScheduleView>();
    for (const grant of grants) {
      schedules.set(grant.id, await this.sbp.grantSchedule(grant.id));
    }

    return {
      grants: grants.map((grant) => {
        const schedule = schedules.get(grant.id)!;
        return {
          id: grant.id,
          grantCode: grant.code,
          planCode: grant.planCode,
          planName: grant.planName,
          settlementType: grant.settlementType,
          grantStatus: grant.status,
          grantDate: grant.grantDate,
          vestingStartDate: grant.vestingStartDate,
          vestingEndDate: grant.vestingEndDate,
          vestingMonths: grant.scheduleRows,
          units: grant.units,
          fairValuePerUnit: grant.fairValuePerUnit,
          grantFairValue: schedule.grantFairValue,
          recognizedTotal: schedule.recognizedTotal,
          remainingTotal: schedule.remainingTotal,
          complete: schedule.complete,
          postedSlices: grant.postedSlices,
          scheduleRows: grant.scheduleRows,
          conditionsMet: schedule.conditions.filter((condition) => condition.met).length,
          conditionsTotal: schedule.conditions.length,
          liabilityCarrying: schedule.liabilityCarrying,
          remeasurementRunCount: schedule.remeasurementRunCount,
        };
      }),
    };
  }

  /**
   * `ifrs.db-plan-position` — the plan register's own walk at the
   * created_at axis (the register-walk law, the W-295 going-concern
   * precedent verbatim) with each plan's own position computation
   * (DbPlansService.planPosition VERBATIM — the net-DB-liability
   * fold + the service/interest P&L split + the OCI-style
   * remeasurement reserve + the read-only payroll EOS feed + the
   * reconciliation delta) + the versioned assumption register's own
   * ACTIVE read (every rate sourced, D-05). The walk renders at the
   * disclosed LIMIT 500 bound.
   */
  async dbPlanPositions(input: {
    readonly dateFrom: string;
    readonly dateTo: string;
  }): Promise<DbPlanPositionRead> {
    this.requireTx();

    // (a) the plan register walk — the register's own rows with the
    // run counts.
    const all = await this.dbPlans.listPlans();
    const inWindow = all.filter(
      (row) =>
        row.createdAt.slice(0, 10) >= input.dateFrom &&
        row.createdAt.slice(0, 10) <= input.dateTo,
    );
    const plans = inWindow.slice(0, 500);

    // (b) the position computations + the ACTIVE assumption reads —
    // the module's own services, composed per rendered plan.
    const positions = new Map<string, DbPlanPositionView>();
    const assumptions = new Map<string, Awaited<ReturnType<ActuarialService["activeAssumption"]>>>();
    for (const plan of plans) {
      positions.set(plan.id, await this.dbPlans.planPosition(plan.id));
      assumptions.set(plan.id, await this.actuarial.activeAssumption(plan.id));
    }

    return {
      plans: plans.map((plan) => {
        const position = positions.get(plan.id)!;
        const assumption = assumptions.get(plan.id) ?? null;
        return {
          id: plan.id,
          planCode: plan.code,
          benefitFormula: plan.benefitFormula,
          currencyCode: plan.currencyCode,
          status: plan.status,
          netDbLiability: position.netDbLiability,
          serviceRecognized: position.serviceRecognized,
          interestRecognized: position.interestRecognized,
          remeasurementReserve: position.remeasurementReserve,
          runCount: position.runCount,
          latestRun:
            position.latestRun === null
              ? null
              : {
                  code: position.latestRun.code,
                  asOf: position.latestRun.asOf,
                  serviceCost: position.latestRun.serviceCost,
                  netInterest: position.latestRun.netInterest,
                  remeasurement: position.latestRun.remeasurement,
                },
          activeAssumption:
            assumption === null
              ? null
              : {
                  code: assumption.code,
                  effectiveFrom: assumption.effectiveFrom,
                  discountRate: assumption.discountRate,
                  salaryGrowthRate: assumption.salaryGrowthRate,
                  mortalityTable: assumption.mortalityTable,
                  turnoverRate: assumption.turnoverRate,
                  sourceEvidence: assumption.sourceEvidence,
                },
          payrollEosFeed: {
            employeeCount: position.payrollEosFeed.employeeCount,
            entitlementTotal: position.payrollEosFeed.entitlementTotal,
            provisionTotal: position.payrollEosFeed.provisionTotal,
          },
          reconciliationDelta: position.reconciliationDelta,
        };
      }),
    };
  }

  /**
   * `ifrs.nci.statement` — the ownership register's own walk at the
   * created_at axis (the honest NULLs render — never a fabricated
   * split) BESIDE the partial-goodwill consistency board (the W-304
   * pure fold's recomputed goodwill reconciled against the 066
   * register, the acquisition-date axis) + the optional consolidated
   * split (the 034 machinery's own latest COMPLETED snapshot — the
   * ADDITIVE presentation fold, rendered when the caller anchors the
   * group + the fiscal period; the split is the presentation's own
   * read, never a second consolidation engine).
   */
  async nciStatement(input: {
    readonly dateFrom: string;
    readonly dateTo: string;
    readonly groupId?: string;
    readonly fiscalPeriodId?: string;
  }): Promise<NciStatementRead> {
    this.requireTx();

    // (a) the ownership register walk — the 0264 §3 additive columns'
    // own rows (created_at in-window, the register-walk law).
    const ownershipAll = await this.nci.ownershipBoard();
    const ownership = ownershipAll
      .filter(
        (row) =>
          row.createdAt.slice(0, 10) >= input.dateFrom &&
          row.createdAt.slice(0, 10) <= input.dateTo,
      )
      .slice(0, 500)
      .map((row) => ({
        id: row.id,
        groupId: row.groupId,
        groupName: row.groupName,
        memberTenantId: row.memberTenantId,
        memberName: row.memberName,
        ownershipPercent: row.ownershipPercent,
        nciPercentage: row.nciPercentage,
        ownershipEvidence: row.ownershipEvidence,
        ownershipFormalizedAt: row.ownershipFormalizedAt,
        includeFrom: row.includeFrom,
        status: row.status,
      }));

    // (b) the partial-goodwill consistency board — the module's own
    // read-only probe (the acquisition-date axis, coherent with the
    // combination note's own window).
    const consistencyAll = await this.nci.goodwillConsistencyBoard();
    const consistency = consistencyAll.filter(
      (row) => row.acquisitionDate >= input.dateFrom && row.acquisitionDate <= input.dateTo,
    );

    // (c) the consolidated split — the presentation's own read, only
    // when the caller anchors BOTH the group and the fiscal period
    // (the honest optional arm; the honest not-found is the service's
    // own typed posture when the 034 machinery carries no COMPLETED
    // run — rendered as the split's absence, never a fabricated
    // fold).
    const split =
      input.groupId === undefined ||
      input.fiscalPeriodId === undefined ||
      input.groupId === "" ||
      input.fiscalPeriodId === ""
        ? null
        : await this.nci.consolidatedSplit(input.groupId, input.fiscalPeriodId);

    return { ownership, consistency, split };
  }

  /**
   * `ifrs.xbrl.validation` — the append-only tagged-fact run ledger's
   * own walk at the created_at axis (the validation-report board) +
   * the export postures (the LATEST in-window run per statement — the
   * tenant's current posture per the W-311 export law: COMPLETED ⇔
   * the statement exports, the D-09/BR-116 gate's own reading). The
   * walk renders at the disclosed LIMIT 500 bound.
   */
  async xbrlValidation(input: {
    readonly dateFrom: string;
    readonly dateTo: string;
  }): Promise<XbrlValidationRead> {
    this.requireTx();

    // (a) the run ledger walk — the module's own runBoard read (every
    // status; a REFUSED row carries its failure counts — the honest
    // record is the whole point of the run).
    const all = await this.xbrl.runBoard();
    const inWindow = all.filter(
      (row) =>
        row.createdAt.slice(0, 10) >= input.dateFrom &&
        row.createdAt.slice(0, 10) <= input.dateTo,
    );
    const runs = inWindow.slice(0, 500);

    // (b) the export postures — the latest in-window run per statement
    // key (the window's own current posture; a statement with no
    // in-window run renders nowhere — the honest absence).
    const latestByStatement = new Map<string, (typeof runs)[number]>();
    for (const run of runs) {
      const current = latestByStatement.get(run.statementKey);
      if (current === undefined || run.createdAt > current.createdAt) {
        latestByStatement.set(run.statementKey, run);
      }
    }
    const postures = [...latestByStatement.values()]
      .map((run) => ({
        statementKey: run.statementKey,
        runCode: run.code,
        status: run.status,
        unmappedCount: run.unmappedCount,
        failedCount: run.failedCount,
      }))
      .sort((left, right) => left.statementKey.localeCompare(right.statementKey));

    return {
      runs: runs.map((run) => {
        // The frozen validation report's own counts (the run's own
        // record — never a live re-fold; you render what the run
        // recorded).
        const report = run.validationReport as {
          factCount?: unknown;
          taggedCount?: unknown;
        };
        const factCount =
          typeof report.factCount === "number" ? report.factCount : run.facts.length;
        const taggedCount =
          typeof report.taggedCount === "number"
            ? report.taggedCount
            : Math.max(run.facts.length - run.unmappedCount, 0);
        return {
          id: run.id,
          code: run.code,
          statementKey: run.statementKey,
          taxonomy: run.taxonomy,
          periodId: run.periodId,
          status: run.status,
          factCount,
          taggedCount,
          unmappedCount: run.unmappedCount,
          failedCount: run.failedCount,
          createdAt: run.createdAt,
        };
      }),
      postures,
    };
  }
}
