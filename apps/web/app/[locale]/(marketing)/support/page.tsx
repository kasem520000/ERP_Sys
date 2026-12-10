/**
 * PHASE-059 (W-163 — T-11, CR-29/PL-20, D-11/D-01) — /{locale}/support
 * (PUBLIC, route group (marketing)): THE PUBLIC SUPPORT PORTAL — the
 * anonymous requester's surface (the acceptance #5's support arm:
 * «/support accepts a ticket, threads messages»). The in-house
 * anti-bot (the signed-timestamp challenge + the honeypot + the
 * limiter — NO third-party JS on the public plane, disclosed); the
 * SHOW-ONCE thread token (hash-only at rest; unknown/malformed/SPAM
 * render the identical not-found — A7 parity). The ?t=TOKEN query is
 * the thread view (the 0199 definer projections).
 */
import { notFound } from "next/navigation";
import type { JSX } from "react";

import { PublicShell } from "../../../../components/public-shell";
import { SupportPortalBoard } from "../../../../components/support-portal-board";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";

export default async function SupportPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ t?: string }>;
}): Promise<JSX.Element> {
  const { locale } = await params;
  const { t } = await searchParams;
  if (!isLocale(locale)) {
    notFound();
  }
  const localeValue = locale as Locale;
  const d = getDictionary(localeValue);
  const token = typeof t === "string" && /^[0-9a-f]{64}$/.test(t) ? t : null;

  return (
    <PublicShell locale={localeValue} pagePath="support" title={d.supportPortalTitle} layout="page">
      <p className="max-w-2xl text-sm text-gray-600">{d.supportPortalIntro}</p>
      <div className="grid gap-6 md:grid-cols-2">
        <div className="flex flex-col gap-3">
          <h2 className="text-md font-semibold text-gray-900">{d.supportPortalFormTitle}</h2>
          <SupportPortalBoard locale={localeValue} token={token} />
        </div>
        <aside className="flex flex-col gap-3 rounded-lg border border-subtle bg-surface-card p-4">
          <h2 className="text-md font-semibold text-gray-900">{d.supportPortalKbHeading}</h2>
          <p className="text-sm text-gray-600">{d.supportPortalKbHint}</p>
          <a
            href={`/${locale}/kb`}
            className="inline-flex w-fit rounded-md bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700"
          >
            {d.supportPortalKbLink}
          </a>
        </aside>
      </div>
    </PublicShell>
  );
}
