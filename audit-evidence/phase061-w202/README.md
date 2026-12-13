# PHASE-061 W-202 (T-11+T-12) — THE PROFILES + PANEL + LABEL PATH — the evidence envelope

The wave's own gates, every log same-session at this wave's head
(`313ce376` — the W-201 head). The consolidated hardware-family wave (the
plan's §2 ledger row): `pos_hardware_profiles` CRUD + the hardware
settings panel (the profiles + the test actions + the e-receipt defaults
+ the api-token admin + the scale rules tabs) + the label printer path.

## The delivery (the wave ledger's own letter)

- **THE HONEST SEVENTH SLOT — migration `0218_hardware_active_unique`**
  (the wave's OWN catch, self-caught at the register's first DB spec run
  and repaired in the SAME increment — the W-199 DI-repair precedent's
  class): the 0214 constraint `uq_pos_hardware_profiles_active` shipped
  as a FULL unique over (tenant, terminal, kind, serial_path) while its
  own comment documents "exactly ONE ACTIVE profile per (terminal,
  device_kind, serial_path)" — the full-unique REFUSED the replacement
  row after a soft-deactivation (the slot froze forever at one row),
  contradicting the documented soft-active law. THE REPAIR: drop the
  constraint, recreate the SAME NAME as a PARTIAL UNIQUE INDEX scoped to
  the ACTIVE rows (`WHERE is_active = true`, NULLS NOT DISTINCT carried
  verbatim — the 0201 campaign_members precedent's nulls class); the
  soft-active law restored — inactive rows co-exist as frozen history.
  ZERO tables (the catalog 472 UNCHANGED), zero RLS rows, zero grants;
  the chain **217 → 218** (migrations.ts + the journal + the migration
  spec's copy, the W-134 mirror class). THE MIRROR'S DISCLOSED BUILDER
  GAP: drizzle 0.45.4's `uniqueIndex` builder cannot express NULLS NOT
  DISTINCT (only the `unique()` constraint builder carries it) — the
  schema.ts mirror carries the partial-scope exactly and the null axis
  rides migration 0218's authoritative DDL, disclosed in the mirror's
  own comment (never a silent divergence).
- **THE PROFILE REGISTER CRUD** (the 0214 `pos_hardware_profiles`
  table's FIRST writer — the table predated this wave; the store +
  service + controller land here): `infrastructure/hardware-profiles.store.ts`
  (insert / find / list with the terminal filter / update incl. the
  soft-active flip / the test-ack stamp — every statement in the ambient
  tenant UoW, the stores-before pattern) + `application/hardware-profile-service.ts`
  (the terminal FK floor, the ACTIVE-collision twin probe + the uq
  backstop's typed 409 catch, the overrides' HARD floors: the supported
  key whitelist (dialect · drawerPin · pulseOn · pulseOff · baudRate ·
  receiptSize · displayColumns — an unknown key REFUSES typed, never a
  silently-dead override) + the drawerPin 2|5 + receiptSize shapes; the
  audit rows on every write; the deactivate is an UPDATE, never a
  DELETE — the register is frozen evidence) + `presentation/hardware-profiles.controller.ts`
  (FOUR routes on the 0215-seeded `pos.hardware` key + the
  `pos.retail_suite` feature: list / create / update / the test-ack
  stamp).
- **THE REGISTRY ROWS** (ROUTE_PERMISSIONS **1,714 → 1,718** — the
  keys-seed-first law honored: `pos.hardware` was seeded at the W-193
  foundation; the drift stays **459 = 459**, NO new permission key; the
  identity-flows checklist re-proven green over the extended registry —
  the owner grants pos.hardware, the viewer does not).
- **THE TYPED ERROR FAMILY** (the W-186 same-increment law):
  `POS_HARDWARE_PROFILE_NOT_FOUND` (404 — A7 parity) ·
  `POS_HARDWARE_PROFILE_ACTIVE_EXISTS` (409 — the uq backstop's own
  catch) · `POS_HARDWARE_PROFILE_INVALID` (422 — the enum shapes, the
  terminal FK, the overrides' hard floors) — registered in the
  ERROR_MODEL filter in the same increment.
- **THE HARDWARE SETTINGS PANEL** (`/pos/hardware` — the page +
  `components/pos-hardware-panel.tsx`): the FOUR tabs — the PROFILES
  register (the rows verbatim — DATA-SLOT law, mono dir=ltr
  identifiers; the create dialog over the terminal/kind/connection/
  vendor-product (hex-parsed)/receipt-size/drawer-pin fields; the
  per-row TEST actions consuming the W-200 service client-side — the
  print act (receipt or label by kind) / the drawer kick / the display
  frame — with the typed ack stamped back to the register row; a
  passing printer/display test also RETAINS the transport for the
  counter's hot path — the panel's connect act; the deactivate button)
  · the E-RECEIPT DEFAULT tab (the `pos.e_receipt_default` settings row
  through the standing tenancy settings seam — GET degrades to the
  documented NONE on 403 and lowers the tab's write affordance) · the
  API-TOKEN ADMIN tab (the W-199 register: list + issue with the
  SHOW-ONCE raw reveal + revoke; the hash never leaves the server) ·
  the SCALE RULES tab (the W-201 `pos.scale_prefix_rules` row: the
  rules rendered verbatim + add/remove + save through the same
  settings seam). The NAV group's registration lands W-203 (T-13) with
  the SEVENTEENTH group's three items — this page is the panel's own
  surface; i18n +56 keys ×2 (**10,216 → 10,272 = 10,272**, parity by
  both counts).
- **THE LABEL PATH (T-11, D-10)**: the LABEL device kind rides the SAME
  raw-bytes hardware path — `renderTestLabelBytes` (the standing
  bilingual label specimen + the 062 handoff note in the rendered
  bytes) + the W-200 service's print act branches by kind; THE HONEST
  SPLIT recorded (the phase doc §2.7's own letter): the HARDWARE path
  lands here, the TEMPLATE design stays 062 — the designer consumes
  this raw-bytes device kind then.

## The gates this session (every log in this envelope)

- **THE CHAIN FROM ZERO ×2 GREEN** (`chain-from-zero-1.log` +
  `chain-from-zero-2.log`, the harness
  `phase061-w202-chain-from-zero.mjs` — the W-174/W-199 precedent
  verbatim): CHAIN_218_APPLIED both runs — applied 218 = journal 218 =
  schema_version 218; the 0218 repair verified LIVE both runs (the
  partial unique index exists: `CREATE UNIQUE INDEX
  uq_pos_hardware_profiles_active … NULLS NOT DISTINCT WHERE (is_active
  = true)`, ZERO constraint remnant); check-rls OK 472 both runs.
- **THE POS FAMILY TOGETHER — the DB plane** 9 files · **71/71 GREEN**
  (`pos-family-w202.log`, against the REAL embedded PostgreSQL + the
  REAL services): the new `hardware-profiles.db.spec` **7/7** — H1 the
  create + register (every field verbatim) · H2 the terminal FK floor
  (422) · H3 the ACTIVE-collision law (the second ACTIVE twin refuses
  409; the DISPLAY kind co-exists) · H4 the soft-active law (the
  deactivate is an UPDATE — the row stays; the freed slot accepts the
  replacement) · H5 the test-ack stamp · H6 the A7 not-found · H7 the
  overrides floors (the unknown key + the bad drawerPin refuse typed)
  — + the W-201 scale suite 6 + the pos family re-proven (golden 5 ·
  gift-cards 6 · gift-card-liability 4 · pos-ext-api 9 · e-receipts 6)
  + the BOOT PROOF (public-auth 7/7 — the FULL AppModule boots with
  the new controller + provider) + **identity-flows 21/21 over the
  1,718-row registry**.
- **the api battery 119 files · 1,493 GREEN EXACT**
  (`api-battery-w202.log` — the migration spec's mirror pin updated to
  0218 in place) · **api typecheck GREEN exit 0** (the heap ceiling
  2560) · **api lint GREEN exit 0** (one unused-var caught + repaired
  same-session — the `suClient` leg the store never needed).
- **the web battery 120 files · 694 GREEN** (`web-battery-w202.log` —
  the standing 692 + the TWO label-specimen tests) · **web typecheck +
  lint GREEN exit 0** · **depcruise 3,112 modules, 23,428 dependencies,
  ZERO violations** (`depcruise-w202.log` — the panel's client graph
  rides the standing boundaries).
- **the standing fast CLIs**: docs:validate **35/35**
  (`docs-validate-w202.log`) · the id-ledger **0 errors** — implemented
  G 78 · INV 44 · BR 108 unchanged (`id-ledger-w202.log`) · the drift
  **459 = 459** (`drift-w202.log`) · i18n **10,272 = 10,272**
  (`i18n-w202.log`) · the mobile parity **371 = 371**
  (`mobile-i18n-w202.log`).

## The honest boundaries (disclosed)

- **THE PHYSICAL ACKS ride the owner's on-site checklist** (the standing
  W-200 class): the headless gates prove the byte builders
  (golden-pinned incl. the label specimen), the routing, the bridge
  path, and the register's own floors; the physical drawer pulse /
  printed specimen / label specimen / pole frame verify on the owner's
  hardware through this panel's test actions (the typed acks stamp back
  to the register — the evidence trail is first-class).
- **THE PANEL NEVER WRITES outside the profile/settings/token stores**
  (the plan's D-11 letter); the settings tabs ride the STANDING tenancy
  settings seam (tenancy.settings.manage) — a 403 degrades to the
  documented defaults and lowers the tab's write affordances (never a
  crash, the W-187 conventions).
- **The `SELECT` dialogs' data flows through the BFF session** — no new
  public surface, no new key.

NOT production approval — تسليم لا قبول.

NEXT (W-203 — T-13): THE SCREENS — `/pos/loyalty` + `/pos/gift-cards`
admin consoles + the NAV group (NAV_ITEMS 188 → 191 · NAV_GROUPS 16 →
17 — the SEVENTEENTH group's three items incl. this wave's
`/pos/hardware`) + the ⌘K OA-04 audit (the four arms, the W-188
precedent) + i18n parity by BOTH counts at the extended count + the
retail template manifest enablement.
