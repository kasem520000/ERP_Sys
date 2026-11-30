# PHASE-053 — W-53 THE DIMENSION ENGINE + THE HIERARCHY — the wave's evidence envelope

**Delivered 2026-12-02** (T-03 + T-04, the orchestrator wave; three pushes under the
standing order «عند الانتهاء من أي خطوة ادفعها إلى المستودع»):

- step 1 `36f612e` — THE DIMENSION ENGINE (T-03): the 6c INV-038 wiring inside the
  posting engine's verification loop + the definitions CRUD + the A-11
  budget-availability option (the port + the PostingBudgetGuard + the ENFORCE_POSTING
  opt-in + DR-004's dated amendment);
- step 2 `eba6e28` — THE HIERARCHY (T-04): the closure maintenance on the cost-center
  writes + the recursive rollup + the SNAPSHOT refresh + the dimension-engine DB spec
  (the acceptance #2 + #3 arms, 12/12 GREEN);
- step 3 (this increment) — the wave's exit battery + the acceptance ledger's W-53
  note + the triple header.

## The wave's battery (this session's own runs)

### The SEVEN standing isolates standalone FIRST

| isolate | files · tests | verdict |
| --- | --- | --- |
| soak-shaped.db | 1 · 1 | GREEN |
| fcm-channel | 1 · 8 | GREEN |
| notifications-email.db | 1 · 5 | GREEN |
| cmms-expiry-sweep.db | 1 · 4 | GREEN |
| quality-calibration-sweep.db | 1 · 4 | GREEN |
| trade-lc-sweep.db | 1 · 6 | GREEN |
| workflow-escalation-sweep.db | 1 · 9 | GREEN |

### The affected DB folders re-run at the wave's heads

- the accounting family (incl. the NEW dimension-engine.db.spec — 12/12:
  INV-038 RED/GREEN ×3 + the flag-OFF arm · A-11 ×3 · T-04 ×5) + the
  budgeting family: **11 · 122 GREEN** (at step 1's head);
- the accounting + workflow families: **20 · 227 GREEN** (at step 2's head).

### The standing battery

- typecheck **8/8** (0 cached) · lint **8/8** (0 cached) · depcruise clean
  (**2,360 modules · 17,565 dependencies** — +7/+55 over the W-52 closure figures);
- the unit battery **8/8 workspaces** (the api 99 files — the posting-engine spec
  28/28: 18 standing + **10 new 6c arms**);
- **THE 142-CHAIN FROM ZERO TWICE** (both runs, `apps/api/scripts/chain-from-zero.ts`):
  `CHAIN_142_APPLIED — schema_version=142 · journal=142` → `[check-rls] OK — 382
  catalog tables` → `SCRATCH_STOPPED exit=0`;
- ROUTE_PERMISSIONS **1,228** (the tsx recount; 1,222 + 4 dimensions + 2 hierarchy,
  both dated at the ledger's rows) · permissions drift **380 = 380** (zero-drift);
- docs:validate **34/34** · id-ledger **0 errors** (implemented G 67 · INV 37 ·
  BR 108 — the 053 flip is W-66's) · i18n **7,748 = 7,748** (no delta — an API wave)
  · manifests **13/13** · capabilities agree.

### The honest disclosures

1. **The THIRTEENTH environment reset** recovered before the wave's first line:
   every `.git` wiped + the sandbox restore dropped 1,908 tracked files — the
   recovery `git init + remote add + fetch + reset --hard` at `f495b0f` re-proven
   **ZERO-DIFF** (all 1,908 status entries were deletions; zero local-only content);
   the workspace install re-linked; the chromium 1248 pair re-provisioned (the
   unit battery's zatca-qr-decode spec caught its absence — the first run's RED
   kept, the pair provisioned, the re-run GREEN).
2. **The branch-name recovery**: the fresh `git init` defaulted to `master` — the
   first push refused (`src refspec main does not match any`); renamed to `main`
   before any divergence (the remote untouched by the failed attempt).
3. **The budgets' ACTIVE floors** (step 2's world): `ck_budgets_activated_shape`
   requires the activated stamps + `ck_budgets_code` the `^BUD-[0-9]{4}-[0-9]{1,6}$`
   shape — the spec's world now carries the BR-050 shape.
4. **The refresh's audit entityId** must be a uuid (the tenant id — never a literal).
5. **The manual-journal DRAFT surface keeps its 0011 column set** (no
   `manual_journal_lines` extension in the phase's eleven settled slots): the
   stamps ride the spec → engine → journal_lines path; the draft-surface exposure
   is the web plane's W-63 concern — disclosed, never silently deferred.

**Exit:** acceptance #2's RED/GREEN arms GREEN (the EXPLAIN budgets stand at W-65)
+ acceptance #3 GREEN (the rollup exactness + the snapshot equivalence) — the
ledger's dated note at §PHASE-053. **NEXT: W-54 — FX revaluation + hedges (T-05).**
NOT production approval — تسليم لا قبول.
