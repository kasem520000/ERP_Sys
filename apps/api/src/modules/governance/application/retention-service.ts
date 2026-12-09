import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import { withTenant } from "../../../infra/db/tenant-context";
import { erasedNamePlaceholder } from "../domain/erasure";
import {
  RetentionActionInvalidError,
  RetentionClassInvalidError,
  RetentionLegalHoldError,
  RetentionPeriodInvalidError,
  RetentionPolicyExistsError,
  RetentionPolicyNotFoundError,
  RetentionReasonRequiredError,
} from "../domain/retention-errors";
import * as store from "../infrastructure/retention.store";
import * as dsrStore from "../infrastructure/dsr.store";

/**
 * PHASE-058 (W-142 — T-10, CR-28/G-03, dated 2026-12-09): THE RETENTION
 * SERVICE — the retention law's own lifecycle (D-13, the master plan's
 * settled reading — INV-042, the phase's highest-consequence risk, at
 * the seam):
 *
 * - THE CLOSED CLASS CATALOG: `partner_contact` | `employee` (the
 *   tenant-scoped PII registers) — BOTH journal-bearing → BOTH pinned
 *   to ANONYMIZE at the validation seam (a PURGE policy refuses TYPED —
 *   INV-042's first floor; the shipped platform carries ZERO
 *   hard-delete retention actions, the conservative reading of the
 *   journal-bearing law).
 *
 * - THE PERIOD: the retention window — the rows whose updated_at falls
 *   older than the policy's own period (the PG calendar interval; an
 *   anonymized row bumps updated_at so a scrubbed row is never
 *   re-scrubbed — the self-stabilizing window).
 *
 * - THE DRY-RUN FIRST (the phase doc §7's own mitigation): the preview
 *   counts (eligible · held · would-anonymize) recorded on the policy
 *   row (last_dry_run_at + last_dry_run_counts) + audited
 *   (`retention.previewed`) — the tenant SEES what would happen before
 *   any automation runs.
 *
 * - THE EXECUTION (the audited run): the eligible rows, the held
 *   subjects SKIPPED (the DSR register's own legal-hold rows — a
 *   legally-held subject is NEVER touched by the retention job, the
 *   acceptance #5 law), the rest anonymized through THE SAME DSR-store
 *   writers + the SHARED erasure placeholders (ONE anonymization law,
 *   never two — a retention-scrubbed row and a DSR-scrubbed row are
 *   indistinguishable); the counts recorded (last_run_at +
 *   last_run_counts) + audited (`retention.run` with the counts +
 *   `retention.anonymized` per subject).
 *
 * - THE LEGAL-HOLD OVERRIDE (INV-042's supremacy): a held policy's
 *   execution is BLOCKED — both actions — and the block is RECORDED
 *   (the `retention.blocked` audit event commits in its own UoW; the
 *   typed refusal renders AFTER the commit — the recorded block
 *   survives it, the DSR erase-blocked pattern verbatim).
 *
 * - THE JOURNAL-BEARING LAW (INV-042's letter, binding): the rows
 *   SURVIVE — only the PII scrubs; the employee's basic_salary + the
 *   payroll lines stay VERBATIM (the postings + the balances survive);
 *   the retention never touches the posting engine, the GL, or any
 *   journal-bearing register's columns.
 *
 * This service NEVER posts (ledger-free by design — the register gates
 * and records erasure policy, it never journals; the red line §6.3).
 */

/** The closed retention-class catalog (the retention-eligible classes —
 * both tenant-scoped PII registers, both journal-bearing, both pinned
 * to ANONYMIZE — INV-042's validation seam). */
export const RETENTION_CLASSES = {
  partner_contact: { subjectType: "PARTNER_CONTACT" as const },
  employee: { subjectType: "EMPLOYEE" as const },
} as const;

export type RetentionClass = keyof typeof RETENTION_CLASSES;

const RETENTION_PERIOD_MAX_MONTHS = 1200;

export interface CreatePolicyInput {
  readonly entityClass: string;
  readonly periodMonths: number;
  readonly action: "ANONYMIZE" | "PURGE";
  readonly notes: string | null;
}

