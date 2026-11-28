# DR-052-01 — The `approval_policies` bridge policy

> **Status:** DELIVERED 2026-11-28 (PHASE-052 W-46, the master plan's
> D-12) · **Domain:** product/workflow · **Phase:**
> [PHASE-052](../../implementation/phases/PHASE-052.md)

## Context

PHASE-052 replaces the single-step approvals model
(`approval_policies.policy` jsonb + one `approval_step` integer) with
the general workflow engine. Existing tenants depend on the legacy
semantics; no in-flight document may break at the cutover.

## Decision

1. **The one-time conversion (the tenant's own act):** the
   `PolicyBridgeService.convertPolicies` maps the four policy modes
   into workflow definitions + steps —
   - `none` → NO definition (the honest no-chain row; the legacy
     auto-approval byte-identical);
   - `single-approver` → the one-step APPROVAL chain on the owner-role
     rule;
   - `two-step` → the two-step chain;
   - `amount-threshold` → THE BRANCH PAIR (step 2's entry condition
     `amountBase > threshold` — the BR-034 at-limit law preserved:
     at-limit passes to the one-step chain).
   Every converted definition carries the `origin_policy_id`
   back-reference; the idempotence probes it (a re-run converts
   NOTHING); SUPERSEDED policies take the latest active per doc type.
2. **The completion law (the W-46 correction):** on the chain's
   completion the module's APPROVED transition lands DIRECTLY with
   `approval_step` = the chain's APPROVED step count; the legacy
   policy path runs only when NO chain exists — never a double gate
   (the W-44 fall-through's latent double-gate, caught and corrected at
   this wave).
3. **The compatibility mode:** the unregistered doc types and the
   engine-off tenants keep the legacy path byte-identical, forever.
4. **The launch-time boundary:** documents submitted BEFORE the
   conversion finish under the OLD semantics (zero instances
   retro-created); documents submitted AFTER gate under the chain.
5. **The entitlement gate:** the bridge is silent for a tenant without
   `workflow.engine` — the legacy path permanent.

## Consequences

- The parity is pinned by `__db__/workflow/workflow-bridge.db.spec.ts`
  (7 arms: the single-approver parity, the two-step parity (NEVER four
  acts), the amount-threshold branch pair with the at-limit law, the
  none/superseded/unmapped honest rows, the in-flight completion, the
  entitlement gate, the idempotence).
- The approver-class narrowing is disclosed: the legacy plane allowed
  any member to approve a single-approver policy; the converted chain
  binds the owner-role holder (the actor law). The honest delta,
  recorded at the parity arm.
- The mapping table ships in the completion report
  ([PHASE-052-COMPLETION.md](../../implementation/phases/reports/PHASE-052-COMPLETION.md)).
