# PHASE-061 W-204 (T-14) — THE OFFLINE ASSESSMENT (OA-02)
# — the evidence envelope

The wave's own gates, every log same-session at this wave's head
(`35b74b00` — the W-203 head). The offline assessment wave of the plan's
§2 ledger row: the re-validation + reversal policy tests — the forced
over-spend fixture END-TO-END through the TRUE device path (the legacy
pos_sale command → PushService.push → the normalize plane → the inbox →
the handler → submitOffline → the checkout hooks, never the service seam
alone; acceptance #2's own "re-proven at W-204" clause) + the loyalty
over-redeem AUTO-REVERSAL (D-13) + POS_RETAIL.md §the-offline-policy —
the OA-02 assessment recorded.

## The delivery (the wave ledger's own letter)

- **THE END-TO-END POLICY SUITE O1–O7**
  (`apps/api/src/__db__/pos/offline-policy.db.spec.ts`, the dedicated
  fixtures GC-W204-*/LYL-W204-O/S-CUST-OP/terminal OP1 never entering the
  other suites' corpora): **O1 THE WIRE SURVIVES** (the in-bounds
  gift-card tender through the sync plane — the honest catch's own
  proof) · **O2 THE FORCED OVER-SPEND FIXTURE END-TO-END** (the gift-card
  floor 3 re-proven through the device path: the receipt stands, the
  bounded REDEEM 90, the REVERSAL row 30, the companion DR AR_CONTROL ·
  CR GIFT_CARD_LIABILITY 30, the audit event, the tender stamp, the G-78
  tie) · **O3 THE LOYALTY OVER-REDEEM END-TO-END** (the bounded burn
  100/valuation 1.0000, the companion 4.0000, the G-77 fold equation +
  the GL delta arithmetic + the tenant-wide GL-vs-register tie) · **O4
  THE ZERO-BURN EDGE** (NO REDEEM row, the invoice-keyed leg-suffixed
  companion, the full 0.50 flip-back, the account never negative) ·
  **O5 THE ONLINE BOUND STANDS** (the typed refusal at the ROLLBACK
  boundary, zero residue) · **O6 THE REPLAY** (INV-013 through the sync
  plane — the same command redelivered, zero second effects) · **O7 THE
  CEILING ROW** (null default → configured read-back → the malformed
  rejection → cleared).
- **THE LOYALTY OVER-REDEEM AUTO-REVERSAL (D-13's own letter, the SAME
  class as INV-044's floor 3, landing with this wave — the W-196 loyalty
  leg refused typed on BOTH paths)**: the online bound refuses the whole
  sale typed (zero residue, the ROLLBACK boundary); the offline in-bounds
  posts atomically; THE OFFLINE OVER-REDEEM — the receipt stands, the
  account NEVER goes negative: the bounded REDEEM burns only what the
  account held (NO REDEEM row at zero burn — the 0212 points>0 floor),
  the companion journal (DR AR_CONTROL · CR LOYALTY_POINTS_LIABILITY at
  the GL excess = the tender − the coverage valuation) flips the
  uncovered excess back OUT so the liability stays tied to Σ outstanding
  points × the program rate (G-77's shadow kept exact by construction —
  the O3 proof: the settlement debit 5.00 − the companion credit 4.00 −
  the earn credit 0.10 = 0.90 = the outstanding drop 90 points × 0.01),
  the POS_SALE_LOYALTY_OVERREDEEM audit event records the loss, the
  sale's tender leg is stamped reversed:true (the receipt's own
  evidence).
- **THE FIRST HONEST CATCH (the sync handler, caught by the wave's own
  end-to-end fixture, repaired in the SAME increment, the RED proof in
  this envelope — `handler-drop-RED.log`)**: the W-196-era SYNC
  HANDLER's tender mapping silently DROPPED the extended fields
  (giftCardId/loyaltyAccountId/points — the contracts declared them,
  the online controller carried them, the handler did not): a pushed
  offline GIFT_CARD/LOYALTY tender reached the service WITHOUT its ids
  and refused at the checkout shape floor — the W-196 three-floor suite
  proved the floors at the SERVICE seam (submitOffline direct) and never
  rode the sync plane; the handler now carries them verbatim (D-05's
  additive law through the ONE transport seam; the sync pull/push
  machinery untouched, audit §21). The external POS API (the W-199
  sibling seam) was CHECKED and already carried them verbatim — no drop
  there, the sync handler was the ONE gap.
