# PHASE-060 W-183 — THE DELIVERY SCHEDULING (T-10 — the scheduled_date/window fields surfaced end-to-end + the fulfillment-planning lane + the honest 056 fallback)

The wave's envelope: `audit-evidence/phase060-w183/` — every log same-session on
the W-182 head `1324a26f` + this wave's own changes. NO migration (the 0204
foundation's own scheduling slot — `scheduled_date`/`window_from`/`window_to` +
the window-shape CHECK + the lane index — landed at W-174; this wave SURFACES
them: the create API, the reads, the console); NO new permission keys (the
surface rides the standing `sales.deliveries.view/create`); ROUTE_PERMISSIONS
**1,675 UNCHANGED** (the lane is a client view of the standing list — zero new
routes, zero drift).

## The delivery

| The piece | The evidence |
|---|---|
| The store + service | The create path gains the three optional scheduling fields (the dated D-11 comments — logistics metadata ONLY, never journal axes); the INSERT + `DELIVERY_COLUMNS` + `DeliveryNoteRow` surface them on every read; the posting path UNTOUCHED |
| The validation | The zod mirror of the 0204 CHECK (`window_to ≥ window_from` — the superRefine first line, the DB's CHECK the last line); the HH:MM[:SS] window regex |
| **THE FULFILLMENT-PLANNING LANE** | `/{locale}/sales/deliveries?view=schedule` — the existing deliveries surface's own ADDITIVE extension (the register view untouched, the house searchParams pattern): the scheduled board groups the notes by `scheduled_date` ascending with the window per note; the unscheduled notes stand apart as the backlog group; the create form gains the scheduling fields with the client-side window guard |
| **THE HONEST 056 FALLBACK** | The board's muted note verbatim: carrier tracking rides the INVOICE-anchored PHASE-056 carrier plane (`carrier_shipments.invoice_id NOT NULL`, the `integrations.carriers` gate) — a delivery note (the pre-invoice document) has NO carrier linkage, and none is fabricated (the plan's own letter, §6.3) |
| The canon docs | SALES_AND_CRM §6 NEW (the D-20 canon-doc law: the fields, the lane, THE HONEST FALLBACK) + the delivered-so-far table + the roadmap |

## The gates this session

| The check | The result | The log |
|---|---|---|
| `delivery-scheduling.db.spec` — S1 THE SURFACING (the 0204 columns ride create + read back; the nulls without them; the DRAFT contract unchanged) · S2 THE WINDOW-SHAPE REFUSAL (the reversed window refused by the DB's own `ck_delivery_notes_window_shape` — the DrizzleQueryError cause chain walked to SQLSTATE 23514, the whole create UoW rolled back zero-residue) · S3 THE POSTING-UNCHANGED LAW (the scheduled note posts through the REAL path: the journal exists, the number mints, the scheduling SURVIVES untouched — never journal axes) · S4 THE LANE READ (the lane's data contract: the scheduled grouped by date, the unscheduled apart) | **4/4 GREEN** | `delivery-scheduling.db-w183.log` |
| the sales regression suites through the modified INSERT + projection (golden + returns + operations — the create→post→convert chain) | **32 GREEN** | `sales-regression-w183.log` |
| the W-180/W-181/W-182 matrices (the trace pins + the channel/registry laws intact) | **9/9 + 7/7 + 5/5 GREEN** | `price-agreements-extended-w183.log` + `price-rules-extended-w183.log` + `sales-channels-extended-w183.log` |
| identity-flows | **21 GREEN** | `identity-flows-w183.log` |
| the rebates suite STANDALONE (the standing protocol) | **10/10 GREEN** | `rebates-regression-w183.log` |
| the FULL api unit battery | **115 files · 1,455 GREEN (the standing count intact)** | — |
| the web unit battery | **117 files · 621 GREEN (the standing count intact)** | — |
| the contracts battery | **56 GREEN** | — |
| the ui battery | **3 files · 43 GREEN** | — |
| the permissions-drift CLI | **matrix 453 = seed 453 — OK, zero drift** | — |
| the id-ledger CLI | **0 errors — implemented G 75 · INV 42 · BR 108** | — |
| docs:validate | **35/35** | — |
| i18n parity (web) | **10,063 = 10,063** | — |
| i18n parity (mobile) | **371 = 371** | — |
| api + web + contracts + ui typecheck + lint | **GREEN ×8** | — |

## The wave's honest catches (each self-caught, repaired + re-proven in the same increment)

1. **THE TIME-READ SHAPE**: PostgreSQL's `time::text` renders the second
   precision ("09:00" stored → "09:00:00" read) — the spec asserts the honest
   DB read-back shape; the board normalizes `HH:MM:SS → HH:MM` for display (the
   crm-tasks precedent), the zod accepts both shapes (the round-trip law).
2. **THE DELIVERY LINE'S TAX AXIS**: the golden spec's minimal line carries NO
   tax code — delivery lines carry no tax axis (the G-03 chain posts COGS
   only); the note disclosed, the shape copied from the standing G-03 usage.
3. **THE HOUSE INPUT UNION**: the `@erp/ui` Input's `type` union carries no
   `"time"` — the window fields ride the house raw-`<input type="time">`-inside-
   label pattern (the treasury/accounting date-input precedent), disclosed in
   the code comment.
4. **THE S2 REJECTION SHAPE**: the DB CHECK's refusal surfaces through
   drizzle as a DrizzleQueryError whose `.cause` is the raw pg error
   (SQLSTATE 23514, the constraint name) — the spec walks the cause chain and
   asserts exactly that shape + the zero-residue rollback (the zod at the
   controller is the first line; the suite proves the DB-side last line).

NEXT: W-184 (T-11 — drop-ship: the drop_ship_links chain (order line → supplier PO → ship-confirm → customer billing) + G-76 ATOMIC (the canon row + the golden suite: COGS recognized at supplier ship-confirm) + the full-chain DB spec) on this head.
