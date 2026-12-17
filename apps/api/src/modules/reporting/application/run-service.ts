import { Inject, Injectable } from "@nestjs/common";

import type {
  ReportContract,
  ReportContent,
  ReportParams,
  ReportResult,
  RunContext,
} from "./contract";
import { ReportCache } from "./cache";
import {
  ReportNotFoundError,
  ReportParamsInvalidError,
  ForbiddenAtRunError,
} from "../domain/reporting-errors";
import { assertContractPermission } from "./scope";
// PHASE-059 (W-157 — T-05, D-05): the report-run seam's quota floors
// (the dependency-lean seam module — never the service class).
import { enforceReportRunQuota } from "../../platform_ops/application/quota-seams";
// PHASE-065 (W-272 — T-05, D-11): the report.run telemetry arm's emit
// singleton (the quota-seams precedent: a plain module-level instance
// bound by a ONE-WAY import — reporting imports growth, growth never
// imports reporting; both manual `new RunService(...)` instantiation
// paths and the Nest plane share the same seam).
import { TELEMETRY_EMITTER } from "../../growth/application/telemetry-service";
import { onLedgerEvent } from "../../accounting/application/ledger-events";
import { processMetrics } from "../../../infra/observability/metrics";
import * as store from "../infrastructure/reporting.store";
import { REPORT_CONTRACTS } from "../registry";
import { generateUuidV7 } from "@erp/domain-core";

/**
 * PHASE-013 T3+T4 · the report executor / run service
 * (REPORTING_ARCHITECTURE §3): inline execution for light bounded queries
 * (p50 < 500 ms target) vs the pg-boss job path for heavy renders — with
 * permission re-resolution at execution time (a grant revoked mid-queue
 * kills the run: FORBIDDEN_AT_RUN, zero partial artifacts), progress
 * stages, and `(report_key, params_hash)` idempotency: a re-run replaces
 * its own artifacts, never duplicates. The stored result envelope is the
 * export source of truth — you print what you saw.
 */

const REPORT_JOB_QUEUE = "reporting-report-run";

export interface RunRequest {
  readonly reportKey: string;
  readonly params: Record<string, unknown>;
  readonly ctx: RunContext;
}

export interface RunOutcome {
  readonly runId: string;
  /** Present for completed inline runs (and cached job results). */
  readonly result?: ReportResult;
  /** Present when the run was enqueued (job path) — client polls. */
  readonly queued?: boolean;
  readonly status: "SUCCEEDED" | "QUEUED" | "FAILED";
}

export const REPORT_JOB_ENQUEUER_TOKEN = "REPORT_JOB_ENQUEUER";

export interface ReportJobEnqueuer {
  (input: {
    queue: string;
    jobId: string;
    payload: Record<string, unknown>;
  }): Promise<void>;
}

@Injectable()
export class RunService {
  readonly cache = new ReportCache();

  /**
   * PHASE-038 gate repair (report-hammer): single-flight coalescing for
   * identical concurrent runs. The `report_runs` unique (tenant, report_key,
   * params_hash) + the withTenant unit-of-work mean N concurrent identical
   * requests otherwise serialize behind the first lane's WHOLE compute (the
   * ON CONFLICT tuple lock is held until its transaction commits) — the
   * classic dashboard-refresh thundering herd pinned a waiter past the
   * 15 s `statement_timeout` (pg 57014, "while locking tuple") and failed
   * the run. Coalescing matches the store's own semantics (a re-run of the
   * same params REPLACES the same row — one logical run) and the cache's
   * (sequential identical requests already share the envelope): concurrent
   * identical requests now share the one in-flight compute instead of
   * stampeding the row. Keyed exactly like the cache key (tenant + contract
   * version + params hash) so tenants never share flights; the entry lives
   * only as long as the compute (self-cleaning in `finally`).
   */
  private readonly inFlight = new Map<string, Promise<RunOutcome>>();

  constructor(@Inject(REPORT_JOB_ENQUEUER_TOKEN) private readonly enqueueJob: ReportJobEnqueuer) {
    // Posting/lock events drop the tenant's cache entries
    // (REPORTING_ARCHITECTURE §6.3 — no stale financial data).
    this.cache.attachLedgerEvents(onLedgerEvent);
  }

  /** Registry access (snapshot + lookup for the controller). */
  contracts(): readonly ReportContract[] {
    return REPORT_CONTRACTS;
  }

