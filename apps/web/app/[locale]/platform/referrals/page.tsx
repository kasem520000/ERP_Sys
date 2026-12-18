/**
 * PHASE-065 (W-281 — T-14, D-12 THE NAV BIND — dated 2026-12-18) —
 * /{locale}/platform/referrals: THE REFERRALS CONSOLE — the operator's
 * board over the W-269 referral engine's own deferred console wave
 * (the growth page pattern — the server gates the session + the
 * permission; the client board renders the cross-tenant register + the
 * generate act with the typed refusals surfaced localized).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { AppShell } from "../../../../components/app-shell";
import { ErrorState } from "../../../../components/client-ui";
import { InfoNotice } from "../../../../components/notices";
import { PlatformReferralsBoard } from "../../../../components/platform-referrals-board";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function PlatformReferralsPage({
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
  const probe = await fetchApi<readonly unknown[]>("platform/growth/referrals");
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
    content = <PlatformReferralsBoard locale={localeValue} />;
  }

  return (
    <AppShell locale={localeValue} pagePath="platform/referrals" title={d.referralsConsoleTitle}>
      {content}
    </AppShell>
  );
}
