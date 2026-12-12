# PHASE-060 W-180 — THE PRICE AGREEMENTS (T-07 — the contract register + THE RESOLUTION PRECEDENCE ENGINE + the overlap/priority golden matrix + the trace breadcrumb + the /pricing/agreements surface)

The wave's envelope: `audit-evidence/phase060-w180/` — every log same-session on
the W-179 head `c84a71b9` + this wave's own changes.

## The delivery

| The piece | The evidence |
|---|---|
| migration `0208_price_trace.sql` | THE RESOLUTION-TRACE COLUMNS (D-08's own letter: «The winner + the full trace (each layer's candidate + the rejection reason) lands as the resolution breadcrumb on the priced line (the quotes/orders surfaces gain the trace field — additive)»): the ADDITIVE-ONLY law (the 0204 scheduling-columns precedent) — `quotation_lines.price_trace` + `sales_order_lines.price_trace` jsonb NULL + the two partial tenant indexes (`WHERE price_trace IS NOT NULL`); the chain **207 → 208**; ENTITY_CATALOG 465 UNCHANGED (additive columns on existing tables, never new tables); the drift 453 UNCHANGED (the 0206-seeded `pricing.agreements` key binds its routes at THIS wave); the manifest + `_journal` + the migrations spec pin extended in the SAME increment; the Drizzle mirror gains the two columns |
| `price-agreement.store.ts` | The ONLY writer of the 0203 `price_agreements` register — the insert (DRAFT), the duplicate-no probe, the lifecycle flip (the register's ONE designed mutation), **THE RESOLUTION HOT-PATH PROBE** (D-08 level 1, the OA-06 P3 budget row): the ACTIVE × the window covers the date × the customer axis (the partner itself OR its tier family) × the item × the qty bounds × the channel axis (a NULL-channel agreement covers every channel) — ordered by the precedence algebra **priority DESC → the partner-over-tier specificity → the newest valid_from**; the engine picks + traces, the algebra is never a SQL trigger |
| `price-agreement-service.ts` | The register laws as the 422 mirrors of the 0203 CHECK floors: the customer-axis XOR (EXACTLY ONE of the named partner or the tier family — BR-003's resolution order), the window order, the qty-bounds order, the price/priority floors, the item/partner/tier existence, the one-row-per-no law, the A7 not-found; the state ladder DRAFT → ACTIVE (the probe's only in-force class) → EXPIRED/CANCELLED (terminal; the priced fields FROZEN — corrections supersede with a new row, never a rewrite, the rebate ladder's own law class); every write on the append-only audit ledger; the resolve PROBE (D-08's full ladder — the same derivation the quote/order lines freeze) |
| **THE RESOLUTION PRECEDENCE ENGINE** (`pricing.ts` — `resolveSalesPriceTraced`) | D-08's ladder: (1) **AGREEMENT** — the probe's ordered candidates, the highest priority first, every loser a SKIP step with its precedence reason; (2) **CHANNEL_PRICE** — the `sales_channels` registry's per-channel price-list link (the read seam `sales-channels.store.ts` lands now — ONE read, `findChannelById`; the registry's full CRUD + the migration-off-free-text law land at W-182, disclosed), the list's tier rows resolving by qty; (3) **the BR-003 chain VERBATIM** — CUSTOMER_LIST → TIER_LIST → BASE_PRICE → MANUAL through the standing `resolveSalesPrice` (the shared derivation, never a second implementation; the FORMULA layer's evaluation on the customer's list lands with its writer wave W-181, disclosed); every layer's candidate + rejection in the trace (`[{layer, outcome, unitPrice, reason}]`); the precedence NEVER silently changes a posted invoice — the resolution runs at QUOTE/ORDER time and is frozen into the document |
| The document planes (`quotations.ts` + `orders.ts` + `sales.store.ts`) | unitPrice NULL → the traced ladder resolves + the breadcrumb frozen into the line at creation (0208); explicitly-priced lines carry no trace (the caller's own price IS the provenance); the line reads surface `price_trace` |
| `price-agreements.controller.ts` | **SIX routes** on the 0206-seeded `pricing.agreements` key, feature-gated `crm.depth`: list/create/resolve/get/activate/cancel — the static `resolve` segment declared BEFORE `:id` (the Nest route-order law, the W-178 lesson); ROUTE_PERMISSIONS **1,655 → 1,661** (the dated note at the insertion site) |
| The domain errors | The three-class family in `sales-errors.ts` (PRICE_AGREEMENT_NOT_FOUND/INVALID/STATE — the stable API contracts, the A7 not-found shape) |
| **THE WEB SURFACE** | `pricing-agreements.tsx` (the register table + the create dialog with the PARTNER/TIER axis toggle + the lifecycle actions + **THE RESOLUTION PROBE** rendering the full ladder verbatim — every layer, the WIN/SKIP badges, the candidate + the rejection reason; the API derives, the surface never recomputes) + the page (the 401 redirect, the 403 forbidden ErrorState, the degrade-empty pools) + the NAV row `pricing.agreements` (**NAV_ITEMS 183 → 184; THE SIXTEENTH GROUP** — the pricing shell's first item; the rules + channels items land with their waves W-181/W-182) + the app-shell fallback crumbs + i18n **+35 keys ×2 (9,996 → 10,031 = 10,031 BY BOTH COUNTS)** + mobile 371 standing |
| The canon docs | **BR-003's precedence WIDENED** in BUSINESS_RULES (the existing-id extension: the contract agreements + the channel price sit ABOVE the list chain, the trace frozen into the line — never a new BR id, the plan's own §0c letter) + **SALES_AND_CRM §3** (the D-20 canon-doc law: the register model, the precedence ladder, the trace breadcrumb, the register's own floors, the probe route; the delivered-so-far table + the per-wave roadmap extended) |

## The gates this session

| The check | The result | The log |
|---|---|---|
| `price-agreements.db.spec` — R1 the register laws (the axis XOR both arms, the duplicate no, the window/qty/price floors, the A7, the state ladder — the double-activate, the cancel arms, the history immutability) · M1 **THE AGREEMENT LAYER BEATS THE CHAIN** (90 over the base 100, one WIN step) · M2 **THE OVERLAP MATRIX** (the highest priority wins; the partner-over-tier specificity tie; the newest-valid_from tie; the losers' SKIP reasons) · M3 **THE QTY BOUNDS** (below min SKIP → the customer's list; inside WINS; above max SKIP) · M4 **THE WINDOW** (the future/expired SKIP; the in-window WINS) · M5 **THE CHANNEL AXIS** (the channel-scoped agreement matches only with the channel; the without-channel honest MANUAL) · M6 **THE AGREEMENT BEATS THE CHANNEL-PRICE LAYER** (the contract 90 wins over the channel's linked list 70) · M6b **THE CHANNEL-PRICE LAYER** on an agreement-free customer (the channel's list 70 WINs; without the channel the base 100) · M8 **THE PERSISTED BREADCRUMB (0208)** (a REAL quotation through the REAL service freezes the trace into its line: the AGREEMENT WIN step + the line's unit price = the agreement's price) | **9/9 GREEN** | `price-agreements.db-w180.log` |
| the sales golden + operations DB suites (the quotation/order/invoice planes — the trace columns' additive regression proof) | **27 GREEN** | — |
| the rebates DB suite (the W-179 head intact through the shared sales fixtures) | **10/10 GREEN** | — |
| identity-flows (the owner holds pricing.agreements from the 0206 seed, the viewer NONE, the 453 pins) | **21 GREEN** | `identity-flows-w180.log` |
| the migrations unit spec (the 208-chain pin) | **4 GREEN** | — |
| the FULL api unit battery | **115 files · 1,455 GREEN (the standing count intact)** | — |
| the web unit battery (the FOUR nav-count pin copies extended: 16 groups, 184 items) | **117 files · 621 GREEN (the standing count intact)** | — |
| the contracts battery | **56 GREEN** | — |
| the permissions-drift CLI | **matrix 453 = seed 453 — OK, zero drift** | — |
| the id-ledger CLI | **0 errors — implemented G 75 · INV 42 · BR 108** (no golden flips this wave; G-76 + INV-043 stay reserved for W-184/W-185) | — |
| docs:validate | **35/35** | — |
| i18n parity (web) | **10,031 = 10,031** | — |
| i18n parity (mobile) | **371 = 371** | — |
| api typecheck (the heap-ceiling shape 2560) + api lint | **GREEN · GREEN** | — |
| web typecheck + web lint + contracts typecheck + contracts lint | **GREEN · GREEN · GREEN · GREEN** | — |

## The wave's honest catches (each self-caught, repaired + re-proven in the same increment)

1. **THE HEX-SAFETY CLASS (the fixture UUIDs)**: the spec's direct-master-data
   seeds (the W-178 precedent for the price lists) carried the mnemonic literals
   `…00l1`/`…00r1`/`…00l2`/`…00r2` — the letters `l`/`r` are NOT hex and
   PostgreSQL's uuid type refuses them outright (the whole first DB run red).
   The fix: the hex-safe `…00a1`/`…00b1`/`…00a2`/`…00b2` pair; re-proven 9/9.
2. **THE SCALE-HONESTY CLASS (the golden matrix's own strings)**: the matrix's
   first draft pinned the agreement layer's prices at the 6dp string shape
   ("90.000000") — but the 0203 foundation's committed `price_agreements
   .unit_price` column is **numeric(19,4)** and renders "90.0000" (the document
   line columns are 19,6 — the mixed-register reality). Seven arms corrected
   to the register's honest 4dp (M1/M2 ×3/M3/M4/M5/M6 + the M8 trace step),
   the M8 line column keeps its 19,6 shape ("90.000000" at the line), the
   disclosure comment pinned at both assertions; re-proven 9/9. The wave's own
   W-179 precedent class ("COALESCE-empty-set formatting — scale-honest strings
   everywhere") applied to the golden strings.
3. **THE GROUP-NUMBER COMMENT**: the NAV_GROUPS insertion comment said "THE
   FIFTEENTH GROUP" — the `crm` group is the fifteenth (W-176, its own dated
   note), the pricing shell is **THE SIXTEENTH** (the type-union comment + the
   four nav-test pins already said 16); both comment sites corrected.

NEXT: W-181 (T-08 — the formula pricing: `price_list_rules` + the cost/margin/
rounding formulas + the preview parity + the `pricing.rules` gating) on this head.