  contract(reportKey: string): ReportContract {
    const contract = REPORT_CONTRACTS.find((c) => c.id === reportKey);
    if (contract === undefined) {
      throw new ReportNotFoundError(reportKey);
    }
    return contract;
  }

  /**
   * Execute a report (the POST /report-runs entry). Inline contracts run
   * synchronously and return the envelope; job contracts enqueue and return
   * the run id for polling.
   */
  async run(request: RunRequest): Promise<RunOutcome> {
    const contract = this.contract(request.reportKey);
    assertContractPermission(contract, request.ctx);

    // PHASE-059 (W-157 — T-05, D-05): THE REPORT-RUN SEAM — the monthly
    // report-run axis (every tenant-session run REQUEST bumps + enforces;
    // the platform console's own evidence exports ride the operator
    // exemption — `platformDriven` never consumes the tenant's budget
    // and is never blocked by it: the quota is the TENANT's own usage
    // axis, the operator's acts are not tenant usage).
    await enforceReportRunQuota(request.ctx.tenantId, {
      platformDriven: request.ctx.platformDriven === true,
    });

    const parsed = contract.parameters.safeParse(request.params);
    if (!parsed.success) {
      throw new ReportParamsInvalidError(
        contract.id,
        parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`),
      );
    }
    const params = parsed.data as ReportParams;

    // PHASE-065 (W-272 — T-05, D-11): THE REPORT-RUN EMISSION ARM — the
    // single choke point every accepted run REQUEST passes (the worker
    // path is the continuation of a run that already passed here; a
    // cache hit is still a use of the report). Best-effort,
    // fire-and-forget with a caught promise: a telemetry failure NEVER
    // fails the run (the same law as the cache write below). The module
    // dim is the contract's PRIMARY data-source module (the registry's
    // own closed vocabulary — the category as the fallback), the locale
    // the run's own locale param; entityType/featureKey/planKey are null
    // (no plan key rides the run context — disclosed at the service
    // header). PLATFORM-DRIVEN runs NEVER emit: the operator's console
    // export is not tenant usage (the quota seam's own operator-exemption
    // reading — the same law, the same marker).
    if (request.ctx.platformDriven !== true) {
      void TELEMETRY_EMITTER.record({
        tenantId: request.ctx.tenantId,
        eventKey: "report.run",
        module: contract.dataSources[0]?.module ?? contract.category,
        entityType: null,
        featureKey: null,
        locale: typeof params.locale === "string" ? params.locale : null,
        planKey: null,
      }).catch(() => undefined);
    }

    const paramsHash = ReportCache.paramsHash(params as Record<string, unknown>);
    const cacheKey = ReportCache.cacheKey({
      tenantId: request.ctx.tenantId,
      reportId: contract.id,
      contractVersion: contract.version,
      params: params as Record<string, unknown>,
    });

    const cached = await this.cache.get(request.ctx.tenantId, cacheKey, {
      semantics: contract.freshness.semantics,
    });
    if (cached !== undefined) {
      return { runId: cached.result.runId, result: cached.result, status: "SUCCEEDED" };
    }

    const inFlight = this.inFlight.get(cacheKey);
    if (inFlight !== undefined) {
      // A same-shape compute is already running — ride it (the coalesced
      // waiters return the leader's runId + envelope; the store's
      // ON CONFLICT REPLACE collapses these into one run row anyway).
      return inFlight;
    }
    const flight = this.runNew({ contract, params, ctx: request.ctx, cacheKey, paramsHash });
    this.inFlight.set(cacheKey, flight);
    // Self-cleaning: the entry lives only as long as the compute; `.finally`
    // propagates the leader's outcome (rejections included) to every rider.
    return flight.finally(() => {
      this.inFlight.delete(cacheKey);
    });
  }

  /** The uncached run path (run() after the cache + coalescing checks). */
  private async runNew(input: {
    contract: ReportContract;
    params: ReportParams;
    ctx: RunContext;
    cacheKey: string;
    paramsHash: string;
  }): Promise<RunOutcome> {
    const { contract, params, ctx, paramsHash } = input;
    const runId = generateUuidV7();
    await store.upsertRun({
      id: runId,
      reportKey: contract.id,
      contractVersion: contract.version,
      params: params as Record<string, unknown>,
      paramsHash,
      executionClass: contract.executionClass,
      requestedBy: ctx.userId,
      correlationId: ctx.correlationId ?? null,
    });

    if (contract.executionClass === "job") {
      await this.enqueueJob({
        queue: REPORT_JOB_QUEUE,
        jobId: `report-run:${runId}`,
        payload: {
          tenantId: ctx.tenantId,
          runId,
          reportKey: contract.id,
          userId: ctx.userId,
          correlationId: ctx.correlationId ?? null,
        },
      });
      return { runId, queued: true, status: "QUEUED" };
    }

    return this.executeInline({ runId, contract, params, ctx, cacheKey: input.cacheKey });
  }

  /** The inline path (T3): query → aggregate → assert → envelope → store.
   *
   * PHASE-025 T9c wiring — the report-render SLO (MONITORING §5 "per
   * template budget"; PERFORMANCE_TEST_PLAN T-04 tiers): this is the
   * single completion point for BOTH execution classes (executeJob
   * delegates here), so the render counters + the per-template duration
   * sampler record here. Cache hits in run() are not renders and never
   * reach this method — correctly excluded. */
  async executeInline(input: {
    runId: string;
    contract: ReportContract;
    params: ReportParams;
    ctx: RunContext;
    cacheKey: string;
  }): Promise<RunOutcome> {
    const started = Date.now();
    await store.markRunning(input.runId, "querying");
    try {
      const content = await input.contract.run(input.ctx, input.params);
      await store.setStage(input.runId, "asserting");
      const status = content.assertionResults.some((r) => r.status === "FAIL")
        ? ("FAIL" as const)
        : ("PASS" as const);
      const envelope = this.buildEnvelope({
        runId: input.runId,
        contract: input.contract,
        params: input.params,
        content,
        ctx: input.ctx,
        cacheState: "recomputed",
      });
      await store.completeRun(input.runId, {
        result: envelope as unknown as Record<string, unknown>,
        assertions: content.assertionResults,
        assertionStatus: status,
        durationMs: Date.now() - started,
      });
      processMetrics.recordReportRender({
        executionClass: input.contract.executionClass,
        template: input.contract.id,
        durationMs: Date.now() - started,
        ok: true,
      });
      // PHASE-059 (W-158 — T-06, D-06): the set rides the rebacked port
      // (the scoped cache — the in-process driver's per-instance store
      // or the shared redis driver when configured) — and NEVER fails
      // the run: a cache write failure is swallowed (the run row is
      // the record; the cache is the optimization, never a dependency).
      await this.cache
        .setForTenant(
          input.ctx.tenantId,
          input.cacheKey,
          envelope,
          input.contract.freshness.cacheTtlSeconds * 1000,
        )
        .catch(() => undefined);
      return { runId: input.runId, result: envelope, status: "SUCCEEDED" };
    } catch (error) {
      processMetrics.recordReportRender({
        executionClass: input.contract.executionClass,
        template: input.contract.id,
        durationMs: Date.now() - started,
        ok: false,
      });
      // PHASE-043 59085a0 review round (the owner's full-suite run): the
      // failure record must never MASK the real error. When the compute
      // fails with a QUERY error, the ambient UoW is ABORTED (any pg error
      // aborts its transaction — the trial-balance statement_timeout 57014
      // case); the in-tx failRun UPDATE then dies with 25P02 "current
      // transaction is aborted", which would REPLACE the true error in the
      // caller's output and record nothing. Attempt the in-tx write only
      // while the UoW can still take it; when it cannot, skip it — the
      // caller's rollback removes the whole attempt either way, and the
      // worker path records the terminal state AFTER the rollback
      // (recordJobFailureAfterRollback). ALWAYS rethrow the ORIGINAL error.
      try {
        await store.failRun(
          input.runId,
          error instanceof Error ? error.message.slice(0, 120) : "REPORT_RUN_FAILED",
          { message: error instanceof Error ? error.message : String(error) },
          Date.now() - started,
        );
      } catch {
        // The ambient transaction is aborted — the write is impossible;
        // never let the recording failure replace the compute failure.
      }
      throw error;
    }
  }

  /**
   * The job worker path (T4): re-resolves permissions AT EXECUTION — a
   * revoked grant kills the queued run with FORBIDDEN_AT_RUN and zero
   * partial artifacts (no TOCTOU leaks).
   */
  async executeJob(input: {
    runId: string;
    reportKey: string;
    permissions: ReadonlySet<string>;
    tenantId: string;
    userId: string | null;
    baseCurrency: string;
    effectiveBranchIds: readonly string[] | null;
    correlationId?: string;
  }): Promise<void> {
    const contract = this.contract(input.reportKey);
    const run = await store.findRunById(input.runId);
    if (run === undefined) {
      throw new ReportNotFoundError(input.reportKey);
    }
    // Permission re-resolution at execution time (§3, binding).
    if (!input.permissions.has(contract.requiredPermission)) {
      // PHASE-013 fix (T-TESTS): the failure record must survive the caller's
      // rollback (withTenant rolls back on the thrown ForbiddenAtRunError —
      // the QUEUED row would otherwise never reach FAILED and pg-boss would
      // retry into the same wall forever).
      await store.failRunIsolated({
        tenantId: input.tenantId,
        runId: input.runId,
        errorCode: "FORBIDDEN_AT_RUN",
        errorDetail: { reportKey: contract.id },
      });
      throw new ForbiddenAtRunError(contract.id);
    }
    const ctx: RunContext = {
      tenantId: input.tenantId,
      userId: input.userId,
      effectiveBranchIds: input.effectiveBranchIds,
      baseCurrency: input.baseCurrency,
      permissions: input.permissions,
      correlationId: input.correlationId,
    };
    const cacheKey = ReportCache.cacheKey({
      tenantId: input.tenantId,
      reportId: contract.id,
      contractVersion: contract.version,
      params: run.params,
    });
    await this.executeInline({ runId: input.runId, contract, params: run.params as ReportParams, ctx, cacheKey });
  }

  /** Envelope builder (REPORT_CONTRACT §2, normative shape). */
  buildEnvelope(input: {
    runId: string;
    contract: ReportContract;
    params: ReportParams;
    content: ReportContent;
    ctx: RunContext;
    cacheState: "fresh" | "stale" | "recomputed";
  }): ReportResult {
    return {
      reportId: input.contract.id,
      contractVersion: input.contract.version,
      runId: input.runId,
      paramsEcho: input.params as Record<string, unknown>,
      columns: input.content.columns,
      groups: input.content.groups,
      rows: input.content.rows,
      totals: input.content.totals,
      assertions: input.content.assertionResults,
      freshness: {
        computedAt: new Date().toISOString(),
        asOf:
          (input.params.asOf as string | undefined) ??
          (input.params.dateTo as string | undefined),
        cacheState: input.cacheState,
      },
      formatting: {
        baseCurrency: input.ctx.baseCurrency,
        numerals: "western",
        locale: input.params.locale ?? "ar",
      },
      notes: input.content.notes,
    };
  }
}


/**
 * The worker's failure envelope (the 59085a0 round — the PHASE-013
 * failRunIsolated precedent extended to COMPUTE failures): after the
 * caller's withTenant UoW rolled back, record the terminal FAILED state on
 * an isolated connection. Inside the UoW the write is impossible for two
 * distinct reasons — an aborted transaction rejects it (25P02), and even a
 * live UoW holds the run row's lock from markRunning, so an isolated write
 * would block on its own lock until the statement_timeout — so the
 * recording belongs AFTER the rollback, where the lock is released. The
 * write is CONDITIONAL (never touches a row already in a terminal state:
 * FORBIDDEN_AT_RUN's authoritative record, or a racing redelivery's
 * SUCCEEDED). Best-effort by design: the original error is primary and is
 * always rethrown by the caller. One definition, used by the pg-boss
 * handler (reporting.module) and pinned by the runs spec's worker-shape
 * regression.
 */
export async function recordJobFailureAfterRollback(input: {
  tenantId: string;
  runId: string;
  reportKey: string;
  error: unknown;
}): Promise<void> {
  const message = input.error instanceof Error ? input.error.message : String(input.error);
  try {
    await store.failRunIsolatedIfActive({
      tenantId: input.tenantId,
      runId: input.runId,
      errorCode:
        input.error instanceof Error ? input.error.message.slice(0, 120) : "REPORT_RUN_FAILED",
      errorDetail: { reportKey: input.reportKey, message },
    });
  } catch {
    // Best-effort: the caller's original error stays the primary signal.
  }
}

export { REPORT_JOB_QUEUE };