- **THE SECOND HONEST CATCH (the zero-burn companion's posting source,
  caught at the suite's first zero-burn run, repaired in the SAME
  increment)**: the companion's posting key first rode a string
  discriminator `${invoiceId}:leg${n}` — `journal_entries.source_id` is a
  UUID column (0011) and the INV-013 probe threw 22P02 BEFORE the entry
  landed (the zero-burn sale REJECTED wholesale — the receipt-stands
  letter broken at the edge); the delivered shape: the invoice names the
  site (the uuid-storable docId) + the leg-suffixed OPERATION
  `overredeem_reversal_leg{n}` (the column's own [a-z0-9_] shape law —
  the colon variant refused by the 0011 CHECK).
- **THE OFFLINE REDEMPTION CEILING** (`pos.offline_redemption_ceiling`,
  the phase doc §7's mitigation, D-15's settings plane): the
  tenant-configured documented cap on the total gift-card + loyalty
  tender value a single offline session may accept — the OFFLINE CLIENT
  enforces it as a UI floor, the SERVER NEVER TRUSTS it (a client
  ceiling is UX, never a control — the server-side floors are the
  re-validation + the reversal); default null = no tenant-configured
  ceiling (the honest opt-in posture, D-17's online-first law); a NULL
  default is PIN-NEUTRAL to the golden effective-config hashes (null
  defaults are omitted from the resolved policies map — the precedence
  law; the config family re-proved it).
- **POS_RETAIL.md (docs/product/, NEW — the W-205 canon's first section
  per the binding-at-the-delivery law)**: the header + the wave ledger +
  **§the-offline-policy (the OA-02 assessment recorded)** — the six-part
  assessment: the additive extension with the handler-drop disclosure ·
  the re-validation · the reversal (both registers, the three floors) ·
  the ceiling · the no-balance-sync law (the registers online-first,
  the device never holds a balance copy, the web counter's offline
  outbox builds CASH|CARD — the extended vocabulary rides the
  server-validated command contract) · the residual risk (the
  concurrent offline over-spend REVERSES — the goods left, the tenant's
  loss record stands).

## The gates this session (every log in this envelope)

- **THE OFFLINE POLICY STANDALONE — the DB plane** 1 file · **7/7
  GREEN** (`offline-policy-standalone-w204.log`, against the REAL
  embedded PostgreSQL + the REAL services): the O1–O7 suite in its own
  run shape — the same seven arms the pos family runs together below.
- **THE POS FAMILY TOGETHER — the DB plane** 11 files · **86/86 GREEN**
  (`pos-family-w204.log`, against the REAL embedded PostgreSQL + the
  REAL services): identity-flows 21 + gift-cards 7 + e-receipts 6 +
  golden 5 + gift-card-liability 4 + pos-ext-api 9 + hardware-profiles
  7 + scale-parse 6 + loyalty-core 8 + loyalty-sweep-tiers 6 +
  offline-policy 7 — the loyalty suites join the family this wave (the
  loyalty service touched), and the family carries the offline-policy
  suite's seven arms inside the together-run.
- **THE SYNC FAMILY — the DB plane** 4 files · **58/58 GREEN**
  (`sync-family-w204.log`): push 9 (the unified flow incl. the
  rate-limit DEFERRED arm) + desktop-intents 23 + field-intents 18 +
  policies 8 — the push plane the handler fix rides, re-proven together
  after the transport seam's extension.
- **THE CONFIGURATION FAMILY — the DB plane** 11 files · **73/73
  GREEN** (`config-family-w204.log`): template-apply (the retail
  KNOWN_HASH holds) + templates-017/018/019/030/031 + the
  degraded-entitlement + template-switch + engine + custom-fields +
  dependency-closure — the null-default ceiling key proven PIN-NEUTRAL
  over the family's golden hashes (the precedence law: null defaults
  omitted from the resolved policies map).
