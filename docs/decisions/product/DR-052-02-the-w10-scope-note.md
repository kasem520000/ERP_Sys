# DR-052-02 — The W-10 scope note: three step types ONLY

> **Status:** DELIVERED 2026-11-28 (PHASE-052, the master plan's W-10
> ruling — the phase document §2's own scope note, the platform note
> recorded) · **Domain:** product/workflow · **Phase:**
> [PHASE-052](../../implementation/phases/PHASE-052.md)

## Context

The audit's W-10 asked for "custom actions" in the workflow steps. The
phase document §2 scoped this OUT (free-form custom actions beyond the
three step types) and the master plan's W-10 ruling upheld the cut.

## Decision

The step vocabulary is CLOSED at three types — **APPROVAL** (the
gating rung: approve/reject with the actor law and G-67) ·
**NOTIFICATION** (the fire-and-advance rung: the engine's own SKIPPED
stamp, no actor, the inbox record) · **TASK** (the assignable rung:
the TASK steps ARE the step instances — no seventh table, D-11; the
completion write-back is the step's own ACTED stamp). The 0127 CHECK
floor enforces the closure at the schema; the editor renders the three
only; the timeline renders the type discriminator per rung.

Free-form custom actions (call-a-webhook, run-a-script,
custom-branch-logic beyond the D-06 condition tree) are OUT OF SCOPE —
the extension path is the outbound event bus (the 055 webhook
platform) for integrations and the PHASE-036 form designer for
document-shaped inputs, never a step-type escape hatch. A widening, if
ever ruled, is a dated additive migration with its own decision
record.

## Consequences

- The three-type law is pinned at four floors: the 0127/0128 CHECKs
  (a fourth type refused BY NAME), the pure folds (the step ladder's
  floors), the editor's vocabulary, and the timeline's rendering.
- The SKIPPED rung carries the branch's own verdict (the no-actor
  stamp) — the branch-excluded APPROVAL/TASK step and the fired
  NOTIFICATION step share the no-user-act shape, each for its own
  documented reason (the declared interpretation, W-44).
