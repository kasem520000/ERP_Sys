/**
 * PHASE-065 (W-271 — T-04, CR-35/D-09/D-10) — /{locale}/partner: THE
 * PARTNER PORTAL (the reseller's own read-only plane — its OWN shell
 * OUTSIDE the staff AppShell, the 060 customer-portal page's shape):
 * the login is the presented "{salt}.{secret}" credential (the ONE
 * public pre-session surface; the BFF holds the minted 12h session in
 * the DEDICATED httpOnly partner cookie — never a staff cookie, never
 * the customer portal's); the board renders the partner's OWN brand
 * header (the 0242 white-label column), the CONSENT-GATED tenants
 * table (name/plan/lifecycle stage/health band ONLY — the 0241 definer
 * projection's own shape; the unconsented count notice), and the
 * commission statements (statements, never payouts — CR-29). Read-only
 * by law — the writes live on the console plane.
 */
import { notFound } from "next/navigation";
import type { JSX } from "react";

import { PartnerPortalView } from "../../../components/partner-portal-view";
import { PublicShell } from "../../../components/public-shell";
import { getDictionary, isLocale, type Locale } from "../../../i18n/dictionaries";

export default async function PartnerPortalPage({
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
    <PublicShell locale={localeValue} pagePath="partner" title={d.partnerPortalTitle} layout="page">
      <p className="max-w-2xl text-sm text-gray-600">{d.partnerPortalIntro}</p>
      <PartnerPortalView locale={localeValue} />
    </PublicShell>
  );
}
