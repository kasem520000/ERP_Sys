/**
 * PHASE-065 (W-281 — T-14, D-12 THE NAV BIND — dated 2026-12-18) —
 * /{locale}/platform/partners: THE PARTNER PROGRAM CONSOLE — the
 * operator's board over the W-270 API (the growth page pattern — the
 * server gates the session + the permission; the client board renders
 * the register + the create act with the one-time portal credential +
 * the status ladder + the attribution/consent links + the commission
 * statements). Statements, never payouts.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { AppShell } from "../../../../components/app-shell";
import { ErrorState } from "../../../../components/client-ui";
import { InfoNotice } from "../../../../components/notices";
import { PlatformPartnersBoard } from "../../../../components/platform-partners-board";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function PlatformPartnersPage({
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

  // The permission probe (an honest 403 renders the platform no-access
  // notice, never a half board — the campaigns-page precedent).
  const probe = await fetchApi<readonly unknown[]>("platform/growth/partners");
  if (!probe.ok && probe.status === 401) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!probe.ok) {
    const forbidden = probe.status === 403 || probe.error.code === "FORBIDDEN";
    content = forbidden ? (
      <InfoNotice>{d.platformNoAccess}</InfoNotice>
    ) : (
      <ErrorState
        title={localizedApiError(d, probe.error, probe.retryAfterSeconds)}
        retry={<RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    content = <PlatformPartnersBoard locale={localeValue} />;
  }

  return (
    <AppShell locale={localeValue} pagePath="platform/partners" title={d.partnersConsoleTitle}>
      {content}
    </AppShell>
  );
}
