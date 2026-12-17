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
