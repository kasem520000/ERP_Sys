import { DomainError } from "@erp/domain-core";

/**
 * PHASE-059 (W-159 — T-07, CR-29/PL-05, dated 2026-12-10): THE JOBS
 * CONSOLE'S TYPED ERROR FAMILY (D-07's own letter: «the retry/dead-letter
 * ACTIONS go through pg-boss's own API surface (never raw UPDATEs on boss
 * tables), every action audited») — the honest refusals the console's
 * read + act surface returns: the unknown queue and the unknown job are
 * the A7 not-found class (never an existence disclosure beyond the
 * caller's own request), and the retry-act's state guard is the 409
 * contract class (the act is only ever legal on a FAILED row —
 * pg-boss's own retry plan updates `state='failed'` rows only, and the
 * console surfaces that boundary as a typed error, never a silent no-op).
 */

/** The console's queue not-found (A7 parity — the boss catalog's own row). */
export class JobQueueNotFoundError extends DomainError {
  constructor(queue: string) {
    super("platform/job-queue-not-found", `no queue named ${queue} in the boss catalog`);
  }
}

/** The console's job not-found (A7 parity — the queue's own partition). */
export class JobNotFoundError extends DomainError {
  constructor(queue: string, jobId: string) {
    super(
      "platform/job-not-found",
      `no job ${jobId} on queue ${queue}`,
    );
  }
}

/**
 * The retry act's state guard: pg-boss's retry plan moves FAILED rows
 * only; a job in any other state (created/retry/active/completed/
 * cancelled) is a typed 409 refusal — never a silent zero-effect
 * command, never a raw UPDATE around the engine's own boundary.
 */
export class JobRetryInvalidError extends DomainError {
  constructor(queue: string, jobId: string, state: string) {
    super(
      "platform/job-retry-invalid",
      `job ${jobId} on queue ${queue} is in state ${state}; only FAILED jobs can be retried`,
      { queue, jobId, state },
    );
  }
}
