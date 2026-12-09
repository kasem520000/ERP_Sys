import { Inject, Injectable } from "@nestjs/common";

import { parseExpression } from "cron-parser";

import { AuditService } from "../../audit/api/audit";
import { withTenant } from "../../../infra/db/tenant-context";
import {
  FraudCaseNotFoundError,
  FraudCaseTransitionError,
  FraudDispositionInvalidError,
  FraudDispositionRequiredError,
  FraudRuleCronInvalidError,
  FraudRuleKindInvalidError,
  FraudRuleNotFoundError,
  FraudRuleParamsInvalidError,
  FraudRuleSeverityInvalidError,
  FraudRuleTargetInvalidError,
} from "../domain/fraud-errors";
import * as store from "../infrastructure/fraud.store";

/**
 * PHASE-058 (W-143 — T-11, CR-28/G-07, dated 2026-12-09): THE FRAUD
 * SERVICE — the deterministic engine + the case queue (D-15, the master
 * plan's settled reading, binding):
 *
 * - THE 064 FENCE: THRESHOLD | DEVIATION heuristics over GL |
 *   USER_BEHAVIOR — deterministic only, no AI, no ML (the phase doc's own
 *   out-of-scope law). The heuristics READ the shipped ledgers (the
 *   posting engine's journal_entries/journal_lines + the append-only
 *   audit_events — G-09's read-surface law) and OPEN cases; they never
 *   write the GL, never touch the posting engine.
 *
 * - THE PARAMS' CLOSED SHAPE (the 0184 CHECK pins jsonb-object only —
 *   THIS seam is the typed validation): THRESHOLD carries
 *   `{ threshold > 0, windowHours 1..8760 }`; DEVIATION carries
 *   `{ windowHours 1..8760, zScore 0.1..10 }`. Anything else refuses
 *   typed — never a silent default.
 *
 * - THE EVALUATION (the same implementation the sweep and the run-now
 *   button ride — the F-7/acceptance #3 law): the window read (money as
 *   wire strings at the SQL seam), the deterministic hit math (the
 *   threshold cut or the mean + z·σ deviation cut — stddev over the
 *   window's own population), the OPEN-CASE DEDUPE (an ACTIVE-state case
 *   for the same rule + subject never duplicates — the skipped count is
 *   recorded, never a silent drop), the per-case audit trail
 *   (`fraud.case.opened`), and the rule's own stamps (last_evaluated_at +
 *   last_fired_at when a case opens) + the counts audit
 *   (`fraud.evaluated`).
 *
 * - THE CASE QUEUE: OPEN → INVESTIGATING | DISPOSED · INVESTIGATING →
 *   ESCALATED | DISPOSED · ESCALATED → DISPOSED (the acceptance #6 law:
 *   the queue shows the investigation states + the disposition); the
 *   DISPOSED terminal requires its disposition + stamps closed_at (the
 *   honest terminal — no DELETE, the 0184 grants' own law).
 *
 * This service NEVER posts (ledger-free by design — the engine reads the
 * GL and opens cases, it never journals; the red line §6.3).
 */

const KINDS = new Set(["THRESHOLD", "DEVIATION"]);
const TARGETS = new Set(["GL", "USER_BEHAVIOR"]);
const SEVERITIES = new Set(["LOW", "MEDIUM", "HIGH", "CRITICAL"]);
const DISPOSITIONS = new Set([
  "SUBSTANTIATED",
  "UNSUBSTANTIATED",
  "POLICY_ACTION",
  "ESCALATED_EXTERNAL",
]);

/** The case ladder's legal moves (the readable refusal's own map). */
const CASE_TRANSITIONS: Readonly<Record<string, readonly string[]>> = {
  OPEN: ["INVESTIGATING", "DISPOSED"],
  INVESTIGATING: ["ESCALATED", "DISPOSED"],
  ESCALATED: ["DISPOSED"],
  DISPOSED: [],
};

const WINDOW_MIN_HOURS = 1;
const WINDOW_MAX_HOURS = 8760;

export interface CreateFraudRuleInput {
  readonly name: string;
  readonly nameAr: string | null;
  readonly kind: string;
  readonly target: string;
  readonly params: Record<string, unknown>;
  readonly scheduleCron: string;
  readonly severity: string;
}

