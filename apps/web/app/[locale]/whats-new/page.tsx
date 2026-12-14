/**
 * PHASE-062 (W-221 — T-13, D-12 — dated 2026-12-14) — /{locale}/whats-new
 * (session, the guidance plane's session law — every tenant member reads
 * the tenant's published entries; NO permission key, NO feature gate —
 * the 0228 least-privilege floor's own letter): the in-app changelog
 * page (TB-22). The client view reads GET ux/changelog (the
 * published-only scan, newest-first) — the register itself, never a
 * fabricated feed; the authoring plane rides PHASE-065's public-feed
 * binding (disclosed at the service seam). The nav item is
 * NAVIGATION_MODEL's home.whats-new row.
 */
import { notFound } from "next/navigation";
import type { JSX } from "react";

import { AppShell } from "../../../components/app-shell";
import { WhatsNewView } from "../../../components/whats-new-view";
import { getDictionary, isLocale, type Locale } from "../../../i18n/dictionaries";
import { requireSessionToken } from "../../../lib/server-api";

export default async function WhatsNewPage({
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
    <AppShell locale={localeValue} pagePath="whats-new" title={d.whatsNewTitle}>
      <WhatsNewView locale={localeValue} />
    </AppShell>
  );
}
