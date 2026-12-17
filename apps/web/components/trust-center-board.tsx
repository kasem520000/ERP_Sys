import type { JSX } from "react";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import {
  TRUST_BADGES,
  TRUST_SUBPROCESSORS,
  TRUST_TELEMETRY_DIMENSIONS,
  TRUST_TELEMETRY_EVENT_VOCABULARY,
  type TrustBadgeId,
  type TrustSubProcessorId,
} from "../lib/trust-content";

/**
 * PHASE-065 (W-277 — T-10, CR-35, D-17) — THE TRUST CENTER BOARD: the
 * shared render of the public trust surface (the public page + the
 * platform console's review both render THIS component — one content
 * source, the D-17 content-as-code law; the console never shows a
 * different truth than the street page).
 *
 * THE FOUR SECTIONS:
 * 1. SECURITY POSTURE — the implemented controls, mirroring
 *    SECURITY_ARCHITECTURE.md's documented facts ONLY (row-level
 *    isolation, argon2id + MFA, the immutable audit trail, the
 *    time-boxed audited support access, the device registry, the
 *    rate-limited validated edges). No control is listed that the
 *    codebase does not carry.
 * 2. PRODUCT TELEMETRY (D-11's public mirror) — EXACTLY what is
 *    collected: the closed four-key event vocabulary + the five
 *    dimension columns, the NO-payload-column structural statement,
 *    the 15-minute throttle window, and the tenant opt-out floor (the
 *    W-272 settings act). The event keys render VERBATIM (code
 *    identifiers — like the erp_ metric names, never translated).
 * 3. SUB-PROCESSORS — the three categories, every row honestly
 *    "pending owner disclosure" until the owner's operational act
 *    names the vendor (no fabricated names — the no-fabrication
 *    discipline).
 * 4. COMPLIANCE BADGES — the placeholder-honest register: every row
 *    "Planned" (TRUST_BADGES carries no evidenceUrl today); a badge
 *    NEVER renders "Evidenced" without owner-supplied evidence — the
 *    registry test pins the law.
 */

/** The badge label keys — the closed id → dictionary key map. */
const BADGE_LABEL_KEYS: Readonly<Record<TrustBadgeId, "trustBadgeSoc2" | "trustBadgeIso" | "trustBadgeGdpr" | "trustBadgeResidency" | "trustBadgePentest">> = {
  "soc2-type-2": "trustBadgeSoc2",
  "iso-27001": "trustBadgeIso",
  "gdpr-dpa-alignment": "trustBadgeGdpr",
  "gcc-data-residency": "trustBadgeResidency",
  "penetration-testing": "trustBadgePentest",
};

/** The sub-processor label keys — the closed id → dictionary key map. */
const SUBPROCESSOR_LABEL_KEYS: Readonly<
  Record<TrustSubProcessorId, "trustSubHosting" | "trustSubEmail" | "trustSubErrors">
> = {
  hosting: "trustSubHosting",
  "email-delivery": "trustSubEmail",
  "error-monitoring": "trustSubErrors",
};