/** The run's counts (the frozen evidence recorded on the policy row). */
export interface RetentionCounts {
  readonly eligible: number;
  readonly heldSkipped: number;
  readonly anonymized: number;
  readonly [key: string]: unknown;
}

@Injectable()
export class RetentionService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  async list(tenantId: string): Promise<readonly store.RetentionPolicyRow[]> {
    return withTenant(tenantId, () => store.listPolicies());
  }

  async get(tenantId: string, id: string): Promise<store.RetentionPolicyRow> {
    return withTenant(tenantId, async () => {
      const row = await store.findPolicyById(id);
      if (row === undefined) {
        throw new RetentionPolicyNotFoundError(id);
      }
      return row;
    });
  }

  /** THE POLICY CREATE — the INV-042 validation seam (the journal-bearing
   * classes are pinned to ANONYMIZE; PURGE refuses TYPED). */
  async create(
    actorId: string | null,
    tenantId: string,
    input: CreatePolicyInput,
  ): Promise<store.RetentionPolicyRow> {
    if (!Object.prototype.hasOwnProperty.call(RETENTION_CLASSES, input.entityClass)) {
      throw new RetentionClassInvalidError(input.entityClass);
    }
    // INV-042's FIRST FLOOR: every shipped class is journal-bearing —
    // only ANONYMIZE is legal (the typed refusal precedes the DB CHECK;
    // the platform carries ZERO hard-delete retention actions).
    if (input.action !== "ANONYMIZE") {
      throw new RetentionActionInvalidError(input.entityClass, input.action);
    }
    if (
      !Number.isInteger(input.periodMonths) ||
      input.periodMonths < 1 ||
      input.periodMonths > RETENTION_PERIOD_MAX_MONTHS
    ) {
      throw new RetentionPeriodInvalidError();
    }
    return withTenant(tenantId, async (tx) => {
      // The one-policy-per-class floor (the unique's service-side face —
      // the incumbent's own number rides the refusal).
      const incumbent = await store.findPolicyByClass(input.entityClass);
      if (incumbent !== undefined) {
        throw new RetentionPolicyExistsError(input.entityClass, incumbent.policyNo);
      }
      const id = await store.insertPolicy(tx, {
        entityClass: input.entityClass,
        periodMonths: input.periodMonths,
        action: input.action,
        notes: input.notes,
        createdBy: actorId,
      });
      const row = await store.findPolicyById(id);
      if (row === undefined) {
        throw new RetentionPolicyNotFoundError(id);
      }
      await this.audit.record({
        action: "retention.created",
        entityType: "retention_policy",
        entityId: id,
        actorId: actorId ?? undefined,
        after: {
          policyNo: row.policyNo,
          entityClass: row.entityClass,
          periodMonths: row.periodMonths,
          action: row.action,
        },
      });
      return row;
    });
  }

  /** The policy's own PATCH (period · notes — the window is the tenant's
   * own act; the class/action are immutable — a class change would be a
   * different policy, an action change re-opens the INV-042 floor). */
  async update(
    actorId: string | null,
    tenantId: string,
    id: string,
    patch: { readonly periodMonths?: number; readonly notes?: string | null },
  ): Promise<store.RetentionPolicyRow> {
    if (
      patch.periodMonths !== undefined &&
      (!Number.isInteger(patch.periodMonths) ||
        patch.periodMonths < 1 ||
        patch.periodMonths > RETENTION_PERIOD_MAX_MONTHS)
    ) {
      throw new RetentionPeriodInvalidError();
    }
    return withTenant(tenantId, async () => {
      const current = await store.findPolicyById(id);
      if (current === undefined) {
        throw new RetentionPolicyNotFoundError(id);
      }
      await store.updatePolicy(id, {
        periodMonths: patch.periodMonths,
        notes: patch.notes,
        updatedBy: actorId,
      });
      await this.audit.record({
        action: "retention.updated",
        entityType: "retention_policy",
        entityId: id,
        actorId: actorId ?? undefined,
        before: { periodMonths: current.periodMonths },
        after: { periodMonths: patch.periodMonths ?? current.periodMonths },
      });
      const row = await store.findPolicyById(id);
      if (row === undefined) {
        throw new RetentionPolicyNotFoundError(id);
      }
      return row;
    });
  }

  /** The active ladder (the honest terminal — a policy is SUSPENDED,
   * never dropped). */
  async setActive(
    actorId: string,
    tenantId: string,
    id: string,
    active: boolean,
  ): Promise<store.RetentionPolicyRow> {
    return withTenant(tenantId, async () => {
      const row = await store.findPolicyById(id);
      if (row === undefined) {
        throw new RetentionPolicyNotFoundError(id);
      }
      await store.updatePolicy(id, { active, updatedBy: actorId });
      await this.audit.record({
        action: active ? "retention.activated" : "retention.suspended",
        entityType: "retention_policy",
        entityId: id,
        actorId,
        after: { policyNo: row.policyNo, active },
      });
      const final = await store.findPolicyById(id);
      if (final === undefined) {
        throw new RetentionPolicyNotFoundError(id);
      }
      return final;
    });
  }

  /** THE LEGAL-HOLD OVERRIDE — the reason is recorded, never a silent
   * flag flip. */
  async setLegalHold(
    actorId: string,
    tenantId: string,
    id: string,
    reason: string,
  ): Promise<store.RetentionPolicyRow> {
    return this.holdTransition(actorId, tenantId, id, true, reason);
  }

  async clearLegalHold(
    actorId: string,
    tenantId: string,
    id: string,
    reason: string,
  ): Promise<store.RetentionPolicyRow> {
    return this.holdTransition(actorId, tenantId, id, false, reason);
  }

  private async holdTransition(
    actorId: string,
    tenantId: string,
    id: string,
    hold: boolean,
    reason: string,
  ): Promise<store.RetentionPolicyRow> {
    if (reason.trim().length === 0) {
      throw new RetentionReasonRequiredError(hold ? "place the legal hold" : "clear the legal hold");
    }
    return withTenant(tenantId, async () => {
      const row = await store.findPolicyById(id);
      if (row === undefined) {
        throw new RetentionPolicyNotFoundError(id);
      }
      await store.updatePolicy(id, {
        legalHold: hold,
        notes: `${hold ? "LEGAL HOLD" : "LEGAL HOLD CLEARED"}: ${reason.trim()}`,
        updatedBy: actorId,
      });
      await this.audit.record({
        action: hold ? "retention.legal_hold.set" : "retention.legal_hold.cleared",
        entityType: "retention_policy",
        entityId: id,
        actorId,
        before: { legalHold: row.legalHold },
        after: { policyNo: row.policyNo, reason: reason.trim() },
      });
      const final = await store.findPolicyById(id);
      if (final === undefined) {
        throw new RetentionPolicyNotFoundError(id);
      }
      return final;
    });
  }

  /**
   * THE DRY RUN (the preview counts — the phase doc §7's own
   * mitigation): eligible · held · would-anonymize, recorded on the
   * policy row + audited. The tenant SEES what would happen before any
   * automation runs.
   */
  async dryRun(
    actorId: string | null,
    tenantId: string,
    id: string,
  ): Promise<store.RetentionPolicyRow & { readonly counts: RetentionCounts }> {
    return withTenant(tenantId, async () => {
      const row = await this.requirePolicy(id);
      const counts = await this.countEligible(row);
      await store.updatePolicy(id, {
        lastDryRunAt: new Date().toISOString(),
        lastDryRunCounts: counts,
        updatedBy: actorId,
      });
      await this.audit.record({
        action: "retention.previewed",
        entityType: "retention_policy",
        entityId: id,
        actorId: actorId ?? undefined,
        after: { policyNo: row.policyNo, counts },
      });
      const final = await store.findPolicyById(id);
      if (final === undefined) {
        throw new RetentionPolicyNotFoundError(id);
      }
      return { ...final, counts };
    });
  }

  /**
   * THE EXECUTION (the audited run — the sweep and the run-now button
   * ride the SAME implementation, the F-7/acceptance #3 class): the
   * held policy blocks typed (the block RECORDED in its own committed
   * UoW — the refusal renders after); the eligible rows, the held
   * subjects SKIPPED, the rest anonymized through THE SAME DSR-store
   * writers (INV-042: the rows survive, the postings + the balances
   * stay verbatim, only the PII scrubs).
   */
  async run(
    actorId: string | null,
    tenantId: string,
    id: string,
  ): Promise<store.RetentionPolicyRow & { readonly counts: RetentionCounts }> {
    // Pass 1: the legal-hold probe + the recorded block — its own
    // committed UoW (the block record SURVIVES the typed refusal).
    const probe = await withTenant(tenantId, async () => {
      const row = await store.findPolicyById(id);
      if (row === undefined) {
        throw new RetentionPolicyNotFoundError(id);
      }
      if (row.legalHold) {
        await this.audit.record({
          action: "retention.blocked",
          entityType: "retention_policy",
          entityId: id,
          actorId: actorId ?? undefined,
          after: { policyNo: row.policyNo, legalHold: true },
        });
        return { blocked: true as const, policyNo: row.policyNo };
      }
      return { blocked: false as const };
    });
    if (probe.blocked) {
      throw new RetentionLegalHoldError(probe.policyNo);
    }
    // Pass 2: the execution itself.
    return withTenant(tenantId, async () => {
      const row = await this.requirePolicy(id);
      const held = new Set(await store.heldSubjectRefs(row.entityClass));
      const eligible = await store.eligibleSubjectIds(row.entityClass, row.periodMonths);
      const toAnonymize = eligible.filter((subjectRef) => !held.has(subjectRef));
      const erasedAt = new Date().toISOString();
      for (const subjectRef of toAnonymize) {
        // THE SAME DSR-STORE WRITERS + the SHARED erasure placeholders —
        // one anonymization law, never two (a retention-scrubbed row
        // and a DSR-scrubbed row are indistinguishable).
        if (row.entityClass === "partner_contact") {
          await dsrStore.anonymizePartnerContact(subjectRef, erasedNamePlaceholder(subjectRef));
        } else {
          await dsrStore.anonymizeEmployee(subjectRef, erasedNamePlaceholder(subjectRef));
        }
        await this.audit.record({
          action: "retention.anonymized",
          entityType: "retention_policy",
          entityId: id,
          actorId: actorId ?? undefined,
          after: { subjectType: RETENTION_CLASSES[row.entityClass as RetentionClass].subjectType, subjectRef, erasedAt },
        });
      }
      const finalCounts: RetentionCounts = {
        eligible: eligible.length,
        heldSkipped: held.size,
        anonymized: toAnonymize.length,
      };
      await store.updatePolicy(id, {
        lastRunAt: erasedAt,
        lastRunCounts: finalCounts,
        updatedBy: actorId,
      });
      await this.audit.record({
        action: "retention.run",
        entityType: "retention_policy",
        entityId: id,
        actorId: actorId ?? undefined,
        after: { policyNo: row.policyNo, counts: finalCounts },
      });
      const final = await store.findPolicyById(id);
      if (final === undefined) {
        throw new RetentionPolicyNotFoundError(id);
      }
      return { ...final, counts: finalCounts };
    });
  }

  // -- the internals ------------------------------------------------------

  private async requirePolicy(id: string): Promise<store.RetentionPolicyRow> {
    const row = await store.findPolicyById(id);
    if (row === undefined) {
      throw new RetentionPolicyNotFoundError(id);
    }
    return row;
  }

  private async countEligible(
    row: store.RetentionPolicyRow,
  ): Promise<RetentionCounts> {
    const held = new Set(await store.heldSubjectRefs(row.entityClass));
    const eligible = await store.eligibleSubjectIds(row.entityClass, row.periodMonths);
    return {
      eligible: eligible.length,
      heldSkipped: eligible.filter((subjectRef) => held.has(subjectRef)).length,
      anonymized: eligible.filter((subjectRef) => !held.has(subjectRef)).length,
    };
  }
}
