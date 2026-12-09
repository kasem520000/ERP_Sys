import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import { withTenant } from "../../../infra/db/tenant-context";
import {
  findMembershipById,
  findRoleInTenant,
  updateMembershipRole,
} from "../../identity/api/identity";
import {
  SodAssignmentNotFoundError,
  SodConflictError,
  SodExceptionInvalidError,
  SodPairInvalidError,
  SodRoleNotFoundError,
  SodRoleShapeInvalidError,
  SodRuleExistsError,
  SodRuleNotFoundError,
  SodSeverityInvalidError,
} from "../domain/sod-errors";
import * as store from "../infrastructure/sod.store";

/**
 * PHASE-058 (W-144 — T-12, CR-28/G-10, dated 2026-12-09): THE SOD
 * SERVICE — the role-pair conflict matrix beyond SELF_APPROVAL_BLOCKED
 * (D-16, the master plan's settled reading, binding):
 *
 * - THE MATRIX: role-pair rules (role_a × role_b — the seeded role-key
 *   shape), severity (BLOCKING | WARNING — the BLOCKING rule refuses the
 *   grant typed, the WARNING rule renders but never blocks), the
 *   compensating-control notes, one rule per pair per tenant (the
 *   incumbent's own number rides the refusal); the pair is IMMUTABLE on
 *   the PATCH (a different pair is a different rule).
 *
 * - THE EXCEPTION APPROVAL PATH: the rule's own exceptions (approver +
 *   reason + expiry — a real user approves, the reason is recorded,
 *   never a silent flag); AN EXPIRED EXCEPTION AUTO-LAPSES at evaluation
 *   (the read never counts a lapsed entry — no cron, no mutation, the
 *   honest expiry); an exception is strictly future-dated at creation.
 *
 * - THE EVALUATION AT ROLE-GRANT TIME (the users-service assignment
 *   seam — the acceptance #7 law): the assignment act itself rides this
 *   service (the membership role change through the identity module's
 *   OWN exported api surface — the tenancy registration precedent; the
 *   cross-module table access law honored); the transition pair (the
 *   member's incumbent role × the new role) probes the ACTIVE matrix —
 *   a BLOCKING pair with no unexpired exception REFUSES TYPED with the
 *   readable explanation (the rule's own name + both roles + the
 *   compensating control + the exception path) and THE BLOCK IS
 *   RECORDED (the sod.grant_blocked audit event commits in its own UoW —
 *   the typed refusal renders after, the retention-blocked pattern
 *   verbatim); a WARNING pair lands with the sod.warning recorded; an
 *   unexpired exception carries the grant (the exception's approver +
 *   reason + expiry ride the audit trail).
 *
 * - THE EXCEPTION NEVER WEAKENS THE SHIPPED §4 MATRIX ROWS: the
 *   create≠approve≠post permission laws (AUTHORIZATION_MATRIX §4) are
 *   untouched — this register adds the organizational role-pair matrix,
 *   never a bypass of the shipped permission floors.
 *
 * This service NEVER posts (ledger-free by design — the register gates
 * role assignments, it never journals; the red line §6.3).
 */

const ROLE_KEY_SHAPE = /^[a-z][a-z0-9_]{1,63}$/;
const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface CreateSodRuleInput {
  readonly name: string;
  readonly nameAr: string | null;
  readonly roleA: string;
  readonly roleB: string;
  readonly severity: string;
  readonly description: string | null;
  readonly compensatingControl: string | null;
}

export interface UpdateSodRulePatch {
  readonly name?: string;
  readonly nameAr?: string | null;
  readonly description?: string | null;
  readonly compensatingControl?: string | null;
  readonly severity?: string;
  readonly active?: boolean;
}

export interface AddSodExceptionInput {
  readonly approverId: string;
  readonly reason: string;
  readonly expiresAt: string;
}

/** The evaluation's own verdict (the readable explanation's carrier). */
export interface SodEvaluation {
  readonly blocked: boolean;
  readonly ruleNo: string | null;
  readonly severity: store.SodSeverity | null;
  readonly exceptionCarried: {
    readonly approverId: string;
    readonly reason: string;
    readonly expiresAt: string;
  } | null;
}

