import { DomainError } from "@erp/domain-core";

/**
 * PHASE-058 (W-144 — T-12, CR-28/G-10, dated 2026-12-09) SoD domain
 * errors. Codes are stable API contracts (ERROR_MODEL §4) — the HTTP
 * layer maps each to its status; A7-sensitive not-founds render
 * identically for unknown-vs-foreign ids (no existence disclosure).
 * The family follows the D-16 settled reading: the role-pair conflict
 * matrix beyond `SELF_APPROVAL_BLOCKED` (severity, compensating-control
 * notes, the exception approval path with approver + reason + expiry —
 * an expired exception auto-lapses at evaluation), evaluated at
 * role-grant time (the users-service assignment seam): a conflicting
 * pair is blocked with a readable explanation; THE EXCEPTION NEVER
 * WEAKENS THE SHIPPED §4 MATRIX ROWS (the create≠approve≠post
 * permission laws stay — this register adds the organizational
 * role-pair matrix, never a bypass of the shipped permission floors).
 *
 * This module NEVER posts (ledger-free by design — the SoD register
 * gates role assignments, it never journals; the red line §6.3).
 */

export class SodRuleNotFoundError extends DomainError {
  constructor(id: string) {
    // A7 discipline: identical wording for unknown vs foreign ids.
    super("SOD_RULE_NOT_FOUND", `segregation-of-duties rule ${id} does not exist in this tenant`);
  }
}

/**
 * THE ASSIGNMENT'S NOT-FOUND (the users-service membership seam — the
 * A7 parity: an unknown, foreign, or revoked membership renders the SAME
 * typed refusal; the role-change surface never becomes an existence
 * oracle).
 */
export class SodAssignmentNotFoundError extends DomainError {
  constructor(membershipId: string) {
    super(
      "SOD_ASSIGNMENT_NOT_FOUND",
      `membership ${membershipId} does not exist as an ACTIVE assignment in this tenant`,
    );
  }
}

/** The new role's own floor (A7 parity — unknown and foreign ids render
 * the same typed refusal). */
export class SodRoleNotFoundError extends DomainError {
  constructor(roleId: string) {
    super("SOD_ROLE_NOT_FOUND", `role ${roleId} does not exist in this tenant`);
  }
}

/** The pair floor: a rule never pairs a role with itself. */
export class SodPairInvalidError extends DomainError {
  constructor(roleKey: string) {
    super(
      "SOD_PAIR_INVALID",
      `a segregation-of-duties rule never pairs a role with itself (${roleKey} × ${roleKey})`,
      { roleKey },
    );
  }
}

/** The role-key shape floor (the lowercase identifier shape the DB
 * CHECK pins — the seeded role keys' own class). */
export class SodRoleShapeInvalidError extends DomainError {
  constructor(roleKey: string) {
    super(
      "SOD_ROLE_SHAPE_INVALID",
      `the role key ${roleKey} must be a lowercase identifier (letters, digits, underscores; 2..64)`,
      { roleKey },
    );
  }
}

/** The severity ladder (BLOCKING | WARNING). */
export class SodSeverityInvalidError extends DomainError {
  constructor(severity: string) {
    super(
      "SOD_SEVERITY_INVALID",
      `the segregation-of-duties severity ${severity} is not in the closed ladder (BLOCKING | WARNING)`,
      { severity },
    );
  }
}

/**
 * The one-rule-per-pair floor (the (tenant, role_a, role_b) UNIQUE's
 * service face — the incumbent rule's own number rides the refusal).
 */
export class SodRuleExistsError extends DomainError {
  constructor(roleA: string, roleB: string, ruleNo: string) {
    super(
      "SOD_RULE_EXISTS",
      `a rule for the pair (${roleA}, ${roleB}) already exists (${ruleNo}) — one rule per pair per tenant`,
      { roleA, roleB, ruleNo },
    );
  }
}

/**
 * THE BLOCKING REFUSAL (D-16's own carrier — the acceptance #7 law): a
 * conflicting pair is blocked WITH THE READABLE EXPLANATION — the rule's
 * own name, both roles, the compensating-control note, and the
 * exception path's own hint. The block is RECORDED (the sod.grant_blocked
 * audit event commits in its own UoW — the typed refusal renders after,
 * the retention-blocked pattern verbatim).
 */
export class SodConflictError extends DomainError {
  constructor(input: {
    ruleNo: string;
    ruleName: string;
    fromRoleKey: string;
    toRoleKey: string;
    compensatingControl: string | null;
  }) {
    super(
      "SOD_CONFLICT_BLOCKED",
      `the role change ${input.fromRoleKey} → ${input.toRoleKey} violates the segregation-of-duties rule ${input.ruleNo} (${input.ruleName})` +
        (input.compensatingControl === null
          ? ""
          : ` — compensating control: ${input.compensatingControl}`) +
        ` — an approved, unexpired exception on the rule is the only path through (INV-042's own family of recorded refusals)`,
      { ruleNo: input.ruleNo, ruleName: input.ruleName, fromRoleKey: input.fromRoleKey, toRoleKey: input.toRoleKey, compensatingControl: input.compensatingControl },
    );
  }
}

/**
 * The exception floors (the approval path's own shape): the approver is
 * a real user id, the reason is recorded (never a silent flag), and the
 * expiry is strictly in the FUTURE — a past expiry is a lapsed-on-arrival
 * exception and refuses typed (an exception that never blocked anything
 * would be a fabricated approval).
 */
export class SodExceptionInvalidError extends DomainError {
  constructor(reason: string) {
    super("SOD_EXCEPTION_INVALID", `the exception is invalid: ${reason}`, { reason });
  }
}
