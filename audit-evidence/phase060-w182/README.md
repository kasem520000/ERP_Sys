# PHASE-060 W-182 — THE SALES CHANNELS (T-09 — the governed registry + the invoice axis binding + the channel feed through the engine + the /pricing/channels console)

The wave's envelope: `audit-evidence/phase060-w182/` — every log same-session on
the W-181 head `919fbd11` + this wave's own changes.

## The delivery

| The piece | The evidence |
|---|---|
| migration `0209_sales_channel_axis.sql` | THE D-10 LAW'S OWN COLUMNS + SEED: the ADDITIVE `sales_invoices.sales_channel_id` uuid NULL + the (tenant, channel) index + the guarded FK (ON DELETE RESTRICT) — NEW documents bind the registry by id; the legacy `channel` text column + its CHECK ride VERBATIM (the posted documents immutable — the migration-off-free-text law's historical arm); THE SEED MAPPING: the standing free-text values mapped to registry rows where an obvious mapping exists — **STANDARD → "Standard sales"** + **POS → "POS terminal"** per tenant, idempotent, the mapping note recorded in the rows themselves. The chain **208 → 209**; the catalog 465 UNCHANGED; the drift 453 UNCHANGED (the 0206-seeded `sales.channels` key binds its routes at THIS wave); the manifest + journal + the spec pin extended in the SAME increment |
| `sales-channels.store.ts` | The ONLY writer of the 0203 registry — the insert, the code-UNIQUE probe, the list, the configuration update (**the code is IMMUTABLE — the registry key never rewrites**, version + 1), the lifecycle flag flip + the W-180 read seam (findChannelById — the engine's channel-price level) preserved |
| `sales-channels-service.ts` | The 0203 CHECK floors' 422 mirrors (the code shape 1..64, the name shape 1..200, the duplicate code per tenant, the price-list link A7); the A7 not-found; the no-op lifecycle flips refuse explicitly; every write on the audit ledger |
| `sales-channels.controller.ts` | **SIX routes** on the 0206-seeded `sales.channels` key, feature-gated `crm.depth`: list/create/get/update(PATCH — no code, immutable)/activate/deactivate; **ROUTE_PERMISSIONS 1,669 → 1,675** (the honest recount: the W-180/W-181 ledger notes under-counted the standing array by one — measured 1,662 pre-W-181, corrected at this ledger, disclosed) |
| **THE INVOICE BINDING** (D-10's binding arm) | `sales_invoices.sales_channel_id` written through the REAL invoice service: the create API accepts the registry id; an unknown id refuses `SALES_CHANNEL_INVALID` ("does not exist — bind the governed registry"); an INACTIVE row refuses ("bind an active registry row"); NO free-text input path exists (the zod carries the id only); the POS path's internal legacy stamp rides verbatim |
| **THE CHANNEL FEED** (D-08's engine axis on the document plane) | The quotation + sales-order create inputs gain the transient `salesChannelId` — the channel-price level (§3.2's (2)) resolves at QUOTE/ORDER time and the trace freezes the evidence into the priced line (the channel rides the frozen breadcrumb, never a new column on quotes/orders — the additive-only law); the invoice persists the axis for attribution |
| **THE WEB SURFACE** | The `/pricing/channels` console (the registry table + the create dialog + the update dialog — code immutable, name/nameAr/the price-list link + the lifecycle toggles) + the page (the 401 redirect, the 403 ErrorState, the degrade-empty price-lists pool) + the NAV row `pricing.channels` (**NAV_ITEMS 184 → 185** — the pricing shell's THIRD item; the icon registry's reviewed `store` entry — non-directional, verified exported by lucide-react) + the app-shell crumbs + i18n **+20 keys ×2 (10,031 → 10,051 = 10,051 BY BOTH COUNTS)** + the FOUR nav-count pin copies extended |
| The canon docs | SALES_AND_CRM §5 NEW (the D-20 canon-doc law: the register model, the seed mapping, THE MIGRATION-OFF-FREE-TEXT LAW's three arms, the operations) + the delivered-so-far table + the roadmap |

## The gates this session

| The check | The result | The log |
|---|---|---|
| `sales-channels.db.spec` — S1 **THE SEED MAPPING** (the 0209 mapping letter replayed verbatim — the fresh embedded-PG flow creates tenant S AFTER the chain runs, so the spec replays the migration's own CROSS JOIN + NOT EXISTS per (tenant, code) TWICE, proving the idempotence + the mapping names, through the real service list) · R1 the register laws (the code/name floors, the duplicate code, the price-list A7, the row A7) · L1 the lifecycle (the no-op flips refuse both arms; the update rewrites name/link, the code immutable) · B1 **THE INVOICE BINDING** (a REAL CASH invoice bound to the registry row — the axis persisted + the legacy `channel` "STANDARD" untouched — the coexistence; the unknown-id + inactive-row refusals) · Q1 **THE CHANNEL FEED** (a REAL quotation with the channel id: the line resolves the channel's list 55.000000 + the frozen trace's CHANNEL_PRICE WIN step; without the channel the same customer resolves the base 100.000000 — the axis IS the difference) | **5/5 GREEN** | `sales-channels.db-w182.log` |
| the W-180 matrix + the W-181 suite through the invoice/quote/order-path changes (the trace pins intact) | **9/9 + 7/7 GREEN** | `price-agreements-extended-w182.log` + `price-rules-extended-w182.log` |
| identity-flows (the owner holds sales.channels from the 0206 seed, the viewer NONE, the 453 pins) | **21 GREEN** | `identity-flows-w182.log` |
| the sales golden + operations suites (the invoice binding's additive regression proof) | **27 GREEN** | `sales-golden-operations-w182.log` |
| the rebates suite STANDALONE (the W-179 head intact — the standing protocol) | **10/10 GREEN** | `rebates-regression-w182.log` |
| the FULL api unit battery | **115 files · 1,455 GREEN (the standing count intact)** | — |
| the web unit battery (the four nav-count pins extended) | **117 files · 621 GREEN (the standing count intact)** | — |
| the contracts battery | **56 GREEN** | — |
| the ui battery (the icon-registry entry + the pin-site repair) | **3 files · 43 GREEN** | — |
| the permissions-drift CLI | **matrix 453 = seed 453 — OK, zero drift** | — |
| the id-ledger CLI | **0 errors — implemented G 75 · INV 42 · BR 108** (no golden flips this wave) | — |
| docs:validate | **35/35** | — |
| i18n parity (web) | **10,051 = 10,051 BY BOTH COUNTS** | — |
| i18n parity (mobile) | **371 = 371** | — |
| api + web + contracts + ui typecheck + lint | **GREEN ×8** | — |

## The wave's honest catches (each self-caught, repaired + re-proven in the same increment)

1. **THE STANDING-COUNT RECOUNT**: the W-180/W-181 ledger notes under-counted
   the ROUTE_PERMISSIONS array by one (the measured standing count 1,662 pre-
   W-181 vs the notes' 1,661) — the W-182 note states the measured 1,669 → 1,675
   and corrects the ledger (the honest-count discipline).
2. **THE EMBEDDED-PG SEED VISIBILITY**: the 0209 mapping seed runs at the
   drizzle-kit chain (the global-setup) — the sales fixture's tenant S is
   INSERTed at runtime AFTER the chain, so the spec replays the mapping's own
   letter verbatim (twice) + asserts the idempotence + the names through the
   real service list — the law proven at both arms (the production flow: the
   seed applies to the tenants standing at migration time; NEW tenants start
   with an empty registry — their channels are their own configuration, and
   the POS path's legacy stamp never depends on the registry).
3. **THE PRICE-LISTS POOL ROUTE**: the items price-lists controller honors
   `kind` only (a limit is silently ignored) — the console's pool fetch rides
   `?kind=SALE` (the partners/distribution-tiers precedent + the engine's own
   SALE-list requirement), degrading to empty.
4. **THE ICON REGISTRY REVIEW**: the storefront concept absent from the
   closed registry — the `store` entry added per the registry file's own
   documented convention (lucide `Store`, verified exported; non-directional,
   never a mirror — the RTL law's own class).
5. **THE UI-BATTERY PIN-SITE DRIFT (the ALL-PIN-SITES-TOGETHER law,
   the wave's own gate list surfacing it)**: the behavior test's
   structural proof pinned 14 groups — the `crm` group (W-176) + the
   `pricing` group (W-180) were never pinned there (those waves ran no
   ui battery gate; the stashed pristine-HEAD re-run fails identically
   — the drift PRE-DATES this wave's changes, disclosed). The repair
   rides THIS increment: the binding-order array + the 16-count + the
   titles extended with the dated note, re-proven 43 GREEN.

NEXT: W-183 (T-10 — delivery scheduling: the scheduled_date/window fields in the delivery-note entry + the fulfillment-planning view) on this head.
