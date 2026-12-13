# PHASE-061 W-197 (T-05) — THE GIFT CARD LIABILITY + **G-78 ATOMIC** — the evidence envelope

The wave's own gates, every log same-session at this wave's head
(`ed78c5b2` — the W-196 head). The wave delivers G-78's own kind writer + the
period-close machinery: the gift-card expiry sweep (the EXPIRE rows + the
ACTIVE → EXPIRED register flip) · the breakage journal (DR GIFT_CARD_LIABILITY
2198 · CR GIFT_CARD_BREAKAGE 4930 at the card's remaining balance) · **the G-78
canon row + note 30** (JOURNAL_RULES — the ID_LEDGER D-20 flip: implemented
**G 78** · INV 44 · BR 108 — the 061 row's own three ids ALL delivered, لا كتابة
خارجها) · the close-checklist review item (the CLOSE_PLAN_TEMPLATE's FOURTH
process review — PERIOD_CLOSING's canon §2a extended) · the
`pos.gift-card-liability` report contract (the registry 155 → 156 — ALL PIN
SITES TOGETHER at the wave, the W-185 law; REPORT_CATALOG's row + the dated
header) · the pg-boss queue `pos.gift-card-expiry-sweep` (cron 03:20 — the
retail sweep ladder's own slot, the loyalty sweep's 03:05 sibling, the
notes-calendar registration shape) · the pos-queries reads (the ACTIVE-card
roll + the G-78 GL-vs-register tie — two INDEPENDENT derivations) · the
W-197 golden suite.

## The logs (this session)

- `g78-golden-family.log` — **24 files · 215/215 GREEN**: the W-197 G-78
  golden (4/4 — T14 the sweep + breakage + flip + notice + seal · T15 the
  idempotent re-run (the register flip IS the idempotence stamp — the noop
  seal, zero rows, zero journals, the GL never moves) · **T16 THE G-78
  PERIOD-CLOSE GOLDEN** (the acceptance #3's own letter: the GL liability =
  Σ the ACTIVE cards' outstanding balances EXACTLY at EVERY writer — issue ·
  top-up · the REAL offline checkout redeem · the expiry — + the close
  checklist's G-78 review item seeded at position 14 and VERIFIED with the
  report's evidence) · T17 the report register (the FULL RunService run: the
  ACTIVE roll + the `pos-gift-card-g78` block-on-fail tie PASS)) — TOGETHER
  WITH the W-196 INV-044 suite (6/6 — the shared-corpus interplay: the
  W-196 cards' journals + balances both count on the tenant-wide tie) · the
  W-194 G-77 golden (8/8) · the W-195 suite (6/6) · the pos channel golden
  (5/5) · the sales/treasury/purchasing/accounting/inventory goldens · the
  composites golden · the closing-checklist spec (9/9 — the extended
  14-item template pins) · the identity-flows (21/21) · **ALL the registry
  pin specs** (reporting/golden · governance/reports · analytics/reports ·
  accounting/depth-reports · cmms · payments · quality · trade ·
  api_platform · industry-018 · industry-019 — the count 156 at every
  reader).
- `api-battery-w197.log` — the FULL api unit battery **117 files · 1,471
  GREEN** (the standing count; the registry-156 pins in the battery's
  module specs — reporting-unit ×2 · report-pack-wiring ·
  consolidation-contracts ×2 — prove the widened registry at the unit
  plane).
- `typecheck-w197.log` — api typecheck GREEN (exit 0, the heap ceiling 2560).
- `lint-w197.log` — api lint GREEN (exit 0, zero output).
- `id-ledger-w197.log` — 0 errors: implemented **G 78 · INV 44 · BR 108**
  (the G-78 flip verified against the tool) · reservations 8 phases, 2 ids.
- `drift-w197.log` — **459 = 459** zero-drift (no new keys this wave: the
  sweep is system-side, the report rides `reports.sales.by-branch.read`).
- `docs-validate-w197.log` — **35/35 PASS**.
- `i18n-w197.log` — **10,208 = 10,208** BY BOTH COUNTS unchanged (no web
  keys this wave — the screens land at W-203).
- `mobile-i18n-w197.log` — the mobile parity unchanged.

## The honest catches (each self-caught, repaired + re-proven in the same increment)

1. **THE SCALE-RENDERING CLASS** — the roll's window-flow columns rendered
   the zero rows as `0` (the bare COALESCE integer's own text form) while
   the register's numeric(19,4) scale renders `0.0000`; the flows now
   render at the register's own scale everywhere
   (`::numeric(19,4)::text` — the W-178 probe lesson), re-proven 4/4.
2. **THE COALESCE TYPE CLASS** — the first fix's `COALESCE(text, integer)`
   refused at PostgreSQL's own `select_common_type` (42804 — the subquery
   pre-cast the sums to text); the subquery now returns NUMERIC and the
   outer select casts once — re-proven 4/4.
3. **THE CORPUS-SAFETY CLASS** — the first draft hard-pinned the
   tenant-wide register sums (140 → 40, 200 → 250 → 225 → 100) — figures
   the shared-tenant corpus (the W-196 cards) would shift in a full-suite
   run; every hard figure re-bound to THIS suite's own card fold (the
   dedicated GC-W197-* codes) with the tenant-wide equation carried by the
   TIE itself (both sides derived) — green in isolation AND in the 24-file
   family run.
4. **THE PNPM PATH** (environmental, the W-195 catch re-hit): the DB
   suite's migration step spawns `pnpm exec drizzle-kit migrate` — the
   session's PATH lacked pnpm until corepack activated it at the
   packageManager pin (pnpm@9.15.9 via
   `corepack enable --install-directory ~/.local/bin`); every gate re-run
   in the repaired shape.

## NEXT

W-198 (T-06 — THE E-RECEIPTS): the checkout toggle (the sale schema's
additive field + the counter UI) + the POS_E_RECEIPT source type + the
builtin templates (EMAIL + WHATSAPP) + the dispatch through
OutboxService.enqueue (BR-067) + the consent policy documented + the DB/unit
specs.