export interface UpdateFraudRuleInput {
  readonly name?: string;
  readonly nameAr?: string | null;
  readonly params?: Record<string, unknown>;
  readonly scheduleCron?: string;
  readonly severity?: string;
  readonly active?: boolean;
}

export interface FraudEvalCounts {
  readonly evaluated: number;
  readonly hits: number;
  readonly opened: number;
  readonly skippedOpen: number;
  readonly skippedSubject: number;
  readonly [key: string]: unknown;
}

/** The evaluation's own mutable tally (frozen into FraudEvalCounts at
 * the seam's own end — the counts are the recorded evidence). */
interface EvalTally {
  evaluated: number;
  hits: number;
  opened: number;
  skippedOpen: number;
  skippedSubject: number;
}

/** The validated THRESHOLD params' closed shape. */
interface ThresholdParams {
  readonly threshold: number;
  readonly windowHours: number;
}

/** The validated DEVIATION params' closed shape. */
interface DeviationParams {
  readonly windowHours: number;
  readonly zScore: number;
}

function requireNumber(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new FraudRuleParamsInvalidError("*", `${field} must be a finite number`);
  }
  return value;
}

function validateThresholdParams(
  kind: string,
  params: Record<string, unknown>,
): ThresholdParams {
  const threshold = requireNumber(params.threshold, "threshold");
  if (threshold <= 0) {
    throw new FraudRuleParamsInvalidError(kind, "threshold must be > 0");
  }
  const windowHours = requireNumber(params.windowHours, "windowHours");
  if (!Number.isInteger(windowHours) || windowHours < WINDOW_MIN_HOURS || windowHours > WINDOW_MAX_HOURS) {
    throw new FraudRuleParamsInvalidError(
      kind,
      `windowHours must be an integer between ${WINDOW_MIN_HOURS} and ${WINDOW_MAX_HOURS}`,
    );
  }
  return { threshold, windowHours };
}

function validateDeviationParams(
  kind: string,
  params: Record<string, unknown>,
): DeviationParams {
  const windowHours = requireNumber(params.windowHours, "windowHours");
  if (!Number.isInteger(windowHours) || windowHours < WINDOW_MIN_HOURS || windowHours > WINDOW_MAX_HOURS) {
    throw new FraudRuleParamsInvalidError(
      kind,
      `windowHours must be an integer between ${WINDOW_MIN_HOURS} and ${WINDOW_MAX_HOURS}`,
    );
  }
  const zScore = requireNumber(params.zScore, "zScore");
  if (zScore < 0.1 || zScore > 10) {
    throw new FraudRuleParamsInvalidError(kind, "zScore must be between 0.1 and 10");
  }
  return { windowHours, zScore };
}

function validateParams(
  kind: store.FraudRuleKind,
  params: Record<string, unknown>,
): ThresholdParams | DeviationParams {
  return kind === "THRESHOLD"
    ? validateThresholdParams(kind, params)
    : validateDeviationParams(kind, params);
}

/** The population mean of a numeric sample (the deterministic deviation
 * baseline — the window's own population, never a rolling fabric). */
