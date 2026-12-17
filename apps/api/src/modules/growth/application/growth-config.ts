/**
 * PHASE-065 (W-269 — T-02) referral configuration: every monetary value
 * in this file is a PLACEHOLDER ⚠ pending the OQ-002 commercial pass —
 * the same discipline as the plan seeds + the billing-config constants
 * (RISK-003: changing a number here is configuration, never an
 * architecture change; the pricing decision stays the owner's, never a
 * fabricated market rate).
 *
 * The credit amount rides the wire as a canonical four-decimal numeric
 * string (numeric(19,4) — the money-decimals law; NEVER a JS float).
 */

/** The reward credit granted to the REFERRER per attributed signup ⚠
 * (the OQ-002 pricing reservation owns the real number — the mechanism
 * ships, the market decision does not). */
export const REFERRAL_CREDIT_AMOUNT = "25.0000";

/** The reward-credit ledger's single currency ⚠ (OQ-002 owns the final
 * currency; every grant row carries it, and the ledger is single-currency
 * by construction — the application act applies credits ONLY to an
 * invoice of the SAME currency, never a silent conversion). */
export const REFERRAL_CREDIT_CURRENCY = "USD";

/** The grant-side actor stamp for signup attributions (the act is
 * system-initiated at the anonymous register seam — no staff session
 * exists there; the audit-grade attribution trail is the ledger row's
 * own source pair). */
export const REFERRAL_GRANT_ACTOR = "SYSTEM";

/** The referral-code generator's unambiguous alphabet — the public code
 * shape floor ^[A-Z0-9]{6,24}$ minus its confusable members (no 0/O,
 * no 1/I: a spoken or re-typed code never guesses wrong). */
export const REFERRAL_CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ" as const;

/** The generated code length (inside the 6..24 shape floor). */
export const REFERRAL_CODE_LENGTH = 8;

/** Bounded regeneration attempts against a globally-unique collision
 * (32^8 space + the exact-match pre-check + the 23505 guard — the bound
 * is a defense-in-depth floor, never an expected path). */
export const REFERRAL_CODE_MAX_ATTEMPTS = 5;

// ---------------------------------------------------------------------------
// PHASE-065 (W-270 — T-03, D-09): the partner program's configuration —
// every monetary/registry constant carries its own disclosure; the
// pricing decisions stay the owner's (OQ-002), never fabricated.
// ---------------------------------------------------------------------------

/** The partner-code generator's alphabet + length (the 0236 register's
 * own shape floor ^[A-Z0-9]{4,20}$ — 8 chars sits inside it with room
 * on both sides; the unambiguous referral alphabet's class, no 0/O,
 * no 1/I: a spoken or re-typed code never guesses wrong). */
export const PARTNER_CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ" as const;
export const PARTNER_CODE_LENGTH = 8;

/** Bounded regeneration attempts against the uq_partner_accounts_code
 * collision (the exact-match pre-check + the 23505 guard — the same
 * defense-in-depth floor as the referral codes). */
export const PARTNER_CODE_MAX_ATTEMPTS = 5;

/** The commission statement's currency fallback when the revenue fold
 * matches ZERO invoices in the period (the fold returns the dominant
 * currency group's code; an empty period has no group). ⚠ PLACEHOLDER
 * bound to the 0008-seeded plans' billing currency — OQ-002 owns the
 * real billing-currency decision; changing a code here is
 * configuration, never architecture (RISK-003). */
export const PARTNER_STATEMENT_CURRENCY_FALLBACK = "SAR";

/** The closed consent-scope vocabulary (0236's CHECK — the single
 * member STATUS_ONLY: the partner portal sees status/health ONLY, never
 * business data; the vocabulary's growth is its own dated migration). */
export const PARTNER_CONSENT_SCOPES = ["STATUS_ONLY"] as const;

// ---------------------------------------------------------------------------
// PHASE-065 (W-272 — T-05, D-11): the telemetry configuration — the
// throttle window + the opt-out floor's cache TTL. Changing either number
// here is configuration, never architecture (RISK-003).
// ---------------------------------------------------------------------------

