# PHASE-053 — W-57 THE INTERCOMPANY VOUCHERS + THE IC TRADE — the wave's evidence envelope

**Delivered 2026-12-03** (T-08 + item 18; the wave's pushes under the
standing order «عند الانتهاء من أي خطوة ادفعها إلى المستودع»):

- step 1 `893934e` — THE INTERCOMPANY VOUCHER SERVICE (T-08, A-10/D-09,
  G-70: the acceptance #7 core arms): the voucher store (the 0136
  registers' own reads/writes + THE PAIR CAS — the guarded APPROVED →
  POSTED transition, the pair's completion stamp + the legs' POSTED
  floor) + the service (the counterparty resolution through the
  ISSUER'S OWN consolidation group registry — D-09: the existing
  multi-entity substrate, the consolidation module's owner-plane store
  functions, NEVER the reader seam; the correlation key minted at
  create; THE APPROVAL GATE — the intercompany_voucher trigger, the
  0136 widening's own member, through the WorkflowGateway contract,
  the FX-run/netting mid-chain shape verbatim; THE PAIR POST) + the
  tenant DATA (the `accounting.ic_partner_map` + the
  `accounting.ic_charge_account` settings keys, both fail-closed
  typed) + the eight routes on the W-52-seeded
  accounting.intercompany.manage key (ROUTE_PERMISSIONS 1,253 →
  1,261) + the typed error set + the DB spec 8/8 + THE GOLDENS
  RE-PINNED (ALL 37 — the two registry keys land in every tenant's
  policy map as platform defaults);
- step 2 `0055ed4` — THE IC TRADE + THE CLEARANCE STATEMENT (item 18,
  R-07/D-15): the links store (the 0141 register's own reads/writes +
  the posted-legs read + the matched-links read) + the service (THE
  PROPOSAL — the selling entity's firm SO mirrors the buying entity's
  DRAFT PO in ONE platform-scope UoW, the SKU-matched lines, the
  supplier/branch defaults fail-closed; THE MATCH — the tolerance
  rules as tenant DATA compared across the two planes; THE
  TRANSITIONS — MATCHED → IN_TRANSIT → RECEIVED per side; THE
  CLEARANCE STATEMENT — the per-member coordination reads with an
  audit row per read, the pair matrix AR-vs-AP with the difference
  line, THE ELIMINATION EVIDENCE FEED — the matched SO↔PO document
  pairs MERGED from the two sides' rows) + the three settings keys
  (ic_default_branch + the two tolerance percents) + the seven routes
  (ROUTE_PERMISSIONS 1,261 → 1,268) + the DB spec 11/11 + THE GOLDENS
  RE-PINNED AGAIN (ALL 37).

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

### The affected families re-run

- the accounting family **15 files · 157 tests · 0 failed** (the
  fourteen standing + the TWO new specs — the intercompany 8/8 + the
  ic-trade 11/11; the golden family GREEN alongside);
- the workflow family **10 files · 120 tests · 0 failed** (the
  intercompany_voucher trigger's registry rides the 0136 widening's
  own spec arm — the seven-member acceptance proven at W-52; the
  escalation machinery GREEN alongside).

### The standing battery

- typecheck **8/8** · lint **8/8** · depcruise clean (**2,374 modules ·
  17,717 dependencies** — +5/+119 over the W-56 figures);
- the api unit battery **1,248/1,248** (the standing + the
  config-resolution suite + the re-pinned goldens);
- **THE 142-CHAIN FROM ZERO TWICE** (runs `57a` + `57b`): both
  `CHAIN_142_APPLIED — schema_version=142 · journal=142` →
  `[check-rls] OK — 382 catalog tables` → `SCRATCH_STOPPED exit=0`
  (the chain 142 untouched — this wave adds NO migrations);
- ROUTE_PERMISSIONS **1,268** (the tsx recount; 1,253 + 8 + 7) ·
  permissions drift **380 = 380** (zero-drift) · docs:validate
  **34/34** · id-ledger **0 errors** (implemented G 67 · INV 37 · BR
  108 — the 053 flip is W-66's) · i18n **7,748 = 7,748** (an API wave
  — no delta) · manifests **13/13**.

## The acceptance arms (criterion #7 GREEN)

- **THE SIMPLE CASE (G-70)**: the voucher between two group tenants
  creates EXACTLY TWO journals — one per tenant (the journal-count
  query across both tenants: 2 rows, each count 1) — the issuer's
  (DR its charge account / CR AP_CONTROL partner-stamped, INV-009)
  and the counterparty's (DR AR_CONTROL partner-stamped / CR its own
  charge account), MIRRORED (the same 500 face on both legs) and
  SIGN-INVERTED (CREDIT vs DEBIT control lines), both legs POSTED
  with their journal references, the shared correlation key;
- **THE CROSS-TENANT ATTACK (the dedicated arm)**: the issuer's
  session write to the counterparty's leg row REFUSED by RLS (42501)
  and to the counterparty's voucher register REFUSED; the read face
  returns ZERO rows (the issuer sees only its own leg); ZERO residue
  (exactly one leg per tenant per pair) — ZERO cross-tenant session
  writes, the RLS invariant preserved;
