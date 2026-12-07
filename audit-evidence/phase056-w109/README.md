# PHASE-056 W-109 — THE BANK FEEDS — evidence envelope

Delivered 2026-12-06 (the standing order honored — this step pushed at its own
completion). The wave's own logs, this session's own runs.

| Check | Result | Log |
|---|---|---|
| The 174-chain from zero — run 1 | **CHAIN_174_APPLIED — schema_version=174 · journal=174 · [check-rls] OK — 412 catalog tables · SCRATCH_STOPPED exit=0** | `chain-from-zero-1.log` |
| The 174-chain from zero — run 2 (السلسلة من الصفر مرتين) | **CHAIN_174_APPLIED — schema_version=174 · journal=174 · [check-rls] OK — 412 catalog tables · SCRATCH_STOPPED exit=0** | `chain-from-zero-2.log` |
| check:rls standalone | **OK — 412 catalog tables** (zero new tables — the 0168 register shipped at W-97; this wave is the register's FIRST writer) | `check-rls.log` |
| The TEN standing isolates standalone (the pre-isolation mandate, honored FIRST) | **10/10 GREEN** (soak · fcm · email · the cmms sweep · the quality calibration sweep · the trade expiry sweep · the workflow escalation sweep · the treasury guarantees sweep · the tax obligation-reminder sweep · the webhook delivery retry sweep) | `db-isolate-*.log` |
| The integrations family (5 specs) | **43/43 GREEN** (the connections 13 + the staging 12 + the write-back/push 5 + the carriers 8 + this wave's feeds 5: the aggregator import through the EXISTING parser surfaces (the lines land in the EXISTING registers) + the re-fetch INERT (the (tenant, file_hash) UNIQUE — never a second statement) + the honest FAILED record (the error detail verbatim) + the placeholder-port refusal (the unknown source) + the matching arm (the §2.8 auto-match matches the seeded receipt's movement — acceptance #9's feed arms)) | `db-integrations-family.log` |
| The treasury-affected folders (the StatementImportService export + the rec arm) | **the bank-rec 11/11 · the cards 6/6 GREEN** (the existing engine's own suites re-proven after the module export addition) | `db-treasury-bank-rec.log` · `db-treasury-cards.log` |
| The route-registry-affected folders (+3 routes) | **identity-flows 21 · readonly-sweep 6 · public-auth 7 · openapi-parity 4 · cdc-streams 6 · reservation-protection 10 GREEN** | `db-*.log` |
| The api unit battery | **105 files · 1,323/1,323 GREEN** (zero unit delta — the wave's arms are DB-side) | `unit-api.log` |
| typecheck (forced, 0 cached) | **8/8 clean** | `typecheck.log` |
| lint (forced, 0 cached) | **8/8 clean** | `lint.log` |
| depcruise | **clean — 2,611 modules · 19,801 dependencies** (+4 — the bank-feed rail) | `depcruise.log` |
| permissions drift | **410 = 410** (no keys this wave — the routes bind the seeded integrations.bank_feeds.manage) | `permissions-drift.log` |
| docs:validate | **35/35** | `docs-validate.log` |
| id-ledger + self-test | **0 errors — implemented G 74 · INV 41 · BR 108** (unchanged — no canon identifier this wave) | `id-ledger.log` |
| i18n AR/EN parity | **8,436 = 8,436, no empty values** (no delta — the web plane is W-110) | `i18n-parity.log` |
| manifests | **13/13 valid** | `manifests.log` |

## THE WAVE'S DELIVERY (T-14 — D-13's feeds rail)

- **The bank feed store** (`infrastructure/bank-feed-imports.store.ts` — the
  0168 register's ONLY writer): the BF- feed register (the aggregator source
  + the account + the period + the file hash), the dedup probe (the (tenant,
  file_hash) UNIQUE — the re-fetch floor), the IMPORTED transition (the
  created statement's own link + the line count), the FAILED transition (the
  honest error detail).
- **The bank feed service** (`application/bank-feeds.ts`): the aggregator
  import THROUGH THE EXISTING StatementImportService (never a new engine —
  the canon's own fence: the lines land in the EXISTING
  bank_statements/bank_statement_lines through the 053 parser surfaces);
  the dedup law (the same file re-fetched is INERT — the stored feed returns
  as the idempotent replay, never a second statement); the placeholder-port
  floor (the known aggregator sources; an unknown source refuses typed);
  THE REGISTER'S OWN-TRANSACTION DISCIPLINE (the FEED row commits in its OWN
  transaction BEFORE the import starts — the honest FAILED record survives
  the import's rollback; the BF- number's atomic reserve rides the same own
  transaction — never a number gap across transaction boundaries; the
  IMPORTED mark rides the caller's ambient commit — the FK to the created
  statement resolves there); the audit rows.
- **The matching arm** (acceptance #9's own arm, proven in the spec): the
  feed's statement joins the EXISTING reconciliation — the §2.8 auto-match
  (amount + date window + reference boost) matches the seeded receipt's
  posted movement.
- **The session-plane routes** (`presentation/bank-feeds.controller.ts` +
  `route-permissions.ts`): POST `/api/v1/integrations/bank-feeds/imports` ·
  GET `/api/v1/integrations/bank-feeds` · GET `/:id` — permission
  `integrations.bank_feeds.manage` (the 0169 seeded key; owner + accountant
  per the 0142 finance-plane class) + the `integrations.bank_feeds` feature
  gate (the 0169 seeded flag); ROUTE_PERMISSIONS 1,424 → 1,427 (+3).
- **The module wiring**: the TreasuryModule exports the existing
  StatementImportService (the additive export — the existing engine's own
  suites re-proven above).

## THE HONEST CATCHES (three, caught by this wave's own runs and fixed in the same increment)

1. **The failure record's transaction** (the spec's own first run): the
   FAILED row vanished with the import's rollback (the failure record shared
   the rolled-back UoW) — the register's own-transaction discipline adopted
   (the FEED row commits before the import; the FAILED mark commits in its
   own transaction — the honest record survives every rollback).
2. **The number's transaction boundary** (the same run): the BF- reserve
   crossed transaction boundaries after the first fix (a rolled-back import
   stranded its number on the committed row — the next import collided on
   `uq_bank_feed_imports_tenant_no`) — the reserve + the insert ride the
   SAME own transaction.
3. **The matching arm's receipt posting** (the same run): the §2.8 matching
   needs the POSTED receipt (the movement exists at post, never at create)
   — the spec posts the seeded receipt before the match (the bank-rec
   suite's own shape, re-learned here).

NOT production approval — تسليم لا قبول.
