# PHASE-059 W-163 (T-11) — THE SUPPORT PORTAL + THE KNOWLEDGE BASE — the evidence envelope

The public trust-conversation pair over the 0193 registers (D-11 + D-12's letters, the phase doc
§4/T-11: «Support portal (public ticket submission + threaded conversation + agent workspace);
bilingual knowledge base (public read + authoring/moderation)» — the acceptance #5's support + KB
arms). Three planes, one wave: **THE PUBLIC PORTAL** (`/{locale}/support`, the marketing group —
the pricing-page pattern verbatim: public, bilingual, NO session) — the anonymous requester's
submission form (the IN-HOUSE anti-bot, D-11's own letter: the signed-timestamp challenge + the
HIDDEN honeypot seam + the per-IP limiter — NO third-party JS on the public plane; the
hosted-captcha upgrade stays a config decision, disclosed here), the SHOW-ONCE thread link
(returned ONCE at submission, stored ONLY as its sha256 — the 0170 payment-link / 0181
share discipline), and the `?t=TOKEN` thread view (the 64-hex token IS the credential — the
invitation pattern; the append-only reply box; a CLOSED ticket refuses the box); **THE PUBLIC
KB** (`/{locale}/kb` + `/{locale}/kb/[slug]` — PUBLISHED-only bilingual read, the review ladder's
public face, the designed view/helpful counters); **THE AGENT WORKSPACE + THE AUTHORING
CONSOLE** (`/{locale}/platform/support` + `/{locale}/platform/kb`) — the tickets board (the
urgent-first honest order), the thread inspection, the assignment, the 0193 status ladder
(NEW → OPEN → IN_PROGRESS → RESOLVED → CLOSED, SPAM a HUMAN act never an auto-drop), the
agent reply with the FIRST-RESPONSE SLA stamp, and the KB board (the DRAFT create — the
bilingual pair by construction — + the PUBLISHED | ARCHIVED review ladder + the author audit
trail). Every log same-session at the wave's head.

## The delivered increments

- **MIGRATION 0199** (`0199_support_kb_public_resolution.sql` — the wave's own dated slot, the
  in-flight precedent: the 0181/0188/0189/0198 public-resolution class): §1 the thread access
  axis — `support_tickets.requester_token_hash` (hash-only at rest, the partial unique index
  WHERE NOT NULL; the show-once law) + §2 `erp.public_support_thread_by_token(p_token_hash)` +
  §3 `erp.public_support_thread_messages(p_token_hash)` (the SPAM moderation floor AT the
  function — a spam-marked ticket renders the IDENTICAL not-found, A7 parity; the agent renders
  as the display name, never the internal id — the definer's own column-level grant on
  `users (id, full_name)`, the least-privilege seam) + §4 `erp.public_kb_articles()` + §5
  `erp.public_kb_article_by_slug(p_slug)` (PUBLISHED-only — unknown/draft/archived render the
  identical empty, no existence oracle) — all FOUR pre-session **SECURITY DEFINER, STABLE,
  definer-owned, granted to erp_app only**. The chain **198 → 199**; catalog **447 UNCHANGED**
  (a COLUMN on an existing 0193 table + functions — NO new table); the Drizzle mirror gains the
  column; the journal + the manifest pin + the migration spec tail-pin traveled in the same
  increment.
- **THE CHALLENGE** (`domain/support-challenge.ts`): the in-house signed-timestamp scheme —
  `token = "{unix}.{hmac-sha256(secret, "support-challenge:{unix}")}"`, the 600-second window,
  the constant-time compare, the S-11 dual-secret rotation window
  (`SUPPORT_CHALLENGE_SECRET_PREVIOUS`), the LOCAL-ONLY dev default (the envelope law). The
  env contract: both keys on the schema + the **dated `.env.example` block** (the rotation
  procedure documented at the key).
