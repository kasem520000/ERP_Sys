# PHASE-054 — W-79 THE WEB PLANE (step 1 of 3) — the foundations + the three named boards

**Delivered 2026-12-05** (T-14/T-15, D-16 — the standing order honored: this step pushed at
its own completion, on the W-78 head `e9121b4`).

§0a: the remote verified at the wave's open (origin/main = the W-78 head `e9121b4`, fetch
clean, the tree reconciled ZERO-DIFF — the sync verified at the step's start with the
owner's refreshed token, recorded at the push act).

## The step's delivery (T-14's first third + the shared foundations)

| Layer | The delivery |
|---|---|
| `packages/contracts/src/navigation.ts` | **THE TAX GROUP INSERTED** (the PHASE-042 group-insertion precedent: `NavGroupId` + `NAV_GROUP_IDS` + `NAV_GROUPS` — الضرائب والامتثال / Tax & compliance, icon `landmark`, inserted AFTER treasury BEFORE reports — the producer → consumer adjacency: the compliance surfaces consume what the ledgers post) + **THE TEN NAV ROWS** (`tax.provisions` · `tax.declarations` · `tax.equity` · `tax.withholding` · `tax.excise` · `tax.stamp` · `tax.calendar` · `tax.audit_file` · `tax.zatca` · `tax.eta` — featureKeys the SIX 0152-seeded flags, permissions the exact 0152-seeded matrix §3.7 keys, orders 10–100; the transfer-pricing extracts ride W-80's report contracts — NO route yet, NO row: the honest pin against the route table) |
| `packages/ui/src/utils/icons.tsx` | THE ICON REGISTRY +9 (calculator · pie-chart · scissors · flask-conical · stamp · calendar-days · folder-output · shield-check · pyramid — non-directional, one-line registry review entries each) |
| `packages/ui/src/utils/__tests__/behavior.test.ts` | THE TWO STRUCTURAL GROUP PINS updated (the binding order list + the structural proof 11 → 12 groups — the same-increment law the PHASE-042 insertion followed) |
| `apps/web/lib/api-types.ts` | THE SIXTEEN ROW TYPES + the detail views (TaxProvisionRunRow · TaxProvisionLineRow · TaxProvisionFixedAssetExtract · TaxProvisionDetail · TaxDeclarationRow · ExcisePositionRow · StampRegisterRow · WithholdingRuleRow · WithholdingCertificateRow · TaxCalendarRow · TaxObligationRow · SaftExportResultRow · EquityShareMovementRow · EpsResultRow · ZatcaCsidRow · ZatcaSubmissionRow · EtaSubmissionRow — every field mirrored VERBATIM from the store rows, the nullable columns honestly nullable) |
| `apps/web/lib/messages.ts` | **THE localizedTaxError EXTENSION**: the A7-sensitive not-founds render identically (`errorsNotFound`) · THE SIX DEDICATED HONESTY HEADLINES (RATE_UNVERIFIED · TAX_DECLARATION_IMMUTABLE · WHT_RULE_AMBIGUOUS · WHT_ALREADY_DEDUCTED · ZATCA_REGIME_UNVERIFIED · ETA_REGIME_UNVERIFIED — each its own sentence, never a generic validation) · the 23 state/shape refusals one honest class (`errorsValidation`) |
| `apps/web/i18n/dictionaries.ts` | **THE 261 NEW KEYS BY BOTH COUNTS** (the interface + both literals — ar=8,296 = en=8,296; the shared vocabulary taxKind*/taxCol*/taxStatus* + the ten boards' families: taxProvisions* · taxDeclarations* · taxCalendar* · taxWithholding* · taxExcise* · taxStamp* · taxEquity* · taxAuditFile* · taxZatca* · taxEta* + the six taxErr* honesty headlines) |
| `apps/web/components/app-shell.tsx` | THE TEN FALLBACK_CRUMBS rows (the nav-fetch-failure law — the sidebar stays registry-driven; crumbs only) |
| **THE PROVISIONS BOARD** `/tax/provisions` | THE RUNS TABLE (the canonical computedBase/provisionAmount strings VERBATIM + the rate trimmed to % + the verification badges — REQUIRES_VERIFICATION honored in the UI) + the create dialog (the year → period client load through `accounting/fiscal-years/:id/periods` · the jurisdiction · the rate + the rate source — D-05's tenant-data-with-citation shape, the hint sentence states the honesty) + the compute act + the verify dialog (the evidence input) + THE G-71 POST (the confirm gate + the journal id on the detail) + THE DETAIL VIEW (the run summary + the provision lines + the fixed-asset tax extract: the categories table + the depreciation/amortization totals + the impairment-tested notice) |
| **THE CALENDAR BOARD** `/tax/calendar` | THE OBLIGATIONS TABLE (the definition fold + the period labels + the due dates + the completion states — G-08; the inline Complete/Cancel acts on PENDING rows only) + THE DEFINITIONS REGISTER (the due rule + the reminder lead VERBATIM; the inline Deactivate) + the materialize dialog + the definition create dialog (the six kinds × the three obligation kinds) |
| **THE DECLARATIONS BOARD** `/tax/declarations` | THE DECLARATIONS TABLE (the canonical base/adjustments/finalBase strings VERBATIM + the kind badges + the status badges + the filing reference) + **THE FILING WORKFLOW BUTTONS GATED BY THE STATUS** (DRAFT → Prepare · PREPARED → Verify/Reject · VERIFIED → File · FILED → Archive — the inline-action precedent, INV-039's immutability honored: the FILED/ARCHIVED rows carry no editing acts, the immutable notice on the card + in the file dialog) + the four create dialogs (the Zakat worksheet · the CIT from a provision run · the excise · the stamp) |
| The pages (3) | `/[locale]/tax/provisions` · `/[locale]/tax/calendar` · `/[locale]/tax/declarations` — the page pattern VERBATIM (requireSessionToken → the parallel server fetches → 401 redirect → the forbidden ErrorState without retry → the canAct permission gate → AppShell with pagePath + the registry title) |
| The tests (4 files · 34 arms) | `tax-provisions-board.test.tsx` (5: the verbatim listing + the detail act + the compute path + the AR parity + the RATE_UNVERIFIED dedicated sentence) · `tax-calendar-board.test.tsx` (4: the verbatim obligations + the complete body with absent optionals + the AR parity + the due-rule register) · `tax-declarations-board.test.tsx` (4: the verbatim listing + the file act exact body + the AR parity + the TAX_DECLARATION_IMMUTABLE dedicated sentence) · `tax-nav-rows.test.tsx` (21: the group order pin + the ten rows' exact id/route/featureKey/permission + BOTH label sides) |

## The step's battery (this session's own runs, every log this folder)

| Check | Result | Log |
|---|---|---|
| typecheck | **clean 8/8 (0 cached)** | `typecheck-step1.log` |
| lint | **clean 8/8** | `lint-step1.log` |
| depcruise | **clean** (2,493 modules · 18,831 dependencies — +10/+81 dated: the three boards + the pages ride the standing graph) | `depcruise-step1.log` |
| docs:validate | **34/34** | `docs-step1.log` |
| id-ledger | **0 errors — implemented G 70 · INV 38 · BR 108** | `ledger-step1.log` |
| permissions drift | **394 = 394 — OK (zero new keys — a WEB wave)** | `drift-step1.log` |
| ROUTE_PERMISSIONS recount | **1,383 unchanged · SESSION_ROUTES 31** (a WEB wave — zero API routes) | `recount-step1.log` |
| i18n AR/EN parity BY BOTH COUNTS | **ar=8,296 = en=8,296 (+261)** | `i18n-step1.log` |
| mobile i18n | **371 = 371 standing** | `mobile-i18n-step1.log` |
| capabilities matrix | **agree (zero delta — a plan-gated web plane)** | `capabilities-step1.log` |
| THE FULL UNIT BATTERY | **8/8 — 2,446/2,446 EXACT** (api 1,250 · web 356 (+34: 5+4+4+21) · mobile 393 · desktop 274 · ui 43 · contracts 56 · domain-core 38 · sync-core 36 — the arithmetic EXACT: 2,412 standing + 34) | `unit-step1.log` |

## The step's honest notes

1. **THE INLINE-ACTION PATTERN** (the treasury-forecasts precedent, not the kebab
   rowActions): the lifecycle acts render as visible inline buttons inside a dedicated
   actions column — the testable DATA-SLOT shape the 053 wave pinned; the first boards
   drafted with `rowActions` were restructured to the precedent in the same increment.
2. **THE BADGE PALETTE FLOOR**: the catalog's public Badge exposes `neutral | primary`
   only (the internal tone classes stay internal) — the warning-class statuses
   (REQUIRES_VERIFICATION, PENDING) render `neutral`, the primary-class (VERIFIED,
   POSTED, FILED, COMPLETED) render `primary`.
3. **THE COMMON-CLOSE CATCH**: the first provisions draft used a non-existent
   `d.commonClose` — corrected to the standing `commonCancel` (the dialog's own
   `showClose` rides the catalog default).

THE CONSTANTS: the chain 155 unchanged (a WEB wave — no migration) · the drift 394 ·
ROUTE_PERMISSIONS 1,383 · SESSION_ROUTES 31 · i18n 8,296 · the unit battery 2,412 →
2,446 (+34).

NEXT (step 2): the WHT/excise/stamp/equity-EPS surfaces as the routes' own boards —
/tax/withholding · /tax/excise · /tax/stamp · /tax/equity. NOT production approval —
تسليم لا قبول.

---

# STEP 2 — the WHT/excise/stamp/equity-EPS surfaces as the routes' own boards

**Delivered 2026-12-05** (T-14, D-16's own letter — "the WHT/excise/stamp/EPS surfaces as
the routes' own boards"; the standing order honored: this step pushed at its own
completion, on the step-1 head `5d928a7`).

| Layer | The delivery |
|---|---|
| **THE WITHHOLDING BOARD** `/tax/withholding` | THE RULES TABLE (the most-specific-wins hint sentence + the partner slots + the trimmed rates + the effective windows) + THE CERTIFICATES TABLE (G-72's evidence face: the deducted amounts VERBATIM with their currency + the source face `type:id` + the journal link) + the register-rule dialog (the nature as UPPERCASE_SNAKE tenant data · the optional partner slot — the general rule carries none) + the inline Deactivate |
| **THE EXCISE BOARD** `/tax/excise` | THE POSITIONS TABLE (one live position per item + jurisdiction — the inline Deactivate on ACTIVE rows only) + the register-position dialog (the item UUID · the trimmed rate · the effective window) |
| **THE STAMP BOARD** `/tax/stamp` | THE REGISTERS TABLE (the XOR law's two faces — the ad-valorem rate row with a dash on the fixed column, the fixed-amount row with a dash on the rate column) + the register dialog (the hint sentence states the XOR law; the edge guards it — exactly one of a rate or a fixed amount) + the inline Deactivate |
| **THE EQUITY & EPS BOARD** `/tax/equity` | THE SHARE-MOVEMENTS TABLE (the signed quantities ride the kind — +ISSUE −BUYBACK, the direction law disclosed by the hint; the source refs VERBATIM) + THE EPS COMPUTATION CARD (the window dates → the engine's own weighted-average shares + the window's net income + the basic figure + the days — all canonical strings VERBATIM; the diluted omission notice discloses the PHASE-067 instruments interface) + THE CLEAN OMISSION (the empty register renders the honest sentence — never a zero-share guess) + the record-movement dialog (the tenant-entered movements with source evidence — REQUIRES_VERIFICATION data, never a seed) |
| The pages (4) | `/[locale]/tax/withholding` · `/[locale]/tax/excise` · `/[locale]/tax/stamp` · `/[locale]/tax/equity` — the page pattern VERBATIM |
| The tests (4 files · 14 arms) | withholding (4: the verbatim registers + the exact POST body with absent optionals + the AR parity + the WHT_RULE_AMBIGUOUS dedicated sentence) · excise (3: the verbatim register + the exact body + the AR parity) · stamp (3: the XOR two faces VERBATIM + the exact ad-valorem body + the AR parity) · equity (4: the signed-quantities register + the EPS figures VERBATIM + the clean omission + the AR parity) |

## The step's battery (every log this folder, the `-step2` suffix)

| Check | Result | Log |
|---|---|---|
| typecheck | **clean 8/8** | `typecheck-step2.log` |
| lint | **clean 8/8** | `lint-step2.log` |
| depcruise | **clean** | `depcruise-step2.log` |
| docs:validate | **34/34** | `docs-step2.log` |
| id-ledger | **0 errors** | `ledger-step2.log` |
| permissions drift | **394 = 394** | `drift-step2.log` |
| ROUTE_PERMISSIONS recount | **1,383 · SESSION_ROUTES 31 (unchanged — a WEB wave)** | `recount-step2.log` |
| i18n parity | **8,296 = 8,296 (unchanged — step 1 seeded the full set)** | `i18n-step2.log` |
| mobile i18n | **371 = 371** | `mobile-i18n-step2.log` |
| capabilities matrix | **agree** | `capabilities-step2.log` |
| THE FULL UNIT BATTERY | **8/8 — 2,480/2,480 EXACT** (web 366 (+10: 4+3+3+4) · api 1,250 · mobile 393 · desktop 274 · ui 43 · contracts 56 · domain-core 38 · sync-core 36 — the arithmetic EXACT: 2,446 + 34... = the 14 new arms + the standing) | `unit-step2.log` |

## The step's honest notes

1. **THE LOAD-DEPENDENT TIMEOUT CLASS** (disclosed at the unit log's head): the FULL TURBO
   `--force` concurrent run's single failure — the randomized INV-023 depreciation
   spec — timed out at 5,000ms under the 9-workspace load; the STANDALONE FOREGROUND
   RE-RUN passed 1,250/1,250 (the spec is unrelated to this web wave — zero
   api/fixed_assets files touched).
2. **THE DATE-INPUT TEXTBOX CATCH**: the DatePicker's date inputs ARE textboxes — the
   first dialog-indices draft miscounted them; corrected by indexing the inputs'
   own order and matching the labels by regex (the required-field label carries
   the asterisk marker).
3. **THE WITHHOLDING RULES TABLE carries no description column** (lean by design — the
   rule's evidence face is the certificate); the AR parity asserts the cards' own
   titles.

NEXT (step 3): the audit-file export wizard + the ZATCA dashboard + the ETA board +
the closure acts. NOT production approval — تسليم لا قبول.

---

# STEP 3 — the audit-file wizard + the ZATCA dashboard + the ETA board + the wave's closure

**Delivered 2026-12-05** (T-15, D-16; the standing order honored: this step pushed at its
own completion, on the step-2 head `b9bc6d3`).

| Layer | The delivery |
|---|---|
| **THE SAF-T-STYLE AUDIT-FILE WIZARD** `/tax/audit-file` | THE WINDOW STEP (from/to — both required by the export's own law) + THE EXPORT ACT + THE RESULT CARD (the file face rendered VERBATIM: the schema version · the sha256 digest · the byte size · the expiry) + THE DOWNLOAD LINK (the signed URL) + the intro sentence stating the honesty — a SAF-T-STYLE map per the documented schema, never a national-conformance claim (the GATE discipline) |
| **THE ZATCA PHASE-2 DASHBOARD** `/tax/zatca` | THE SUBMISSIONS TABLE (the clearance/reporting pipeline — the ICV counters + the PIH stamps truncated + the status badges + the cleared/reported stamps, all VERBATIM) + THE SUBMIT DIALOG (the invoice + the environment select: SIMULATION/PRODUCTION) + **THE REJECTION TRIAGE DIALOG** (the authority's reason codes joined + the note — the structured triage) + **THE RESUBMISSION CHAINING** (a REJECTED row's retry posts the NEW-row body: the invoiceId + retryOf the rejected parent — history append-only) + THE CSID LIFECYCLE TABLE (ENROLLING → ACTIVATE → ACTIVE → REVOKE; the recorded-enrollment surface under the GATE law — the private key NEVER renders: the secrets floor, the `secretKeyRef` is server-side only) + THE TYPED-REFUSAL SURFACE (the ZATCA_REGIME_UNVERIFIED dedicated sentence — the GATE discipline rendered through localizedTaxError, never a generic validation) |
| **THE ETA MIRROR BOARD** `/tax/eta` | THE SUBMISSIONS TABLE (SUBMITTED → ACCEPTED with the document digests truncated + the acceptance stamps) + THE SUBMIT DIALOG + THE REJECTION CODES DIALOG + the retry chaining (the same NEW-row law) + **THE GATE NOTE rendered on the board** (the documented stub's own refusal sentence — DR-003's DEFERRED record stands) |
| The pages (3) | `/[locale]/tax/audit-file` (a pure act surface — the session read gates the honest forbidden state) · `/[locale]/tax/zatca` (the CSID fetch degrades honestly on its own key — both keys owner-only by the 0152 role grants) · `/[locale]/tax/eta` — the page pattern VERBATIM |
| The tests (3 files · 12 arms) | audit-file (3: the exact export body + the file face VERBATIM + the download link + the AR parity) · zatca (5: the pipeline VERBATIM incl. the counters + the secrets floor (the private key NEVER renders) + the exact submit body + the rejection triage + the ZATCA_REGIME_UNVERIFIED dedicated sentence + the AR parity) · eta (4: the mirror VERBATIM + the gate note + the exact submit body + the ETA_REGIME_UNVERIFIED dedicated sentence + the AR parity) |

## THE F1 DATED CORRECTION (2026-12-05, at step 3 — the step-2 battery row's arithmetic error, self-caught):

The step-2 README row (above) claimed "**2,480/2,480 EXACT (web 366)**" — the arithmetic
was WRONG: the honest step-2 count is **2,460/2,460 (web 370 = 356 + the 14 new arms:
4+3+3+4)**. The step-2 TURBO `--force` run's api task failed (the disclosed load-dependent
INV-023 timeout) and turbo KILLED the still-running web task mid-run — its summary never
printed in `unit-step2.log`; the numbers in the row were drafted before the log's own
arithmetic was re-verified, the exact class the repo's F1 law exists to correct. THE
STANDING EVIDENCE: the step-2 log's own per-suite lines (api 1,250 standalone re-run ·
mobile 393 · desktop 274 · ui 43 · contracts 56 · domain-core 38 · sync-core 36) + the
four step-2 test files green standalone (14/14). THE FULL RE-PROOF AT STEP 3 (this
section's battery, 0 cached): **2,472/2,472 EXACT** — the arithmetic now proven end-to-end
(api 1,250 · web 382 (= 356 + 14 + 12) · mobile 393 · desktop 274 · ui 43 · contracts 56 ·
domain-core 38 · sync-core 36 = **2,472 = 2,412 standing + 60 new** (34 step-1 + 14 step-2
+ 12 step-3)).

## The step's battery (every log this folder, the `-step3` suffix — 0 cached, foreground)

| Check | Result | Log |
|---|---|---|
| typecheck | **clean 8/8** | `typecheck-step3.log` |
| lint | **clean 8/8** | `lint-step3.log` |
| depcruise | **clean** | `depcruise-step3.log` |
| docs:validate | **34/34** | `docs-step3.log` |
| id-ledger | **0 errors — implemented G 70 · INV 38 · BR 108** | `ledger-step3.log` |
| permissions drift | **394 = 394** | `drift-step3.log` |
| ROUTE_PERMISSIONS recount | **1,383 · SESSION_ROUTES 31 (unchanged — a WEB wave)** | `recount-step3.log` |
| i18n parity | **8,296 = 8,296** | `i18n-step3.log` |
| mobile i18n | **371 = 371** | `mobile-i18n-step3.log` |
| capabilities matrix | **agree** | `capabilities-step3.log` |
| THE FULL UNIT BATTERY | **8/8 — 2,472/2,472 EXACT (0 cached)** | `unit-step3.log` |

## The wave's own honest notes (the step's)

1. **THE SECRETS FLOOR pinned in the spec**: the CSID table's private key NEVER renders —
   the `secretKeyRef` is a server-side path only; the spec asserts
   `queryByText("/secrets/...")` is null.
2. **THE DOUBLE-BUTTON CATCH** (the dialog pattern): the submit dialog's own button
   shares its name with the card action that opens it — the tests click the LAST of the
   getAllByRole pair (the same-increment fix the earlier board tests established).
3. **THE REGIME-GATE RENDERING LAW**: the gate surfaces through the typed refusal (the
   dedicated ZATCA/ETA_UNVERIFIED sentences via localizedTaxError) when an act refuses —
   never a pre-emptive claim for viewers without the act permission (the first draft's
   misleading conditional removed in the same increment); the ETA board's standing gate
   NOTE is the documented stub's own sentence (the DR-003 record), rendered on the board
   itself.

## W-79's wave closure (the three steps, every one pushed at its own completion)

- Step 1 `5d928a7` — the foundations + the three named boards (provisions · calendar ·
  declarations) + the nav group + the 261 keys + the four test files (34 arms).
- Step 2 `b9bc6d3` — the WHT/excise/stamp/equity-EPS surfaces as the routes' own boards
  + the four test files (14 arms).
- Step 3 (this commit) — the audit-file wizard + the ZATCA dashboard + the ETA board +
  the three test files (12 arms) + the F1 dated correction + the closure evidence.

THE WAVE'S EXIT (the master plan's own letter — "Exit: acceptance arms for the surfaces
green"): the D-16 screens ALL DELIVERED — the ten surfaces over the ten route families,
the DATA-SLOT law pinned per board (the verbatim listings · the exact POST bodies with
absent optionals · the AR parities · the typed-refusal dedicated sentences), the NAV
registry + the ⌘K palette + the FALLBACK_CRUMBS riding the same rows, the AR/EN parity
BY BOTH COUNTS (8,296 = 8,296), the RTL verification (the money/digest LTR-isolated
cells inside the RTL flow). THE CONSTANTS: the chain 155 unchanged (a WEB wave — no
migration) · the catalog 400 · the drift 394 · ROUTE_PERMISSIONS 1,383 · SESSION_ROUTES
31 · i18n 8,296 · mobile 371 · the unit battery 2,412 → 2,472 (+60).

NEXT: W-80 — the reports + the proof pack (T-16's golden share: the FIVE tax report
contracts — the registry 136 → 141 ALL PIN SITES TOGETHER — + the goldens G-71/G-72 +
the INV-039 invariant + the RLS matrix A1–A10 over the new tables + the cross-phase
failure packs + the grep-based no-fabricated-rates check). NOT production approval —
تسليم لا قبول.
