# PHASE-060 W-177 — THE CAMPAIGNS + THE ROI (T-04 — the register + the attribution + the memo costs + the ROI read + the /crm/campaigns surface)

The wave's envelope: `audit-evidence/phase060-w177/` — every log same-session on
the W-176 board head `9ba3c2fb` + this wave's own changes.

## The delivery

| The piece | The evidence |
|---|---|
| `campaign.store.ts` | The ONLY writer of the crm-owned `campaigns`, `campaign_members`, `campaign_costs` tables — the ambient-tenant UoW law (INV-018); **the ROI computation (D-04's attribution window law)**: Σ total_net of the POSTED invoices whose customer ∈ (the PARTNER members ∪ the lead-converted partners — the `leads.partner_id` provenance link) with the invoice_date inside [starts_on, ends_on + 30 days]; the division guard (`roiPercent` NULL when Σ costs = 0 — the honest shape, never an Infinity); the costs are a documented MEMO register (never auto-posted — the honest boundary the phase doc §2 records) |
| `campaign-service.ts` | The register laws: the window-order floor (starts_on ≤ ends_on), the status floor (DRAFT/ACTIVE/COMPLETED/CANCELLED), the A7 not-found, the cost amount/date floors; the attribution member laws (a LEAD requires the lead id; a PARTNER requires the partner id; the removed member/cost must be on THIS campaign); every write on the append-only audit ledger |
| `campaigns.controller.ts` | The ELEVEN routes on the 0206-seeded `crm.campaigns` key + the `crm.depth` feature gate: the register's list/create/get/update + the members' list/add/remove + the costs' list/add/remove + the ROI read — zod floors, envelope shapes, Idempotency-Key by the global POST guard |
| The module wiring | `CampaignsController` + `CampaignService` registered in `CrmModule` |
| ROUTE_PERMISSIONS | **1,617 → 1,627** (the ELEVEN routes, the dated note at the insertion site — keys-seed-first honored: the 0206 seed at W-174, the binding in this same service wave) |
| THE WEB SURFACE | `crm-campaigns.tsx` (the register cards + the status badges + the create/edit dialogs + the members plane (LEAD\|PARTNER add/remove) + the costs plane (add/remove) + the ROI quartet (revenue/cost/percent/invoices — NULL renders the honest dash)) + `app/[locale]/crm/campaigns/page.tsx` (the server reads; the partners/leads pools degrade to empty; the 401 redirect; the 403 forbidden ErrorState) + the NAV row `crm.campaigns` (**NAV_ITEMS 180 → 181**, the CRM group's second item; icon `pie-chart` from the closed registry set; ⌘K registry-driven) + the app-shell fallback crumb + i18n **+48 ×2 (9,893 → 9,941 = 9,941 BY BOTH COUNTS)** |

## The gates this session

| The check | The result | The log |
|---|---|---|
| `campaigns.db.spec` — C1 the register (the window-order law, the status floor, the A7 not-found) · C2 the members (the LEAD/PARTNER laws, the NULLS-NOT-DISTINCT duplicate unique 23505, the removal + re-add cycle) · C3 the memo costs (the amount/date floors, **no journal ever lands** — the ledger keeps exactly the five fixture AR journals) · C4 **THE ROI — the attribution window law** (the in-window 1000 + the 30-day-tail 500 at ends_on + 30 inclusive + the lead-converted 400 = 1900; the out-of-window 700, the non-member 900, the DRAFT excluded; the division guard NULL) | **4/4 GREEN** | `campaigns.db-w177.log` |
| identity-flows (the ROUTE_PERMISSIONS loops: the owner template holds `crm.campaigns`, the viewer holds NONE of the new keys, the 453-count pin, the platform-admin plane) | **21 GREEN** | `identity-flows-w177.log` |
| the crm unit specs + migrations.spec | **102 GREEN** | — |
| the permissions-drift CLI | **matrix 453 = seed 453 — OK, zero drift** | — |
| api typecheck (the heap-ceiling shape) + api lint | **GREEN** | — |
| web typecheck + web lint + the web unit battery + the contracts battery | **GREEN · GREEN · 117 files/621 GREEN (the standing count intact — the four nav-count pin copies extended) · 56 GREEN** | — |
| i18n parity | **9,941 = 9,941 + mobile 371 = 371** | — |
| docs:validate | **35/35** | — |

## The wave's honest catches (each self-caught, repaired + re-proven in the same increment)

1. **THE FIRST RUN'S FAILED LOG** (kept in the git history's working set at its
   occurrence, superseded by `campaigns.db-w177.log`): the fixture ACTOR was a
   raw `generateUuidV7()` — the audit store's actor resolution FK-checks
   `users(id)` first (the W-92 law), and the garbage uuid fell through to
   `actor_api_key_id` → the `fk_audit_events_actor_key` refusal. Repaired:
   the seeded REAL user (the leads/sales fixtures' own precedent), the fixed
   fixture uuid `6000006a-…0aa`.
2. **THE FK ORDER**: `leads.partner_id` FKs `partners(id)` in the raw 0027 SQL
   (the drizzle mirror doesn't declare it) — the converted-lead row landed
   before the partners rows. Repaired: the partners first, the dated comment
   at the reorder site.
3. **THE PG PARAM-INFERENCE LAW**: the numbered-param CASE branches in the
   invoice seeder ("inconsistent types deduced for parameter $6") + the
   `ck_sales_invoices_totals` floor (total_gross = total_net + total_tax —
   the vehicles-spec precedent's shape) + the `uq_sales_invoices_tenant_no`
   natural key (all six fixture ids share their first 8 uuid chars — the
   distinct tail `slice(-12)` now rides the invoice_no).
4. **THE ABORTED-TX / PER-ARM-WORLD LAW** (the workflow spec's own precedent
   «كل ذراع رفضٍ على عالمه»): the duplicate-member's failed INSERT aborts its
   ambient transaction — the happy-path members moved to their own committed
   world BEFORE the refusal arm; the drizzle-wrapped 23505 rides
   `DrizzleQueryError.cause` (the bridge precedent's raw client reaches it
   bare — the dated note at the assertion site).
5. **THE BARE-ZERO SHAPE**: PG renders an EMPTY numeric sum as the bare "0"
   (the scale pads only when a row carries it) — the numeric comparison, never
   a string-shape guess.
6. **THE PIPE-EXIT PATHOLOGY** (the W-170 exit-code law's own class, re-hit):
   the first api typecheck read GREEN behind `tail -5`'s npm-notice lines
   while `$?` captured the pipe's LAST command — the tsc errors (the
   controller's missing `Put` import + the `journalIds[N]` unchecked-index
   accesses under noUncheckedIndexedAccess) surfaced at the contracts-rebuild
   re-run. Repaired: both fixed, the exit captured on tsc itself, the full
   output read (never a tail window).
7. **THE W-176 INHERITED WEB-LINT PAIR** (that wave's gates list never ran the
   web lint — caught by THIS wave's own gate run): the board's raw `260px`
   (`min-w-[260px]` → the token-scale `min-w-64`) + the unknown-rule disable
   comment (`jsx-a11y/no-static-element-interactions` not found — removed);
   the same class honored in this wave's own console (`2fr_3fr` grid, no raw
   px). Both repaired here, disclosed per the same-increment law.

NEXT: W-178 (T-05 — targets + territories + the vs-actual aggregation) on this head.
