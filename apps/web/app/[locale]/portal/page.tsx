/**
 * PHASE-060 (W-186 — T-13, CR-30/S-20, D-01/D-14) — /{locale}/portal: THE
 * CUSTOMER PORTAL (the contact-scoped plane — its OWN shell OUTSIDE the
 * staff AppShell, the 038 skeleton's shape; the deferred S-20 lands). The
 * login is the presented "{salt}.{secret}" invitation credential (the
 * ONE public pre-session surface; the P-05 sealed pattern — the BFF holds
 * the minted 12h session in the DEDICATED httpOnly portal cookie, never
 * a staff session cookie); the views render the account's OWN partner
 * rows only — the statement (the same BR-028 AR read the staff console
 * renders), the invoices list + detail (read-only; a foreign invoice is
 * 404-shaped identically to an unknown one — A7 parity), the payment
 * links (the 056 rows — rendered, never generated), and the dispute
 * submission (the honeypot + the 5/hour per-account budget — routed to
 * the 059 support pipeline as the typed INVOICE_DISPUTE category).
 */
import { notFound } from "next/navigation";
import type { JSX } from "react";

import { CustomerPortalBoard } from "../../../components/customer-portal-board";
import { PublicShell } from "../../../components/public-shell";
import { getDictionary, isLocale, type Locale } from "../../../i18n/dictionaries";

export default async function CustomerPortalPage({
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
    <PublicShell locale={localeValue} pagePath="portal" title={d.customerPortalTitle} layout="page">
      <p className="max-w-2xl text-sm text-gray-600">{d.customerPortalIntro}</p>
      <CustomerPortalBoard locale={localeValue} />
    </PublicShell>
  );
}
