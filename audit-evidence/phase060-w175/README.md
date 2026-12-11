# PHASE-060 W-175 — THE PIPELINE API (T-02 — the stage ladder + the opportunity register + the audited transitions)

The wave's envelope: `audit-evidence/phase060-w175/` — every log same-session on the
W-174 foundation head `6ed7188f` + this wave's own changes.

## The delivery

| The piece | The evidence |
|---|---|
| `pipeline.store.ts` | The ONLY writer of `sales_pipeline_stages` + `opportunities` — the ambient-tenant UoW law (INV-018), the closed-set STAGE/OPPORTUNITY column maps, the lazy-seed default ladder (D-02's seven: NEW 10 → QUALIFIED 25 → PROPOSAL 50 → NEGOTIATION 70 → COMMITTED 90 → CLOSED_WON 100 + LOST 0 — seeded only when the register is EMPTY, the 0060 provisioning plane untouched per the out-of-scope fence), **the weighted derivation — INV-043's ONE shared function** (the per-stage rows + the flat fold, both from the same SQL law: Σ value × (override else stage default) over the OPEN stages) |
| `pipeline-service.ts` | The ladder laws (D-02): the ONE-WON floor, the active-move-target floor, the referenced-stage soft-disable-first delete (the hard delete refuses with the honest count), the inactive-stage create/move refusals · the register floors (D-03): the title/value/probability shapes, the A7 not-found, the frozen guard (a WON/LOST opportunity refuses further PUT/move), the LOST-requires-reason + the WON-refuses-reason laws · every write on the append-only audit ledger (created/updated/stage_moved with before/after) |
| `opportunities.controller.ts` | The TEN routes on the 0206-seeded `crm.opportunities` key + the `crm.depth` feature gate: the register's list/create/get/update + the audited move + the weighted board read + the ladder's list/create/patch/delete — zod floors, envelope shapes, Idempotency-Key by the global POST guard |
| The module wiring | `OpportunitiesController` + `PipelineService` registered in `CrmModule` |
| ROUTE_PERMISSIONS | **1,607 → 1,617** (the TEN routes, the dated note at the insertion site — keys-seed-first honored: the 0206 seed at W-174, the binding in the same service wave) |

## The gates this session

| The check | The result | The log |
|---|---|---|
| `pipeline.db.spec` — P1 the lazy-seed ladder (idempotent, per-tenant) · P2 the ladder laws (the second-WON refusal, the referenced soft-disable + the second-delete refusal, the unreferenced hard delete, the inactive create refusal) · P3 the register (the value/probability floors, the A7 not-found, the tenant isolation, the update) · P4 the audited move (the inactive-target refusal, the LOST-reason law, the WON freeze, the frozen guard) · P5 **the weighted derivation EXACT** (1000×50% + 300×10% = 530; the WON/LOST exclusion identical; the flat-vs-byStage consistency to the decimal — INV-043's one-derivation law) · P6 the audit trail (created/updated/stage_moved with BOTH stage names) | **6/6 GREEN** | `pipeline.db-w175.log` |
| identity-flows (the ROUTE_PERMISSIONS loops: owner holds crm.opportunities, viewer holds NONE of the new keys, the platform_admin grant count 20 unchanged) | **21 GREEN** | `identity-flows-w175.log` |
| api typecheck (the heap-ceiling shape) | **GREEN** | — |
| the crm unit specs + migrations.spec | **102 GREEN** | — |

## The wave's honest catches (each self-caught, repaired + re-proven in the same increment)

1. **THE AMBIENT-CONTEXT LAW ON THE REJECTION ARMS**: the first run's validation-rejection
   assertions ran OUTSIDE `withTenant` — the store's `MissingTenantContextError`
   surfaced instead of the service's typed 422 (the rejection must be the SERVICE's
   own, never a context error). Repaired: every rejection arm wrapped in its tenant
   UoW; the suite re-proven whole.
2. **THE NUMERIC RENDER LAW**: the `sum(value × probability)` derivation renders its
   full-precision string ('530.000000000000000000000000') — the DECIMAL VALUE is the
   invariant, never the pad width. Repaired: the P5 assertions compare numerically
   (the exact-decimal law preserved by Number() on the exact sums).
3. **THE WON-MOVE ACCOUNTING**: the first P5 expectation counted the P3 opportunity
   on its origin stage — it had MOVED to WON at P4 (the freeze arm), so the stage
   carries only the two fresh rows (the exclusion law proving itself in the
   fixture). Repaired with the honest 2-row accounting.
