# PHASE-060 W-176 — THE PIPELINE WEB BOARD (T-03 — /crm/opportunities)

The wave's envelope: `audit-evidence/phase060-w176/` — every gate re-run same-session on
the W-175 service head `c772cd71` + this wave's own changes.

## The delivery

| The piece | The evidence |
|---|---|
| `crm-opportunities.tsx` | The board: the tenant's configurable stage columns (OPEN first-class, WON/LOST the closed rails) · drag-between-stages (HTML5 DnD → the audited move endpoint; a LOST drop opens the reason dialog — the D-02 law; the WON drop freezes the card) · the weighted header per OPEN column (INV-043's shared derivation — the /opportunities/weighted rows verbatim, never a client-side recomputation) · the create dialog (title/stage/partner/owner/value/probability-override/expected-close/note) · the edit dialog (OPEN only — the frozen guard's own law) · the summary bar (the weighted total — the KPI feed) |
| `app/[locale]/crm/opportunities/page.tsx` | The server page: the board reads (stages → rows → weighted, the supporting pools degrade to empty), the 403 forbidden state, the 401 redirect, the AppShell + the registry-driven crumbs |
| The NAV registry | **NAV_ITEMS 179 → 180 + the FIFTEENTH group** (`crm`, inserted after sales — the producer→consumer adjacency): the `crm.opportunities` row (featureKey `crm.depth` + permission `crm.opportunities`, the icon `route`, archetype dashboard, ⌘K registry-driven). The LEAD board at /crm/pipeline untouched (audit §21) — the two boards coexist |
| The fallback crumbs | `"crm/opportunities": { group: "crmNavSection", label: "crmOppBoardTitle" }` (nav-fetch failure only — the support-sessions rule) |
| i18n | **+28 keys ×2 AR/EN** (the board title, the weighted labels, the stage labels, the create/edit/lost dialogs, the notices, the drag hint) — **9,865 → 9,893 = 9,893 BY BOTH COUNTS** |
| The pin sites | The FOUR nav-count/group pins extended in the SAME increment with the dated W-176 notes (governance-nav-rows · analytics-nav-rows · payments-commerce-nav-rows · tax-nav-rows — the W-149/W-170 class, honored from the FIRST increment) |

## The gates this session

| The check | The result |
|---|---|
| web typecheck | **GREEN** |
| web unit battery | **117 files · 621 passed** (the standing count intact — the six pin extensions in the count) |
| contracts unit battery | **2 files · 56 GREEN** (the navigation change covered) |
| i18n parity (web) | **9,893 = 9,893 — 100%** |
| i18n parity (mobile) | **371 = 371 standing** |
| docs:validate | **35/35** |
| api typecheck (the contracts rebuild) | **GREEN** |

## The wave's honest catches (each self-caught, repaired + re-proven in the same increment)

1. **THE UI-PRIMITIVE SIGNATURES**: the first draft assumed shadcn-style props (`onChange`,
   `message` notices, `Card` with drag handlers) — the house primitives are
   `onValueChange` setters, children-notices, and a presentational-only Card. Repaired
   to the house shapes (the draggable card is a token-classed div with role=button +
   the keyboard Enter arm).
2. **THE ICON REGISTRY**: `kanban`/`contact` are not in the closed 128-icon registry —
   the group takes `user-plus`, the board row takes `route` (the registry's own law:
   never an unregistered icon).
3. **THE PIN-SITE LAW (the W-149/W-170 class)**: the crm group insertion shifted the
   group count 14 → 15 and the item count 179 → 180 — SIX stale assertions across FOUR
   test copies caught by the wave's own battery run, each extended with the dated note
   in the same increment (never a re-learned lesson).
4. **THE TS NARROWING**: the primary-error ternary did not narrow the three board
   reads — restructured to the explicit per-read branches (the lead page's own shape).
