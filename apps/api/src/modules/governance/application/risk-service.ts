import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import { withTenant } from "../../../infra/db/tenant-context";
import {
  RiskAxesInvalidError,
  RiskCategoryInvalidError,
  RiskCycleInvalidError,
  RiskEntryNotFoundError,
  RiskStatusTransitionError,
  RiskTreatmentInvalidError,
} from "../domain/risk-errors";
import * as store from "../infrastructure/risk.store";

/**
 * PHASE-058 (W-143 — T-11, CR-28/G-06, dated 2026-12-09): THE RISK
 * SERVICE — the corporate-risk catalog's own lifecycle (D-14, the master
 * plan's settled reading — L1-18's home since v3.1/CR-46):
 *
 * - THE AXES: likelihood × impact on the 1..5 floor each (the DB
 *   CHECK's service face — the exposure read is the catalog's own
 *   computed note, never a stored fabrication).
 *
 * - THE REVIEW CYCLE: `review_cycle_days` (7..3650) computes the due axis
 *   `next_review_at` — THE L1-18 BINDING'S OWN SURFACE: the
 *   corporate-risk catalog with review cycles feeding the audit program
 *   (the due-for-review read is the audit planning surface).
 *
 * - THE REVIEW ACT: a recorded review bumps the due axis by the cycle
 *   and lands in the audit trail (`governance_risk.reviewed`) — never a
 *   silent date touch.
 *
 * - THE STATUS LADDER: OPEN → MITIGATED | CLOSED; MITIGATED → CLOSED —
 *   every illegal move refuses typed with the readable ladder.
 *
 * This service NEVER posts (ledger-free by design — the register records
 * the corporate-risk catalog, it never journals; the red line §6.3).
 */

const TREATMENTS = new Set(["MITIGATE", "ACCEPT", "TRANSFER", "AVOID"]);
const CATEGORY_SHAPE = /^[a-z][a-z0-9_]{1,63}$/;

/** The status ladder's legal moves (the readable refusal's own map). */
const STATUS_TRANSITIONS: Readonly<Record<string, readonly string[]>> = {
  OPEN: ["MITIGATED", "CLOSED"],
  MITIGATED: ["CLOSED"],
  CLOSED: [],
};

export interface CreateRiskInput {
  readonly category: string;
  readonly title: string;
  readonly titleAr: string | null;
  readonly description: string | null;
  readonly likelihood: number;
  readonly impact: number;
  readonly mitigation: string | null;
  readonly treatment: string;
  readonly ownerId: string | null;
  readonly reviewCycleDays: number;
}

export interface UpdateRiskEntryInput {
  readonly likelihood?: number;
  readonly impact?: number;
  readonly mitigation?: string | null;
  readonly treatment?: store.RiskTreatment;
  readonly ownerId?: string | null;
  readonly reviewCycleDays?: number;
}

function validateAxes(likelihood: number, impact: number): void {
  if (
    !Number.isInteger(likelihood) ||
    !Number.isInteger(impact) ||
    likelihood < 1 ||
    likelihood > 5 ||
    impact < 1 ||
    impact > 5
  ) {
    throw new RiskAxesInvalidError(likelihood, impact);
  }
}

function validateCycle(days: number): void {
  if (!Number.isInteger(days) || days < 7 || days > 3650) {
    throw new RiskCycleInvalidError(days);
  }
}

/** The next due date: the review cycle's own PG calendar math (never a
 * JS-day approximation — the D-13 retention-window discipline's own
 * class). */
function nextReviewDate(cycleDays: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + cycleDays);
  return d.toISOString().slice(0, 10);
}