- **THE PAIR ATOMICITY**: the counterparty's partner map cleared →
  the typed IC_PARTNER_UNMAPPED at the PRE-VALIDATION pass with ZERO
  residue (the voucher STILL APPROVED, no journal in either tenant,
  no leg rows) — then the map restored and the pair completes (the
  recovery's own proof);
- **THE IC-TRADE ARMS**: the proposal (both link rows PROPOSED with
  the aggregate figures + the mirrored DRAFT PO verified in the
  buying tenant — the supplier, the branch, the SKU-matched lines,
  the net) · the match (the exact default matches BOTH rows; the
  buyer's edited price Δ10% refuses typed with the deltas named; the
  raised tolerance admits the human-confirmed match) · the
  transitions (MATCHED → IN_TRANSIT → RECEIVED + the terminal floor)
  · **THE CLEARANCE STATEMENT** (the posted pair's AR 500 netted
  against AP 500 — net EXACT 0 + the totals + the evidence feed's
  merged document pairs) · the refusals (the ungrouped counterparty
  · the unknown SO (the sales module's own 404 class) · the
  unmapped SKU · the unmapped branch · the duplicate proposal · the
  foreign correlation key · the state machine's floors).

## The honest disclosures

1. **THE DEFERRED-TRIGGER DISCOVERY** (the wave's own architectural
   finding, disclosed in the service header): the journal_entries
   period check is a DEFERRABLE constraint trigger
   (`trg_journal_entries_period_check`, 0011) whose period lookup is
   RLS-scoped to the transaction's tenant GUC — ONE transaction
   cannot host BOTH tenants' journal entries (the second entry's
   period row is invisible at the deferred check, so the commit
   fails typed). The single-platform-UoW pair shape is therefore
   IMPOSSIBLE without touching the published 0011 migration (the
   constants law forbids it). THE RESOLUTION — D-09's own letter:
   "posted as TWO independent tenant-local postings coordinated by
   the voucher's pair record": the G-70 fold BEFORE either journal
   posts + THE PRE-VALIDATION PASS (the fail-closed reads on both
   sides, zero writes — every fixture-able refusal lands BEFORE any
   leg posts) + each leg in its OWN tenant-scoped transaction
   (idempotent by the engine's INV-013 source key) + THE CAS LAST
   (the register's POSTED state is the pair's COMPLETION STAMP). A
   crash between the legs leaves the voucher APPROVED with the pair
   completable — the re-drive returns the posted leg and posts the
   missing one: **one leg never orphans PERMANENTLY** (the declared
   recovery law; the spec's atomicity arm proves the
   zero-residue face of every fixture-able failure).
2. **The counterparty-leg write path** (declared): the counterparty's
   leg posts through the ISSUER's request via per-operation tenant
   scoping (`withTenant(counterparty)` — its OWN transaction + GUC),
   audited in the counterparty's plane (`viaPlatformCoordination`
   stamped). The RLS invariant the platform is praised for is
   preserved: a session NEVER writes another tenant's rows outside
   the sanctioned per-operation scope (the dedicated attack arm
   proves the unsanctioned path refuses 42501).
3. **The base-figure law** (declared): the voucher carries ONE pair
   figure (amount_base at the voucher's rate against the issuer's
   base); both LEG rows carry it (G-70's coordination axis — the
   W-52 fold's identical-magnitudes law). The ISSUER's journal posts
   at the voucher currency/rate (its base figures = the pair figure
   EXACT). The COUNTERPARTY's journal posts at ITS OWN resolved rate
   (fail-closed) — a same-base group (the overwhelming Saudi shape)
   posts identical figures on both sides; a mixed-base group's
   counterparty journal carries its own local base while its LEG row
   keeps the pair figure (the declared divergence — the spec's world
   is same-base SAR/SAR, so the divergence is zero there).
4. **The clearance statement's read path** (declared): the
   per-member leg/link reads ride the per-member coordination scope
   with an audit row per read (the consolidation reader's read-audit
   discipline carried to the clearance plane) — the reader seam
   itself (`callReaderMember*`) stays consolidation-internal per
   RISK-016; the accounting module reads only its OWN registers per
   member. The member AR/AP reader leg (`erp.consolidation_read_member_ar_ap`)
   remains the consolidation module's own authoring surface,
   untouched.
5. **The mirrored PO's price source** (the 0016 CHECK's own
   vocabulary): the mirrored lines post as MANUAL price-source rows
   (the 'ic_mirror' string is not a CHECK member; the mirror note
   rides the PO header) — the mirrored PO is a DRAFT the buying
   entity's own workflow confirms, never an autoposted document.
6. **The tolerance simulation** (declared at the spec): the buyer's
   price edit updates the link row's figures directly (the W-63 web
   plane's own edit path — the document edit surface lands with the
   web wave).
7. **The web plane** is W-63's own increment (the voucher UI + the
   IC-trade boards + the counterparty leg inbox — the counterparty's
   visibility of pending vouchers rides its own leg rows, created at
   POST; a pre-post inbox is a declared follow-up for the web plane).
8. **The report contracts** (D-17): the clearance statement's
   service-layer read stands; the `treasury.netting-statement` family
   contracts are W-64's own increment (ALL PIN SITES TOGETHER) —
   declared, never silently deferred.

**Exit:** acceptance #7 GREEN (the G-70 golden with the MANDATORY
failure pack — the cross-tenant attack — stands at W-65 per the
criterion's own wave map; the wave-level attack arm is green here).
**NEXT: W-58 — The dual-book layer (item 17/R-02/D-14).** NOT
production approval — تسليم لا قبول.
