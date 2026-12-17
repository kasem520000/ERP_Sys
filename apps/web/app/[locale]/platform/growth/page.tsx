/**
 * PHASE-065 (W-274 — T-07, CR-35/D-14) — /{locale}/platform/growth: the
 * platform operator's growth revenue board (the finops console pattern —
 * the server page gates the session + the permission; the client board
 * renders the reporting engine's own run envelopes: the MRR/ARR fold +
 * THE MRR RECONCILIATION BADGE + the churn/cohorts tables).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { PlatformGrowthBoard } from "../../../../components/platform-growth-board";
import { InfoNotice } from "../../../../components/notices";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function PlatformGrowthPage({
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

  // The permission probe (the finops pattern: an honest 403 renders the
  // platform no-access notice, never a half board).
  const probe = await fetchApi<{ runId: string }>(
    `platform/growth/revenue/overview?month=${new Date().toISOString().slice(0, 7)}`,
  );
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
    content = <PlatformGrowthBoard locale={localeValue} />;
  }

  return (
    <AppShell locale={localeValue} pagePath="platform/growth" title={d.growthBoardTitle}>
      {content}
    </AppShell>
  );
}
