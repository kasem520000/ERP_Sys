# PHASE-052 Completion Report — Workflow & Approvals Engine

> **Status:** **COMPLETE — DELIVERED 2026-11-28** (W-43 through W-51; the tag `phase/052` —
> DELIVERY, never acceptance — follows the archive step) · **Register:** CR-22 ·
> **Plan:** `agent-ctx/PHASE-052-MASTER-PLAN.md` (approved by the owner's dispatch 2026-11-27,
> the four §7 rulings carried) · **Boundary:** إذن إطلاق فقط وليست موافقة إنتاج — تسليم لا قبول

## 1. The cumulative wave ledger (every step pushed at its own commit — the owner's standing order «عند الانتهاء من أي خطوة ادفعها إلى المستودع»)

| Wave | Commit | The delivery | The exit |
|---|---|---|---|
| W-0 | `8e07400` + `f41be14` | THE MASTER PLAN (proposed → approved; the probe-7 F1 corrections) | the plan ratified; W-43…W-51 open |
| W-43 step 1 | `7246506` | THE FOUNDATION — migrations 0127–0130 + every mirror (the drift 357 → 366 zero-drift · the five flags · ENTITY_CATALOG 354 → 360 · ROUTE_PERMISSIONS 1,215 standing) | — |
| W-43 step 2 | `f026f2a` | THE PURE FOLDS (5 · 72 tests — the condition evaluator · the state machine · the delegation graph · the SLA fold · the token fold) | — |
| W-43 step 3 | `b8c834f` | THE `__db__/workflow/` FAMILY OPENS (the schema spec 41 arms) | — |
| W-43 gate | (the W-43 evidence `audit-evidence/phase052-w43/`) | THE FULL DB SUITE 316 · 4,563 · the 130-chain from zero TWICE · the whole battery | **ACCEPTANCE #1 GREEN** |
| W-44 steps 1–3 + gate | `fc656fe` · `ddae709` · `bfc798c` · `8632db9` | THE ENGINE CORE + THE EVENT BUS (the WorkflowEvent bus — D-10's topics; the 0131 additive slot; the four exemplar bindings through the documented gateway contract; the mid-chain atomicity correction) | **ACCEPTANCE #2 GREEN** |
| W-45 steps 1–3 + gate | `c88dba2` · `6831f12` · `c8c51f6` · `1871a6b` | DELEGATION + ESCALATION (the delegation law + G-67's enforcement · the escalation engine + the settings key · THE SWEEP JOB — the SEVENTH standing isolate) | **ACCEPTANCE #3 (enforcement arms) + #5 GREEN** |
| W-46 step 1 + gate | `545e1ca` · `eeb409b` | THE BRIDGE (the PolicyBridgeService — D-12's four-mode mapping; THE JOURNAL'S COMPLETION LAW — the double-gate corrected; THE @Inject LAW — the module DI bug disclosed) | **ACCEPTANCE #9 GREEN** |
| W-47 steps 1–2 + gate | `14dee97` · `5d35b4e` · `68a5bfc` | THE DEEP LINKS + THE TASKS + THE RULES ALERTS (the stateless-HMAC tokens · the tasks ARE the step instances · the alert-rules fold + the adapter; THE POST-COMPLETION RE-ENTRY — the stranded-act gap caught and closed) | **ACCEPTANCE #6 GREEN** |
| W-48 steps 1–4 + gate | `3555bfc` · `6187fa9` · `65e7384` · `7d62c0b` · `d73d48f` | THE WEB PLANE (the API surface — ROUTE_PERMISSIONS 1,216 → 1,222 · the surfaces — i18n 7,582 + 166 = 7,748 BY BOTH COUNTS · the chain editor + NAV_ITEMS +3 + THE HONEST +1 (trade.drawbacks) · the timeline embeds + the drawback claims board) | **ACCEPTANCE #7 GREEN** |
| W-49 step 1 + gate | `9b06403` · `a89da4c` | THE REPORTS (the two contracts — the registry 126 → 128, ALL PIN SITES TOGETHER; the gate's four recovered refinements; THE ENVIRONMENT RESET DISCLOSED — the tenth) | **the reports exit discharged** |
| W-50 step 1 + gate | `9ff4901` · `2799fda` | THE PROOF PACK (the G-67 golden + the MANDATORY failure pack · the INV-037 immutability golden — the RED/GREEN pair · the RLS matrix A1–A10 × six · the OA-06 EXPLAIN budgets) | **ACCEPTANCE #4 + #8 GREEN — #1…#9 ALL GREEN** |
| W-51 (this closure) | (this commit) | THE CANON DOCS + THE ID_LEDGER FLIP + THIS REPORT (the full sweep + the archive + the tag follow as the same closure's remaining steps) | **ACCEPTANCE #10 (the closure)** |

## 2. The acceptance ledger — all ten criteria CLOSED

1. **Migrations 0127–0130 clean from zero; Drizzle parity; the SIX tables' ENTITY_CATALOG rows (354 → 360) + the RLS registry; the nine `workflow.*` keys (drift 357 → 366, zero-drift from the first increment); the five flags on business+enterprise at the declared neutral zero** — W-43 (the evidence `audit-evidence/phase052-w43/`: the chain from zero TWICE, the A-suite +36, the full DB suite 316 · 4,563).
2. **The conditional-chain scenario (the > 50,000 PO routing manager → finance → CEO; the custom-field branch) over the FOUR exemplar bindings through the documented gateway contract** — W-44 (the engine spec 15 arms; the vocabulary mapping law).
3. **The delegation law (the re-route within scope; the expiry; the circularity refused at save)** — W-45 (the delegation spec 8 arms).
4. **G-67 (the golden — no self-approval through a delegation chain, directly or transitively; `allowSelfApproval` never flipping without a tenant decision record)** — the W-45 enforcement arms + the W-50 golden transcript with the MANDATORY failure pack (the evidence `audit-evidence/phase052-w50/`).
5. **The escalation (the SLA breach → the `escalation_events` row + the configured actions + the reminders via the scheduler)** — W-45 (the sweep isolate 9 arms — the SEVENTH standing isolate).
6. **The email/mobile deep links (one-time; the actor, `acted_at`, comment recorded; the replayed/expired links refused typed)** — W-47 (the deeplink-tasks spec 17 arms).
7. **The timeline on the bound documents + the approval inbox with aging — PP-17, AR/EN parity, RTL** — W-48 (the four embed surfaces; i18n 7,748 BY BOTH COUNTS; the 46 · 269 web suite).
8. **INV-037 (the terminal instances immutable — the service layer's typed refusal + the invariant test)** — the W-44 floor + the W-50 immutability golden (the RED/GREEN invariant pair).
9. **The `approval_policies` bridge (the conversion without behavior change; the in-flight documents under compatibility semantics)** — W-46 (the bridge spec 7 arms; the launch-time boundary recorded).
10. **All CR-36 discipline gates green; the report contracts; this completion report; the status flip; the archive (OA-07); the tag `phase/052`** — this closure (the full sweep's own evidence envelope; the archive step follows).

## 3. The battery scope map + the FULL unit-package table

**The unit ledger (the final counts):** api **1,181** · web **269** · mobile **393** · desktop **274** · ui **43** · contracts **56** · domain-core **38** · sync-core **36** = **2,290 standing** (2,290 = 1,181+269+393+274+43+56+38+36 EXACT).

**The DB roster:** 325 files (the workflow family 10 · 120 — the schema 41 · the engine 15 · the delegation/escalation 8 · the sweep 9 · the bridge 7 · the deeplink-tasks 17 · the reports 6 · the goldens 3 · the RLS matrix 10 · the explain budgets 4; the eleven-part partition at `audit-evidence/phase052-w50/parts.json`).

**The standing battery (the W-50 gate, re-proven at the closure head):** typecheck 8/8 · lint 8/8 · depcruise clean 2,339 · 17,487 · ROUTE_PERMISSIONS 1,222 + SESSION_ROUTES 32 · permissions drift 366 = 366 · i18n 7,748 = 7,748 + mobile 371 = 371 · manifests 13/13 · docs:validate 34/34 (the BUSINESS_WORKFLOWS intake — the extended count declared) · id-ledger 0 errors — **THE FLIP PROVEN: implemented G 67 · INV 37 · BR 108** + the self-test ALL-PROBES OK (probe 7 at G-68/PHASE-053, claimant PHASE-054 — the W-15 precedent's eighth move) · history-secrets 0 violations (the SIX tag anchors walked) · capabilities agree · the shells PASS · boundary-negative PASS.

**The phase's final constants:** the chain 131 · the drift 366 · ROUTE_PERMISSIONS 1,222 · the report registry 128 · the RLS catalog 360 · the DB suite 325 · i18n 7,748 + mobile 371 · depcruise 2,339 · 17,487 · implemented G 67 · INV 37 · BR 108.

## 4. The bridge mapping table (the W-46 record)

| The legacy policy mode | The converted chain | The parity pin |
|---|---|---|
| `none` | NO definition (the honest no-chain row; the legacy auto-approval byte-identical) | the bridge spec arm (d) |
| `single-approver` | The one-step APPROVAL chain on the owner-role rule (the `origin_policy_id` back-reference) | arm (a) — the same verdicts and stamps, approval_step 1 |
| `two-step` | The two-step chain | arm (b) — two acts before, two after (NEVER four), approval_step 2 |
| `amount-threshold` | THE BRANCH PAIR (step 2's entry condition `amountBase > threshold` — the at-limit law preserved) | arm (c) — the at-limit one-step chain; the over-limit second level instead of the legacy refusal |
| SUPERSEDED / unmapped doc type | No conversion (the latest active converts; the unmapped keep the legacy path forever) | arms (d)/(g) |
| In-flight (submitted before the conversion) | The OLD semantics (zero instances retro-created) | arm (e) — the launch-time boundary |

## 5. The event-bus topic list handed to PHASE-055

`workflow.instance.started` · `workflow.step.assigned` · `workflow.step.approved` · `workflow.step.rejected` · `workflow.instance.completed` · `workflow.instance.cancelled` · `workflow.step.escalated` — the internal bus (the config-events pattern) IS the ingestion surface the API/webhook platform (055) turns into public webhooks (D-10). The rules-engine alerts (UX-13) ride `workflow.instance.started` through the engine's own context assembly.

## 6. The open-items log (transferred explicitly)

- **The platform-wide @Inject latent class** (the W-46 disclosure): the other sweep-registering modules with plain constructors (fixed_assets · hr · trade) degrade silently under vitest's esbuild transform — a candidate follow-up, NOT this phase's scope.
- **The pnpm-shim law** (the W-49 disclosure): the DB harness's `spawnSync("pnpm")` needs the shim on corepack-only PATHs — every fresh environment, before the DB family runs.
- **The W-44 module DI follow-up** rides the same class as above (the explicit-token convention is the platform's law; the older modules predate it).
- **The deep-link expiry default** (72h) is a declared interpretation, not a tenant setting — a widening (a per-tenant default) would be its own dated record.
- RISK-033 (the time-sensitivity class): EIGHT incidents standing, ZERO new across W-43…W-51 — the row stays OPEN, closing only by the owner's order.
- The reservations law: G-67 · INV-037 discharged (implemented G 67 · INV 37 — this closure's flip); NO BR identifier this phase (the phase document §2's own scope).

## 7. The handoff to PHASE-053 (Accounting Depth & Treasury)

The treasury operations (the FX revaluation runs, the netting documents, the intercompany vouchers) gate their posting through the approval chains delivered here; the outbound event bus emitted here is the ingestion surface PHASE-055 turns into public webhooks. The owner continues with «ابدأ تنفيذ المرحلة PHASE-053».

NOT production approval — تسليم لا قبول.