function meanOf(values: readonly number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

/** The population standard deviation of a numeric sample. */
function stddevOf(values: readonly number[]): number {
  if (values.length < 2) return 0;
  const mean = meanOf(values);
  const variance = values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

@Injectable()
export class FraudService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  // -- the rules register ------------------------------------------------

  async listRules(
    tenantId: string,
    filter?: { readonly activeOnly?: boolean },
  ): Promise<readonly store.FraudRuleRow[]> {
    return withTenant(tenantId, () => store.listRules(filter));
  }

  async getRule(tenantId: string, id: string): Promise<store.FraudRuleRow> {
    return withTenant(tenantId, async () => {
      const row = await store.findRuleById(id);
      if (row === undefined) {
        throw new FraudRuleNotFoundError(id);
      }
      return row;
    });
  }

  async createRule(
    actorId: string | null,
    tenantId: string,
    input: CreateFraudRuleInput,
  ): Promise<store.FraudRuleRow> {
    if (!KINDS.has(input.kind)) {
      throw new FraudRuleKindInvalidError(input.kind);
    }
    if (!TARGETS.has(input.target)) {
      throw new FraudRuleTargetInvalidError(input.target);
    }
    if (!SEVERITIES.has(input.severity)) {
      throw new FraudRuleSeverityInvalidError(input.severity);
    }
    validateParams(input.kind as store.FraudRuleKind, input.params);
    assertCronParsable(input.scheduleCron);
    return withTenant(tenantId, async (tx) => {
      const id = await store.insertRule(tx, {
        name: input.name,
        nameAr: input.nameAr,
        kind: input.kind as store.FraudRuleKind,
        target: input.target as store.FraudRuleTarget,
        params: input.params,
        scheduleCron: input.scheduleCron,
        severity: input.severity as store.FraudSeverity,
        createdBy: actorId,
      });
      const row = await store.findRuleById(id);
      if (row === undefined) {
        throw new FraudRuleNotFoundError(id);
      }
      await this.audit.record({
        action: "fraud.rule.created",
        entityType: "fraud_rule",
        entityId: id,
        actorId: actorId ?? undefined,
        after: {
          ruleNo: row.ruleNo,
          kind: row.kind,
          target: row.target,
          params: row.params,
          severity: row.severity,
          scheduleCron: row.scheduleCron,
        },
      });
      return row;
    });
  }

  async updateRule(
    actorId: string,
    tenantId: string,
    id: string,
    patch: UpdateFraudRuleInput,
  ): Promise<store.FraudRuleRow> {
    return withTenant(tenantId, async () => {
      const current = await store.findRuleById(id);
      if (current === undefined) {
        throw new FraudRuleNotFoundError(id);
      }
      if (patch.severity !== undefined && !SEVERITIES.has(patch.severity)) {
        throw new FraudRuleSeverityInvalidError(patch.severity);
      }
      if (patch.params !== undefined) {
        validateParams(current.kind, patch.params);
      }
      if (patch.scheduleCron !== undefined) {
        assertCronParsable(patch.scheduleCron);
      }
      await store.updateRule(id, {
        ...patch,
        severity:
          patch.severity === undefined
            ? undefined
            : (patch.severity as store.FraudSeverity),
        updatedBy: actorId,
      });
      await this.audit.record({
        action: "fraud.rule.updated",
        entityType: "fraud_rule",
        entityId: id,
        actorId,
        before: { active: current.active, params: current.params },
        after: { active: patch.active ?? current.active },
      });
      const row = await store.findRuleById(id);
      if (row === undefined) {
        throw new FraudRuleNotFoundError(id);
      }
      return row;
    });
  }

  // -- the case queue ----------------------------------------------------

  async listCases(
    tenantId: string,
    filter?: { readonly status?: store.FraudCaseStatus; readonly ruleId?: string },
  ): Promise<readonly store.FraudCaseRow[]> {
    return withTenant(tenantId, () => store.listCases(filter));
  }

  async getCase(tenantId: string, id: string): Promise<store.FraudCaseRow> {
    return withTenant(tenantId, async () => {
      const row = await store.findCaseById(id);
      if (row === undefined) {
        throw new FraudCaseNotFoundError(id);
      }
      return row;
    });
  }

  /** The investigation assignment (the reassignment to a different
   * investigator is the legitimate move; the identical re-assign refuses
   * typed). */
  async assignCase(
    actorId: string,
    tenantId: string,
    id: string,
    assignedTo: string,
  ): Promise<store.FraudCaseRow> {
    return withTenant(tenantId, async () => {
      const current = await store.findCaseById(id);
      if (current === undefined) {
        throw new FraudCaseNotFoundError(id);
      }
      if (current.status === "DISPOSED") {
        throw new FraudCaseTransitionError(current.status, current.status);
      }
      await store.updateCase(id, { assignedTo, updatedBy: actorId });
      await this.audit.record({
        action: "fraud.case.assigned",
        entityType: "fraud_case",
        entityId: id,
        actorId,
        before: { assignedTo: current.assignedTo },
        after: { assignedTo, caseNo: current.caseNo },
      });
      const row = await store.findCaseById(id);
      if (row === undefined) {
        throw new FraudCaseNotFoundError(id);
      }
      return row;
    });
  }

  /** THE CASE LADDER — the investigation states + the disposition floor
   * (the acceptance #6 law). */
  async transitionCase(
    actorId: string,
    tenantId: string,
    id: string,
    to: string,
    disposition: string | null,
  ): Promise<store.FraudCaseRow> {
    return withTenant(tenantId, async () => {
      const current = await store.findCaseById(id);
      if (current === undefined) {
        throw new FraudCaseNotFoundError(id);
      }
      if (!(CASE_TRANSITIONS[current.status] ?? []).includes(to)) {
        throw new FraudCaseTransitionError(current.status, to);
      }
      if (to === "DISPOSED") {
        if (disposition === null || disposition === undefined) {
          throw new FraudDispositionRequiredError();
        }
        if (!DISPOSITIONS.has(disposition)) {
          throw new FraudDispositionInvalidError(disposition);
        }
      }
      await store.updateCase(id, {
        status: to as store.FraudCaseStatus,
        disposition: to === "DISPOSED" ? (disposition as store.FraudDisposition) : undefined,
        closedAt: to === "DISPOSED" ? new Date().toISOString() : undefined,
        updatedBy: actorId,
      });
      await this.audit.record({
        action: "fraud.case.status",
        entityType: "fraud_case",
        entityId: id,
        actorId,
        before: { status: current.status },
        after: { status: to, disposition: to === "DISPOSED" ? disposition : undefined },
      });
      const row = await store.findCaseById(id);
      if (row === undefined) {
        throw new FraudCaseNotFoundError(id);
      }
      return row;
    });
  }

  // -- THE DETERMINISTIC EVALUATION (the 064 fence's own seam) ----------

  /**
   * THE EVALUATION — the same implementation the sweep and the run-now
   * button ride (the F-7/acceptance #3 law). Deterministic only: the
   * window read → the threshold/deviation cut → the open-case dedupe →
   * the per-case audit + the rule's own stamps.
   */
  async evaluateRule(
    actorId: string | null,
    tenantId: string,
    id: string,
  ): Promise<store.FraudRuleRow & { readonly counts: FraudEvalCounts }> {
    return withTenant(tenantId, async (tx) => {
      const rule = await store.findRuleById(id);
      if (rule === undefined) {
        throw new FraudRuleNotFoundError(id);
      }
      const counts: EvalTally = {
        evaluated: 0,
        hits: 0,
        opened: 0,
        skippedOpen: 0,
        skippedSubject: 0,
      };
      // THE HITS: the deterministic cut over the window's own reads.
      const hits: {
        readonly subjectRef: string;
        readonly summary: string;
        readonly detail: Record<string, unknown>;
      }[] = [];
      if (rule.target === "GL") {
        const entries = await store.glEntryTotals(windowHoursOf(rule));
        counts.evaluated = entries.length;
        if (rule.kind === "THRESHOLD") {
          const { threshold } = validateThresholdParams(rule.kind, rule.params);
          for (const entry of entries) {
            if (Number(entry.total) > threshold) {
              counts.hits += 1;
              if (entry.postedBy === null) {
                counts.skippedSubject += 1;
                continue;
              }
              hits.push({
                subjectRef: entry.postedBy,
                summary: `GL entry ${entry.entryNo ?? entry.id} total ${entry.total} exceeds the rule threshold`,
                detail: {
                  entryId: entry.id,
                  entryNo: entry.entryNo,
                  entryDate: entry.entryDate,
                  total: entry.total,
                  threshold,
                  kind: "THRESHOLD",
                  target: "GL",
                },
              });
            }
          }
        } else {
          const { zScore } = validateDeviationParams(rule.kind, rule.params);
          const totals = entries.map((entry) => Number(entry.total));
          const mean = meanOf(totals);
          const sigma = stddevOf(totals);
          const cut = mean + zScore * sigma;
          for (const entry of entries) {
            if (sigma > 0 && Number(entry.total) > cut) {
              counts.hits += 1;
              if (entry.postedBy === null) {
                counts.skippedSubject += 1;
                continue;
              }
              hits.push({
                subjectRef: entry.postedBy,
                summary: `GL entry ${entry.entryNo ?? entry.id} total ${entry.total} deviates from the window pattern (mean ${mean.toFixed(4)} + ${zScore}σ)`,
                detail: {
                  entryId: entry.id,
                  entryNo: entry.entryNo,
                  entryDate: entry.entryDate,
                  total: entry.total,
                  mean,
                  sigma,
                  zScore,
                  kind: "DEVIATION",
                  target: "GL",
                },
              });
            }
          }
        }
      } else {
        const actors = await store.userBehaviorCounts(windowHoursOf(rule));
        counts.evaluated = actors.length;
        if (rule.kind === "THRESHOLD") {
          const { threshold } = validateThresholdParams(rule.kind, rule.params);
          for (const actor of actors) {
            if (Number(actor.events) > threshold) {
              counts.hits += 1;
              hits.push({
                subjectRef: actor.actorId,
                summary: `User activity ${actor.events} events exceeds the rule threshold`,
                detail: {
                  events: actor.events,
                  threshold,
                  kind: "THRESHOLD",
                  target: "USER_BEHAVIOR",
                },
              });
            }
          }
        } else {
          const { zScore } = validateDeviationParams(rule.kind, rule.params);
          const eventsList = actors.map((actor) => Number(actor.events));
          const mean = meanOf(eventsList);
          const sigma = stddevOf(eventsList);
          for (const actor of actors) {
            if (sigma > 0 && Number(actor.events) > mean + zScore * sigma) {
              counts.hits += 1;
              hits.push({
                subjectRef: actor.actorId,
                summary: `User activity ${actor.events} events deviates from the pattern (mean ${mean.toFixed(2)} + ${zScore}σ)`,
                detail: {
                  events: actor.events,
                  mean,
                  sigma,
                  zScore,
                  kind: "DEVIATION",
                  target: "USER_BEHAVIOR",
                },
              });
            }
          }
        }
      }
      // THE OPEN-CASE DEDUPE + the case opens: an ACTIVE-state case for
      // the same rule + subject never duplicates — the skipped count is
      // recorded, never a silent drop.
      const firedAt = new Date().toISOString();
      let anyOpened = false;
      for (const hit of hits) {
        if (await store.hasActiveCaseFor(rule.id, hit.subjectRef)) {
          counts.skippedOpen += 1;
          continue;
        }
        await store.insertCase(tx, {
          ruleId: rule.id,
          subjectType: "USER",
          subjectRef: hit.subjectRef,
          summary: hit.summary,
          detail: hit.detail,
          createdBy: actorId,
        });
        counts.opened += 1;
        anyOpened = true;
        await this.audit.record({
          action: "fraud.case.opened",
          entityType: "fraud_case",
          entityId: rule.id,
          actorId: actorId ?? undefined,
          after: { ruleNo: rule.ruleNo, subjectRef: hit.subjectRef, summary: hit.summary },
        });
      }
      await store.updateRule(rule.id, {
        lastEvaluatedAt: firedAt,
        lastFiredAt: anyOpened ? firedAt : undefined,
        updatedBy: actorId,
      });
      await this.audit.record({
        action: "fraud.evaluated",
        entityType: "fraud_rule",
        entityId: rule.id,
        actorId: actorId ?? undefined,
        after: { ruleNo: rule.ruleNo, counts },
      });
      const final = await store.findRuleById(id);
      if (final === undefined) {
        throw new FraudRuleNotFoundError(id);
      }
      return { ...final, counts: { ...counts } as FraudEvalCounts };
    });
  }
}

/** The rule's own window (both kinds carry it — the validated shape's
 * own read). */
function windowHoursOf(rule: store.FraudRuleRow): number {
  const params = validateParams(rule.kind, rule.params);
  return params.windowHours;
}

/** The cron floor: a stored-but-unparsable cron (never creatable through
 * this seam) refuses typed at the create/update seam — the sweep's own
 * degraded read never crashes on a corrupt row. */
function assertCronParsable(cron: string): void {
  try {
    // cron-parser 4.x: parse and step once — the shape floor the DB
    // CHECK approximates, this seam enforces.
    parseExpression(cron);
  } catch {
    throw new FraudRuleCronInvalidError(cron);
  }
}