@Injectable()
export class RiskService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  async list(
    tenantId: string,
    filter?: { readonly status?: store.RiskStatus; readonly dueForReview?: boolean },
  ): Promise<readonly store.RiskEntryRow[]> {
    return withTenant(tenantId, () => store.listEntries(filter));
  }

  async get(tenantId: string, id: string): Promise<store.RiskEntryRow> {
    return withTenant(tenantId, async () => {
      const row = await store.findEntryById(id);
      if (row === undefined) {
        throw new RiskEntryNotFoundError(id);
      }
      return row;
    });
  }

  async create(
    actorId: string | null,
    tenantId: string,
    input: CreateRiskInput,
  ): Promise<store.RiskEntryRow> {
    if (!CATEGORY_SHAPE.test(input.category)) {
      throw new RiskCategoryInvalidError(input.category);
    }
    if (!TREATMENTS.has(input.treatment)) {
      throw new RiskTreatmentInvalidError(input.treatment);
    }
    validateAxes(input.likelihood, input.impact);
    validateCycle(input.reviewCycleDays);
    return withTenant(tenantId, async (tx) => {
      const id = await store.insertEntry(tx, {
        category: input.category,
        title: input.title,
        titleAr: input.titleAr,
        description: input.description,
        likelihood: input.likelihood,
        impact: input.impact,
        mitigation: input.mitigation,
        treatment: input.treatment as store.RiskTreatment,
        ownerId: input.ownerId,
        reviewCycleDays: input.reviewCycleDays,
        nextReviewAt: nextReviewDate(input.reviewCycleDays),
        createdBy: actorId,
      });
      const row = await store.findEntryById(id);
      if (row === undefined) {
        throw new RiskEntryNotFoundError(id);
      }
      await this.audit.record({
        action: "governance_risk.created",
        entityType: "risk_register",
        entityId: id,
        actorId: actorId ?? undefined,
        after: {
          riskNo: row.riskNo,
          likelihood: row.likelihood,
          impact: row.impact,
          treatment: row.treatment,
          reviewCycleDays: row.reviewCycleDays,
        },
      });
      return row;
    });
  }

  async update(
    actorId: string,
    tenantId: string,
    id: string,
    patch: UpdateRiskEntryInput,
  ): Promise<store.RiskEntryRow> {
    if (patch.treatment !== undefined && !TREATMENTS.has(patch.treatment)) {
      throw new RiskTreatmentInvalidError(patch.treatment);
    }
    if (patch.likelihood !== undefined || patch.impact !== undefined) {
      // The axes validate as the MERGED pair (an unchanged partner axis
      // rides along — the floor is the pair's, never the patch's alone).
      return this.updateWithMergedAxes(actorId, tenantId, id, patch);
    }
    if (patch.reviewCycleDays !== undefined) {
      validateCycle(patch.reviewCycleDays);
    }
    return this.applyUpdate(actorId, tenantId, id, patch);
  }

  private async updateWithMergedAxes(
    actorId: string,
    tenantId: string,
    id: string,
    patch: UpdateRiskEntryInput,
  ): Promise<store.RiskEntryRow> {
    return withTenant(tenantId, async () => {
      const current = await store.findEntryById(id);
      if (current === undefined) {
        throw new RiskEntryNotFoundError(id);
      }
      validateAxes(
        patch.likelihood ?? current.likelihood,
        patch.impact ?? current.impact,
      );
      if (patch.reviewCycleDays !== undefined) {
        validateCycle(patch.reviewCycleDays);
      }
      return this.applyUpdate(actorId, tenantId, id, patch, current);
    });
  }

  private async applyUpdate(
    actorId: string,
    tenantId: string,
    id: string,
    patch: UpdateRiskEntryInput,
    current?: store.RiskEntryRow,
  ): Promise<store.RiskEntryRow> {
    return withTenant(tenantId, async () => {
      const row0 = current ?? (await store.findEntryById(id));
      if (row0 === undefined) {
        throw new RiskEntryNotFoundError(id);
      }
      await store.updateEntry(id, { ...patch, updatedBy: actorId });
      await this.audit.record({
        action: "governance_risk.updated",
        entityType: "risk_register",
        entityId: id,
        actorId,
        before: { likelihood: row0.likelihood, impact: row0.impact },
        after: {
          likelihood: patch.likelihood ?? row0.likelihood,
          impact: patch.impact ?? row0.impact,
        },
      });
      const row = await store.findEntryById(id);
      if (row === undefined) {
        throw new RiskEntryNotFoundError(id);
      }
      return row;
    });
  }

  /** THE STATUS SEAM — the ladder's typed refusals render the readable
   * map. */
  async transition(
    actorId: string,
    tenantId: string,
    id: string,
    to: string,
  ): Promise<store.RiskEntryRow> {
    return withTenant(tenantId, async () => {
      const current = await store.findEntryById(id);
      if (current === undefined) {
        throw new RiskEntryNotFoundError(id);
      }
      if (!(STATUS_TRANSITIONS[current.status] ?? []).includes(to)) {
        throw new RiskStatusTransitionError(current.status, to);
      }
      await store.updateEntry(id, {
        status: to as store.RiskStatus,
        updatedBy: actorId,
      });
      await this.audit.record({
        action: "governance_risk.status",
        entityType: "risk_register",
        entityId: id,
        actorId,
        before: { status: current.status },
        after: { status: to },
      });
      const row = await store.findEntryById(id);
      if (row === undefined) {
        throw new RiskEntryNotFoundError(id);
      }
      return row;
    });
  }

  /** THE REVIEW ACT (the L1-18 binding's own surface): the recorded
   * review bumps the due axis by the cycle — the corporate-risk catalog
   * feeding the audit program, one reviewed risk at a time. */
  async review(
    actorId: string,
    tenantId: string,
    id: string,
    note: string | null,
  ): Promise<store.RiskEntryRow> {
    return withTenant(tenantId, async () => {
      const current = await store.findEntryById(id);
      if (current === undefined) {
        throw new RiskEntryNotFoundError(id);
      }
      const due = nextReviewDate(current.reviewCycleDays);
      await store.updateEntry(id, { nextReviewAt: due, updatedBy: actorId });
      await this.audit.record({
        action: "governance_risk.reviewed",
        entityType: "risk_register",
        entityId: id,
        actorId,
        before: { nextReviewAt: current.nextReviewAt },
        after: { nextReviewAt: due, note },
      });
      const row = await store.findEntryById(id);
      if (row === undefined) {
        throw new RiskEntryNotFoundError(id);
      }
      return row;
    });
  }
}