- **THE SUPPORT SERVICE** (`application/support-service.ts`): `submitTicket` (the three
  anti-bot arms in order — the challenge verify → the honeypot refusal (never a DB row) → the
  category guard; the `nextPartnerCode`-class ticket number TCK-YYYY-NNNNNN under the
  platform-scope advisory lock; the show-once thread token generated + hashed) +
  `publicThread`/`requesterReply` (the append-only public lane, the 0199 projections, the SPAM
  floor, the unknown/malformed token's identical not-found) + the console acts
  (`listTickets` — the urgent-first honest order · `ticketThread` · `transitionTicket` — the
  ladder with the shape floors the service stamps: RESOLVED ⇒ resolved_at, CLOSED ⇒
  resolved_at + closed_at · `assign` · `agentReply` — the FIRST-RESPONSE SLA stamp) — every
  act audited on the platform ledger (`platform.support.*`).
- **THE KB SERVICE** (`application/kb-service.ts`): the public lane (published-only, the
  designed counters — the view counter on the read, the helpful vote through the service) +
  the console acts (`listArticles` — every state · `createArticle` — the DRAFT create, the
  bilingual pair by construction · `transitionArticle` — the review ladder) — every act
  audited (`platform.kb.*`) with the author trail.
- **THE STORES** (`infrastructure/support.store.ts` + `infrastructure/kb.store.ts`): the
  stores-before pattern (the registers' ONLY writers in infrastructure) — the two public read
  lanes on the base connection (the 0199 projections, NO GUC) + the boards in the PLATFORM
  scope + the counters' own writes.
- **THE TYPED ERROR FAMILY** (`domain/support-errors.ts`): `SupportChallengeRefusedError` ·
  `SupportHoneypotTrippedError` · `SupportThreadNotFoundError` (the A7 public parity) ·
  `SupportTicketNotFoundError` · `SupportTicketTransitionInvalidError` ·
  `KbArticleNotFoundError` · `KbArticleTransitionInvalidError` · `KbSlugInvalidError` — typed
  refusals, never silent no-ops.
- **THE PUBLIC CONTROLLERS** (`presentation/public-support.controller.ts` +
  `presentation/public-kb.controller.ts`): SEVEN rate-limited rows — the challenge (30/min/IP),
  the submission (5/hour/IP), the thread read (60/min/IP), the requester reply (10/hour/IP),
  the KB list (60/min/IP), the KB article (60/min/IP), the helpful vote (10/min/IP). **PUBLIC_ROUTES
  23 → 30** (the registry-declared surface, never an implicit exemption).
- **THE CONSOLE CONTROLLER** (`presentation/support-console.controller.ts`): EIGHT routes on
  the 0195-seeded `platform.support` / `platform.kb` keys + `@PlatformScope()` (the 0060 law:
  platform_admin ONLY) — the two boards (reads carry no audit row, the SLO precedent) + the
  six acts (every one audited). **ROUTE_PERMISSIONS 1,589 → 1,597** (one dated block; zero new
  keys).
- **THE WEB PLANES**: the public portal page + `SupportPortalBoard` (the challenge fetch at
  mount, the hidden honeypot, the show-once result with the save-it-now warning, the `?t=`
  thread view with the append-only reply box, the closed-thread refusal) + the public KB pages
  (`/kb` list + `/kb/[slug]` article + `KbHelpfulButton` — the reader's own vote, once) + the
  consoles (`SupportConsoleBoard` — the board + the one-legal-move ladder buttons + the
  expandable thread + the agent reply; `KbConsoleBoard` — the board + the publish/archive
  acts) + the FALLBACK_CRUMBS rows.
- **THE NAV ROWS** (`packages/contracts/src/navigation.ts`): the platform.support row (order
  102, the `inbox` icon) + the platform.kb row (order 103, the `book-check` icon — both icons
  already standing in the @erp/ui registry) — the W-159 precedent's dual gates (featureKey
  `platform.ops_console` + the platform.* permission). **NAV_ITEMS 173 → 175** — all three
  standing count pins (analytics · governance · payments-commerce) traveled in the same
  increment with the dated extension comments (the reader-copy law).
- **THE I18N SET**: **the 88-key set** — the portal (`supportPortal*`), the public KB
  (`kbPublic*`), the consoles (`supportConsole*` + `kbConsole*`), and the vocabularies
  (`ticketVocab*` + `priorityVocab*`, the label maps in messages.ts) — AR/EN parity by both
  counts: **9,674 → 9,762 = 9,762**, no empty values. Mobile **371 = 371 UNCHANGED** (the wave
  adds NO mobile keys).

## The proofs

- `__db__/platform-ops/support-portal.db.spec.ts` — **4 arms against the REAL embedded
  PostgreSQL + the REAL 0193 registers + the REAL 0199 projections + the REAL audit ledger**:
  E1 the challenge roundtrip (the HMAC verify, the 600s window's outside refusal, the
  malformed/dual-mac refusals) + the honeypot's typed refusal (never a DB row) + the stale
  challenge's typed refusal + THE SUBMISSION (the TCK-YYYY-NNNNNN shape, the 64-hex show-once
  token) + the thread view + the requester's append-only reply + the submission's ledger row +
  THE SPAM FLOOR (a spam-marked ticket's thread renders the identical not-found); E2 the agent
  workspace (OPEN → the agent reply's FIRST-RESPONSE stamp → RESOLVED with resolved_at →
  CLOSED with resolved_at + closed_at; the unknown token's identical not-found on reply; the
  same-rung ladder guard; the transitioned ×3 + agent_replied audit rows); E3 the KB (the DRAFT
  never renders publicly → PUBLISHED renders with published_at → the designed counters (the
  view counted on the read, the helpful vote through the service) → ARCHIVED drops from the
  public read; the created + transitioned ×2 audit rows); E4 THE ISOLATION LAW (erp_app with
  NO GUC reads 0 rows directly on all three registers — P-T1's plane re-proven at this wave's
  own rows — while the projections carry the designed rows).
- The combined regression (the platform-ops folder ×9 + jobs.db.spec + identity-flows +
  migrations + offboarding-purge): **13 files / 92 tests GREEN** (W-162's 12/88 + this wave's
  1/4).
- The wave's own web specs (all NEW this wave): `support-portal-board.test.tsx` (4 arms — the
  form verbatim + the hidden honeypot + the challenge fetch at mount; the submission act's
  full payload (the challenge + the honeypot + the fields + the locale) + the show-once link
  render; the `?t=` thread view + the reply act + the not-found's identical localized shape;
  the AR parity) + `support-console-board.test.tsx` (5 arms — the board verbatim with the
  one-legal-move ladder per rung; the ladder act's PATCH + re-fold + toast; the open-thread +
  reply acts' POST + re-read + toast; the typed refusal's localized error; the AR parity) +
  `kb-console-board.test.tsx` (5 arms — the board verbatim with the bilingual pair + the
  review ladder + the author trail + the terminal ARCHIVED state; the publish act; the
  archive act; the typed refusal; the AR parity) + `support-console-nav-rows.test.tsx` +
  `kb-console-nav-rows.test.tsx` (3 arms each — the declared row's exact gates, the order
  slots, both label sides) — **20/20 GREEN**.
- THE PRE-ISOLATION MANDATE: the NINETEEN standing isolates honored — see
  `isolates-progress-w163.log` + the isolate logs (the W-150 promotion; every run its own
  fresh embedded-PG boot; the parsed `Tests N passed` lines the gate).
- The api unit battery: **1,386/1,386** (110 files — the standing count unchanged; the wave
  adds DB-class specs only).
- The web unit battery: **614/614** (115 files — 110 standing + the wave's 5).
- The drift CLI: **441 = 441** (zero new keys; the consoles ride the 0195-seeded
  platform.support + platform.kb keys).
- docs:validate: **35/35**. id-ledger: **0 errors** (G 74 · INV 42 · BR 108 — unchanged; the
  059 row carries NONE — لا كتابة خارجها). check:deps: **11 manifests, 0 violations**.
- i18n parity: **9,762 = 9,762** (the 88-key set) · mobile **371 = 371** (unchanged).
- typecheck (the FULL monorepo, --concurrency=1): **8/8**. lint: **8/8**.
- ROUTE_PERMISSIONS **1,597** / SESSION_ROUTES **41** / PUBLIC_ROUTES **30** / NAV_ITEMS
  **175** (counted at this head).

## The honest catches (self-caught, fixed in the same increment)

1. **THE ROUTE-COUNT CATCH:** the authored comments said «ROUTE_PERMISSIONS 1,589 → 1,596 (the
   seven session-plane rows)» — the controller actually ships **EIGHT** rows (the tickets
   board + the thread + the three ticket acts + the KB board + the two article acts): 1,589 +
   8 = **1,597**. Measured directly at this head; all four comment sites (the route registry,
   the module, the controller, the migration's disclosure block) corrected in the same
   increment.
2. **THE MATH.FLOOR LINT CATCH (the ADR-0009 law):** three `Math.floor(Date.now()/1000)`
   unix-second conversions in the wave's own files tripped the `no-restricted-properties`
   gate — fixed to the standing `(Date.now() / 1000) | 0` ToInt32 precedent (the device-tokens
   class verbatim).
3. **THE ENV-CONTRACT GAP:** the schema gained `SUPPORT_CHALLENGE_SECRET` +
   `SUPPORT_CHALLENGE_SECRET_PREVIOUS` but the `.env.example` dated block was missing — added
   in the same increment (the envelope law: the LOCAL-ONLY dev default + the rotation window
   documented where the operators read).
4. **THE WEB-SPECS RECOVERY:** the wave's production files were found COMPLETE but UNCOMMITTED
   in the working tree (the prior session interrupted before its own commit) — verified
   file-by-file, the missing web specs authored (the 20-test set above), and every gate
   re-run at THIS head (the evidence logs are all this session's own runs).

NOT production approval — تسليم لا قبول. NEXT (W-164, T-12): THE SYSTEM-HEALTH PANEL — the
tenant-admin self-scoped surface (job lag, queue depth, incident notices) — no cross-tenant
internals.