/**
 * THE THROTTLE WINDOW (D-11): per (tenant, event_key, dims digest) — a
 * module.activity burst writes ONE row per window; the high-write
 * register never sees a write storm. In-memory per process (the
 * RateLimiter's own PHASE-003 substrate class: deliberately cheap on the
 * hot path; multi-instance deployments hold one window per process —
 * disclosed, the same reading as the identity limiters).
 */
export const TELEMETRY_THROTTLE_WINDOW_MS = 15 * 60 * 1000;

/**
 * The opt-out floor's per-process cache TTL — the HONEST STALENESS BOUND
 * (D-11's own disclosure): a tenant's opt-out flip reaches the emit path
 * of THIS process immediately (the settings write invalidates the entry
 * in-process) and of every other process within this TTL. The default
 * read (no row = telemetry ON) is cached under the same bound.
 */
export const TELEMETRY_OPT_OUT_CACHE_TTL_MS = 60 * 1000;

// ---------------------------------------------------------------------------
// PHASE-065 (W-273 — T-06, D-13): THE CUSTOMER-HEALTH RUBRIC — the plan's
// own DEFAULT scoring arithmetic, disclosed number by number. None of
// these values is a market rate or a measured constant: they are the
// plan's own reading of D-13's three documented axes («the score
// computes from the three documented axes … → score 0–100 + band … +
// risk_flags closed vocabulary»), each carrying its own disclosure
// below. Changing a number here is configuration, never architecture
// (RISK-003) — the rubric stays the owner's, never a fabricated signal.
// ADVISORY ONLY (D-13 + the phase doc §7 telemetry-privacy mitigation):
// the score is NEVER an entitlement input, NEVER a billing input, NEVER
// a suspension trigger — the constants below feed an advisory register
// and nothing else.
// ---------------------------------------------------------------------------

/** The login-cadence + module-breadth observation window, in days
 * (D-13's «over 30/90d windows» read as the plan's own default: ONE
 * 30-day cadence window for the axis — the 14-day flag window below is
 * the second window the law names). A tenant logging in every day of
 * the window scores 100 on the axis; a never-seen tenant scores 0. */
export const HEALTH_CADENCE_WINDOW_DAYS = 30;

/** The no_recent_logins risk flag's window, in days (D-13's own flag
 * letter: «0 login days in 14d» — the flag fires when the tenant has
 * ZERO login-audit days inside this shorter window; a tenant seen once
 * inside it carries no flag, however quiet the rest of the month was). */
export const HEALTH_NO_RECENT_LOGINS_WINDOW_DAYS = 14;

/** The composite's LOGIN-CADENCE weight (the plan's default rubric:
 * engagement cadence and product breadth carry the score together at
 * 0.4 each, the support signal holds the balancing 0.2 — disclosed as
 * the default, never as a measured constant). */
export const HEALTH_WEIGHT_LOGIN = 0.4;

/** The composite's MODULE-BREADTH weight (see HEALTH_WEIGHT_LOGIN). */
export const HEALTH_WEIGHT_BREADTH = 0.4;

/** The composite's SUPPORT-SIGNAL weight (see HEALTH_WEIGHT_LOGIN). */
export const HEALTH_WEIGHT_SUPPORT = 0.2;

/** The HEALTHY band's inclusive floor: score ≥ 75 → HEALTHY. */
export const HEALTH_BAND_HEALTHY_FLOOR = 75;

/** The WATCH band's inclusive floor: 50 ≤ score < 75 → WATCH; below it
 * AT_RISK (the two constants ARE the whole ladder — HEALTHY · WATCH ·
 * AT_RISK, 0237's CHECK floor). */
export const HEALTH_BAND_WATCH_FLOOR = 50;

/** The support axis's LINEAR SLIDE per OPEN support ticket (the plan's
 * own PLACEHOLDER-free arithmetic reading, a scoring rubric not a
 * market rate): support = max(0, 100 − 20 × openCount) — 0 open tickets
 * = 100, each open ticket slides the axis 20 points, 5 open tickets
 * floor it at 0. */
export const HEALTH_SUPPORT_SLIDE_PER_TICKET = 20;

/** The narrow_module_use risk flag's breadth floor (the flag fires when
 * the breadth axis is BELOW 25 — the plan's own «breadth < 25» letter:
 * a tenant active in fewer than a quarter of the frozen module
 * universe's breadth-equivalent score is a single-module tenant by
 * reading, whatever the universe's cardinality). */
