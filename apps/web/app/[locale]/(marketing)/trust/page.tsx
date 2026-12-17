/**
 * PHASE-065 (W-277 — T-10, CR-35, D-17 — dated 2026-12-18) —
 * /{locale}/trust (PUBLIC, route group (marketing)): THE PUBLIC TRUST
 * CENTER — the placeholder-honest commitment surface (DF-49/50, TB-28…30,
 * UX-02's public-plane completion): the security posture (the
 * documented controls only), the sub-processor categories (pending the
 * owner's disclosure), the compliance badges (NO unevidenced badge —
 * every row "Planned" until the owner supplies evidence + signs off),
 * and the telemetry description (D-11's public mirror: EXACTLY what is
 * collected — the closed event vocabulary + the five dimension
 * columns, the no-payload structural statement, the 15-minute throttle,
 * the tenant opt-out floor). Plus the door to the live status page (the
 * 059 public surface).
 *
 * THE D-17 LAW: this page is STATIC bilingual content (content as
 * code + i18n — NO API rows, NO new public routes; the W-272 telemetry
 * service's own in-app description mirrors the same register). The
 * pricing-page pattern verbatim: public, bilingual, NO session.
 */
import { notFound } from "next/navigation";
import type { JSX } from "react";

import { PublicShell } from "../../../../components/public-shell";
import { TrustCenterBoard } from "../../../../components/trust-center-board";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";

export default async function TrustCenterPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<JSX.Element> {
  const { locale } = await params;
  if (!isLocale(locale)) {
    notFound();
  }
  const localeValue = locale as Locale;
  const d = getDictionary(localeValue);

  return (
    <PublicShell locale={localeValue} pagePath="trust" title={d.trustPageTitle} layout="page">
      <p className="max-w-3xl text-sm text-gray-600">{d.trustPageIntro}</p>
      <TrustCenterBoard locale={localeValue} />
      <p className="text-sm text-gray-700">
        <a
          href={`/${localeValue}/status`}
          className="font-medium underline-offset-2 hover:underline"
        >
          {d.trustStatusLink}
        </a>
        <span className="ms-2 text-xs text-gray-600">{d.trustStatusNote}</span>
      </p>
      {/* PHASE-065 (W-278 — T-11; D-18): the door to the public changelog
          feed — the platform's published "what's new" reading. */}
      <p className="text-sm text-gray-700">
        <a
          href={`/${localeValue}/changelog`}
          className="font-medium underline-offset-2 hover:underline"
        >
          {d.trustChangelogLink}
        </a>
        <span className="ms-2 text-xs text-gray-600">{d.trustChangelogNote}</span>
      </p>
    </PublicShell>
  );
}
