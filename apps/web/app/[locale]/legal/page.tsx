/**
 * PHASE-062 (W-221 — T-13, D-12 — dated 2026-12-14) — /{locale}/legal
 * (session): UX-02's in-app reading — the settings/login doors to the
 * Terms & Privacy pages. The canonical drafts live in
 * docs/legal/GOVERNANCE.md + docs/legal/PRIVACY_NOTICES.md (the
 * DRAFT-pending-legal-review posture is HONESTLY rendered here — the
 * banner says so plainly, per DR-024-02's own law: nothing here is
 * presented as final legal content until counsel signs off); the
 * PUBLIC pages complete in PHASE-065. This page is the authenticated
 * in-app surface the login + settings links point at.
 */
import { notFound } from "next/navigation";
import type { JSX } from "react";

import { AppShell } from "../../../components/app-shell";
import { getDictionary, isLocale, type Locale } from "../../../i18n/dictionaries";
import { requireSessionToken } from "../../../lib/server-api";

export default async function LegalPage({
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

  await requireSessionToken(localeValue);

  return (
    <AppShell locale={localeValue} pagePath="help" title={d.legalTitle}>
      <div className="flex flex-col gap-4">
        <p role="note" className="rounded-md border border-warning-border bg-warning-bg px-3 py-2 text-sm text-warning-text">
          {d.legalDraftNote}
        </p>
        <section className="rounded-lg border border-subtle bg-surface-card p-4 shadow-e1">
          <h2 className="text-md font-semibold text-gray-900">{d.legalPrivacyTitle}</h2>
          <p className="mt-1 text-sm text-gray-800">{d.legalPrivacyBody}</p>
        </section>
        <section className="rounded-lg border border-subtle bg-surface-card p-4 shadow-e1">
          <h2 className="text-md font-semibold text-gray-900">{d.legalTermsTitle}</h2>
          <p className="mt-1 text-sm text-gray-800">{d.legalTermsBody}</p>
        </section>
      </div>
    </AppShell>
  );
}