export function TrustCenterBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const badgeLabel = (id: TrustBadgeId): string => d[BADGE_LABEL_KEYS[id]];
  const subLabel = (id: TrustSubProcessorId): string => d[SUBPROCESSOR_LABEL_KEYS[id]];

  return (
    <div className="flex flex-col gap-6">
      {/* 1. THE SECURITY POSTURE — the documented controls only. */}
      <section
        aria-labelledby="trust-security-heading"
        className="rounded-lg border border-subtle bg-surface-card p-4 shadow-e1"
      >
        <h2 id="trust-security-heading" lang={locale} className="text-md font-semibold text-gray-900">
          {d.trustSecurityHeading}
        </h2>
        <p className="mt-1 text-sm text-gray-800">{d.trustSecurityIntro}</p>
        <ul className="mt-3 flex list-disc flex-col gap-2 ps-5 text-sm text-gray-800">
          <li>{d.trustPostureIsolation}</li>
          <li>{d.trustPostureAuthn}</li>
          <li>{d.trustPostureAudit}</li>
          <li>{d.trustPostureSupport}</li>
          <li>{d.trustPostureDevices}</li>
          <li>{d.trustPostureEdges}</li>
        </ul>
      </section>

      {/* 2. THE TELEMETRY DESCRIPTION — D-11's public mirror. */}
      <section
        aria-labelledby="trust-telemetry-heading"
        className="rounded-lg border border-subtle bg-surface-card p-4 shadow-e1"
      >
        <h2 id="trust-telemetry-heading" lang={locale} className="text-md font-semibold text-gray-900">
          {d.trustTelemetryHeading}
        </h2>
        <p className="mt-1 text-sm text-gray-800">{d.trustTelemetryIntro}</p>
        <p className="mt-3 text-sm font-medium text-gray-900">{d.trustTelemetryVocabLabel}</p>
        <ul className="mt-1 flex flex-col gap-1 font-mono text-xs text-gray-800" dir="ltr">
          {TRUST_TELEMETRY_EVENT_VOCABULARY.map((key) => (
            <li key={key}>{key}</li>
          ))}
        </ul>
        <p className="mt-3 text-sm font-medium text-gray-900">{d.trustTelemetryDimsLabel}</p>
        <p className="mt-1 font-mono text-xs text-gray-800" dir="ltr">
          {TRUST_TELEMETRY_DIMENSIONS.join(" · ")}
        </p>
        <ul className="mt-3 flex list-disc flex-col gap-2 ps-5 text-sm text-gray-800">
          <li>{d.trustTelemetryNoPayload}</li>
          <li>{d.trustTelemetryThrottle}</li>
          <li>{d.trustTelemetryOptOut}</li>
        </ul>
      </section>

      {/* 3. THE SUB-PROCESSORS — every row pending the owner's disclosure. */}
      <section
        aria-labelledby="trust-subprocessors-heading"
        className="rounded-lg border border-subtle bg-surface-card p-4 shadow-e1"
      >
        <h2
          id="trust-subprocessors-heading"
          lang={locale}
          className="text-md font-semibold text-gray-900"
        >
          {d.trustSubprocessorsHeading}
        </h2>
        <p className="mt-1 text-sm text-gray-800">{d.trustSubprocessorsIntro}</p>
        <div className="mt-3 max-h-96 overflow-y-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-subtle text-start text-xs text-gray-600">
                <th scope="col" className="px-2 py-2 text-start font-medium">
                  {d.trustColCategory}
                </th>
                <th scope="col" className="px-2 py-2 text-start font-medium">
                  {d.trustColDisclosure}
                </th>
              </tr>
            </thead>
            <tbody>
              {TRUST_SUBPROCESSORS.map((row) => (
                <tr key={row.id} className="border-b border-subtle last:border-b-0">
                  <td className="px-2 py-2 text-gray-800">{subLabel(row.id)}</td>
                  <td className="px-2 py-2">
                    <span className="rounded-full border border-warning-border bg-warning-bg px-2 py-0.5 text-xs text-warning-text">
                      {d.trustSubPending}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. THE COMPLIANCE BADGES — placeholder-honest, none evidenced. */}
      <section
        aria-labelledby="trust-badges-heading"
        className="rounded-lg border border-subtle bg-surface-card p-4 shadow-e1"
      >
        <h2 id="trust-badges-heading" lang={locale} className="text-md font-semibold text-gray-900">
          {d.trustBadgesHeading}
        </h2>
        <p className="mt-1 text-sm text-gray-800">{d.trustBadgesIntro}</p>
        <div className="mt-3 max-h-96 overflow-y-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-subtle text-xs text-gray-600">
                <th scope="col" className="px-2 py-2 text-start font-medium">
                  {d.trustColBadge}
                </th>
                <th scope="col" className="px-2 py-2 text-start font-medium">
                  {d.trustColStatus}
                </th>
                <th scope="col" className="px-2 py-2 text-start font-medium">
                  {d.trustColEvidence}
                </th>
              </tr>
            </thead>
            <tbody>
              {TRUST_BADGES.map((row) => (
                <tr key={row.id} className="border-b border-subtle last:border-b-0">
                  <td className="px-2 py-2 text-gray-800">{badgeLabel(row.id)}</td>
                  <td className="px-2 py-2">
                    {row.evidenceUrl === null ? (
                      <span className="rounded-full border border-warning-border bg-warning-bg px-2 py-0.5 text-xs text-warning-text">
                        {d.trustBadgePlanned}
                      </span>
                    ) : (
                      <span className="rounded-full border border-success-border bg-success-bg px-2 py-0.5 text-xs text-success-text">
                        {d.trustBadgeEvidenced}
                      </span>
                    )}
                  </td>
                  <td className="px-2 py-2 text-xs text-gray-600">
                    {row.evidenceUrl === null ? d.trustBadgePendingEvidence : row.evidenceUrl}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-gray-600">{d.trustBadgesNote}</p>
      </section>
    </div>
  );
}
