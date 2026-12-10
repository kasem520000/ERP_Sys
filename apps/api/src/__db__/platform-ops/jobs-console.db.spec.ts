import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, seedTenants, superuserClient, TENANT_A } from "../test-db";
import { getBoss, startBoss, stopBoss } from "../../infra/jobs/boss";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { JobsConsoleService } from "../../modules/platform_ops/application/jobs-console-service";
import {
  JobNotFoundError,
  JobQueueNotFoundError,
  JobRetryInvalidError,
} from "../../modules/platform_ops/domain/jobs-console-errors";

/**
 * PHASE-059 (W-159 — T-07, CR-29/PL-05, dated 2026-12-10) ·
 * `jobs-console.db.spec` — THE JOBS CONSOLE (the acceptance #4's own
 * proof: «the jobs console lists pg-boss queues with counts; a failed
 * job can be retried and a dead-lettered job inspected and requeued —
 * all actions audited» — D-07's letter), against the REAL embedded
 * PostgreSQL and the REAL pg-boss engine:
 *
 * - J1 THE BOARD READ: three queues driven to three HONEST states
 *   through the engine's own machinery (a completing worker, a failing
 *   worker with the budget exhausted, and a never-worked queue) — the
 *   board's per-state counts assert VERBATIM (the reads walk the boss
 *   schema's own tables).
 * - J2 THE DEAD-LETTER INSPECTION: the failed row's evidence — the
 *   engine's own `output`, the attempts, the payload's CONTRACT axes
 *   only (tenantId + correlationId).
 * - J3 THE JOB INSPECTION: the single-job read of the created row.
 * - J4 THE RETRY ACT + THE AUDIT: pg-boss's own retry plan moves the
 *   FAILED row to `retry` and bumps the budget — and the platform
 *   ledger carries the operator's act (tenant_id NULL,
 *   via_platform_admin, before/after states).
 * - J5 THE TYPED REFUSALS: the retry state guard (409 — only FAILED
 *   rows), the honest not-founds (A7), the unknown queue.
 *
 * THE DETERMINISM LAW: the workers are `offWork`-ed before the retry
 * arm — the retried row STAYS in `retry` (no worker races it back to
 * failed); the never-worked queue keeps its created row verbatim.
 */

const audit = new AuditService(new DrizzleAuditStore());
const consoleJobs = new JobsConsoleService(audit);

/** Unique per-run queue names (the shared boss instance never sees a
 * spec's queue collide with another suite's — jobs.db.spec's own law). */
const runTag = Date.now().toString(36);
const QUEUE_DONE = `w159.done-${runTag}`;
const QUEUE_BOOM = `w159.boom-${runTag}`;
const QUEUE_PENDING = `w159.pending-${runTag}`;

let su: Client;
let actorId: string;
const doneJobIds: string[] = [];
let boomJobId: string = "";
let pendingJobId: string = "";
let boomCorrelationId = "";

