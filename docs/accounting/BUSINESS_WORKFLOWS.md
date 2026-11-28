# Business Workflows — The Workflow & Approvals Engine

> PHASE-052 (CR-22) — the tenant-configurable workflow engine: multi-step
> approval chains with conditional branching, delegation during absence
> with the self-approval block (G-67), SLA escalation and reminders,
> approve-by-email/mobile through signed one-time deep links, the
> approval inbox and the per-document timeline (PP-17), document-linked
> tasks, rules-engine alerts, and the outbound event bus. Arabic-first —
> every surface bilingual AR/EN, RTL by construction.
>
> Related: [JOURNAL_RULES.md](JOURNAL_RULES.md) §7 (G-67) ·
> [ACCOUNTING_INVARIANTS.md](ACCOUNTING_INVARIANTS.md) (INV-037) ·
> [POSTING_ENGINE.md](POSTING_ENGINE.md) (the gated modules' own
> postings — the engine never posts) ·
> [../security/AUTHORIZATION_MATRIX.md](../security/AUTHORIZATION_MATRIX.md) §3.30 (the nine
> `workflow.*` keys) · [../planning/ID_LEDGER.md](../planning/ID_LEDGER.md)

## 1. The model (six tables, migrations 0127–0129)

| Table | Role |
|---|---|
| `workflow_definitions` | The tenant's chain register: bound to a trigger entity + event (the closed FOUR-member registry below), an `active` flag, and entry `conditions` (the D-06 group tree) evaluated against the document context at trigger time. Deactivation is the path — definitions are never deleted. |
| `workflow_steps` | The ordered steps: type APPROVAL / NOTIFICATION / TASK (the W-10 scope note — free-form custom actions OUT, DR-052-02), assignee rule ROLE / USER / FIELD / FORMULA, branch `conditions` (amount thresholds, department, the PHASE-036 custom fields), per-step `sla_hours`. The order is DATA (the form-first editor), never a canvas. |
| `workflow_instances` | One chain per triggered document: the entity pointer, the current-step pointer, the terminal state. **The IMMUTABLE DEFINITION SNAPSHOT** is captured at trigger time — a definition edited after trigger NEVER rewrites a live instance. ONE ACTIVE CHAIN PER DOCUMENT (the partial unique); a re-submitted document opens a NEW chain, never rewrites a terminal one (INV-037). |
| `workflow_step_instances` | The per-step state: PENDING / APPROVED / REJECTED / SKIPPED / DELEGATED with the assignee, `delegated_to`, `acted_at`, `acted_by`, and `comment` — the complete step-history record the timeline renders (PP-17). **The TASK steps ARE these rows** (no seventh table — D-11). |
| `delegations` | The absence windows: from→to users, the scope (module / entity / all), the window bounds. Active windows re-route PENDING steps at ACT time (the DB's own clock bounds). |
| `escalation_events` | The SLA-breach evidence: one row per step + kind + day EVER (the structural dedupe at the floor — re-runs, the nightly cron, and a raced pass all converge). |

**The closed trigger registry (the owner's ruling ج):** `manual_journals`
(submit → PENDING_APPROVAL) · `purchase_orders` (PENDING_APPROVAL) · the
048 change orders (SUBMITTED) · the 051 duty drawback claims (SUBMITTED)
— the vocabulary mapping law binds each doc type's OWN
submit-transition status, never a parallel vocabulary. Every doc type
outside the registry keeps its existing behavior byte-identical;
widenings are dated additive migrations.

## 2. The engine laws

1. **Ledger-free by design (red line §6.3):** the engine GATES
   documents, it never posts — zero account purposes, zero CoA
   markers, zero seeds. The chains gate the EXISTING submit/approve
   verdicts; the movements/postings stay their modules' own.
2. **The chain gate first:** with a live chain the module's approve act
   routes INTO the current step; the mid-chain approval lands on the
   step (the awaiting document's own counter untouched — the step
   stamp is the act's proof); the chain's completion IS the approval —
   the module's APPROVED transition lands DIRECTLY with
   `approval_step` carrying the chain's APPROVED step count (the W-46
   completion law; the legacy policy path runs only when NO chain
   exists — never a double gate).
3. **G-67 (the self-approval block):** an actor cannot approve their
   OWN document through a delegation chain — directly or transitively
   (JOURNAL_RULES §7). `allowSelfApproval` never flips without an
   explicit tenant decision record.
4. **INV-037 (terminal immutability):** terminal instances refuse every
   mutation — the approval history is frozen evidence
   (ACCOUNTING_INVARIANTS). The timeline renders the terminal record
   VERBATIM.
5. **The clock law:** the DB's own now() decides — the delegation
   windows' liveness, the SLA breach verdict, the deep-link expiry,
   the inbox aging figures all read the database clock inside the SQL,
   never a JS wall clock.
6. **The actor law:** the acting user is the step's assignee OR the
   resolution chain's terminal (the delegate exercising the absent
   user's authority — the provenance stamp `delegated_to` retained);
   every other user is refused typed.
7. **Fail-closed:** an unresolvable assignee, a malformed condition, an
   unsupported surface — the typed refusal, never a silent fallback
   (a chain that cannot open NEVER silently ungates the document).

## 3. The delegation plane (D-07)

The absence windows are tenant DATA (editable, never deleted). At ACT
time the assignee's ACTIVE in-scope windows are the resolution plane:
ALL covers everything, MODULE covers the entity's module, ENTITY covers
exactly that entity. The effective actor is the resolution chain's
terminal. Circular windows are refused at SAVE (the typed refusal
naming the full closed chain); the trivial self-window is the DB floor.
The inbox's DELEGATION LANE resolves the absent assignees' steps
through the SAME resolution the act path runs — the listed set IS the
actable set.

## 4. The escalation plane (D-08)

A step left past its SLA hours (the `due_at` computed at assignment)
produces an `escalation_events` row and fires the configured
NOTIFY/REMINDER actions (REASSIGN/ADD_LEVEL need a target config the
step shape does not carry — the engine never invents an assignee; the
honest boundary). The nightly sweep (`workflow-escalation-sweep`, the
05:45 cron — the SEVENTH standing isolate) iterates tenants with the
entitlement gate and the per-tenant catch-and-continue; the reminder
cadence rides the settings registry's typed key
(`workflow.escalation_reminder_hours`, fail-closed default `[24]`).

## 5. The deep links (D-09 — approve by email/mobile)

Stateless HMAC tokens (the identity secret's FOURTH derivation, the
`workflow-action:` domain prefix — never the raw session) bound to
user + instance + step + action, with the deadline law (the step's own
`due_at`, else the 72-hour default). The link AUTHORIZES, the session
AUTHENTICATES — never an unauthenticated action surface. The act is
ONE-TIME (the CAS `acted_at` stamp); replayed or expired links are
refused typed with the full payload. The dead link previews as the
typed refusal, never a stale form.

## 6. The surfaces (the web plane)

- **`/settings/workflows`** — the form-first chain editor (the visual
  ordering, the branch conditions, the SLA, the assignee rules; the
  deactivation dialog).
- **The approval inbox** (`/workflow/approvals`) — the PENDING work
  with the aging indicators (the DB-clock figures VERBATIM) and the
  quick actions; the tasks lane (`/workflow/tasks`) rides the same
  board (the TASK steps ARE the step instances).
- **The timeline** — the full step history embedded on the bound
  document detail pages (the journal detail server-gated on
  `workflow.history.view`, the PO chain view, the contracting change
  orders, the drawback claims board).
- **The reports** — `workflow.pending-approvals` and
  `workflow.sla-aging` (the registry's 126 → 128; the engine's own
  reads, zero parallel computation).

## 7. The entitlements (the five flags, D-04)

`workflow.engine` (the base unit, standing on `platform.branches`) ·
`workflow.definitions` · `workflow.delegation` · `workflow.escalation`
· `workflow.tasks` — business + enterprise (the tier-4 precedent),
STARTER at the declared neutral zero. A HORIZONTAL capability:
plan-gated, never template-gated. The nine `workflow.*` permission keys
(matrix §3.30; the ruling ب — `workflow.*`, never `platform.workflow.*`).

## 8. The bridge (the legacy `approval_policies`, D-12)

The one-time conversion maps the four policy modes into definitions +
steps: none → the honest no-chain row (the legacy auto-approval
byte-identical) · single-approver → the one-step chain · two-step →
the two-step chain · amount-threshold → the branch pair (the at-limit
law preserved) — with the `origin_policy_id` back-reference, the
idempotence, and the SUPERSEDED handling. In-flight documents (the
launch-time boundary) complete under the OLD semantics. The decision
record: [DR-052-01](../decisions/product/DR-052-01-the-bridge-policy.md).

## 9. The event bus (the 055 handoff)

The engine emits its lifecycle on the internal event bus:
`workflow.instance.started` · `workflow.step.assigned` ·
`workflow.step.approved` · `workflow.step.rejected` ·
`workflow.instance.completed` · `workflow.instance.cancelled` ·
`workflow.step.escalated` — the ingestion surface PHASE-055 turns into
public webhooks (D-10). The rules-engine alerts (UX-13) ride the same
bus (`workflow.instance.started`'s consumer — the engine's own context
assembly, never a parallel evaluation path).
