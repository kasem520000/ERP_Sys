# PHASE-053 — W-65 THE PROOF PACK — the wave's evidence envelope

**Delivered 2026-12-04** (T-16's golden share, the master plan §3's
proof pack; the THREE steps' pushes `051f12c` + `3923a9f` +
`fc9459e` under the standing order «عند الانتهاء من أي خطوة ادفعها
إلى المستودع»):

- **STEP 1 — THE GOLDENS** (`depth-goldens.db.spec` 6/6): the
  G-68/G-69/G-70 GOLDEN TRANSCRIPTS through the REAL engines on the
  golden family's own dedicated tenant + the MANDATORY FAILURE PACKS
  + the INV-038 RED/GREEN pair;
- **STEP 2 — THE RLS MATRIX** (`depth-rls.db.spec` 11/11): the A1–A10
  attack matrix over the TWENTY-SIX PHASE-053 family tables (the
  0132–0146 family) + THE DEDICATED CROSS-TENANT IC ATTACK (G-70's
  own arm — D-19's failure pack);
- **STEP 3 — THE OA-06 EXPLAIN BUDGETS** (`depth-explain-budgets.db.spec`
  5/5): the dimension-column indexes on `journal_lines` — the four
  hot slots EXPLAIN-verified on seeded volumes (72 entries × 2 lines
  through the REAL engine), exactly as the 0132 migration declared
  ("EXPLAIN-verified against the OA-06 budgets at W-65 on seeded
  volumes").

## The wave's battery (this session's own runs)

| Check | Result |
| --- | --- |
| THE EIGHT standing isolates standalone FIRST | ALL GREEN (8 files · 42 tests · 0 failed) |
| The depth-goldens DB spec | **6/6 GREEN** |
| The depth-rls DB spec (A1–A10 × 26 tables + the IC attack) | **11/11 GREEN** |
| The depth-explain-budgets DB spec (P0–P4) | **5/5 GREEN** |
| The accounting family | **21 files · 203 tests · 0 failed** (W-64's 18 · 181 + the three proof specs' 1 · 6 + 1 · 11 + 1 · 5 — the arithmetic EXACT; the DB roster 344 → 347) |
| The api unit battery | **99 files · 1,250/1,250 GREEN** (the standing count preserved) |
| typecheck | clean (8/8 packages) |
| lint | clean (8/8 packages) |
| depcruise | clean (**2,446 modules · 18,360 dependencies** — the three proof specs) |
| ROUTE_PERMISSIONS | **1,333** + SESSION_ROUTES **31** (the tsx runtime recount — zero route-bearing changes) |
| Permissions drift | **380 = 380** (zero-drift — zero new keys) |
| docs:validate | **34/34** |
| id-ledger | **0 errors** (implemented G 67 · INV 37 · BR 108 — the 053 flip is W-66's) + the self-test all-probes OK |
| i18n | **8,035 = 8,035** + mobile **371 = 371** + tokens 130/130 + derivations 50/50 |
| manifests | **13/13** |
| capabilities matrix | PASS |
| The desktop + mobile shells | PASS |
| The migration chain | **146 untouched** (zero migrations — every DB-suite boot applied the same chain from zero) |

Every log in this folder is this session's own run.

## The honest disclosures

1. **THE G-68 FAILURE-PACK REDESIGN (the honest catch of the wave)**:
   the first draft's unbalanced-run tamper (an `unrealized_base`
   moved by hand on a seeded run) CANNOT unbalance the fold — the
   journal balances BY CONSTRUCTION (every per-account leg carries its
   own counterpart: gains DR the account/CR the gain account, losses
   CR the account/DR the loss account — ΣDR = ΣCR structurally), so
   the tampered run POSTS a balanced journal. The failure pack was
   redesigned honestly at the fold's own floor: the sub-4dp rounding
   divergence (two gains of 0.00004 round their legs to 0.0000 while
   the rounded gain total is 0.0001 → G68_REFUSED with both totals
   named) at the exported API + the typed service surface + **THE
   DEFENSE-IN-DEPTH DISCLOSURE**: the 0134 storage floor itself
   (`numeric(19,4)` CHECK `("unrealized_base" > 0)`) makes the
   divergence unreachable through data — proven LIVE (the sub-4dp
   tamper UPDATE rejects 23514: the round-to-zero storage violates
   the CHECK).
2. **THE GOLDENS' OWN CATCHES at the first run**: the su-client
   visibility law violated AT THIS SPEC'S OWN HAND (the periods read
   through the raw su client inside the still-open tenant transaction
   — caught and replaced with the engine's own `findPeriodForDate`,
   the W-64 ledger note's own law); the one-partner misconception
   (the counterparty tenant needs its OWN partner row — the W-57
   two-partner pattern); the golden's consumption of the failure
   packs' open items (fresh AR/AP item sets seeded so the golden's arm
   never eats the packs' substrate).
3. **THE RLS MATRIX'S OWN CATCHES at the first run**: the
   hash-shape floor (`ck_bank_statements_hash_shape` — a 64-hex
   `file_hash`); **THE LAZY-PARAMS LAW** (the first draft's eager
   params array captured `undefined` FK ids before the seeding loop
   ran — the builders now resolve lazily, each insert feeding the
   next); the `source_document` NOT NULLs (per-diem + mileage); the
   card-mask regex (`[*Xx]{3,}[0-9]{4}` — no hyphen); the
   root-allowance broadening (the IC design's `counterparty_tenant_id`
   → the tenants registry is a cross-tenant POINTER: it names a
   tenant, never tenant data — the A8 walk's root allowance covers
   both `tenant_id` and the IC pointer).
4. **THE BAG DISCLOSURE (the budgets' honest note)**: the jsonb bag
   is the COLD path by design — the 0132 migration indexes the FOUR
   HOT SLOTS only, so the BAG fold is a table read by design,
   recorded in the spec's header rather than probed.

## The acceptance arms (criterion #9's proof arms — **#1…#9 ALL GREEN**)

- **The G-68/G-69/G-70 goldens with the MANDATORY failure packs**:
  the golden transcripts through the REAL engines (the balanced
  revaluation journal + the next-period auto-reversal pair; the
  paired netting applications + the zero-sum header + the balanced
  offset journal; the mirrored sign-inverted IC pair with the census
  law) + the failure packs (the fold's refusal floor with the
  defense-in-depth disclosure + the default-OFF RED arm; the
  one-sided tamper + the over-application; the cross-tenant attack
  proving ZERO cross-tenant writes);
- **The INV-038 RED/GREEN pair**: the missing-required-dimension
  posting refused typed BY PATH with zero residue, the same posting
  GREEN with the stamp (the hot column + the bag — the engine's own
  line assembly);
- **The RLS matrix A1–A10 over the new tables** (including the
  cross-tenant IC attack): 11/11 GREEN over all twenty-six;
- **The OA-06 EXPLAIN budgets on `journal_lines`**: the four
  hot-slot indexes' plans EXPLAIN-verified on seeded volumes — P1–P4
  no seq-scan;
- **The discipline gates standing** at the wave's head: drift
  380 = 380 · AR/EN parity 8,035 = 8,035 + mobile 371 = 371 ·
  docs:validate 34/34 · the chain 146 untouched.

W-65 CLOSED — the proof pack stands: the three goldens with their
failure packs, the INV-038 pair, the RLS matrix over every new
table, the EXPLAIN budgets on the hottest table's dimension indexes —
**acceptance #9 whole; #1…#9 ALL GREEN. NEXT: W-66 — the docs + gates
+ closure (T-16 + T-17: the canon rows in the ID_LEDGER's reserved
wordings G-68…G-70 + the note · INV-038 — لا كتابة خارجها · the canon
doc updates · the decision records DR-053-01/02 · THE ID_LEDGER FLIP
(implemented G 70 · INV 38; the checker's self-test probe (7)'s NINTH
move → G-71/PHASE-054, claimant PHASE-056) + the completion report +
the triple flip + the full DB sweep at the final head + the archive
`ERP_PLATFORM_PHASE053.zip` + the tag `phase/053` — acceptance #10.
NOT production approval — تسليم لا قبول.
