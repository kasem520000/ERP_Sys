/**
 * MFA enforcement policy resolution (PHASE-024 T4; ADR-0015 §4
 * "mandatory-able per role/plan policy later" — this is the "later").
 *
 * Policy model (expand-contract; migration 0036):
 * - PLAN level: `plans.mfa_required_role_keys` — role keys for which a
 *   confirmed TOTP factor is mandatory at login (every seeded plan ships
 *   `[]` = the current opt-in behavior; nothing is forced retroactively).
 * - TENANT level: the `identity.mfa.policy` tenant setting —
 *   `{ mode: "plan" | "custom", required_roles: string[] }`. `mode: "plan"`
 *   (the default) inherits the plan's list; `mode: "custom"` overrides it,
 *   and an explicit empty custom list makes MFA optional for everyone even
 *   when the plan mandates it (the tenant's wall, the tenant's rule).
 *
 * Resolution is TOTAL: unknown roles never mandate (a policy naming a role
 * the tenant doesn't use is inert), and the effective set is always a
 * de-duplicated array of role KEYS matched against the login-selected
 * active membership's role key.
 */

/** The tenant-level policy stored in tenant_settings (`identity.mfa.policy`). */
export interface MfaTenantPolicy {
  readonly mode: "plan" | "custom";
  readonly required_roles: readonly string[];
  /**
   * PHASE-058 (W-138 — T-06, D-08 — the additive ladder, the 0172
   * lesson): the tenant-wide enforcement mode. ABSENT (or "optional")
   * rides the shipped plan/custom role resolution UNCHANGED — the
   * additive default, never a narrowing; "none" makes MFA optional for
   * every role (the tenant's wall, the tenant's rule — the custom
   * empty-list's own class, extended tenant-wide); "required" mandates
   * MFA for EVERY user except the exception list.
   */
  readonly enforcement?: "none" | "optional" | "required";
  /** The "required" exception user list (the phase doc §2.4's own
   * vocabulary — honored ids never block on a missing factor). */
  readonly except_user_ids?: readonly string[];
}

export const MFA_POLICY_PLAN_DEFAULT: MfaTenantPolicy = Object.freeze({
  mode: "plan",
  required_roles: [],
});

export interface MfaPolicySources {
  /** Plan-level mandatory role keys (plans.mfa_required_role_keys). */
  readonly planRequiredRoleKeys: readonly string[];
  /** The tenant's policy setting (undefined = never configured → plan). */
  readonly tenantPolicy: MfaTenantPolicy | undefined;
}

/**
 * Resolve the effective mandatory-role key set. Deterministic, pure, and
 * order-preserving on first occurrence (stable for tests + logs).
 */
export function resolveMfaRequiredRoles(
  sources: MfaPolicySources,
): readonly string[] {
  if (sources.tenantPolicy === undefined || sources.tenantPolicy.mode === "plan") {
    return dedupe(sources.planRequiredRoleKeys);
  }
  return dedupe(sources.tenantPolicy.required_roles);
}

/** Does the policy mandate MFA for a user holding this role key? */
export function mfaRequiredForRole(
  roleKey: string,
  requiredRoles: readonly string[],
): boolean {
  return requiredRoles.includes(roleKey);
}

/**
 * PHASE-058 (W-138 — T-06, D-08): THE LADDER'S OWN RESOLUTION — the
 * additive tenant-wide enforcement over the shipped role-based reading:
 *
 * - `enforcement` ABSENT or "optional" → the shipped plan/custom role
 *   resolution rides unchanged (the additive default — a policy written
 *   by the shipped surface behaves exactly as before).
 * - "none" → MFA is optional for EVERY user (never a block).
 * - "required" → MFA is mandatory for EVERY user EXCEPT the ids on the
 *   exception list (honored ids ride the shipped role reading — the
 *   exception lifts the tenant-wide mandate, never adds one).
 *
 * With "required", a non-MFA login is blocked (423 MFA_REQUIRED — the
 * shipped class); both passkey and TOTP satisfy the mandate (the login
 * seam's own letter). The resolution is TOTAL: the ladder never narrows
 * what the shipped surface promised.
 */
export function mfaMandatedForUser(input: {
  readonly tenantPolicy: MfaTenantPolicy | undefined;
  readonly planRequiredRoleKeys: readonly string[];
  readonly roleKey: string;
  readonly userId: string;
}): boolean {
  const enforcement = input.tenantPolicy?.enforcement;
  if (enforcement === "none") {
    return false;
  }
  if (enforcement === "required") {
    const exceptions = input.tenantPolicy?.except_user_ids ?? [];
    if (exceptions.includes(input.userId)) {
      // The honored exception rides the SHIPPED role reading (the
      // exception lifts the tenant-wide mandate; a role the shipped
      // policy still mandates stays mandated — never a narrowing).
      return mfaRequiredForRole(
        input.roleKey,
        resolveMfaRequiredRoles({
          planRequiredRoleKeys: input.planRequiredRoleKeys,
          tenantPolicy: { ...input.tenantPolicy!, enforcement: undefined },
        }),
      );
    }
    return true;
  }
  // ABSENT or "optional": the shipped resolution rides unchanged.
  return mfaRequiredForRole(
    input.roleKey,
    resolveMfaRequiredRoles({
      planRequiredRoleKeys: input.planRequiredRoleKeys,
      tenantPolicy: input.tenantPolicy,
    }),
  );
}

function dedupe(values: readonly string[]): readonly string[] {
  return [...new Set(values)];
}