export const HEALTH_NARROW_MODULE_USE_FLOOR = 25;

/** The open_support_tickets risk flag's open-count floor (the flag
 * fires at ≥ 3 open tickets — the plan's own «≥ 3 open» letter). */
export const HEALTH_OPEN_TICKETS_FLAG_FLOOR = 3;

/** The sweep's bounded batch size — the platform UoW's keyset pages
 * over the tenant fleet (the bounded-batch read; the pages cover the
 * whole fleet, the bound holds the working set, never the fleet's
 * size). */
export const HEALTH_SWEEP_BATCH_SIZE = 200;

/** The console board's honest cap (the paginated-reader floor — the
 * platform-scope read's LIMIT; the same 200-class bound as every
 * platform console board). */
export const HEALTH_BOARD_LIMIT = 200;

// ---------------------------------------------------------------------------
// PHASE-065 (W-276 — T-09, D-16 THE CAMPAIGN LAW): the announcement
// campaigns' configuration — the delivery sweep's cadence + bounds and
// the segment's usage window, each with its own disclosure. Changing a
// number here is configuration, never architecture (RISK-003).
// ---------------------------------------------------------------------------

/** The campaign console board's honest cap (the same 200-class bound as
 * every platform console board read). */
export const CAMPAIGN_BOARD_LIMIT = 200;

/** The delivery pass's bounded fleet batch (the health-sweep keyset
 * class: the pages cover the whole ACTIVE fleet, the bound holds the
 * working set, never the fleet's size). */
export const CAMPAIGN_DELIVERY_BATCH_SIZE = 200;

/** The segment's usage arm's observation window, in days (the W-273
 * cadence window's own reading: the minUsageModules arm measures the
 * distinct-module breadth over the SAME 30-day window the health axis
 * reads — one window per family, never two). */
export const CAMPAIGN_USAGE_WINDOW_DAYS = 30;

/** The campaign title's per-locale length floor (1..200 — the console
 * authoring shape; the bilingual pair is zod-validated at the service,
 * the jsonb column is the storage floor only). */
export const CAMPAIGN_TITLE_MAX = 200;

/** The campaign body's per-locale length floor (1..4000). */
export const CAMPAIGN_BODY_MAX = 4000;

// ---------------------------------------------------------------------------
// PHASE-065 (W-276 — T-09): THE TIPS ENGINE's configuration — the frozen
// registry's own numeric floors (each tip's trigger bound, disclosed at
// its registry member; the numbers here are the ones two or more members
// share). The registry itself is CLOSED (tips-service.ts) — a new tip is
// a dated edit at the registry, never a configuration flip here.
// ---------------------------------------------------------------------------

/** The tips' observation window, in days (the SAME 30-day window the
 * health cadence + the campaign usage arm read — one window per family:
 * the tip predicates are pure over the tenant's own usage signals
 * inside it). */
export const TIPS_WINDOW_DAYS = 30;

/** The module_discovery tip's breadth floor (the tenant is active in at
 * most this many distinct modules — the W-273 narrow_module_use
 * threshold's own reading: a single-module tenant by breadth-equivalent
 * score). */
export const TIPS_MODULE_BREADTH_LOW = 2;

/** The feature_discovery tip's breadth floor (the tenant is active in
 * at least this many modules but has adopted no cataloged feature). */
export const TIPS_FEATURE_BREADTH_FLOOR = 3;

/** The bulk_operations tip's entity-created floor (the tenant created
 * at least this many records inside the window — the bulk import
 * saves time at this cadence). */
export const TIPS_ENTITY_BULK_FLOOR = 50;

/** The saved_views tip's report-run floor (the tenant runs at least
 * this many reports inside the window — the saved-views surface pays
 * for itself at this cadence). */
export const TIPS_REPORTS_POWER_FLOOR = 10;

/** The tips strip's honest render cap (the frozen registry's members —
 * the surface renders at most this many triggered one-liners; the
 * registry itself carries TEN members, so the cap never truncates an
 * honest evaluation, it only bounds the wire). */
export const TIPS_RENDER_LIMIT = 10;
