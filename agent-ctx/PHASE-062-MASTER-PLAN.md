# PHASE-062 Master Plan — UX Excellence & Document Design (تميّز التجربة وتصميم المستندات)

Owner: orchestrator (main agent). Phase doc: `docs/implementation/phases/PHASE-062.md`
(T-01…T-17 are the canon task spine; this plan keeps those numbers, adds T-00
the master plan and T-18 the plan's own v3.2 consolidation — disclosed).

Register: CR-32 · Wave 4 — the third Wave-4 pillar (COMPLETENESS_ROADMAP
§6.3/§6.5: TB-01…TB-18/TB-22/TB-34 · FD-01…FD-17/FD-21…FD-29/FD-34/FD-35 ·
PP-01…PP-10/PP-13/PP-14/PP-18/PP-19/PP-29…PP-34 · UX-02…UX-09/UX-11…UX-18 ·
H-23 · the v3.1 L1-21 batch-operations binding · the v3.2 R-12/R-13/R-14
extension). The Wave-4 pillar PHASE-061 closed at its archive
`ERP_PLATFORM_PHASE061.zip` + the tag `phase/061` on the closure archive head
`d50f1029` (W-207, the standing zips carried 27/27, the final constants: the
chain 219 · the catalog 472 · the drift 459 = 459 · ROUTE_PERMISSIONS 1,719 +
SESSION_ROUTES 42 + PUBLIC_ROUTES 32 · NAV_ITEMS 191 (17 groups) · the
registry 156 (the window 61) · i18n 10,378 = 10,378 + mobile 371 · the battery
3,035 · the DB suite 446 files · 6,211 GREEN · implemented G 78 · INV 44 ·
BR 108).

Authority chain: PHASE-062.md → [CR-32](../docs/planning/COMPLETENESS_REGISTER.md)
(evidence base FULL_GAP TB/FD/PP/UX/H families + L1-21 + Layer-3 R-08/R-12/
R-13/R-14) → the delivered baseline (PHASE-036 the extensibility core — custom
fields + the form-designer layouts surface in the column chooser and entity
cards · PHASE-041 the Communications Hub — the channel abstraction + the
per-module notification preferences the realtime layer and the digest reuse ·
PHASE-057 BI — the saved-views interaction pattern kept consistent between
lists (here) and reports (there) · the Stage-12–14 surfaces this phase deepens
— all stable, audit §21 "do not touch" surfaces extended never rewritten) →
IMPLEMENTATION_PROTOCOL.md (the gates law, the honesty rules).

## 0a. THE LOCAL = REMOTE VERIFICATION (the standing law — this session's FIRST act, before the first line)

- **The remote = the single source of truth** (`git ls-remote origin`):
  `refs/heads/main` = `d50f1029…` AND `refs/tags/phase/061` = `d50f1029…` — the
  closure head pushed, the tag on the remote. The fresh-clone local `main` sits
  at the same `d50f1029`, the tree clean, zero diff (this session began on a
  NEW container — the repository re-cloned from the remote; the clone IS the
  verification, disclosed).
- **THE FRESH-CONTAINER ENVIRONMENT (the standing recalls honored before the
  gates):** the pnpm-on-PATH shim (corepack enable + `corepack prepare
  pnpm@9.15.9 --activate` → `/home/z/.local/bin`, 9.15.9 verified) · the
  chromium-headless-shell provisioning (`pnpm exec playwright install
  chromium-headless-shell` — the api zatca-qr-decode suite's first pass RED
  without it: `Executable doesn't exist … chrome-headless-shell`, re-run GREEN
  after — the documented fresh-container class, disclosed here verbatim).
- **The gates re-run THIS session at the delivered head** (every log in
  `audit-evidence/phase062-plan/`): docs:validate 35/35 · id-ledger 0 errors
  (implemented G 78 · INV 44 · BR 108 — **062 carries NO reservations of its
  own, the ledger row verified empty for this phase**) · the drift CLI
  matrix 459 = seed 459 · i18n 10,378 = 10,378 + mobile 371 = 371 ·
  typecheck 8/8 forced sequential (`--concurrency=1`, heap ceiling 2560) ·
  lint 8/8 forced sequential · **the unit battery 3,035 GREEN** (api 1,493 ·
  web 694 · mobile 393 · desktop 274 · ui 43 · contracts 64 · domain-core 38 ·
  sync-core 36 — the standing count intact).
- **The W-170/W-192 environmental class re-hit at the first typecheck
  attempt** (disclosed verbatim): the api `tsc --noEmit` SIGKILL'd exit 137 at
  the container ceiling WITH the preview dev-server running (~1GB RSS) — the
  standing law's own letter applied: the preview server STOPPED for the gates
  window (memory returned 2.6GB → 3.4GB available), the full typecheck/lint/
  battery re-run GREEN in the `--concurrency=1` + heap-2560 + preview-stopped
  shape. Every later gates window this phase rides the same shape and
  discloses it per wave.
- **The archive verified on disk:** `ERP_PLATFORM_PHASE061.zip` present,
  39,578,258 bytes — byte-for-byte the W-207 delivery claim.

**VERDICT: PHASE-061 delivered without errors and without gaps — the phase
opens on the delivered head `d50f1029`.**

## 0b. The honest inventory (bound at implementation start)

The phase doc §4's numbers are the authoring-time claims (the ~15-table list
predates the 057/0020/0021/0009/0176 deliveries); the honest bind (the 061
§0b precedent — every count below is what the waves deliver):

