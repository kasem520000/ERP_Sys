# PHASE-061 W-199 (T-07) — THE EXTERNAL POS API — the evidence envelope

The wave's own gates, every log same-session at this wave's head
(`4d78a0b9` — the W-198 head). The wave delivers the phase doc's acceptance
#5: **an external system pushes an order into a POS session with a scoped
`pos_api_tokens` credential; replay with the same idempotency key does not
double-post; revoked or over-limit tokens are rejected with clear errors**
— the 055 api_keys scoped-token precedent adapted to the POS plane.

## The delivery (the wave ledger's own letter)

- **THE HONEST SIXTH SLOT — migration `0217_pos_ext_push`** (the 0216
  fifth-slot class): ZERO tables (the catalog 472 UNCHANGED), ZERO RLS
  rows, ONE definer function — `erp.pos_api_token_by_hash(p_key_hash)`:
  the pre-tenant exact-hash resolution (the 055 0159 `api_key_by_hash`
  precedent verbatim adapted — RLS cannot serve the lookup, the tenant GUC
  is the resolution's OUTPUT, never its input; owned by the dedicated
  NOLOGIN BYPASSRLS `erp_definer` role — 0214 §4 already granted it SELECT
  on the register; executable by `erp_app` ONLY, never PUBLIC — the
  function grants verified live in both chain runs). The chain **216 →
  217** (migrations.ts + the journal + the migration spec's copy, the
  W-134 mirror class).
- **THE TOKEN LIFECYCLE** (`pos/application/pos-api-token-service.ts` +
  `pos/infrastructure/pos-api-token.store.ts` — the 0214 register's ONLY
  writer): the raw token `pos_live_` + 256 bits of entropy, shown EXACTLY
  ONCE (the hash-only law: the ONLY stored credential form is the SHA-256
  `key_hash`, GLOBALLY unique — one presented token resolves to exactly
  one row; the raw never passes through any write path, never lands in a
  column, never reaches a log line) · the seeded vocabulary floor
  (orders:push | catalog:read, an unknown scope refuses typed) · the
  ROTATION PAIR LAW (the successor insert + the old's revoke + the
  `rotated_to` link in ONE transaction; the raw successor shown once) ·
  the revocation (an UPDATE stamp, never a DELETE — frozen evidence) ·
  the expiry as the runtime reading (typed refusal at every later
  resolution) · the throttled `last_used` (the 055 D-06 law — never a
  per-request write).
- **THE PER-TOKEN RATE LIMITER**
  (`pos/infrastructure/pos-token-rate-limiter.ts`): the in-memory
  fixed-window counter — the PHASE-003 substrate's own disclosed class
  ("deliberately cheap — no DB write on the hot path"; the interface is
  the contract, the Map is the substrate; multi-instance deployments move
  the counter to the shared plane with the first scale-out phase). THE
  HONEST DISCLOSURE (the 055 api_usage_counters contrast): the POS plane's
  registers were bound at SEVEN tables (the plan §0b) and NO counters
  table was planned — the 0214 `rate_limit_per_minute` column is the
  window, the in-memory counter is the enforcement (a restart resets the
  counters — the burst exposure is one minute); the refused calls COUNT;
  the 429 carries the window-reset Retry-After (ceiled, never below 1).
- **THE ORDER-PUSH ENDPOINT — `POST /api/v1/pos/external/orders`**
  (`pos/presentation/pos-external.controller.ts`): **PUBLIC_ROUTES
  31 → 32** (the presented token IS the credential — never a staff
  session, the 055 public floor) + the token plane: the Bearer
  `pos_live_…` resolution → the scope floor (orders:push named in the
  typed refusal) → the rate window → the throttled `last_used` → the
  payload contract (the terminal ref = the terminal CODE · the lines
  itemId-OR-barcode — the barcode resolves through the 0009 (tenant,
  code) probe · the payments CASH|CARD|GIFT_CARD|LOYALTY · the customer
  ref = the partner CODE, optional (absent = the walk-in) · the external
  receipt number, REQUIRED) → **the SAME-SEAM PUSH**
  (`pos/application/pos-external-order-service.ts` →
  `PosSaleService.submitOffline` — NEVER a second sale path): the external
  receipt number rides the OFFLINE provenance slot, so the INV-013 replay
  is the SAME structural floor the offline drain rides (the
  `(terminal, number)` pair → the ORIGINAL invoice, `replay: true`, zero
  additional ledger effects) and the D-13 offline floors come with the
  seam (the gift-card/loyalty legs re-validate server-side; an over-spend
  AUTO-REVERSES — INV-044) · the per-action feature floor (BR-039's own
  letter: `pos.retail_suite` re-read from the materialized entitlements —
  the token-credentialed plane cannot ride the anonymous guard; the
  honest service-side floor) · the pushed audit row (actor NULL — the
  credential is the token; the after payload carries the token's own
  trail).
