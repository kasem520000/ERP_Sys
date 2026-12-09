# PHASE-058 W-149 (T-16) — THE FULL LOCAL GATES — evidence envelope

Delivered 2026-12-09 (the standing order honored — this step pushed at its
own completion). The wave's own logs, this session's own runs. §0a first:
the remote verified — `main @ 4bb28c84` = the W-148 head (local = remote;
the working tree clean at the sweep's start).

**The extended base swept**: the chain **191** · the catalog **437** · the
drift **431 = 431** · ROUTE_PERMISSIONS **1,562** + SESSION_ROUTES **41** +
PUBLIC_ROUTES **22** · NAV_ITEMS **170** (14 groups) · the report registry
**150** (the window 58) · i18n **9,561 = 9,561** · the DB suite **404
files** (the 16 isolate files + the 388-file chunk sweep) · the unit
battery **2,754**.

## THE PRE-ISOLATION MANDATE (honored — standalone FIRST)

The SIXTEEN standing isolates + **THE THREE PHASE-058 CANDIDATES** (the
retention sweep · the LDAP sync · the fraud-eval sweep — this phase's own
specs, standing for the W-150 closure's promotion review), each standalone
on its own fresh embedded-PG boot (the 191-chain applied clean on every
boot) before any heavy envelope:

| Isolate | Result | Log |
|---|---|---|
| soak | GREEN (the first-pass depth-budget flake disclosed below; the re-run green) | `db-isolate-soak.log` |
| fcm | GREEN | `db-isolate-fcm.log` |
| email | GREEN | `db-isolate-email.log` |
| cmms sweep | GREEN | `db-isolate-cmms-sweep.log` |
| quality calibration sweep | GREEN | `db-isolate-quality-sweep.log` |
| trade expiry sweep | GREEN | `db-isolate-trade-sweep.log` |
| workflow escalation sweep | GREEN | `db-isolate-workflow-sweep.log` |
| treasury guarantees sweep | GREEN | `db-isolate-guarantees-sweep.log` |
| tax obligation-reminder sweep | GREEN | `db-isolate-tax-sweep.log` |
| webhook delivery retry sweep | GREEN | `db-isolate-webhook-sweep.log` |
| store-order import sweep | GREEN | `db-isolate-store-import.log` |
| carrier tracking poll sweep | GREEN | `db-isolate-carrier-poll.log` |
| bank-feed fetch sweep | GREEN | `db-isolate-bank-feed-fetch.log` |
| report-schedule delivery sweep (the 057 promotion) | GREEN | `db-isolate-schedule-delivery-sweep.log` |
| alert evaluation sweep (the 057 promotion) | GREEN | `db-isolate-alert-eval-sweep.log` |
| KPI snapshot sweep (the 057 promotion) | GREEN | `db-isolate-kpi-snapshot-sweep.log` |
| **the retention sweep (the 058 candidate — THE INV-042 LAW'S OWN RUN)** | GREEN | `db-isolate-retention-sweep.log` |
| **the LDAP sync (the 058 candidate — the server-side-only law's own run)** | GREEN | `db-isolate-ldap-sync.log` |
| **the fraud-eval sweep (the 058 candidate — the deterministic engine's own run)** | GREEN | `db-isolate-fraud-eval-sweep.log` |

## THE CHAIN-FROM-ZERO PROOFS (×2 — the 191 chain from zero)

`chain-from-zero-1.log` + `chain-from-zero-2.log`:
`CHAIN_191_APPLIED — schema_version=191 · journal=191` on both runs, the
**governance tables 17/17** verified live, `check-rls` exit=0 at the
scratch head (the RLS matrix at the 437-catalog head).

## THE FULL DB SWEEP (every part on its own fresh embedded-PG boot)

**22 parts · 388 files · 5,656/5,656 GREEN** — the chunking plan
`parts.json` (the W-129 boundaries extended for the 058 file count: the
smoke + the 19 alphabetical chunks (a1…a18 + b1) + **THE TWO NEW 058
CHUNKS** — b2 (the governance folder, TEN suites) + b3 (the identity
federation folder, SIX suites)):

| Part | Files | Tests | Part | Files | Tests |
|---|---|---|---|---|---|
| chunk-smoke | 3 | 2,497 | chunk-a10 | 20 | 171 |
| chunk-a1 | 20 | 188 | chunk-a11 | 20 | 167 |
| chunk-a2 | 20 | 146 | chunk-a12 | 20 | 178 |
| chunk-a3 | 20 | 178 | chunk-a13 | 20 | 204 |
| chunk-a4 | 20 | 143 | chunk-a14 | 20 | 157 |
| chunk-a5 | 20 | 156 | chunk-a15 | 20 | 172 |
| chunk-a6 | 20 | 190 | chunk-a16 | 20 | 140 |
| chunk-a7 | 20 | 115 | chunk-a17 | 20 | 158 |
| chunk-a8 | 20 | 105 | chunk-a18 | 20 | 213 |
| chunk-a9 | 20 | 140 | chunk-b1 | 9 | 111 |
| **chunk-b2 (the governance folder)** | 10 | 63 | **chunk-b3 (the identity federation)** | 6 | 64 |
| the 19 isolates | 19 | 123 | **TOTALS** | **407 runs** | **5,779** |

**THE RLS MATRIX A1–A10 × 8** rides the smoke chunk's identity-isolation
attack suite (iterating the TENANT_TABLES_REGISTRY at the **437-catalog**
head — the seventeen governance tables inside the generated matrix, the
W-133 triple's own proof re-proven at the gates); **THE INV-042 GOLDEN
PROOF** rides the governance chunk (the retention sweep's journal-bearing
anonymization + the legal-hold supremacy) + the golden close-cycle pair
(the accounting chunk, green at the extended base).

## THE HONEST CATCHES (caught by this wave's own runs, each fixed in the same increment, each re-proven at the same path)

1. **THE UNION-ENUMERATION LAG (chunk-a3's first pass RED)** — the W-146
   `governance` notification-category widening (migration 0191, the union
   23 → 24 live members) missed the PHASE-049 union arm's READER copy at
   `cmms-schema.db.spec.ts` (the W-146 wave widened the writer + the CHECK
   domains in the same increment — this enumeration lagged one wave
   behind; the 0112-catch class, caught by the sweep's own chunk run).
   Fixed with the dated note + the member; the chunk re-run GREEN
   178/178 at the same path.
2. **THE LAZY-POOL TEARDOWN CRASH (chunk-b3's first pass: 64/64 tests
   GREEN but the process exited 1 at the global PG stop)** — the Node-24
   container surfaces the force-terminated pool clients' unhandled
   'error' events as a process crash at the teardown's `pg.stop()` (the
   W-135/W-139 containers exited before the error callbacks fired — the
   latent hygiene gap existed since the first federation spec; this
   container surfaces it). **THE ROOT REPAIR**: the six identity
   federation specs now ride the `closeDb()` law in their afterAll — the
   app's LAZY DB SINGLETON closes before the global teardown, the
   re-created-then-leaked singleton (any spec pair order) never leaks
   past the suite. Proven: sso-login solo GREEN exit 0 · every pairing
   GREEN exit 0 · the full six-file chunk GREEN 64/64 exit 0.
3. **THE T-04 ENVIRONMENTAL LOAD FLAKE (chunk-a11's first pass RED)** —
   the ga-full-load standard-statement-tier p95 hit **41,476ms** under
   the sweep's accumulated memory pressure (the 4GB container, the
   back-to-back chunks' page-cache churn); the standalone re-run:
   **p95=1,650ms** (the W-129 record's own figure: 1,665ms) — well
   inside the 10,000ms budget, ZERO product change. The chunk re-run
   GREEN 167/167 at the same path.
4. **THE FIRST-ISOLATE DEPTH-BUDGET FLAKE (isolate-soak's first pass
   RED)** — the steady-window queue depth spiked to 8 against the ≤5
   runaway budget on the fresh container's settling load (the very
   first isolate ran while the system settled after the sweep's start).
   The standalone re-run GREEN at the same path; **the budget unchanged
   — the honest bound stays** (never a weakening to make a flake pass);
   the first-pass runner's exit-code capture anomaly disclosed (the
   runner logged the part green while the summary printed the failure
   — the re-run's real exit code verified directly).

## THE BATTERY + THE CLI GATES (every log in this envelope)

| Gate | Result | Log |
|---|---|---|
| The unit battery (sequential per-package — the reaping law) | **2,754 GREEN** (api 107 · 1,347 · web 103 · 567 · mobile 27 · 393 · desktop 16 · 274 · ui 43 · contracts 56 · domain-core 38 · sync-core 36) | `unit-battery-w149.log` |
| typecheck (turbo --force) | 8/8, 0 errors (re-proven after the closeDb repairs) | `typecheck-w149.log` |
| lint (turbo --force) | 8/8, 0 problems (re-proven) | `lint-w149.log` |
| docs:validate | 35/35 | `docs-validate-w149.log` |
| The drift CLI | matrix 431 = seed 431 | `permissions-drift-w149.log` |
| i18n parity | 9,561 = 9,561, 100% | `i18n-parity-w149.log` |
| The id-ledger CLI | implemented G 74 · INV 42 · BR 108 — 0 errors (INV-042 verified implemented) | `id-ledger-w149.log` |
| The capabilities matrix | rows PASS 25 · every implemented claim carries a gate | `capabilities-w149.log` |
| The manifests validation | 13/13 templates OK | `manifests-w149.log` |
| The route constants (the recount) | ROUTE_PERMISSIONS=1,562 · SESSION_ROUTES=41 · PUBLIC_ROUTES=22 | `recount-w149.log` |
| no-fabricated-rates | OK | `no-fabricated-rates-w149.log` |
| token-contrast | OK | `tokens-contrast-w149.log` |
| history-secrets | OK | `history-secrets-w149.log` |
| boundary:negative-test | OK | `boundary-w149.log` |
| lint:depcruise | OK | `depcruise-w149.log` |
| check:observability | OK | `observability-w149.log` |
| check:desktop-shell | OK | `desktop-shell-w149.log` |
| check:mobile-shell | OK | `mobile-shell-w149.log` |
| check:mobile-i18n | OK | `mobile-i18n-w149.log` |

**VERDICT: the full local gates GREEN at the extended base** — the ten
acceptance criteria's gate-level proofs carried: the strict-verification
harness (the SSO specs' round-trips) · the SCIM hashed-token discipline ·
the LDAP server-side syncs · the passkey + MFA ladder + the session
center · the DSR export/erase with INV-042 (the golden proof green) ·
the fraud engine's deterministic sweeps · the SoD grant-time evaluation ·
the e-signature hash chain · the CR-36 gates (a…g) · the full sweep
itself.

## THE RESERVATIONS (carried, not this wave's)

- The closure pair rides W-150/W-151 (the completion report + the triple
  flip + the archive + the tag `phase/058`).
- The THREE 058 isolate candidates (the retention sweep · the LDAP sync ·
  the fraud-eval sweep) stand for the W-150 closure's promotion review —
  the mandate would carry NINETEEN at the 059 handoff if promoted.
- The session-center web surface + the passkey self-plane web extension
  stay the existing `/sessions` + `/mfa` screens' own surfaces (D-20's
  disclosed resolution — no dead ends, the endpoints shipped at
  W-138/W-139).


## THE W-151 ARCHIVE VERIFICATION (the closure's last step — `archive-verification-w150.log`)

`ERP_PLATFORM_PHASE058.zip` built at the closure head `820d1150` (the W-150
commit): **7,172 entries** (7,171 tracked files + the COMMIT_HASH file
FIRST — the full hash `820d1150f565cbe5f430ff1ab75e868da492b015`) · ZERO
directory entries — FLAT · **every member byte-verified from the zip side
against the git blob at the closure head — 7,172/7,172 ALL BYTE-IDENTICAL**
· **the TWENTY-FOUR standing zips (034_FINAL…057) verified untouched
24/24 against the phase/057 tag state** — أرشفة الأرشيف ممنوعة honored ·
**the tag `phase/058` at the archive commit (DELIVERY, never acceptance)**.