beforeAll(async () => {
  ensureTestDb();
  su = await superuserClient();
  await seedTenants(su);
  actorId = generateUuidV7();
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, $2, 'Jobs Console Operator', 'x-jobs-fixture-not-a-real-hash', 'ACTIVE')`,
    [actorId, `jobs-console-actor-${runTag}@fixture.test`],
  );

  // THE REAL ENGINE — three queues, three honest end states:
  await startBoss();
  const boss = getBoss();
  await boss.createQueue(QUEUE_DONE);
  await boss.createQueue(QUEUE_BOOM);
  await boss.createQueue(QUEUE_PENDING);

  // The completing worker (the engine's own success path) and the
  // failing worker (the engine's own failure path — a plain object
  // output the assertion can read back from the engine's `output`
  // column; the budget is 0 so the FIRST failure lands in `failed`,
  // never the retry lane).
  await boss.work(QUEUE_DONE, { pollingIntervalSeconds: 0.5 }, async () => undefined);
  await boss.work(QUEUE_BOOM, { pollingIntervalSeconds: 0.5 }, async () => {
    throw { message: "w159 fixture boom" };
  });

  for (let i = 0; i < 2; i += 1) {
    const id = await boss.send(
      QUEUE_DONE,
      { tenantId: TENANT_A, correlationId: `w159-done-${i}`, marker: `d-${i}` },
      { id: generateUuidV7() },
    );
    if (id !== null) doneJobIds.push(id);
  }
  boomCorrelationId = generateUuidV7();
  const boomId = await boss.send(
    QUEUE_BOOM,
    { tenantId: TENANT_A, correlationId: boomCorrelationId, marker: "boom" },
    { id: generateUuidV7(), retryLimit: 0 },
  );
  if (boomId !== null) boomJobId = boomId;
  const pendingId = await boss.send(
    QUEUE_PENDING,
    { tenantId: TENANT_A, correlationId: generateUuidV7(), marker: "pending" },
    { id: generateUuidV7() },
  );
  if (pendingId !== null) pendingJobId = pendingId;

  // One polling window covers both live workers (500ms interval).
  await new Promise((resolve) => setTimeout(resolve, 3_000));

  // THE DETERMINISM LAW: stop both workers — the retry arm's `retry`
  // state is final (nothing re-executes it), and the completed counts
  // stay verbatim.
  await boss.offWork(QUEUE_DONE);
  await boss.offWork(QUEUE_BOOM);
}, 30_000);

afterAll(async () => {
  await stopBoss().catch(() => undefined);
  await su?.end().catch(() => undefined);
});

describe("PHASE-059 W-159 — THE JOBS CONSOLE (D-07 — the board reads, the dead-letter inspection, the audited retry)", () => {
  it("J1 — THE BOARD READ: the queues list with the VERBATIM per-state counts (reads walk the boss schema's own tables)", async () => {
    const board = await consoleJobs.overview();
    expect(Array.isArray(board)).toBe(true);
    const byName = new Map(board.map((row) => [row.name, row]));

    const done = byName.get(QUEUE_DONE);
    expect(done).toBeDefined();
    expect(done!.counts).toEqual({
      created: 0,
      retry: 0,
      active: 0,
      completed: 2,
      cancelled: 0,
      failed: 0,
    });
    // The catalog's own axes ride the row verbatim (the engine's
    // boss.queue columns): a queue created with default options stores
    // NULL retry_limit — the defaults live at the engine's send plane,
    // the catalog row records only explicit overrides (the honest read).
    expect(done!.deadLetter).toBeNull();
    expect(done!.retryLimit).toBeNull();

    const boom = byName.get(QUEUE_BOOM);
    expect(boom).toBeDefined();
    expect(boom!.counts.failed).toBe(1);
    expect(boom!.counts.completed).toBe(0);

    const pending = byName.get(QUEUE_PENDING);
    expect(pending).toBeDefined();
    expect(pending!.counts.created).toBe(1);
  });

  it("J2 — THE DEAD-LETTER INSPECTION: the failed row's evidence — the engine's own output, the attempts, the payload's CONTRACT axes only", async () => {
    const failed = await consoleJobs.failedJobs(QUEUE_BOOM, 50);
    expect(failed.length).toBe(1);
    const row = failed[0]!;
    expect(row.id).toBe(boomJobId);
    expect(row.queue).toBe(QUEUE_BOOM);
    expect(row.state).toBe("failed");
    // The budget was 0 and the first failure is final: attempts recorded verbatim.
    expect(row.retryCount).toBe(0);
    expect(row.retryLimit).toBe(0);
    expect(row.completedOn).not.toBeNull();
    // The engine's own failure record (the worker's thrown value).
    expect((row.output as { message?: string } | null)?.message).toBe("w159 fixture boom");
    // The payload's CONTRACT axes only — never the payload body.
    expect(row.tenantId).toBe(TENANT_A);
    expect(row.correlationId).toBe(boomCorrelationId);
  });

  it("J3 — THE JOB INSPECTION: the single-job read of the created row (the honest not-found typed)", async () => {
    const row = await consoleJobs.jobDetail(QUEUE_PENDING, pendingJobId);
    expect(row.id).toBe(pendingJobId);
    expect(row.state).toBe("created");
    expect(row.startedOn).toBeNull();

    let absent: JobNotFoundError | undefined;
    try {
      await consoleJobs.jobDetail(QUEUE_PENDING, generateUuidV7());
    } catch (error) {
      absent = error instanceof JobNotFoundError ? error : undefined;
    }
    expect(absent).toBeDefined();
  });

  it("J4 — THE RETRY ACT: pg-boss's own plan moves the FAILED row to retry with the budget bumped, and the platform ledger carries the operator's act", async () => {
    const after = await consoleJobs.retryJob(actorId, QUEUE_BOOM, boomJobId);
    // THE ENGINE'S OWN PLAN (never a raw UPDATE): state → retry, the
    // budget retry_limit + 1 — the row is requeued for the engine.
    expect(after.state).toBe("retry");
    expect(after.retryLimit).toBe(1);

    // The row itself, re-read through the engine's own tables.
    const live = await su.query<{ state: string; retry_limit: number }>(
      `SELECT state::text AS state, retry_limit FROM boss.job WHERE id = $1`,
      [boomJobId],
    );
    expect(live.rows[0]?.state).toBe("retry");
    expect(live.rows[0]?.retry_limit).toBe(1);

    // THE PLATFORM LEDGER — every act audited (tenant_id NULL,
    // via_platform_admin, the before/after the engine produced).
    const ledger = await su.query<{
      n: number;
      before_state: string | null;
      after_state: string | null;
    }>(
      `SELECT count(*)::int AS n,
              max(before->>'state') AS before_state,
              max(after->>'state')  AS after_state
         FROM audit_events
        WHERE tenant_id IS NULL AND via_platform_admin = TRUE
          AND action = 'platform.jobs.retried'
          AND entity_type = 'boss.job' AND entity_id = $1
          AND actor_id = $2`,
      [boomJobId, actorId],
    );
    expect(ledger.rows[0]?.n).toBe(1);
    expect(ledger.rows[0]?.before_state).toBe("failed");
    expect(ledger.rows[0]?.after_state).toBe("retry");
  });

  it("J5 — THE TYPED REFUSALS: the retry state guard (only FAILED rows), the honest not-founds, the unknown queue", async () => {
    // A CREATED job is not retryable — the 409 contract class.
    let invalid: JobRetryInvalidError | undefined;
    try {
      await consoleJobs.retryJob(actorId, QUEUE_PENDING, pendingJobId);
    } catch (error) {
      invalid = error instanceof JobRetryInvalidError ? error : undefined;
    }
    expect(invalid).toBeDefined();
    expect((invalid!.details as { state: string }).state).toBe("created");

    // A retried-again row (now `retry`) is not retryable either.
    let raced: JobRetryInvalidError | undefined;
    try {
      await consoleJobs.retryJob(actorId, QUEUE_BOOM, boomJobId);
    } catch (error) {
      raced = error instanceof JobRetryInvalidError ? error : undefined;
    }
    expect(raced).toBeDefined();

    // The unknown job on a known queue — the honest 404 (A7).
    let absentJob: JobNotFoundError | undefined;
    try {
      await consoleJobs.retryJob(actorId, QUEUE_BOOM, generateUuidV7());
    } catch (error) {
      absentJob = error instanceof JobNotFoundError ? error : undefined;
    }
    expect(absentJob).toBeDefined();

    // The unknown queue — the honest 404 on both the list and the act.
    let absentQueue: JobQueueNotFoundError | undefined;
    try {
      await consoleJobs.failedJobs(`w159.no-such-queue-${runTag}`, 50);
    } catch (error) {
      absentQueue = error instanceof JobQueueNotFoundError ? error : undefined;
    }
    expect(absentQueue).toBeDefined();
    let absentQueueAct: JobQueueNotFoundError | undefined;
    try {
      await consoleJobs.retryJob(actorId, `w159.no-such-queue-${runTag}`, generateUuidV7());
    } catch (error) {
      absentQueueAct = error instanceof JobQueueNotFoundError ? error : undefined;
    }
    expect(absentQueueAct).toBeDefined();
  });
});
