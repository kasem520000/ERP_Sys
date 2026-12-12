# PHASE-060 W-184 — THE DROP-SHIP CHAIN (T-11 — the drop_ship_links chain order line → supplier PO → ship-confirm → customer billing + G-76 ATOMIC (the COGS-at-ship-confirm golden) + the full-chain DB spec)

The wave's envelope: `audit-evidence/phase060-w184/` — every log same-session on
the W-183 head `1b7f23f6` + this wave's own changes. ONE migration
(**0210** — the chain 209 → 210, `sales_channel_axis` → `drop_ship_plane`):
the `sales_order_lines.fulfillment_mode` flag + CHECK, THE 2196
DROP_SHIP_TRANSIT chart-template marker, and the `sales.drop_ship`
permission-key seed; the drift **453 → 454** (keys-seed-first — both sides
together in the same increment); ROUTE_PERMISSIONS **1,675 → 1,680** (the
FIVE routes); ENTITY_CATALOG **465 UNCHANGED** (one additive column on an
existing table — the 0204 register already carries the chain).

## The delivery

| The piece | The evidence |
|---|---|
| **MIGRATION 0210** | §1 `sales_order_lines.fulfillment_mode` — text NOT NULL DEFAULT 'STANDARD' + the `ck_sales_order_lines_fulfillment_values` CHECK (STANDARD \| DROP_SHIP — the additive axis; every historical line rides the STANDARD default verbatim, never rewritten — the 0208/0209 ADDITIVE-ONLY precedent). §2 THE 2196 TRANSIT MARKER (the 0207 rebate-pair precedent): 'Drop-ship goods in transit' LIABILITY under 2100, purpose DROP_SHIP_TRANSIT — the credit leg of the G-76 journal; existing tenants map once, **fail-closed PURPOSE_NOT_MAPPED until then**. §3 THE `sales.drop_ship` KEY (the 0206 grants-block shape — keys-seed-first): the ONE key granted to the OWNER + SALES templates only (the accountant/viewer/cashier/warehouse templates get NONE — the G-76 journal is a posting-engine act under the standing accounting keys, never this key's scope). The chain 209 → 210 · catalog 465 UNCHANGED · the drift 453 → 454 · the Drizzle mirror gains the column |
| The drop-ship store/service/controller | The link's creation act IS the supplier PO — the PO mints DRAFT through the EXISTING `PurchaseOrderService` via the purchasing module's published api barrel (**never a second PO path** — the W-178 analytics precedent): the order's branch + the order's currency (a foreign-currency order refuses — the chain never fabricates a rate), ONE line at the REQUIRED supplier cost, the supplier's own typed floors verbatim; the ship-confirm (source `drop_ship:{linkId}:ship_confirm`, INV-013 idempotent, through the standing PostingService seam — the posting engine NEVER touched) posts **DR COGS · CR DROP_SHIP_TRANSIT at round₄(qty × the PO line's unit cost) with entryDate = THE CONFIRM EVENT** (THE G-76 LAW), then the marks land together (ship_confirmed_at + cogs_journal_id); the billing bind (the POSTED invoice line carrying the link's own item) flips BILLED and NEVER rewrites the journal; the cancel refuses on the immutable shipped history. The FIVE routes (list/create/get/ship-confirm/bind-billing) → ROUTE_PERMISSIONS 1,675 → 1,680 |
| The order-line flag surfaced end-to-end | The service/store/zod/api-types — `fulfillmentMode` rides the create + every read (the web's `SalesOrderLineRow` gains the required axis) |
| G-76 ATOMIC | The JOURNAL_RULES canon row after G-75 + **note 28** (the chain ladder + the journal shape + the worked example); the ID_LEDGER 060-row flip (G-76 IMPLEMENTED — INV-043 stays reserved for W-185); the check-id-ledger probe's move (G-75 → G-77, the TWELFTH move — see the catches); the SALES_AND_CRM §7 (the chain ladder §7.1 + the G-76 journal §7.2) + the delivered-so-far table + the roadmap; the AUTHORIZATION_MATRIX §3.36 row |
| **THE GOLDEN SUITE** — `drop-ship.db.spec` | **C1 THE CHAIN** — the link lands PO_CREATED with its PO pair (the PO DRAFT through the REAL purchasing plane); the refusal arms: the STANDARD-line link, the qty beyond the line's, the duplicate, the unknown line. **S1a/S1b THE SHIP-CONFIRM** — before ISSUED the refusal (the tenant runs their own purchasing workflow); after submit → approve → issue: the confirm at 2026-06-20 posts the journal legs EXACT (DR COGS 5100 · CR DROP_SHIP_TRANSIT 2196 at round₄(10 × 55.000000) = 550.0000) with **entry_date = 2026-06-20 EXACTLY — the three-distinct-timestamps proof: the order 2026-06-10 < the journal 2026-06-20 < the billing 2026-06-25**; the second confirm refuses (the idempotence law). **S2 THE FAIL-CLOSED TRANSIT LAW** — the un-mapped 2196 tenant refuses PURPOSE_NOT_MAPPED with ZERO residue (no marks, no journal rows); the re-mapped recovery confirms and posts. **B1 THE BILLING** — the POSTED invoice's line binds the chain's last slot; the wrong-item + wrong-invoice refusals; the immutable-shipped CANCELLED law (and the legal pre-ship cancel) |

## The gates this session

| The check | The result | The log |
|---|---|---|
| `drop-ship.db.spec` — the full-chain golden (C1 + S1a/S1b + S2 + B1) | **5/5 GREEN** | `drop-ship.db-w184.log` |
| the sales regression suites through the modified create/read (golden + returns + operations) | **32 GREEN (3 files)** | `sales-regression-w184.log` |
| the W-180/W-181/W-182 matrices (the trace pins + the channel/registry laws intact) | **9/9 + 7/7 + 5/5 GREEN** | `price-agreements-w184.log` + `price-rules-w184.log` + `sales-channels-w184.log` |
| the W-179 rebates suite standalone (the standing protocol) | **10/10 GREEN** | `rebates-w184.log` |
| the W-183 delivery-scheduling suite | **4/4 GREEN** | `delivery-scheduling-w184.log` |
| identity-flows | **21 GREEN** | `identity-flows-w184.log` |
| api-key-lifecycle | **6 GREEN** | `api-key-lifecycle-w184.log` |
| the FULL api unit battery | **115 files · 1,455 GREEN (the standing count intact)** | `battery-api-w184.log` |
| the web unit battery | **117 files · 621 GREEN (the standing count intact)** | — |
| the permissions-drift CLI | **matrix 454 = seed 454 — OK, zero drift** | — |
| the id-ledger CLI | **0 errors — implemented G 76 · INV 42 · BR 108** (the flip verified) | — |
| the id-ledger self-test | **PASS (the probe move re-proven — probes 1…9d OK)** | — |
| docs:validate | **35/35** | — |
| i18n parity (web) | **10,063 = 10,063** | — |
| i18n parity (mobile) | **371 = 371** | — |
| api typecheck (2560 heap) + lint | **GREEN ×2** | — |
| web typecheck + lint (after the fixture pin) | **GREEN ×2** | — |
| contracts + ui typecheck + lint | **GREEN ×4** | — |

## The wave's honest catches (each self-caught, repaired + re-proven in the same increment)

1. **THE WEB FIXTURE PIN**: the api-types' new REQUIRED
   `fulfillmentMode` axis broke the stale ATP fixture
   (`atp-promise-point.test.tsx`'s `LINE_STALE`) at the web typecheck —
   TS2741, caught by the finisher's own CLI gate before any commit; the
   pin copied verbatim (`fulfillmentMode: "STANDARD"` — the pin-copy
   discipline), the file's 4 tests re-proven + the full web battery
   117/621 GREEN in the same increment.
2. **THE ID-LEDGER PROBE MOVE**: the W-179 flip made G-75 IMPLEMENTED, so
   the still-G-75-leaning self-test fixture went QUIET under
   checkCrossRefs's implemented-skip (the probe asserted ONE finding
   where the skip produced ZERO — an honest catch of this wave's own full
   self-test run); the probe moved to G-77, reserved for PHASE-061 (the
   mismatched claimant stays 057 — the W-15 precedent's TWELFTH move),
   re-verified against the tool (probes 1…9d all OK).
3. **THE HONEST ARMS OF THE CHAIN ITSELF** (disclosed in the service's
   own letter): the CURRENCY LAW — a foreign-currency order refuses
   (the chain never fabricates a rate); the TRANSIT LEG'S HONEST SHAPE —
   no inventory row ever lands in the tenant's own warehouse for a
   drop-ship line (the credit rides the 2196 goods-in-transit liability
   until the supplier invoice settles it through the standing AP plane);
   the ROUTE-ORDER LAW — the `drop-ships` segment precedes `:id` (the
   Nest route-order law); the golden suite's DETERMINISM LAW — dedicated
   DS-W184-* documents only, the ledger reads entry-id-scoped (never
   tenant-wide balances).

NEXT: W-185 (T-12 — forecasting: the weighted pipeline + the history-based baseline + the `sales_forecasts` snapshot records per period + INV-043 ATOMIC (the canon row + the consistency suite across board/list/forecast/KPI/report) + the `sales.pipeline-forecast` report contract) on this head.