- **THE IDEMPOTENCY CARVE-OUT** (the dated amendment at
  `isIdempotencyExempt`): the push is a PUBLIC route that is an ORDER
  WRITE — never the §1.5 session-creating/provider-delivery class the
  blanket exemption was sized for; the global POST guard's
  Idempotency-Key requirement rides it (the D-07 letter — the FIRST
  public route to carry the carve-out, disclosed, never a silent
  exception).
- **THE TOKEN ADMIN CONSOLE** (`pos/presentation/pos-api-tokens.controller.ts`):
  FOUR routes on the 0215-seeded `pos.api_tokens` key ("the risky
  surface: a token pushes orders, hence its own key never folded into a
  broader one") + the `pos.retail_suite` gate — **ROUTE_PERMISSIONS
  1,709 → 1,713** (issue/list/rotate/revoke; the show-once reveal on
  issue + rotate ONLY; the hash never leaves the server).
- **THE TYPED ERROR FAMILY** (`pos/domain/pos-external-errors.ts` +
  the ERROR_MODEL filter registration — the W-186 same-increment law):
  POS_TOKEN_REQUIRED 401 · POS_TOKEN_INVALID 401 (generic — the A7
  no-existence oracle) · POS_TOKEN_REVOKED/EXPIRED/SCOPE_REQUIRED 403 ·
  POS_TOKEN_NOT_FOUND + POS_EXTERNAL_TERMINAL/CUSTOMER/BARCODE_UNKNOWN
  404 (A7 parity — unknown and foreign render identically) ·
  POS_TOKEN_ROTATION_PAIR 409 · POS_TOKEN_RATE_LIMITED 429 + Retry-After ·
  the validation floors 422.

## The logs (this session)

- `pos-family-w199.log` — **8 files · 52/52 GREEN**: the W-199 suite itself
  (`pos-ext-api.db.spec` 9/9 — X1 the issue + the push: the hash-only
  register (the raw matches the stored SHA-256, never a column) + the
  same-seam sale (POSTED + the journal + the pushed audit row) · X2 the
  INV-013 replay (the ORIGINAL invoice, `replay: true`, ZERO additional
  effects) · X3 the revoked refusal · X4 the expired refusal · X5 the
  over-limit refusal (the 1/minute window + the Retry-After ≥ 1, the
  refused calls COUNT) · X6 the scope floor (orders:push named) · X7 the
  rotation pair (the old refuses + `rotated_to` links; the successor
  pushes) · X8 the payload floors (the unknown terminal ref + the unknown
  barcode refuse typed) · X9 the gift-card tender rides (the D-05
  extended union through the push: the 20 in-bounds redeem, the balance
  30 → 10)) — TOGETHER WITH the pos family re-proven on the repaired DI
  graph (the e-receipts 6/6 · the gift-cards 6/6 · the gift-card
  liability 4/4 · the loyalty core 8/8 · the loyalty sweep+tiers 6/6 ·
  the pos golden 5/5 · the EXPLAIN budgets 8/8).
- `boot-and-auth-family-w199.log` — **5 files · 47/47 GREEN**: the FULL
  **AppModule boot proof** (`public-auth.db.spec` 7/7 — the same-handler
  rewrite + the synthetic key-principal + the cross-tenant RLS attack +
  the scope floor + the eligibility filter — the spec that surfaced the
  honest catch below) + `identity-flows` 21/21 (the route × role
  checklist over the EXTENDED registry: the owner grants pos.api_tokens,
  the viewer does not) + the sales goldens (golden 10/10 · composites 4/4
  · returns 5/5).
- `chain-from-zero-1.log` + `chain-from-zero-2.log` — **×2 GREEN**: the
  scratch embedded PG applies the FULL chain from zero —
  **CHAIN_217_APPLIED** (applied 217 = journal 217 = schema_version 217)
  · the 0217 projection verified live (exists, SECURITY DEFINER, grants
  erp_app:EXECUTE — PUBLIC refused) · the outbox union re-verified (11
  members) · check-rls OK (472 catalog tables).
- `api-battery-w199.log` — the FULL api unit battery **117 files ·
  1,480 GREEN** (the standing 1,471 + the NINE new pure limiter/token
  tests: the fixed-window arithmetic, the bucket-boundary reset, the
  per-token isolation, the Retry-After ceil, the hash-only form, the
  vocabulary).
- `typecheck-w199.log` — api typecheck GREEN (exit 0, the heap ceiling
  2560). `lint-w199.log` — api lint GREEN (exit 0).
- `id-ledger-w199.log` — **0 errors**: implemented **G 78 · INV 44 ·
  BR 108** (unchanged — no new ids this wave). `drift-w199.log` —
  **459 = 459** zero-drift (no new keys — the routes bind the 0215-seeded
  pos.api_tokens). `docs-validate-w199.log` — **35/35 PASS**.
  `i18n-w199.log` — **10,214 = 10,214** unchanged (no web keys this
  wave). `mobile-i18n-w199.log` — 371 = 371 unchanged.

## The honest catches (each self-caught, repaired + re-proven in the same increment)

1. **THE APPMODULE-BOOT DI REPAIR (the wave's own largest catch — the
   pre-registered public-auth spec surfaced it; the full narrative in the
   commit)**: the wave's first extended-family run crashed the
   `public-auth.db.spec` HARD (Nest's `handleInitializationError` calls
   `process.abort()` — the native-crash class that SWALLOWS the message).
   The abortOnError:false probe surfaced the truth: **`Nest can't resolve
   dependencies of the LoyaltyService (AuditService, ?, InboxService)`** —
   the W-194..W-197 wave services carried BARE constructor params, and the
   esbuild/tsx/vitest transform plane NEVER emits `design:paramtypes`
   (proven empirically: every service class in the repo reads UNDEFINED
   for the metadata under vitest — the explicit-`@Inject()` discipline is
   the ONLY way the DI graph holds on this plane; the tsc production
   build emits it, which is why the class hid). THE MECHANISM: a bare
   param BETWEEN two `@Inject`'d params is a HOLE in the dense dependency
   array → a HARD BOOT FAILURE (the W-194 LoyaltyService, the W-195/197
   sweeps — the AppModule could NOT boot since W-194; no full-boot spec
   ran between W-189 and this wave, so the class hid for five waves); a
   bare TRAILING param (or a fully-bare constructor) resolves SILENTLY
   as undefined legs (the W-196 GiftCardService's posting leg, the
   PHASE-016 pos.controller's six legs — the latent runtime-crash class).
   THE REPAIR (annotation-only, zero behavior change — the explicit
   `@Inject()` on every constructor param across the pos module + the
   sales pos-channel: the three boot-blockers + GiftCardService +
   PosSaleService + PosController + PosShiftFlowService +
   LoyaltyController + the W-198 EReceiptService (defensive) + the two
   NEW W-199 files) — the AppModule boot re-proven **BOOT_OK**, the
   public-auth spec re-proven **7/7 GREEN**, the whole pos family +
   identity-flows + the sales goldens re-proven green on the repaired
   graph. THE SYSTEMIC BOUNDARY disclosed: the SILENT-UNDEFINED class
   spans the delivered pre-061 modules (e.g. the accounting
   journal-service's trailing posting leg) — the AppModule boots with
   them exactly as it did at the W-189-proven head (the silent legs never
   blocked a gate; no pre-061 HTTP-exercised path touched them); the
   full repo-wide annotation sweep belongs to its own decision, never
   smuggled into this wave.
2. **THE EXPLAIN CORPUS CLASS** (the P1 probe): the pos-depth EXPLAIN
   budget's loyalty fold probe flipped to a different plan when run in
   the SAME single-fork process after identity-flows + public-auth (the
   shared-corpus statistics shift) — green in its own invocation and in
   the pos-family run (both logged); the probe asserts the planner's
   index choice, not a bound — the corpus sensitivity recorded, the
   family invocation shape (the standing chunked precedent) kept.
3. **THE PNPM PATH** (environmental, the W-195/W-197 catch re-hit): the
   session's PATH lacked pnpm until corepack activated it at the
   packageManager pin (pnpm@9.15.9 via `corepack enable --install-directory
   ~/.local/bin`); every gate ran in the repaired shape.

## NEXT

W-200 (T-08+T-09 — THE ESC/POS + DRAWER + DISPLAY): the web hardware
service (WebUSB/WebSerial + the capability detection + the web-local
ESC/POS builders) + the bridge fallback + the drawer kick on sale
completion + the customer display line + the test actions + the unit
specs (the pure builders).
