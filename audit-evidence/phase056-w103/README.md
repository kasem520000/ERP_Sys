# PHASE-056 W-103 — THE BNPL CAPTURE — evidence envelope

Delivered 2026-12-06 (the standing order honored — this step pushed at its own
completion). The wave's own logs, this session's own runs.

| Check | Result | Log |
|---|---|---|
| The 173-chain from zero — run 1 | **CHAIN_173_APPLIED — schema_version=173 · journal=173 · [check-rls] OK — 412 catalog tables · SCRATCH_STOPPED exit=0** | `chain-from-zero-1.log` |
| The 173-chain from zero — run 2 (السلسلة من الصفر مرتين) | **CHAIN_173_APPLIED — schema_version=173 · journal=173 · SCRATCH_STOPPED exit=0** | `chain-from-zero-2.log` |
| check:rls standalone | **OK — 412 catalog tables** (zero new tables — the 0173 vocabulary re-expression is a constraint re-expression on the standing cash_movements) | `check-rls.log` |
| The TEN standing isolates standalone (the pre-isolation mandate, honored FIRST) | **10/10 GREEN** (soak · fcm · email · the cmms sweep · the quality calibration sweep · the trade expiry sweep · the workflow escalation sweep · the treasury guarantees sweep · the tax obligation-reminder sweep · the webhook delivery retry sweep) | `db-isolate-*.log` |
| The payments family (this wave's own DB spec) | **33/33 GREEN** (the W-100 links family 16 + the W-101 provider-events family 7 + the W-102 refunds family 6 + this wave's BNPL family 4: the end-to-end capture + the settlement fixture tie + the INV-041 replay + the flag-off floor) | `db-payments-family.log` |
| The treasury invariants (the migration touched the cash_movements plane) | **7/7 GREEN** (INV-019's own register — the settlement account's movements sum equals its GL balance over the BNPL world) | `db-treasury-invariants.log` |
| The api unit battery | **103 files · 1,295/1,295 GREEN** (+1 test: the envelope's optional bnpl block parse arms) | `unit-api.log` |
| typecheck (forced, 0 cached) | **8/8 clean** | `typecheck.log` |
| lint (forced, 0 cached) | **8/8 clean** | `lint.log` |
| depcruise | **clean — 2,582 modules · 19,571 dependencies** | `depcruise.log` |
| permissions drift | **410 = 410** (no keys this wave — the 0169 keys stand) | `permissions-drift.log` |
| docs:validate | **35/35** | `docs-validate.log` |
| id-ledger + self-test | **0 errors — implemented G 74 · INV 41 · BR 108** (G-74 flipped ATOMIC with its writer — JOURNAL_RULES G-74 + note 26; the 056 reservation row fully delivered) | `id-ledger.log` |
| i18n AR/EN parity | **8,436 = 8,436, no empty values** (no delta — the web plane is W-110) | `i18n-parity.log` |
| manifests | **13/13 valid** | `manifests.log` |

Scope-label law note: the route-registry-affected folders are NOT re-run this
wave — zero route-registry changes (no routes land; the BNPL capture is the
provider webhook's own act — the console plane is W-110); the migration's
treasury-plane touch is covered by the treasury invariants re-run above.

## THE WAVE'S DELIVERY (T-08 — D-08/G-74's BNPL capture rail)

- **Migration 0173** (`0173_payment_bnpl_fee_movement.sql` — the in-flight
  addition law's own dated slot; the 0162 constraint-re-expression class, the
  third application this phase): the cash-movement source vocabulary gains
  `'payment_bnpl_fee'` — the fee's compensating cash movement OUT carries its
  own provenance (INV-019's substrate: the settlement account's movements sum
  = its GL balance, the receipt IN + the fee OUT = the settlement statement's
  NET — G-74's own tie).
- **The envelope's optional `bnpl` block** (`provider-webhook.ts` — the
  platform's own documented contract): the provider's payment response
  carrying the Tamara/Tabby-style plan when the checkout is BNPL-mode —
  `{installments, frequency (the platform's installment vocabulary),
  fee_amount (the smallest-currency-unit convention)}`; fail-closed parse (no
  partial parse); **the honesty floor: the fee exists ONLY as the provider's
  response or a documented fixture — never a claimed tariff**.
- **THE BNPL SEAM** (`payment-reconciliation.ts` — the ingest's own step 6,
  inside the same UoW): the entitled tenant (billing.bnpl — the 0169 seeded
  flag, resolved through the entitlements projection) posts G-74's fee entry
  through the ONE posting engine on its OWN source key
  (`payment_bnpl_fee:{event}:post` — INV-013 single-use): DR the
  purpose-mapped `BANK_CHARGES` (the provider's charges class — the G-26
  bank-fee precedent) · CR the settlement cash GL **at the receipt's own
  rate** (the W-102 mirror anchor — never a parallel rate source) + the
  compensating cash movement OUT + the audit row naming the plan's figures;
  the receipt posts the FULL amount through the EXISTING treasury receipt
  service (the provider pays upfront — W-101's rail unchanged); the plan is
  recorded verbatim in the event payload (the evidence — INV-041's own
  discipline).
- **THE SETTLEMENT STATEMENT TIE (G-74)**: gross (the receipt) − fee (the
  entry) = net — the settlement account's movements sum equals the settlement
  statement fixture's net EXACTLY (250.00 − 7.50 = 242.50 SAR), INV-019's own
  floor holding over the BNPL world.
- **THE FLAG-OFF FLOOR**: a tenant without the billing.bnpl entitlement
  processes the plain payment (the receipt + the paid reflection stand — the
  money arrived; the fee entry skips, the payload preserves the plan, the
  audit discloses the skip with `feeEntryPosted=false`).
- **THE INV-041 REPLAY FLOOR**: a re-delivery of the same BNPL event is INERT
  (the (provider, event) unique re-reads the recorded outcome — Σ fee entries
  never moves).
- **The canon rows** (the ID_LEDGER flip ATOMIC with the writer): JOURNAL_RULES
  G-74 + note 26 · the 056 reservation row fully delivered (G-73…G-74 · INV-041
  all implemented; implemented G 74 · INV 41 · BR 108).

## THE HONEST CATCHES (two, caught by this wave's own runs and fixed in the same increment)

1. **The settlement-bank GL collision** (the family's first DB run — PG
   INV-009 `MISSING_PARTNER_ON_CONTROL`): four specs' banks sharing ONE
   world — the plain `'11%'` free-GL pick walks onto 1130 (the AR control
   account — the engine refuses a partnerless cash line on a control
   mapping) and every remaining postable ASSET account is
   purpose-mapped. The fix in the same increment: the W-101/W-102 specs'
   bank queries exclude purpose-mapped accounts outright, and the BNPL
   bank opens on its OWN dedicated GL (1122, under the 1120 Banks group) —
   a plain postable account, never a control mapping, never another
   spec's pick.
2. **The typecheck pair** (the wave's own forced run): the spec's
   `parsed`/`parsedBare` variable mixup on the optional-block arm + an
   unused money import — both caught by tsc and fixed before any DB run.

NOT production approval — تسليم لا قبول.