@Injectable()
export class SodService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  // -- the matrix (the tenant's own configurable rules) -------------------

  async listRules(tenantId: string): Promise<readonly store.SodRuleRow[]> {
    return withTenant(tenantId, () => store.listRules());
  }

  async getRule(tenantId: string, id: string): Promise<store.SodRuleRow> {
    return withTenant(tenantId, async () => {
      const row = await store.findRuleById(id);
      if (row === undefined) {
        throw new SodRuleNotFoundError(id);
      }
      return row;
    });
  }

  async createRule(
    actorId: string | null,
    tenantId: string,
    input: CreateSodRuleInput,
  ): Promise<store.SodRuleRow> {
    if (!ROLE_KEY_SHAPE.test(input.roleA)) {
      throw new SodRoleShapeInvalidError(input.roleA);
    }
    if (!ROLE_KEY_SHAPE.test(input.roleB)) {
      throw new SodRoleShapeInvalidError(input.roleB);
    }
    if (input.roleA === input.roleB) {
      throw new SodPairInvalidError(input.roleA);
    }
    if (input.severity !== "BLOCKING" && input.severity !== "WARNING") {
      throw new SodSeverityInvalidError(input.severity);
    }
    return withTenant(tenantId, async (tx) => {
      // The one-rule-per-pair floor (either ordering — the matrix is
      // symmetric; the incumbent's own number rides the refusal).
      const incumbent = await probePair(input.roleA, input.roleB);
      if (incumbent !== undefined) {
        throw new SodRuleExistsError(input.roleA, input.roleB, incumbent.ruleNo);
      }
      const id = await store.insertRule(tx, {
        name: input.name,
        nameAr: input.nameAr,
        roleA: input.roleA,
        roleB: input.roleB,
        severity: input.severity as store.SodSeverity,
        description: input.description,
        compensatingControl: input.compensatingControl,
        createdBy: actorId,
      });
      const row = await store.findRuleById(id);
      if (row === undefined) {
        throw new SodRuleNotFoundError(id);
      }
      await this.audit.record({
        action: "sod.rule.created",
        entityType: "sod_rule",
        entityId: id,
        actorId: actorId ?? undefined,
        after: {
          ruleNo: row.ruleNo,
          roleA: row.roleA,
          roleB: row.roleB,
          severity: row.severity,
        },
      });
      return row;
    });
  }

  async updateRule(
    actorId: string,
    tenantId: string,
    id: string,
    patch: UpdateSodRulePatch,
  ): Promise<store.SodRuleRow> {
    if (patch.severity !== undefined && patch.severity !== "BLOCKING" && patch.severity !== "WARNING") {
      throw new SodSeverityInvalidError(patch.severity);
    }
    return withTenant(tenantId, async () => {
      const current = await store.findRuleById(id);
      if (current === undefined) {
        throw new SodRuleNotFoundError(id);
      }
      await store.updateRule(id, {
        name: patch.name,
        nameAr: patch.nameAr,
        description: patch.description,
        compensatingControl: patch.compensatingControl,
        severity: patch.severity === undefined ? undefined : (patch.severity as store.SodSeverity),
        active: patch.active,
        updatedBy: actorId,
      });
      await this.audit.record({
        action: "sod.rule.updated",
        entityType: "sod_rule",
        entityId: id,
        actorId,
        before: { active: current.active, severity: current.severity },
        after: { active: patch.active ?? current.active, severity: patch.severity ?? current.severity },
      });
      const row = await store.findRuleById(id);
      if (row === undefined) {
        throw new SodRuleNotFoundError(id);
      }
      return row;
    });
  }

  /**
   * THE EXCEPTION APPROVAL PATH: the approver (a real user id), the
   * reason (recorded, never a silent flag), the expiry (strictly in the
   * future — a lapsed-on-arrival exception is a fabricated approval and
   * refuses typed). The entry appends to the rule's own exceptions; the
   * auto-lapse is the evaluation's own read (an expired entry never
   * counts).
   */
  async addException(
    actorId: string,
    tenantId: string,
    ruleId: string,
    input: AddSodExceptionInput,
  ): Promise<store.SodRuleRow> {
    if (!UUID_SHAPE.test(input.approverId)) {
      throw new SodExceptionInvalidError("the approver must be a real user id");
    }
    if (input.reason.trim().length === 0) {
      throw new SodExceptionInvalidError("a recorded reason is required (never a silent flag)");
    }
    const expiresAt = new Date(input.expiresAt);
    if (Number.isNaN(expiresAt.getTime())) {
      throw new SodExceptionInvalidError("the expiry must be a valid date");
    }
    if (expiresAt.getTime() <= Date.now()) {
      throw new SodExceptionInvalidError("the expiry must be strictly in the future (a lapsed-on-arrival exception is a fabricated approval)");
    }
    return withTenant(tenantId, async () => {
      const rule = await store.findRuleById(ruleId);
      if (rule === undefined) {
        throw new SodRuleNotFoundError(ruleId);
      }
      const entry: store.SodExceptionEntry = {
        approverId: input.approverId,
        reason: input.reason.trim(),
        expiresAt: expiresAt.toISOString(),
        grantedAt: new Date().toISOString(),
      };
      await store.updateRule(ruleId, {
        exceptions: [...rule.exceptions, entry],
        updatedBy: actorId,
      });
      await this.audit.record({
        action: "sod.exception.added",
        entityType: "sod_rule",
        entityId: ruleId,
        actorId,
        after: { ruleNo: rule.ruleNo, approverId: entry.approverId, expiresAt: entry.expiresAt, reason: entry.reason },
      });
      const row = await store.findRuleById(ruleId);
      if (row === undefined) {
        throw new SodRuleNotFoundError(ruleId);
      }
      return row;
    });
  }

  // -- THE EVALUATION AT ROLE-GRANT TIME (the assignment seam) ------------

  /**
   * THE ASSIGNMENT ACT (the users-service assignment seam — D-16's own
   * letter): the membership role change, evaluated against the ACTIVE
   * matrix BEFORE the grant lands. The membership + role reads ride the
   * identity module's OWN exported api surface (the tenancy
   * registration precedent — the cross-module table access law honored).
   */
  async changeMemberRole(
    actorId: string,
    tenantId: string,
    membershipId: string,
    newRoleId: string,
  ): Promise<{ roleKey: string; evaluation: SodEvaluation }> {
    // Pass 1: the resolution + the evaluation + the RECORDED block —
    // its own committed UoW (the retention-blocked pattern verbatim: the
    // sod.grant_blocked audit event survives the typed refusal).
    const probe = await withTenant(tenantId, async () => {
      const membership = await findMembershipById(membershipId, tenantId);
      if (membership === undefined || membership.status !== "ACTIVE") {
        throw new SodAssignmentNotFoundError(membershipId);
      }
      const newRole = await findRoleInTenant(tenantId, newRoleId);
      if (newRole === undefined) {
        throw new SodRoleNotFoundError(newRoleId);
      }
      const incumbent = await findRoleInTenant(tenantId, membership.roleId);
      if (incumbent === undefined) {
        // The incumbent role vanished (a role edit mid-flight) — the
        // honest refusal, never a bypass.
        throw new SodRoleNotFoundError(membership.roleId);
      }
      const rule = await probePair(incumbent.key, newRole.key);
      const now = Date.now();
      const activeException =
        rule === undefined
          ? undefined
          : rule.exceptions.find((entry) => new Date(entry.expiresAt).getTime() > now);
      if (rule === undefined) {
        const evaluation: SodEvaluation = {
          blocked: false,
          ruleNo: null,
          severity: null,
          exceptionCarried: null,
        };
        return { evaluation, fromKey: incumbent.key, toKey: newRole.key, rule: null as null };
      }
      if (activeException !== undefined) {
        const evaluation: SodEvaluation = {
          blocked: false,
          ruleNo: rule.ruleNo,
          severity: rule.severity,
          exceptionCarried: {
            approverId: activeException.approverId,
            reason: activeException.reason,
            expiresAt: activeException.expiresAt,
          },
        };
        return { evaluation, fromKey: incumbent.key, toKey: newRole.key, rule };
      }
      if (rule.severity === "BLOCKING") {
        await this.audit.record({
          action: "sod.grant_blocked",
          entityType: "sod_rule",
          entityId: rule.id,
          actorId,
          after: {
            ruleNo: rule.ruleNo,
            membershipId,
            fromRoleKey: incumbent.key,
            toRoleKey: newRole.key,
          },
        });
        const evaluation: SodEvaluation = {
          blocked: true,
          ruleNo: rule.ruleNo,
          severity: rule.severity,
          exceptionCarried: null,
        };
        return { evaluation, fromKey: incumbent.key, toKey: newRole.key, rule };
      }
      const evaluation: SodEvaluation = {
        blocked: false,
        ruleNo: rule.ruleNo,
        severity: rule.severity,
        exceptionCarried: null,
      };
      return { evaluation, fromKey: incumbent.key, toKey: newRole.key, rule };
    });
    if (probe.evaluation.blocked) {
      // The typed refusal renders AFTER the recorded block's own
      // committed UoW — the readable explanation (the acceptance #7 law).
      throw new SodConflictError({
        ruleNo: probe.evaluation.ruleNo!,
        ruleName: probe.rule!.name,
        fromRoleKey: probe.fromKey,
        toRoleKey: probe.toKey,
        compensatingControl: probe.rule!.compensatingControl,
      });
    }
    // Pass 2: the grant itself (the users-service store's own seam).
    return withTenant(tenantId, async () => {
      if (probe.rule !== null && probe.rule.severity === "WARNING") {
        await this.audit.record({
          action: "sod.warning",
          entityType: "sod_rule",
          entityId: probe.rule.id,
          actorId,
          after: {
            ruleNo: probe.rule.ruleNo,
            membershipId,
            fromRoleKey: probe.fromKey,
            toRoleKey: probe.toKey,
          },
        });
      }
      await updateMembershipRole(membershipId, newRoleId);
      await this.audit.record({
        action: "sod.granted",
        entityType: "membership",
        entityId: membershipId,
        actorId,
        before: { roleKey: probe.fromKey },
        after: {
          roleKey: probe.toKey,
          ruleNo: probe.evaluation.ruleNo,
          exceptionCarried: probe.evaluation.exceptionCarried,
        },
      });
      return { roleKey: probe.toKey, evaluation: probe.evaluation };
    });
  }
}

/** The pair probe (either ordering — the matrix is symmetric). */
async function probePair(
  roleA: string,
  roleB: string,
): Promise<store.SodRuleRow | undefined> {
  return store.findRuleByPair(roleA, roleB);
}