- **the api battery 119 files · 1,493 GREEN EXACT**
  (`api-battery-w204.log` — the new DB spec is NOT in the unit battery,
  the standing count holds) · **api typecheck GREEN exit 0**
  (`typecheck-w204.log`) · **api lint GREEN exit 0** (`lint-w204.log`,
  the heap ceiling 2560).
- **THE ENVIRONMENT CATCH, disclosed (never this wave's change)**: the
  battery's FIRST run this session failed at one suite's `beforeAll` —
  the zatca-qr-decode spec's Playwright wanted the
  `chromium_headless_shell-1248` binary the sandbox's browser cache did
  not carry (the toolchain's node_modules sit at playwright 1.64.1; the
  cache held the 1200 build only — the PHASE-037-era spec itself
  untouched since its wave). The missing binary INSTALLED
  (`pnpm exec playwright install chromium-headless-shell`), the FULL
  battery re-run from zero: **119 · 1,493 GREEN EXACT** — the archived
  log is the green re-run; no assertion touched, no test skipped.
- **the standing fast CLIs** (each its own log): docs:validate
  **35/35** (`docs-validate-w204.log`) · the id-ledger **0 errors** —
  implemented G 78 · INV 44 · BR 108 unchanged, the 061 reservations
  untouched, لا كتابة خارجها (`id-ledger-w204.log`) · the drift
  **459 = 459** (`drift-w204.log`) · i18n **10,378 = 10,378** (the web
  untouched — the count stands; `i18n-w204.log`) · the mobile parity
  **371 = 371** (`mobile-i18n-w204.log`) · the manifests **13/13**
  (`manifests-w204.log`) · the capabilities matrix **agrees** (every
  implemented claim carries a gate, every ✓ row has a fixture row,
  every deferral annotated; `capabilities-w204.log`) · **depcruise
  3,117 modules · 23,494 dependencies, ZERO violations**
  (`depcruise-w204.log` — the one-module growth over W-203's 3,116 ·
  23,469 is this wave's own new spec file in the cruised graph).

## The honest boundaries (disclosed)

- **THE HEADLESS FLOOR**: this environment proves the server-side
  floors END-TO-END through the real push plane (the real command →
  the real inbox → the real handler → the real checkout hooks against
  the REAL embedded PostgreSQL) — no PHYSICAL device rode the wire; the
  physical device class (the terminal's own offline UI, the drawer,
  the printer) rides the owner's on-site checklist per the W-200
  precedent.
- **THE TWO HONEST CATCHES, disclosed above**: the sync handler's
  tender-field drop (the RED proof archived in this envelope — the
  pushed in-bounds gift-card sale REJECTED with the repair stashed,
  ACCEPTED with it restored) + the zero-burn companion's non-uuid
  posting key (the 22P02 refusal repaired to the invoice-keyed
  leg-suffixed operation). Both caught by the wave's own fixtures, both
  repaired in the SAME increment, neither weakened.
- **THE CLIENT CEILING IS UX, NEVER A CONTROL** (the §2.4 letter): the
  server-side floors are the re-validation + the reversal; the residual
  risk (the concurrent offline over-spend REVERSES — the goods left,
  the tenant's loss record stands) is the documented cost of the
  offline POS contract, recorded in POS_RETAIL.md §2.6.

NOT production approval — تسليم لا قبول.

NEXT (W-205 — T-15): THE DOCS + THE FULL LOCAL GATES — the canon docs
(POS_RETAIL.md's full sections + JOURNAL_RULES G-77/G-78 verified +
ACCOUNTING_INVARIANTS INV-044 verified + BUSINESS_RULES BR-039-family
extensions + ENTITY_CATALOG + AUTHORIZATION_MATRIX §3.37 +
FEATURE_CATALOG + NAVIGATION_MODEL §1.19 + REPORT_CATALOG rows) + the
RLS attack tests A1–A10 on all 7 tables + the TWENTY isolates
standalone-first + the chain-from-zero ×2 at the 472 head + the full DB
sweep with the 061 chunks + the battery + every CLI + typecheck + lint.
