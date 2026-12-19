import { Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";

import {
  requireTenantContext,
  type TenantContext,
} from "../../../../infra/db/tenant-context";
import type {
  DisclosureInput,
  RelatedPartyDisclosure,
} from "../../../ifrs/application/related-party-service";
import { RelatedPartyService } from "../../../ifrs/application/related-party-service";
import { EclService } from "../../../ifrs/application/ecl-service";
import * as eclStore from "../../../ifrs/infrastructure/ecl.store";
import { ImpairmentService } from "../../../ifrs/application/impairment-service";
import { GoingConcernService } from "../../../ifrs/application/going-concern-service";

/**
 * PHASE-066 (W-295 — T-09, D-11, dated 2026-12-19) · the ifrs disclosure
 * query surface for the FIVE 066 report contracts (registry/ifrs/): the
 * IFRS compliance disclosure pack — `ifrs.related-party-disclosure` ·
 * `ifrs.provision-movements` · `ifrs.impairment-summary` ·
 * `ifrs.going-concern` · `ifrs.ecl-matrix` (the registry query-service
 * convention, the 064 ai / 065 growth pattern verbatim): read-only over
 * the ambient tenant transaction, composing the ifrs module's own
 * services + registers VERBATIM (the DATA-SLOT law — zero parallel
 * computation), the module services injected by the reporting locator
 * (the pipeline-forecast precedent: the locator builds the same
 * direct-construction graph the __db__ fixtures build), RLS preserved
 * by construction.
 *
 * THE WINDOW LAW: dateFrom ≤ dateTo, inclusive on both edges — the
 * timestamptz registers (provision_movements.moved_at ·
 * impairment_tests.created_at · going_concern_assessments.created_at)
 * ride the [dateFrom 00:00, dateTo + 1 day) day window; the ECL
 * movement lines ride the runs' own as-of date axis (inclusive).
 *
 * THE DECIMAL LAW: every money figure renders from the register's own
 * numeric text — never a JavaScript float on any axis; the render-time
 * folds are Decimal-exact at 4dp ROUND_HALF_UP (the ai cost-tie
 * precedent's own shape).
 *
 * THE BOUNDED REGISTER LAW: the raw register walks render at the
 * disclosed LIMIT 500 cap (the ai activity precedent verbatim — the
 * board never fabricates a full-register fold over a bounded read).
 */

/** One provision-movement walk row — the append-only fact ledger's own
 * projection with the provisions register's own briefs (the store's
 * MOVEMENT_FROM shape, walked tenant-wide in-window). */
export interface ProvisionMovementWalkRow {
  readonly id: string;
  readonly provisionCode: string | null;
  readonly provisionType: string | null;
  readonly provisionStatus: string | null;
  /** ADDITION · USE · RELEASE · REVERSAL (0249 §4's own closed set). */
  readonly kind: string;
  /** SIGNED canonical numeric text (the kind↔sign law's own algebra). */
  readonly amount: string;
  readonly journalEntryNo: string | null;
  readonly note: string | null;
  readonly movedAt: string;
}

/** The provisions-family movement schedule read: the tenant-wide
 * provision_movements walk BESIDE the ECL movement lines (the §2.10
 * linkage — the EclService.movementSchedule feed rendered beside the
 * walk, never a second provisions ledger, never a re-post). */
export interface ProvisionMovementScheduleRead {
  readonly movements: readonly ProvisionMovementWalkRow[];
  /** The ECL charge/release lines — one per COMPLETED ecl_run, the
   * engine's own journal entry nos riding (the W-294 feed verbatim). */
  readonly eclLines: readonly {
    readonly runId: string;
    readonly runCode: string;
    readonly asOf: string;
    readonly kind: "ECL_CHARGE" | "ECL_RELEASE";
    readonly amount: string;
    readonly totalAllowance: string;
    readonly journalEntryNo: string | null;
    readonly journalEntryDate: string | null;
  }[];
}

/** One impairment-summary row — the append-only result-row ledger's
 * own projection (the module's own ImpairmentService.listTests read)
 * with the target brief joined from the registers' own rows. */
export interface ImpairmentSummaryRow {
  readonly id: string;
  readonly code: string;
  readonly testType: string;
  readonly assetId: string | null;
  readonly cguId: string | null;
  /** The asset/CGU register's own code — the target brief (null when
   * the register never recorded one). */
  readonly targetCode: string | null;
  readonly fvlctsAmount: string | null;
  readonly viuAmount: string | null;
  readonly recoverableAmount: string | null;
  readonly carryingAmount: string;
  readonly impairmentAmount: string;
  readonly reversalAmount: string;
  readonly status: string;
  readonly createdAt: string;
}

/** One going-concern summary row — the register's own projection (the
 * module's own GoingConcernService.listAssessments read) with the
 * fiscal-period brief joined from the register's own row. */
export interface GoingConcernSummaryRow {
  readonly id: string;
  readonly code: string;
  readonly periodId: string;
  /** The fiscal period's own name (the brief — the register's period
   * link rendered as the period the assessment closes). */
  readonly periodName: string | null;
  readonly conclusion: string;
  readonly status: string;
  /** The indicator checklist's own counts (present/total). */
  readonly indicatorsPresent: number;
  readonly indicatorsTotal: number;
  /** The evidence attachments' own count. */
  readonly evidenceCount: number;
  readonly disclosureDraft: string | null;
  readonly riskRegisterLink: string | null;
  readonly createdAt: string;
}

/** The ECL matrix read: the module's own BR-113 worksheet (the D-13
 * SQL-side aging fold × the evidenced rates + the missing-evidence
 * list + the standing/projected delta — zero journals, the tenant's
 * own honest worksheet at the as-of anchor) + the COMPLETED runs'
 * own matrix snapshots (every rate's citation riding — the BR-113
 * trail). */
export interface EclMatrixRead {
  readonly preview: {
    readonly rows: readonly {
      readonly bucket: string;
      readonly exposure: string;
      readonly lossRate: string;
      readonly rateEvidence: string;
      readonly allowance: string;
    }[];
    readonly missingEvidence: readonly {
      readonly bucket: string;
      /** The bucket's own base-currency exposure (the D-13 fold's own
       * figure — the BR-113 gap's own size, honestly rendered). */
      readonly exposure: string | null;
    }[];
    readonly totalAllowance: string;
    readonly standingAllowance: string;
    readonly projectedDelta: string;
  };
  readonly runs: readonly {
    readonly id: string;
    readonly code: string;
    readonly asOf: string;
    readonly totalAllowance: string;
    readonly chargeAmount: string;
    readonly releaseAmount: string;
    readonly journalEntryNo: string | null;
    readonly matrixSnapshot: {
      readonly buckets?: readonly {
        readonly bucket: string;
        readonly exposure: string;
        readonly lossRate: string;
        readonly rateEvidence: string;
        readonly allowance: string;
      }[];
      readonly standingAllowance?: string;
      readonly refusedFor?: string;
    };
  }[];
}

@Injectable()
export class IfrsDisclosureQueriesService {
  constructor(
    // THE W-287 DISCLOSURE DERIVATION — the module's own per-counterparty
    // read (the relation graph + the 054 TP extract's per-partner-year
    // folds + the standing partner_balances read model), injected by
    // the reporting locator (the pipeline-forecast precedent).
    private readonly relatedParty: RelatedPartyService,
    // THE W-294 ECL ENGINE'S OWN READS — the BR-113 worksheet
    // (previewMatrix) + the run ledger (listRuns) + the
    // provisions-family movement feed (movementSchedule): the §2.10
    // linkage rendered BESIDE the provision walk, never a second
    // provisions ledger.
    private readonly ecl: EclService,
    // THE W-290 IMPAIRMENT REGISTER'S OWN READ — the append-only
    // result-row ledger's listTests walk.
    private readonly impairment: ImpairmentService,
    // THE W-293 GOING-CONCERN REGISTER'S OWN READ — the assessment
    // register's listAssessments walk.
    private readonly goingConcern: GoingConcernService,
  ) {}

  private requireTx(): NonNullable<TenantContext["tx"]> {
    const context = requireTenantContext();
    if (context.tx === undefined) {
      throw new Error("ifrs disclosure queries require an ambient tenant scope");
    }
    return context.tx;
  }

  /** `ifrs.related-party-disclosure` — the module's own IAS 24
   * derivation VERBATIM (zero parallel computation: every figure is
   * the derivation's own — the relation graph, the TP extract's own
   * per-partner-year folds, the standing partner_balances read). */
  relatedPartyDisclosure(input: DisclosureInput): Promise<RelatedPartyDisclosure> {
    return this.relatedParty.disclosure(input);
  }

  /**
   * `ifrs.provision-movements` — the tenant-wide provision_movements
   * walk (the append-only fact ledger's own rows with the provisions
   * register's own briefs + the engine's journal entry nos, moved_at
   * in-window) BESIDE the EclService.movementSchedule feed (the ECL
   * charge/release lines whose runs' as-of dates fall in-window) —
   * the §2.10 linkage, never a second provisions ledger, never a
   * re-post. The walk rides the disclosed LIMIT 500 bound.
   */
  async provisionMovementSchedule(input: {
    readonly dateFrom: string;
    readonly dateTo: string;
  }): Promise<ProvisionMovementScheduleRead> {
    const tx = this.requireTx();
    const tenantId = requireTenantContext().tenantId;

    // (a) the tenant-wide provision_movements walk — the register's
    // own rows with the provision briefs + the journal provenance
    // joined inside the SQL (the MOVEMENT_FROM shape, the moved_at
    // day window [dateFrom, dateTo + 1)).
    const movements = (await tx.execute(sql`
      SELECT m.id, p.code AS "provisionCode", p.type AS "provisionType",
             p.status AS "provisionStatus", m.kind, m.amount::text AS "amount",
             e.entry_no AS "journalEntryNo", m.note, m.moved_at::text AS "movedAt"
        FROM provision_movements m
        JOIN provisions p ON p.id = m.provision_id AND p.tenant_id = m.tenant_id
        LEFT JOIN journal_entries e ON e.id = m.journal_id AND e.tenant_id = m.tenant_id
       WHERE m.tenant_id = ${tenantId}
         AND m.moved_at >= ${input.dateFrom}::date
         AND m.moved_at < (${input.dateTo}::date + 1)
       ORDER BY m.moved_at, m.created_at
       LIMIT 500
    `)) as unknown as { rows: ProvisionMovementWalkRow[] };

    // (b) THE §2.10 LINKAGE — the ECL charge/release lines (the W-294
    // movementSchedule feed VERBATIM — the module's own read, the
    // runs' as-of date axis in-window inclusive).
    const allLines = await this.ecl.movementSchedule();
    const eclLines = allLines.filter(
      (line) => line.asOf >= input.dateFrom && line.asOf <= input.dateTo,
    );

    return { movements: movements.rows, eclLines };
  }

  /**
   * `ifrs.impairment-summary` — the module's own ImpairmentService
   * listTests walk (the append-only result-row ledger's own rows,
   * created_at in-window) with the asset/CGU target briefs joined
   * from the registers' own rows (the LC-register precedent: display
   * briefs only, never a second measurement). The walk renders at the
   * disclosed LIMIT 500 bound.
   */
  async impairmentSummary(input: {
    readonly dateFrom: string;
    readonly dateTo: string;
  }): Promise<ImpairmentSummaryRow[]> {
    const tx = this.requireTx();
    const tenantId = requireTenantContext().tenantId;

    // The module's own register walk (every test — the window filters
    // on the register's own created_at axis).
    const allTests = await this.impairment.listTests({});
    const inWindow = allTests.filter(
      (row) =>
        row.createdAt.slice(0, 10) >= input.dateFrom &&
        row.createdAt.slice(0, 10) <= input.dateTo,
    );
    const tests = inWindow.slice(0, 500);

    // The target briefs — the registers' own rows (assets.code ·
    // cgus.code), one bounded probe per register.
    const assetIds = [
      ...new Set(tests.map((row) => row.assetId).filter((id): id is string => id !== null)),
    ];
    const cguIds = [
      ...new Set(tests.map((row) => row.cguId).filter((id): id is string => id !== null)),
    ];
    const briefs = new Map<string, string>();
    if (assetIds.length > 0) {
      const assets = (await tx.execute(sql`
        SELECT a.id, a.code FROM assets a
         WHERE a.tenant_id = ${tenantId}
           AND a.id = ANY(ARRAY[${sql.join(
             assetIds.map((id) => sql`${id}::uuid`),
             sql`, `,
           )}])
      `)) as unknown as { rows: { id: string; code: string }[] };
      for (const row of assets.rows) {
        briefs.set(row.id, row.code);
      }
    }
    if (cguIds.length > 0) {
      const cgus = (await tx.execute(sql`
        SELECT c.id, c.code FROM cgus c
         WHERE c.tenant_id = ${tenantId}
           AND c.id = ANY(ARRAY[${sql.join(
             cguIds.map((id) => sql`${id}::uuid`),
             sql`, `,
           )}])
      `)) as unknown as { rows: { id: string; code: string }[] };
      for (const row of cgus.rows) {
        briefs.set(row.id, row.code);
      }
    }

    return tests.map((row) => ({
      id: row.id,
      code: row.code,
      testType: row.testType,
      assetId: row.assetId,
      cguId: row.cguId,
      targetCode:
        row.assetId !== null
          ? (briefs.get(row.assetId) ?? null)
          : row.cguId !== null
            ? (briefs.get(row.cguId) ?? null)
            : null,
      fvlctsAmount: row.fvlctsAmount,
      viuAmount: row.viuAmount,
      recoverableAmount: row.recoverableAmount,
      carryingAmount: row.carryingAmount,
      impairmentAmount: row.impairmentAmount,
      reversalAmount: row.reversalAmount,
      status: row.status,
      createdAt: row.createdAt,
    }));
  }

  /**
   * `ifrs.going-concern` — the module's own GoingConcernService
   * listAssessments walk (created_at in-window) with the fiscal-period
   * brief joined from the register's own row. The walk renders at the
   * disclosed LIMIT 500 bound.
   */
  async goingConcernSummary(input: {
    readonly dateFrom: string;
    readonly dateTo: string;
  }): Promise<GoingConcernSummaryRow[]> {
    const tx = this.requireTx();
    const tenantId = requireTenantContext().tenantId;

    // The module's own register walk (every assessment — the window
    // filters on the register's own created_at axis).
    const all = await this.goingConcern.listAssessments({});
    const inWindow = all.filter(
      (row) =>
        row.createdAt.slice(0, 10) >= input.dateFrom &&
        row.createdAt.slice(0, 10) <= input.dateTo,
    );
    const rows = inWindow.slice(0, 500);

    // The period briefs — the fiscal_periods register's own rows.
    const periodIds = [...new Set(rows.map((row) => row.periodId))];
    const periodNames = new Map<string, string>();
    if (periodIds.length > 0) {
      const periods = (await tx.execute(sql`
        SELECT p.id, p.name FROM fiscal_periods p
         WHERE p.tenant_id = ${tenantId}
           AND p.id = ANY(ARRAY[${sql.join(
             periodIds.map((id) => sql`${id}::uuid`),
             sql`, `,
           )}])
      `)) as unknown as { rows: { id: string; name: string }[] };
      for (const row of periods.rows) {
        periodNames.set(row.id, row.name);
      }
    }

    return rows.map((row) => {
      const checklist = row.indicatorChecklist ?? { items: [] };
      const evidence = row.evidence ?? { attachments: [] };
      return {
        id: row.id,
        code: row.code,
        periodId: row.periodId,
        periodName: periodNames.get(row.periodId) ?? null,
        conclusion: row.conclusion,
        status: row.status,
        indicatorsPresent: checklist.items.filter((item) => item.present).length,
        indicatorsTotal: checklist.items.length,
        evidenceCount: evidence.attachments.length,
        disclosureDraft: row.disclosureDraft,
        riskRegisterLink: row.riskRegisterLink,
        createdAt: row.createdAt,
      };
    });
  }

  /**
   * `ifrs.ecl-matrix` — the module's own BR-113 worksheet read (the
   * previewMatrix: the D-13 SQL-side aging fold × the evidenced rates
   * + the missing-evidence list + the standing/projected delta — a
   * READ, zero journals) + the COMPLETED runs' own matrix snapshots
   * (every rate's citation riding — the BR-113 trail). Never a second
   * aging derivation, never a re-computed matrix.
   */
  async eclMatrix(asOf: string): Promise<EclMatrixRead> {
    const preview = await this.ecl.previewMatrix(asOf);
    // The missing-evidence buckets' own exposures — the SAME D-13 fold
    // the preview itself rides (the module store's own read, never a
    // second aging derivation): the BR-113 gap's own size, honestly
    // rendered beside the gap itself.
    const folds = await eclStore.agingFoldAsOf(asOf);
    const foldByBucket = new Map(folds.map((row) => [row.bucket as string, row.exposure]));
    const missingEvidence = preview.missingEvidence.map((bucket) => ({
      bucket: bucket as string,
      exposure: foldByBucket.get(bucket as string) ?? null,
    }));
    const runs = await this.ecl.listRuns("COMPLETED");
    return {
      preview: {
        rows: preview.rows.map((row) => ({
          bucket: row.bucket,
          exposure: row.exposure,
          lossRate: row.lossRate,
          rateEvidence: row.rateEvidence,
          allowance: row.allowance,
        })),
        missingEvidence,
        totalAllowance: preview.totalAllowance,
        standingAllowance: preview.standingAllowance,
        projectedDelta: preview.projectedDelta,
      },
      runs: runs.map((row) => ({
        id: row.id,
        code: row.code,
        asOf: row.asOf,
        totalAllowance: row.totalAllowance,
        chargeAmount: row.chargeAmount,
        releaseAmount: row.releaseAmount,
        journalEntryNo: row.journalEntryNo,
        matrixSnapshot: row.matrixSnapshot,
      })),
    };
  }
}
