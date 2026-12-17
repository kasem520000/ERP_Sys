/**
 * PHASE-065 (W-277 — T-10, CR-35, D-17 — dated 2026-12-18) — THE TRUST
 * CONTENT REGISTRY: the public trust center's content-as-code (the
 * D-17 law — the trust center is a STATIC bilingual surface; content
 * lives in code + i18n, NEVER in API rows or new public routes).
 *
 * THE PLACEHOLDER-HONEST LAW (the phase doc §2 item 6 + §7's
 * trust-claims mitigation, structural here): a compliance badge NEVER
 * renders as "Evidenced" without a `evidenceUrl` the OWNER supplied —
 * today every row ships `evidenceUrl: null` and renders "Planned —
 * pending documented evidence and owner sign-off". The flip itself is
 * the owner's operational act: a reviewed content change through THIS
 * registry (the repo IS the sign-off channel — the platform.trust
 * console documents the protocol; the acceptance #7 letter "no
 * unevidenced badge" is enforced by the registry test, which pins that
 * no row carries evidence today).
 *
 * THE TELEMETRY MIRROR (D-11's public description — "exactly what is
 * collected"): the closed event vocabulary + the five dimension
 * columns mirror the SHIPPED 0237 register verbatim (the api's
 * TELEMETRY_EVENT_VOCABULARY + the usage_events columns — no payload
 * column exists at all; the trust page describes the register that IS,
 * never a marketing paraphrase). The registry test pins the mirror to
 * the four documented keys.
 */
export type TrustBadgeId =
  | "soc2-type-2"
  | "iso-27001"
  | "gdpr-dpa-alignment"
  | "gcc-data-residency"
  | "penetration-testing";

/** A compliance badge row — `evidenceUrl: null` = the honest "Planned"
 * render (a badge NEVER renders "Evidenced" without owner evidence). */
export interface TrustBadgeRow {
  readonly id: TrustBadgeId;
  readonly evidenceUrl: string | null;
}

/** The badge register — every row PLANNED today (the sign-off gate). */
export const TRUST_BADGES: readonly TrustBadgeRow[] = [
  { id: "soc2-type-2", evidenceUrl: null },
  { id: "iso-27001", evidenceUrl: null },
  { id: "gdpr-dpa-alignment", evidenceUrl: null },
  { id: "gcc-data-residency", evidenceUrl: null },
  { id: "penetration-testing", evidenceUrl: null },
];

/** A sub-processor category row — undisclosed until the owner names the
 * vendor (the disclosure act; no fabricated vendor names, the
 * no-fabrication discipline). */
export type TrustSubProcessorId = "hosting" | "email-delivery" | "error-monitoring";

export interface TrustSubProcessorRow {
  readonly id: TrustSubProcessorId;
  readonly disclosed: boolean;
}

/** The sub-processor register — every category pending owner disclosure. */
export const TRUST_SUBPROCESSORS: readonly TrustSubProcessorRow[] = [
  { id: "hosting", disclosed: false },
  { id: "email-delivery", disclosed: false },
  { id: "error-monitoring", disclosed: false },
];

/**
 * The D-11 public mirror: the closed telemetry event vocabulary — the
 * 0237 usage_events CHECK's own set, verbatim (the W-272 service's
 * domain; the W-275 adoption contract re-proves the same four keys at
 * render time). NO payload column exists on the register — the page
 * states that as the structural fact it is.
 */
export const TRUST_TELEMETRY_EVENT_VOCABULARY: readonly string[] = [
  "module.activity",
  "report.run",
  "entity.created",
  "feature.adopted",
];

/** The D-11 dimension columns (closed sets, no free content) — the
 * 0237 register's own five, mirrored for the public description. */
export const TRUST_TELEMETRY_DIMENSIONS: readonly string[] = [
  "module",
  "entity_type",
  "feature_key",
  "locale",
  "plan_key",
];
