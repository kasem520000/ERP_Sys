# PHASE-060 W-178 — THE TARGETS + TERRITORIES (T-05 — the registers + THE OVERLAP LAW + the vs-actual through the 057 dataset law + the two web surfaces)

The wave's envelope: `audit-evidence/phase060-w178/` — every log same-session on
the W-177 head `669dbf65` + this wave's own changes.

## The delivery

| The piece | The evidence |
|---|---|
| `territory.store.ts` | The ONLY writer of the 0202 `territories` + `territory_assignments` registers — the ambient-tenant UoW law (INV-018); **the overlap probe** (the target's lane free for the window — the half-open algebra the service law reads); the partner's at-a-date resolution (the newest active window); the territory's partner set on a period window |
| `territory-service.ts` | The tree laws (the code/name floors, the self-parent refusal, the A7 not-found parent) + **THE SOFT-DISABLE-FIRST DELETE** (a referenced territory disables — is_active = false, never a hard delete; an unreferenced one hard-deletes — the pipeline stages' own law) + the assignment laws (the exactly-one-target XOR, the window order, **THE OVERLAP LAW — the clear typed error naming the conflicting window**, D-06's service-layer letter); every write on the append-only audit ledger |
| `target.store.ts` | The ONLY writer of the 0202 `sales_targets` register (REP/TEAM/TERRITORY × period) + **THE REP-LANE BRIDGE** (the D-05 reconciliation, disclosed: the shipped registers carry NO user→rep FK — sales_reps is the PHASE-017 standalone register; the registers' ONE shared identity field is the EMAIL — users.email ↔ sales_reps.email — tested verbatim) |
| `target-service.ts` | The axis-shape floors (the 0202 CHECKs' service mirrors with the clear 422s), the period/amount floors, the A7 territory; **THE VS-ACTUAL — every actual reads the governed `sales` dataset through `executeDatasetQuery`** (the whitelist + the bound parameters + the OA-06 EXPLAIN budget — NEVER raw SQL at the surface, D-05's own letter): REP (the email bridge → the invoice's own sales_rep_id lane; the unresolved user renders the honest `REP_LANE_UNRESOLVED` N/A) · TEAM (the honest `TEAM_ACTUAL_UNAVAILABLE` — the HR team register absent from the base, D-05's own letter) · TERRITORY (the assigned partners' POSTED invoices inside the period window) + the achievement percent with the division guard + D-05's drill-through links |
| The dataset registry | The `sales` dataset gains the **`rep` dimension + filter on `i.sales_rep_id`** (the invoice's OWN rep — 0018's `fk_sales_invoices_rep`, the commissions' own POSTED attribution axis; reviewed like code per the ANALYTICS_DATASETS D-23 contract) |
| The analytics api barrel | `modules/analytics/api/analytics.ts` — the module's PUBLIC surface formalized (DEPENDENCY_RULES §1: "application/ may import other modules' api/ surfaces") — executeDatasetQuery + the BuilderQuery types; the first cross-module consumer is this wave's target service |
| The controllers | `territories.controller.ts` (NINE routes: list/create/resolve-partner/get/patch/delete + the assignments' list/add/remove — the static resolve-partner route declared BEFORE the :id routes) + `targets.controller.ts` (SIX routes: list/create/vs-actual/get/update/delete — the static vs-actual route before :id) on the 0206-seeded keys, feature-gated on `crm.depth` |
| ROUTE_PERMISSIONS | **1,627 → 1,642** (the FIFTEEN routes, the dated note at the insertion site) |
| THE WEB SURFACES | `sales-territories.tsx` (the code-ordered tree cards + the parent links + the active badges + the assignment windows plane with the lane dialogs + the overlap hint) + `sales-targets.tsx` (the period picker + the vs-actual table — the API's dataset-executed rows verbatim + the honest N/A badges + the achievement badges + the axis-aware create dialog) + the two pages (the 401 redirect, the 403 forbidden ErrorState, the degrade-empty pools) + the NAV rows `sales.territories` + `sales.targets` (**NAV_ITEMS 181 → 183**; icons map-pin + bar-chart from the closed registry set) + the app-shell fallback crumbs + i18n **+55 ×2 (9,941 → 9,996 = 9,996 BY BOTH COUNTS)** |

## The gates this session

| The check | The result | The log |
|---|---|---|
| `targets-territories.db.spec` — T1 the tree (the floors, the soft-disable-first delete, the A7) · T2 the windows (the XOR law, the window order, **THE OVERLAP LAW** + the disjoint window landing, the removal, the at-a-date resolution) · S1 the register (the axis/period/amount floors, the NULLS-NOT-DISTINCT natural key) · S2 **THE VS-ACTUAL through the REAL dataset executor** (the rep bridge 800 = 80.00%; REP_LANE_UNRESOLVED; TEAM_ACTUAL_UNAVAILABLE; the territory window 1300 = 108.33% with the out-of-window/DRAFT/unassigned-lane exclusions) | **4/4 GREEN** | `targets-territories.db-w178.log` |
| identity-flows (the owner holds sales.targets + sales.territories, the viewer NONE, the 453 pin) | **21 GREEN** | `identity-flows-w178.log` |
| the analytics + __tests__ unit specs (the registry change covered) | **24 GREEN** | — |
| the permissions-drift CLI | **matrix 453 = seed 453 — OK, zero drift** | — |
| api typecheck (the heap-ceiling shape) + api lint | **GREEN** | — |
| web typecheck + web lint + the web unit battery + the contracts battery | **GREEN · GREEN · 117 files/621 GREEN (the standing count intact — the four nav-count pin copies extended) · 56 GREEN** | — |
| i18n parity | **9,996 = 9,996 + mobile 371 = 371** | — |
| docs:validate | **35/35** | — |

## The wave's honest catches (each self-caught, repaired + re-proven in the same increment)

1. **THE FIRST OVERLAP-PROBE RUN refused on the PG param-inference law** ("could
   not determine data type of parameter $4" — the probe's `IS NOT NULL` on the
   validTo parameter carries NO type context): the cast `::date` on both
   occurrences; the DB spec's debug pass (the territory lane's empty partner
   set) traced to the same probe refusing EVERY add — the main window never
   committed; re-proven 4/4 after the fix.
2. **THE MISSING AWAIT on the resolution read** (the `?? null` riding the
   PROMISE object, never its resolution — noUncheckedIndexedAccess surfaced it
   at the typecheck): `(await …) ?? null`.
3. **THE `journalIds[N]` UNCHECKED-INDEX class re-hit** (the W-177 lesson's own
   letter): the `!` assertions at the five fixture reads.
4. **THE D-05 RECONCILIATION** (the plan's "the order ownerUserId axis" vs the
   shipped schema — orders carry `sales_rep_id` → the PHASE-017 sales_reps
   register, NO user FK anywhere; `sales_targets.target_user_id` FKs users):
   the honest bridge is the EMAIL (the registers' one shared identity field),
   the dataset's rep axis rides the INVOICE'S OWN `sales_rep_id` (never an
   order join — the invoice carries its rep directly; the commissions' own
   POSTED law), and an unresolved user renders the honest N/A — disclosed at
   the store's own comment + the spec's REP_LANE_UNRESOLVED arm.
5. **THE MODULE-BOUNDARY LAW** (DEPENDENCY_RULES §1 — the first draft imported
   the analytics application internals): the analytics module's PUBLIC api
   barrel formalized (`api/analytics.ts`) + the target service's import moved
   to it.
6. **THE NEST ROUTE-ORDER LAW**: the static `resolve-partner` + `vs-actual`
   routes declared BEFORE the `:id` routes (the :id pipe would otherwise
   swallow them).
7. **THE WEB UNUSED-PROP CATCH** (the console's initialTargets never read —
   the vs-actual rows ARE the surface's data; the KINDS type-only array): both
   removed at the wave's own typecheck/lint run.

NEXT: W-179 (T-06 — rebates: the append-only agreements + the accrual job + the settlement + G-75 ATOMIC) on this head.
