# PHASE-061 W-201 (T-10) — THE SCALE — the evidence envelope

The wave's own gates, every log same-session at this wave's head
(`62ce3916` — the W-200 head). The wave delivers the plan's §2 ledger row:
the per-tenant EAN-13 weight-barcode prefix rules on the settings rows +
the PURE parse service + the checkout integration + the parse endpoint +
the DB spec — the acceptance #7's own letter: "a seeded EAN-13 weight
barcode with configured prefix rules parses into the correct item and
priced weight line at checkout — the grocery weigh flow closes
end-to-end."

## The delivery (the wave ledger's own letter)

- **THE PURE PARSE** (`pos/application/scale-barcode.ts`): the EAN-13
  weight-barcode slice — prefix(2) + item code(5|6) + embedded
  value(5|4) + the GTIN-13 check digit — a PURE function (the unit
  spec's own law, D-12): no DB, no settings read, no item resolution
  (the caller owns those). The divisor law verbatim (grams → qty at
  1000 · price-cents → currency at 100 — the RULE's own divisor, never
  a hard-coded 1000); the division rides the domain-core Decimal (the
  shortest exact form — "2.345", never a float artifact). The typed
  NOT_SCALE result for everything else (a malformed code · a code
  matching NO configured prefix — the fallback, never an error); the
  first matching prefix wins; malformed settings rows are SKIPPED
  defensively (a corrupt row never crashes the scan path).
- **THE PARSE SERVICE** (`pos/application/scale-parse-service.ts`): the
  rules from the `pos.scale_prefix_rules` settings row (the D-15 honest
  re-bind — the stored row ∪ the registry's documented default []), the
  pure slice, THE CHECK-DIGIT FLOOR (validated only AFTER a rule
  matched — a code under an unconfigured prefix is NOT_SCALE; a
  matched-prefix code failing the GTIN-13 checksum is the typed
  `POS_SCALE_CHECK_DIGIT` corrupt-read refusal), **THE ITEM RESOLUTION
  (D-12's own letter: the barcodes table probe first, the sku fallback)**
  with the typed `POS_SCALE_ITEM_UNKNOWN` refusal when neither resolves,
  and THE PRICED LINE: WEIGHT-embedded → (qty = grams ÷ divisor, unit
  price = the ITEM'S OWN base price); PRICE-embedded → (qty 1, unit
  price = the embedded cents ÷ divisor).
- **THE HONEST PRICE-EMBEDDED CONVENTION (disclosed)**: the 13 digits
  carry NO weight, so no qty is invented by division — the weighed
  portion sells AS A UNIT at the scale's embedded price (qty 1 × the
  embedded price = the scale's label total EXACTLY — zero money drift);
  the store that wants inventory fidelity configures WEIGHT rules and
  keeps its scale prices in sync with the item prices (the documented
  convention in the service header + the settings row's description).
- **THE SETTINGS ROW** (`configuration/domain/settings-schema.ts`):
  `pos.scale_prefix_rules` — zod-validated rules (the 2-digit prefix ·
  WEIGHT|PRICE · the positive divisor · the 5|6 window), max 10, the
  documented default **[] — the opt-in floor: a tenant that configures
  NOTHING parses NOTHING** (an unconfigured tenant's scans never
  intercept; D1 proves the row's removal restores it).
- **THE PARSE ENDPOINT** (`POST /api/v1/pos/scale/parse` on the standing
  PosController): the 13-digit transport floor (the zod 422 for any
  other shape), gated **`pos.sales.sell` + the `pos.sales` feature** (the
  SALE FAMILY'S OWN key — the least-privilege floor; never the
  back-office console's), 200 with the typed result union (a QUERY,
  never a mutation: no audit row, no ledger, no writer), Idempotency-Key
  by the standing global POST guard.
- **THE REGISTRY ROW** (ROUTE_PERMISSIONS **1,713 → 1,714**, binding the
  EXISTING `pos.sales.sell` — NO new permission key, the drift stays
  **459 = 459**; the identity-flows checklist re-proven green over the
  extended registry — the owner already holds pos.sales.sell, the
  viewer still does not).
- **THE TYPED ERROR FAMILY** (in the service module + the ERROR_MODEL
  filter, the W-186 same-increment law): `POS_SCALE_CHECK_DIGIT` (422 —
  the corrupt-read class: the operator re-scans) ·
  `POS_SCALE_ITEM_UNKNOWN` (404 — A7 parity: the typed refusal names
  only the configured prefix's own surface) — both localized at the
  counter through the two NEW i18n keys (×2 AR/EN — **i18n 10,214 →
  10,216 = 10,216, parity by both counts**).
- **THE CHECKOUT INTEGRATION** (`components/pos-counter.tsx`): the
  scale-precedence scan — a 13-digit numeric code consults the parse
  BEFORE the standing SKU lookup (the plan's own law: "the scanned
  13-digit barcode that matches a configured prefix parses to a line,
  NEVER a raw item"); the typed NOT_SCALE falls back to the standing
  lookup (a normal product EAN-13 is never an error); a connectivity
  miss on the QUERY falls back too (a lookup failure never blocks the
  scan path); each priced scale scan lands as its OWN weighed row
  (never merged — the weight is the scan's own).

## The gates this session (every log in this envelope)

- **the scale family TOGETHER — the DB plane** 8 files · **64/64 GREEN**
  (`scale-family-w201.log`, against the REAL embedded PostgreSQL + the
  REAL services, never a mocked seam): the new `scale-parse.db.spec` 6/6
  — W1 the WEIGHT-EMBEDDED PRICED LINE (the barcode probe resolves the
  fixture's S-A; qty "2.345" × the item's price = the exact 4dp line
  total) · P1 the PRICE-EMBEDDED PRICED LINE (the SKU FALLBACK resolves
  the item — no barcode row, D-12's resolution order proven; qty 1 ×
  "10.45" = "10.4500") · C1 the check-digit typed rejection · U1 the
  item-unknown typed refusal · N1 the unknown-prefix NOT_SCALE
  fallback · D1 the documented default (the row's removal restores the
  [] floor, the row restored after) — + the pos family re-proven
  together (golden 5 · gift-cards 6 · gift-card-liability 4 ·
  pos-ext-api 9 · e-receipts 6) + **the boot proof** (public-auth 7/7 —
  the FULL AppModule boots with the controller's new @Inject'd leg +
  the module's new provider; the W-199 DI-repair lesson's own gate) +
  **identity-flows 21/21 over the EXTENDED registry** (the owner
  grants pos.sales.sell, the viewer does not — the 1,714-row checklist).
- **the api battery 119 files · 1,493 GREEN EXACT**
  (`api-battery-w201.log` — the standing 1,480 + the THIRTEEN new pure
  parse-matrix tests: the weight-embedded · the price-embedded · the
  6-digit window · the divisor-is-the-rule's-own · the exact decimal
  string · the check-digit accept/reject/malformed · the unknown-prefix
  · the empty-rules floor · the malformed-row defensive skip · the
  first-match-wins order over the same prefix).
- **api typecheck GREEN (exit 0, the heap ceiling 2560)** · **api lint
  GREEN (exit 0)** (`typecheck-w201.log` · `lint-w201.log`) · **web
  typecheck + lint GREEN** (`typecheck-web-w201.log` ·
  `lint-web-w201.log`) · **the web battery 120 files · 692 GREEN**
  (`web-battery-w201.log` — the counter + dictionaries + messages
  changes; the i18n parity CLI carries the key additions).
- **the standing fast CLIs**: docs:validate **35/35**
  (`docs-validate-w201.log`) · the id-ledger **0 errors** — implemented
  G 78 · INV 44 · BR 108 unchanged (`id-ledger-w201.log`) · the drift
  **459 = 459** (`drift-w201.log`) · i18n **10,216 = 10,216**
  (`i18n-w201.log`) · the mobile parity **371 = 371**
  (`mobile-i18n-w201.log`).

## The other honest catches (environmental, repaired same-session)

- **THE pnpm PATH re-hit (the W-195/W-197/W-199 class)**: the DB suite's
  global-setup `spawnSync("pnpm", …)` failed (exit null — no pnpm
  binary on the PATH); repaired with the corepack shim
  (`corepack enable --install-directory ~/.local/bin pnpm`, the
  packageManager pin pnpm@9.15.9) + the PATH export — the full DB family
  then ran green in the repaired shape.
- **THE PLAYWRIGHT HEADLESS SHELL missing**: the first api battery run
  failed `zatca-qr-decode.spec.ts` (the browser binary absent —
  chromium_headless_shell-1248); repaired same-session
  (`playwright install chromium-headless-shell`) and the full battery
  re-ran GREEN (the suite's 3 browser tests included — 1,493 EXACT).

NOT production approval — تسليم لا قبول.

NEXT (W-202 — T-11+T-12): THE PROFILES + PANEL + LABEL PATH —
`pos_hardware_profiles` CRUD (the 0212–0215 migration family's hardware
register) + the hardware settings panel (the profiles + the test actions
consuming the W-200 service + the e-receipt defaults + the api-token
admin + the scale rules tabs) + the label printer path (the raw-bytes
device kind — the 062 handoff recorded).