- **Migrations — NINE slots, the chain 219 → 228:** `0220_ux_foundation.sql`
  (user_ui_preferences + tenant_branding) · `0221_ux_lists.sql` (the
  report_views EXTENSION — the column-chooser/sort/default columns +
  document_drafts + bulk_operations) · `0222_ux_records.sql` (record_comments
  + the file_objects EXTENSION — folder/version columns) · `0223_ux_print.sql`
  (the print_templates EXTENSION — the doc-type/layout/watermark/barcode
  columns + print_events + barcode_label_templates) · `0224_ux_guidance.sql`
  (onboarding_checklist_states + changelog_entries + problem_reports) ·
  `0225_ux_locale.sql` (locale_packs) · `0226_ux_realtime.sql` (the
  notifications EXTENSION — the additive category members + the realtime
  delivery columns) · `0227_ux_sync_conflicts.sql` (sync_conflict_resolutions)
  · `0228_ux_grants.sql` (the data-only grants block — the 0215 precedent:
  the EIGHT keys + the FOUR feature flags, both sides together, zero-drift
  from the first increment).
- **Tables — TWELVE new + FOUR extended (the catalog 472 → 484):** NEW:
  tenant_branding, user_ui_preferences, document_drafts, bulk_operations,
  record_comments, print_events, barcode_label_templates, locale_packs,
  onboarding_checklist_states, changelog_entries, problem_reports,
  sync_conflict_resolutions — every one SQL + Drizzle mirror + an
  `ENTITY_CATALOG.md` row (CR-36 a) + the TENANT_TABLES_REGISTRY entry + the
  RLS grants + the A1–A10 suite extension (CR-36 e). **EXTENDED (the
  honest re-binds, the phase doc's authoring-time names re-bound to the
  delivered substrates — disclosed as this plan's own deltas):**
  `print_templates` (0020 — the reporting print pipeline's table: the FD-21
  designer EXTENDS it — the doc-type/layout/watermark/barcode columns + the
  key CHECK widened — NEVER a parallel table; templates render through the
  existing pipeline, never beside it, the phase doc's own §2.4 law) ·
  `notifications` (0021 — the billing/limits table: the realtime layer EXTENDS
  the category CHECK additively + adds the delivery plane columns, NEVER a
  new table) · `report_views` (0176 — the PHASE-057 W-127 saved-views table
  whose surface_key ALREADY carries dotted LIST keys: FD-03's `saved_views`
  IS this table, extended with the column-chooser/sort/default columns) ·
  `file_objects` (0009 — the polymorphic owner table the FD-17 attachments
  panel rides; the folders/versions are ADDITIVE columns). `audit_events`
  (0001) needs ZERO change — the FD-14 timeline is a missing READ surface
  only (the phase doc's own letter: "no new audit mechanism").
- **Permissions — EIGHT keys (the drift 459 → 467, zero-drift from the
  first increment, seed = mirror, both sides together):**
  `ux.print-templates.manage` (the template designer + the watermark/stamp/
  batch/reprint planes) · `ux.labels.manage` (the barcode label designer) ·
  `ux.comments.create` (the record comments + @mentions) ·
  `ux.comments.moderate` (the edit/delete of others' comments) ·
  `ux.bulk-operations.execute` (the batch runner) · `ux.attachments.manage`
  (the folders/versions acts on the unified panel) ·
  `platform.branding.manage` (the white-label studio — the risky commercial
  plane, its own key) · `platform.locales.manage` (the locale-pack installs).
  ROLE GRANTS (the 0056 owner law): the OWNER template gets ALL EIGHT; the
  ACCOUNTANT gets `ux.print-templates.manage` (the payslip/statement family
  the close reads); the SALES template gets `ux.comments.create` (the
  record-collaboration plane); the other templates get NONE. The honest
  least-privilege floor (the plan's own reading, disclosed): dark mode,
  personalization, ⌘K, the realtime channel, the PWA shell, the guidance
  layer, saved views, and the column chooser ride the EXISTING keys + the
  session plane — they are core UX, never new permission walls.
- **Feature flags — FOUR (the closed-catalog registration at
  feature-catalog.ts rides the SAME increment; template-composable grants
  CR-36 f):** `ux.excellence_suite` (the interaction-depth family — bulk
  actions, drafts, entity cards, timeline, comments, mentions, attachments)
  · `ux.print_studio` (the document-design family — the template designer,
  watermarks, batch print, reprint logs, barcode labels) ·
  `platform.theming.branding` (the white-label studio — the PHASE-065
  partner program's substrate) · `platform.theming.locales` (the locale-pack
  plane). ALL FOUR BUSINESS+ENTERPRISE (STARTER none; the F1 law). Dark mode
  and the core personalization/realtime/guidance planes are available on
  EVERY plan (the accessibility floor — the TB-13 statement's own letter;
  the plan's own reading, disclosed).
- **i18n:** the program's largest dictionary extension — +~600 keys ×2 AR/EN
  (theming ~60 · lists ~80 · entity depth ~90 · print ~90 · search/realtime
  ~70 · guidance ~110 · locales ~40 · conflicts ~30 · the v3.2 trio ~30 —
  the phase doc's 500–700 band); parity equality re-run by BOTH counts at
  every web wave (CR-36 c). Locale packs are DATA (jsonb payloads in
  locale_packs rows), never dictionary keys — the AR/EN parity rule stays
  untouched and the boundary is documented (the phase doc's own §4).
- **NAV:** the settings group gains TWO items — `settings.branding`
  (الهوية / Branding studio) + `settings.printing` (الطباعة / Print studio —
  the document templates + the label designer as tabs, the W-202 panel
  precedent); the help center rides the shell surfaces + direct routes (the
  D-14 reading). NAV_ITEMS 191 → 193 · NAV_GROUPS 17 unchanged · the ⌘K
  OA-04 audit re-run at the expansion wave (the four arms).
- **Reports — ZERO new contracts (the phase doc §4's own law):** the registry
  156 UNCHANGED; print templates, saved views, and KPI chips decorate
  existing contracts; `REPORT_CATALOG.md` gains no rows. Every reader of the
  count verified untouched in the same increment.
- **ROUTE_PERMISSIONS:** 1,719 → the extended count at the API waves (each
  landing wave carries its dated note in `route-permissions.ts`); the
  SESSION_ROUTES 42 standing; PUBLIC_ROUTES 32 UNCHANGED (no public endpoints
  this phase — the WS channel is session-authenticated, the PWA manifest is
  a static asset — the 055 public-auth floor does not widen).
- **The EXPLAIN budgets (OA-06):** the hot paths — record_comments (tenant,
  record_type, record_id, created_at) · bulk_operations (tenant, status,
  created_at) · print_events (tenant, document_id, at) · the notifications
  unread scan (tenant, user_id, read_at) · locale_packs (tenant, code) — the
  budget rows in the migration spec at the foundation wave.
- **The battery / the DB suite:** the unit battery 3,035 → the extended
  count (the new specs land with their waves); the DB suite 446 files ·
  6,211 GREEN → the extended counts at the gates wave (the 062 chunks).

## 1. The settled readings (D-01…D-19)

- **D-01 THE NINE SLOTS:** 0220 foundation · 0221 lists · 0222 records ·
  0223 print · 0224 guidance · 0225 locale · 0226 realtime · 0227 sync
  conflicts · 0228 the data-only grants block (the grants ALWAYS last — the
  0215 law: keys-seed-first, zero routes before the service waves).
- **D-02 THE FOUR EXTENSIONS (the honest re-binds):** print_templates (+
  doc_type text IN (invoice, receipt, cheque, statement, payslip) with the
  key CHECK widened additively · layout jsonb (the section order) ·
  watermark jsonb · draft_stamp boolean · barcode_qr jsonb — the existing
  key/locale_variants columns untouched; existing tenants' rows default to
  the a4-document/receipt keys' current rendering, ZERO behavior change) ·
  notifications (+ the category members ux.realtime, ux.mention — the CHECK
  widened additively · delivered_at/seen_at/payload jsonb — the realtime
  delivery plane; the 0021 dedupe/read semantics untouched) · report_views
  (+ columns jsonb (the column-chooser state) · sort jsonb (the multi-column
  order) · is_default boolean — the W-127 surface's own table; the filters/
  shared semantics untouched) · file_objects (+ folder text NULL (the
  ECM-style folder key — '/'-rooted, no separate folders table, the A-13
  reading's honest minimal form) · supersedes uuid NULL (the version chain —
  a new version supersedes its predecessor, both rows retained, the audit
  trail intact)). All four disclosed in the catalog rows' dated notes.
- **D-03 USER_UI_PREFERENCES (TB-01, UX-17, PP-14, OA-01):** one row per
  user (the plain users FK — the report_views precedent: users are
  platform-global, never composite-keyed): theme text IN (light, dark,
  system) DEFAULT 'system' · numerals text IN (western, arabic-indic)
  DEFAULT 'western' — **the OA-01 flag STORED here, RENDERED in PHASE-063
  (the phase doc's own boundary)** · density text IN (comfortable, compact)
  DEFAULT 'comfortable' · default_landing text (a nav route key, validated
  against NAV_ITEMS at the seam) · sidebar_order jsonb (the item id order) ·
  a per-user RLS policy (a user reads/writes ONLY their own row — the
  strictest isolation in the platform, tighter than tenant RLS).
- **D-04 TENANT_BRANDING (TB-03, the audit's «biggest wasted revenue
  opportunity»):** logo_storage_key (the file_objects reference — uploaded
  under the tenant) · accent_primary/accent_secondary text (HEX, constrained
  to the TOKEN SLOTS at render — brand colors map onto the existing token
  variables with an AUTOMATIC ACCESSIBLE FALLBACK when the contrast check
  fails: the token-contrast CLI's own law, no free-form color, TB-13
  honored) · login_config jsonb (the login-screen layout: background,
  tagline, the legal links' visibility) · enabled boolean (default false —
  opt-in, plan-gated by platform.theming.branding). Applied at: the login
  screen (the public shell), the app chrome accent, and the print
  templates' logo/colors. Non-entitled plans cannot enable (CR-36 f — the
  flag check at the write seam, fail-closed).
- **D-05 BULK_OPERATIONS (FD-01 — the L1-21 batch-operations home since
  v3.1/CR-46; FD-10 undo; PP-32 progress):** `bulk_operations` (per-tenant
  job register: op text (the operation key from the per-surface registry) ·
  surface_key text (the dotted list key) · target_ids jsonb (the selected
  rows) · status IN (pending, running, completed, completed_with_errors,
  cancelled) · progress_done/progress_total integer · results jsonb (the
  per-row outcomes) · undo_of uuid NULL (the undo chain)). THE
  INTERSECTION LAW: row selection exposes only the operations the user is
  permitted on EVERY selected row — the per-row permission re-check runs
  SERVER-SIDE at execution (never trust the client's menu) — no bulk
  privilege escalation (the phase doc's own law). Execution: a pg-boss job
  (the reservations-sweep precedent) processes rows in deterministic order
  with live progress updates (the progress counters the panel polls — and
  the realtime channel pushes when W-220 lands); UNDO where safe composes
  the house REVERSAL-ONLY pattern on the reversible ops (never mutating
  posted rows — the INV family's own letter); irreversible ops (post, send)
  carry no undo affordance (the honest UX, never a fake one).
- **D-06 THE LIST FRAMEWORK (FD-02…FD-06, PP-19/PP-32/PP-33/PP-34):** the
  column chooser (per-list column state — hidden/order — persisted per user
  in report_views.columns; custom fields from PHASE-036 appear as columns
  automatically) · saved views (the W-127 panel extended: the is_default
  flag applies a view on list entry) · unified server-side pagination (a
  shared per-list budget — page sizes capped, total counts EXPLAIN-verified
  on the largest seeded set, OA-06) · multi-column sort + filter in ONE
  interaction pattern (the sort state rides report_views.sort; the filter
  grammar reuses the W-127 untrusted-row narrowing — only string-valued
  entries, never coerced) · the idempotency double-submit guard (PP-33 — the
  existing retry-button's in-flight law applied to every mutating form) ·
  quick row actions hover menu (FD-07) · copy-document-as-template +
  duplicate-with-edits (FD-08/PP-19 — the source document's line draft
  copied server-side into a NEW draft, never a posted-row mutation) ·
  autosave drafts (FD-09/PP-34 — local-first (localStorage, the
  report-workspace precedent) then server-side `document_drafts`: draft_key
  per (tenant, user, surface), payload jsonb, NEVER posted — drafts ride the
  existing draft/seam planes of each surface family).
- **D-07 THE ENTITY CARDS (FD-11…FD-13, PP-01):** tabbed entity cards for
  partner, item, invoice, and the core entities (FD-11 — the existing
  item-detail-tabs pattern generalized: a shared TabbedEntityCard that the
  surfaces adopt incrementally, partner + item + invoice in this phase) ·
  the related-records graph panel (FD-12 — customer → invoices → returns →
  cheques in ONE navigable panel: a per-entity related-records read that
  composes the EXISTING list contracts, never new ones) · KPI chips on
  entity cards (FD-13 — balance/overdue days/last payment for a customer;
  on-hand/turnover for an item — the chips read the EXISTING partner
  balance hooks + the item on-hand hooks, zero new report contracts).
- **D-08 THE TIMELINE + COMMENTS (FD-14/FD-15/FD-16, PP-04):** the record
  timeline renders `audit_events` (entity_type + entity_id) read-only — a
  NEW read endpoint + panel, ZERO audit-mechanism change (the phase doc's
  own law) · `record_comments` (tenant, record_type, record_id, author,
  body text, mentions jsonb (the parsed @user ids), edited_at, deleted_at —
  soft delete, the audit letter) · @mentions notify through the realtime
  channel (W-220) and fall back to the 041 inbox when realtime is off ·
  visibility follows the record's permissions (the comment read gate =
  the record's read gate, enforced at the seam) · the unified attachments
  panel (FD-17 — the R-08 central-DMS home since v3.2/CR-50: ONE surface
  over file_objects for every entity, folders (the D-02 column) +
  versions (the supersedes chain) + the existing upload/download acts).
- **D-09 THE PRINT STUDIO (FD-21…FD-29, UX-18):** the template designer —
  the print_templates EXTENSION (D-02) rendered through the packages/ui
  print pipeline (templates.ts print-css.ts — the existing Template
  contracts; the designer edits the layout jsonb (section order/visibility)
  + the brand colors (the tenant_branding tie) + the watermark config +
  the barcode/QR blocks (FD-28 — building on PHASE-037's scannable QR)) ·
  THE PAYSLIP TEMPLATE (FD-23 — the audit's missing template: the payroll
  run's payslip renders through the designer's payslip doc-type, the
  payroll module's existing data seams) · watermarks + DRAFT stamps
  (FD-24 — the print-css layer, diagonal/opacity config) · batch print
  (FD-25 — the queued multi-document render, the print_events register) ·
  reprint-with-reason (FD-26 — `print_events`: tenant, document_type,
  document_id, printed_by, reason text (REQUIRED on reprint — the audit
  log's own letter), at) · PDF export for any document (FD-27 — the
  print-to-PDF path over the same template render) · the barcode label
  designer + printing (FD-29 — `barcode_label_templates` + the label
  printer path CONSUMING the W-202 ESC/POS label builders, the 061
  handoff honored verbatim).
- **D-10 THE ⌘K EXPANSION (TB-12, UX-08, OA-04):** the palette (audit §21
  "do not touch" — the ShellWithSearch bridge) is EXTENDED never rewritten:
  the remote-search arms widen from partners/items to invoices, journal
  entries, documents (file_objects), and reports (the registry's 156 keys'
  titles) — each arm a scoped BFF read with permission-scoped results (the
  searching user's own grants filter the result set at the seam, the
  existing search-endpoint law); the palette's grouping/debounce/degrade
  semantics unchanged (the W-203 four-arm OA-04 audit re-run at the wave:
  the registry shape · the source-set resolution · the entitlement
  vanishing · the outside-the-registry check).
- **D-11 THE REALTIME CHANNEL (TB-05, UX-07, PP-13, PP-29, PP-30, PP-31,
  DF-13, TB-02):** WebSocket over @nestjs/websockets + the ws adapter (the
  session-authenticated handshake — the same session plane as HTTP, never a
  second auth) · presence (the online-users per-tenant registry, ephemeral,
  never persisted) · the polling fallback (the existing notification-bell
  poll widened — the app stays functional behind restrictive proxies, the
  phase doc's own law) · the notifications EXTENSION (D-02) + the
  attention-today digest (PP-13 — riding the 041 channel substrate: the
  digest composes the unread notifications + the approvals inbox counts
  through the EXISTING per-module preferences) · long-operation notices
  (PP-31 — the bulk_operations progress pushes) · last-updated indicators
  on every screen (PP-29 — the data-fetched-at stamp, the SWR-ish reval
  law already in the boards) · resume-after-reconnect (PP-30 — the WS
  cursor: the client replays the missed window from the notifications
  table on reconnect, the same dedupe_key law) · user-visible integration
  logs (UX-09 — the 041 channel message log surfaced read-only) · THE PWA
  SHELL (TB-02/DF-13 — the manifest + the service worker + the offline
  landing page; the deep-offline story STAYS the sync clients — the PWA
  is the shell, never a second offline engine, the phase doc's own
  boundary).
- **D-12 THE GUIDANCE LAYER (TB-15…TB-18, TB-22, UX-02/UX-03/UX-04/UX-15/
  UX-16, FD-34/FD-35):** product tours (TB-16 — step-by-step spotlight
  overlays: a driver.js-style scoped overlay, the tour state per user in
  user_ui_preferences' sidebar_order-style jsonb — the tour-completion
  stamps; the palette/shell surfaces stay audit §21 untouched — the
  overlay TARGETS them, never rewrites them) · the onboarding wizard
  refresh (TB-15 — the shipped activity-selection wizard EXTENDED with the
  first-10-minutes checklist: `onboarding_checklist_states` (tenant, user,
  item_created/invoice_posted/report_run booleans + completed_at — the
  three acts the phase doc names) · the in-app help center + the
  contextual help widget (TB-17/UX-03/UX-15 — text-first, a `kb`-styled
  article surface; academy videos UX-16 stay an optional 065 follow-up,
  noted) · the user guide (TB-18/UX-04 — the guide's doc set) · the
  in-app changelog (`changelog_entries` — version, title, body, locale
  variants jsonb, published_at; later exposed as the public feed by 065)
  · the report-a-problem button (FD-34 — `problem_reports`: the screen
  route, the user agent, the context snapshot, the optional attached
  screenshot through the file_objects plane) · the slow-query warning
  affordance (FD-35 — the existing slow-query telemetry surfaced) · the
  skeleton/empty-state unification (TB-06/TB-07 — the existing states.tsx
  primitives unified across the boards) · full keyboard support for forms
  (TB-14) · the WCAG AA accessibility statement published (TB-13 — with
  the token-contrast check promoted to a BLOCKING gate: it is already a
  standing CLI (`check:token-contrast`); the gate script gains it
  explicitly) · UX-02's IN-APP reading (settings + login links to
  Terms/Privacy; the public pages complete in 065).
- **D-13 LOCALE PACKS + NUMERALS (H-23, TB-08, OA-01):** `locale_packs`
  (tenant, code text (BCP-47), name jsonb, direction IN (ltr, rtl),
  messages jsonb (the flat key→string map), version, enabled) — the packs
  live OUTSIDE the code as installable data (the phase doc's own law):
  install = a row upload; render = the dictionaries' SAME get(key) seam
  with the pack's messages layered OVER the EN base (the fallback ladder:
  pack → en → the key itself, never a crash); AR/EN stay canonical (the
  parity rule AR/EN-only, documented in the catalogs' header — the
  boundary the phase doc mandates); the Urdu pack (rtl) + the French
  pack (ltr) are the SUBSTRATE EXAMPLES shipped as seed rows proving both
  directions; `platform.locales.manage` gates the installs · the numerals
  preference flag (user_ui_preferences.numerals, D-03) STORED this phase,
  RENDERED in 063 (the phase doc's own boundary — the groundwork's
  letter).
- **D-14 iOS + SYNC CONFLICTS (UX-11, TB-34, OA-02):** the Expo iOS target
  over the existing mobile API surface (apps/mobile extended: the
  app.json iOS config + the bundle id + the eas.json TestFlight pipeline
  definition + the parity test suite against the web golden flows — the
  same flows the mobile parity suite already pins) · THE HONEST HEADLESS
  CLASS (the W-200 precedent, disclosed): the headless gates prove the
  config, the build definition, and the parity tests; the TestFlight
  UPLOAD itself rides the owner's on-site checklist (an Apple developer
  account + a signed upload cannot happen from this environment — the
  acceptance bar is the TestFlight-READY pipeline, never a fabricated
  submission claim) · the sync-conflict resolution surfaces (TB-34 —
  `sync_conflict_resolutions`: the conflict list over the EXISTING sync
  conflict records (the inbox_commands rejections + the health-service
  conflictsByType reads), the resolution actions (keep-server /
  keep-client / manual-merge) + the audit event per resolution; the
  sync-fleet harness extended per OA-02).
- **D-15 THE v3.2 TRIO (R-12/R-13/R-14, CR-50):** the calendar view (R-12
  — a SHARED table↔calendar toggle component (month/week modes, AR/EN,
  Hijri-aware where 063 lands) surfaced on the date-bearing worklists:
  the invoice due dates, the aging/commitments worklist, the service
  visits (048), the leave calendars (045)) · the route & customer maps
  (R-13 — a map view over the shipped distribution substrate
  (routes/route_visits) + the geocoded partner points: route-visit
  planning + customer-location overlays; the tile provider behind the
  PROVIDER-PORT discipline (no hard-coded third-party dependency — the
  041 provider plane's own law; an offline-safe fallback: the map
  surface degrades to the list view when no provider is configured)) ·
  the paste-from-Excel inside line grids (R-14 — clipboard-range parsing
  into the line grids (invoice lines, order lines, journal-entry lines):
  the column-mapping dialog, the typed validation PER CELL (the grid's
  own validation machinery — never a bypass), and the per-row error
  surface that NEVER silently drops a row (every pasted row lands or
  surfaces its error — the phase doc's own law)).
- **D-16 THE ACCOUNTANT POLISH PACK (PP-01…PP-10, PP-18):** the journal
  entry card (PP-01 — the shipped pre-save check PP-02 stays as-is, the
  phase doc's own letter) · post preview completion (PP-03 — the existing
  preview seam's UI completion) · period compare (PP-05 — the statements
  board's two-period side-by-side) · outlier highlighting (PP-06 — the
  gl/aging rows outside configurable bands flagged) · the what-if preview
  (PP-07 — a scratch simulation on the closing console, never a posted
  row) · the deterministic entry narrative (PP-08 — from the source
  documents' data, no AI (that's PP-16 in 064) — the narrative template
  renders the doc's own fields) · the closing checklist (PP-09 — the
  existing close-plan checklist surfaced as a panel) · the books health
  panel (PP-10 — the unposted/unreconciled/unclosed counts) · the
  recently-changed row highlight (PP-18 — the audit_events at-stamp
  drives a subtle highlight on rows changed since last visit).
- **D-17 THE THEMING LAWS (TB-01, TB-13, UX-05, UX-06):** dark mode from
  the EXISTING Storybook tokens (packages/ui/src/tokens/tokens.css — the
  dark token set already defined; the app surfaces it: the html.dark
  class + the per-user persistence (user_ui_preferences.theme, D-03) +
  the instant switch (no reload — the CSS variables swap) + PRINTS
  ALWAYS RENDER PAPER-LIGHT (the print-css layer pins the light palette
  — the phase doc's own law)) · WCAG AA in BOTH modes (the
  check:token-contrast CLI promoted to a blocking gate — the dark token
  set added to its matrix if absent) · density/compact mode (the tokens'
  density.css + a per-user toggle).
- **D-18 THE CONSTANTS: the chain 228 · the catalog 484 · the drift 467 =
  467 · NAV_ITEMS 193 (17 groups) · the registry 156 UNCHANGED (the
  window 61) · i18n 10,378 → ~10,978 (the both-counts law at every web
  wave) + mobile 371 · ROUTE_PERMISSIONS 1,719 → the extended count at
  the landing waves · the battery 3,035 → the extended count · the DB
  suite the extended counts. Implemented G 78 · INV 44 · BR 108
  UNCHANGED (062 carries NO golden/invariant reservations — «لا كتابة
  خارجها» — the ID_LEDGER row verified empty at §0a).
- **D-19 THE RESERVATIONS: NONE.** 062 is a UX phase — no goldens, no
  invariants, no BR rows (the phase doc §4's own "no new goldens/INV/BR
  rows"). The posted-row discipline still binds by construction: undo
  composes reversal-only; drafts never post; the designer never mutates
  posted documents. The BUSINESS_RULES rows the surfaces imply (the
  reprint-reason requirement, the bulk intersection law) extend the
  EXISTING families' wording where the canon already carries them —
  never new ids (the 060 BR-003/BR-001 precedent).

## 2. The wave ledger

Every wave lands at its own commit, pushed at its own completion (the
standing order). The canon task spine keeps the phase doc's numbers; T-18
is the plan's own v3.2 consolidation (disclosed — the phase doc §2.8's
items ride one wave: they share the shared-component law).

| Wave | Task | Delivery |
|---|---|---|
| W-208 | T-00 | THIS MASTER PLAN (the plan-first protocol; the dispatch's first clause — the 061 verification — executed at §0a before this plan's first line) |
| W-209 | T-01 | THE FOUNDATION: migrations 0220–0228 + the Drizzle mirror + `_journal.json` + the migration spec + ENTITY_CATALOG rows (472 → 484, the four extension rows' dated notes) + the grants block (459 → 467 zero-drift, the 0228 data-only slot) + the FOUR feature flags (the feature-catalog registration + the plan grants in the same increment) + the isolation triple (registry + the spec chunk) + the A1–A10 extension at the 484-catalog head + the EXPLAIN budget rows (OA-06) + the pin-site sweep (the W-189 lesson — every reader of every extended table's count) + the drift CLI + the id-ledger re-run |
| W-210 | T-02 | DARK MODE: the tokens surfaced app-wide (the html.dark class + the instant switch) + the per-user persistence (user_ui_preferences.theme) + prints-always-light + the density toggle + the token-contrast check promoted to the blocking gate (the dark matrix) |
| W-211 | T-03 | WHITE-LABEL + PERSONALIZATION: the tenant_branding studio (logo/colors/login config, plan-gated) + the login/chrome/print application + the accessible fallback + the default-landing/sidebar-order preferences |
| W-212 | T-04 | BULK ACTIONS: the row-selection framework (the client intersection menu) + the per-row permission re-check at execution + the pg-boss runner with live progress + the reversal-only undo + the ops registry (the per-surface operations) |
| W-213 | T-05 | THE LIST FRAMEWORK: the column chooser (custom fields included) + the saved-views extension (is_default/columns/sort) + the list export + the unified server-side pagination (the OA-06 budgets) + the multi-column sort/filter pattern |
| W-214 | T-06 | QUICK ACTIONS + DRAFTS: the hover row-actions menu + copy-as-template/duplicate-with-edits + the autosave drafts (local-first then document_drafts) + the idempotency double-submit guard |
| W-215 | T-07 | ENTITY CARDS: the shared TabbedEntityCard + partner/item/invoice adoption + the related-records graph panel + the KPI chips |
| W-216 | T-08 | TIMELINE + COMMENTS + ATTACHMENTS: the audit_events timeline read endpoint + panel · record_comments + @mentions (the 041 inbox fallback) · the unified attachments panel (folders/versions over file_objects) |
| W-217 | T-09 | THE ACCOUNTANT POLISH PACK: PP-01/PP-03/PP-05/PP-06/PP-07/PP-08/PP-09/PP-10/PP-18 (the surfaces over the existing seams — zero new posting behavior) |
| W-218 | T-10 | THE PRINT STUDIO: the print_templates extension + the designer + THE PAYSLIP TEMPLATE + watermarks/DRAFT stamps + batch print + the reprint-with-reason log (print_events) + the PDF export + the QR/barcode blocks + the barcode label designer (the W-202 label path consumed) |
| W-219 | T-11 | THE ⌘K EXPANSION: the four new arms (invoices, journal entries, documents, reports) + the permission-scoped results + the OA-04 four-arm audit re-run |
| W-220 | T-12 | REALTIME + PWA: the WebSocket channel (@nestjs/websockets + ws) + presence + the polling fallback + the notifications extension + the long-op notices + the digest + the last-updated indicators + resume-after-reconnect + the integration logs + the PWA shell (manifest + service worker + the offline landing) |
| W-221 | T-13 | THE GUIDANCE LAYER: the tours + the onboarding checklist + the help center + the user guide + the changelog + report-a-problem + the slow-query affordance + the skeleton/empty-state unification + the form keyboard support + the accessibility statement |
| W-222 | T-14 | LOCALES + NUMERALS: the locale_packs framework (the install-from-data + the render ladder + the Urdu/French substrate examples) + the numerals flag stored (rendered in 063) + the parity boundary documented |
| W-223 | T-15 | iOS + SYNC CONFLICTS: the Expo iOS target + the TestFlight pipeline definition + the parity tests + the sync-conflict resolution surfaces (the conflict list + the resolution acts + the audit) + the sync-fleet harness extension |
| W-224 | T-18 | THE v3.2 TRIO: the calendar view toggle (the date-bearing worklists) + the route/customer maps (the provider-port discipline + the offline fallback) + the Excel paste into line grids (the column mapping + the typed validation + the per-row errors) |
| W-225 | T-16 | THE DOCS: FEATURE_CATALOG (ux + platform.theming) · ENTITY_CATALOG (the 12 rows + the 4 dated extension notes) · NAVIGATION_MODEL (the +2 items) · AUTHORIZATION_MATRIX §3.38 + the seed list · SUBSCRIPTION_AND_ENTITLEMENTS (the flags) · the accessibility statement · DR-062-01 (the iOS deferral closed) · IMPLEMENTATION_STATUS prep |
| W-226 | T-17 | THE FULL LOCAL GATES: the standing isolates standalone-first + the chain-from-zero ×2 at the 484 head (228) + the full DB sweep with the 062 chunks + the battery + typecheck + lint (the heap/`--concurrency=1`/preview-stopped shape disclosed) + every CLI incl. depcruise + the RLS A1–A10 re-proven + the pagination budget evidence (OA-06) |
| W-227 | closure | THE CLOSURE: the completion report + the triple flip (phase doc header + IMPLEMENTATION_STATUS + NEXT_ACTION → PHASE-063) + the docs canon (CHANGELOG · CURRENT_STATE) |
| W-228 | closure | THE ARCHIVE + THE TAG: `ERP_PLATFORM_PHASE062.zip` (OA-07 — FLAT, ZIP_DEFLATED per entry, COMMIT_HASH FIRST, additive-only, byte-verified, EXCLUDING every standing zip — أرشفة الأرشيف ممنوعة) + the tag `phase/062` |

## 3. The acceptance criteria → the waves (the phase doc §6)

1. The migrations apply cleanly with journal/spec/catalog parity; the A1–A10
   RLS attack tests pass for every new tenant table; the pagination budgets
   recorded → W-209 (the foundation) → re-proven W-226.
2. Dark mode: the toggle + per-user persistence across reloads; the
   token-contrast check passes WCAG AA in light and dark; the statement
   published → W-210 (the toggle/persistence) + W-221 (the statement).
3. White-label: a plan-gated tenant's logo + colors on login/chrome/print; a
   non-entitled tenant cannot enable → W-211.
4. A 50-row bulk action runs server-side with live progress + a
   reversal-only undo; the saved views persist per user per list; the
   pagination verified → W-212 (bulk) + W-213 (views/pagination).
5. The timeline renders audit_events for a seeded invoice; an @mention
   delivers a realtime notification; the attachments show folders and
   versions → W-216 (the surfaces) + W-220 (the realtime delivery).
6. A tenant edits a template, prints a payslip with watermark + DRAFT
   stamp; batch print works; a reprint requires a reason logged; any
   document exports to PDF → W-218.
7. ⌘K finds invoices, journal entries, documents, and reports scoped to the
   user's permissions; a realtime notification delivers over WebSocket with
   presence; the PWA installs offline → W-219 (⌘K) + W-220 (realtime/PWA).
8. AR/EN parity green for all new keys; the Urdu + French packs install
   from data and render RTL/LTR; the numerals flag stored per user →
   W-222.
9. A TestFlight build passes the parity tests; a seeded sync conflict is
   listed and resolved with an audit record → W-223 (the honest headless
   class disclosed at D-14: the pipeline is TestFlight-READY, the upload
   itself rides the owner's checklist).
10. All house gates green + the completion report + the triple flip + the
    archive + the tag → W-225/W-226/W-227/W-228.

## 4. The CR-36 gate mapping

| Gate | Wave |
|---|---|
| (a) SQL + Drizzle + ENTITY_CATALOG | W-209 (the nine slots + the mirror + the 12 rows + the 4 dated extension notes) |
| (b) permissions zero-drift | W-209 (459 → 467, the CLI re-run green in the same increment) |
| (c) AR/EN parity | W-210…W-224 (the web waves; both counts green at every web wave) |
| (d) docs:validate | the gates wave W-226 + every docs wave's own run |
| (e) RLS attack tests A1–A10 | W-209 (registry + specs) → re-proven at the 484 head W-226 |
| (f) feature-flag gating | W-209 (the four flags' catalog rows + plan grants) + the waves' `RequireFeature` gates |
| OA-02 sync-surface | W-223 (the conflicts surfaces + the harness extension) |
| OA-04 ⌘K audit | W-219 (the four arms re-run) |
| OA-06 EXPLAIN/pagination budgets | W-209's spec rows + W-213's per-list budget evidence |
| OA-07 archive | W-228 (the byte-verified FLAT zip + the standing zips untouched) |
| The report registry | 156 UNCHANGED (zero new contracts — the readers verified untouched at W-209/W-226) |

## 5. The gates law (every wave)

Every wave re-runs its own touched-family gates + the standing fast CLIs
(docs:validate · id-ledger · drift · i18n both counts) and pushes at its own
completion; the FULL battery (the standing isolates + the 062 candidates ·
the chain-from-zero ×2 · the full DB sweep with the 062 chunks · the unit
battery · typecheck · lint · every CLI) rides the gates wave W-226. The heap
ceiling 2560 + `--concurrency=1` + the preview-server stop for the gates
window — the W-170 law as re-hit and re-pinned this session (§0a).

## 6. The risks (the phase doc §7, the plan's own mitigations)

The breadth (the largest surface phase — ~12 tables + 4 extensions, seven
thematic groups: each group ships as an independently flag-gated slice with
the full CR-36 gates before the next starts, the per-row re-check in bulk
operations) · the WebSocket + PWA runtime infrastructure (the polling
fallback, the feature-flagged rollout, the notification-channel load test
before the flag defaults on) · the WCAG AA under dark × brand colors (the
token-contrast blocking gate + the brand colors constrained to token slots
with the automatic accessible fallback) · the iOS unpredictability (the
TestFlight-ready bar + the parity tests as the gate; the public launch stays
the owner's decision; the honest headless class disclosed at D-14) · the
audit §21 surfaces (the palette/shell extended never rewritten — the OA-04
re-audit + the §21 fixtures prove the no-touch law) · the Excel-paste
validation bypass risk (every pasted row rides the grid's own validation —
never a bypass, the per-row error surface drops nothing silently).

## 7. The handoff

For PHASE-063 (Hijri, Tafqeet, Arabic-Indic): the numerals preference flag
(user_ui_preferences.numerals) and the locale-pack substrate are CONSUMED
there (the OA-01 rendering completes on 063's clock); the print-template
designer is where the Hijri dates and the Tafqeet lines render. For
PHASE-065 (the partner program): tenant_branding and changelog_entries are
the tables its partner white-label and the public changelog feed build on.
The transferred open items carried: the physical hardware acks (the owner's
on-site checklist) · the hosted-load obligations (PERFORMANCE_TEST_PLAN
§10.4) · the SOC 2/ISO 27001 readiness-matrix generator · the hardened
runner as the standing evidence floor. The standing recalls carry: the
pnpm-on-PATH shim · the chromium-headless-shell provisioning on fresh
containers · the parsed-summary verdict floor · the `--concurrency=1` +
heap-2560 + preview-stopped gates window shape. The 061 registers read
verbatim (never re-derived). NOT production approval — تسليم لا قبول.
