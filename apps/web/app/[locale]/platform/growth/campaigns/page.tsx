/**
 * PHASE-065 (W-276 — T-09, CR-35/D-16) — /{locale}/platform/growth/
 * campaigns: the operator's announcement-campaigns console (the growth
 * page pattern — the server gates the session + the permission; the
 * client board renders the register + the authoring form + the acts).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../../components/client-ui";

import { AppShell } from "../../../../../components/app-shell";
import { PlatformCampaignsBoard } from "../../../../../components/platform-campaigns-board";
import { InfoNotice } from "../../../../../components/notices";
import { RetryButton } from "../../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../../i18n/dictionaries";
import { localizedApiError } from "../../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../../lib/server-api";

export default async function PlatformGrowthCampaignsPage({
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
  // notice, never a half board).
  const probe = await fetchApi<readonly unknown[]>("platform/growth/campaigns");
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
    content = <PlatformCampaignsBoard locale={localeValue} />;
  }

  return (
    <AppShell
      locale={localeValue}
      pagePath="platform/growth/campaigns"
      title={d.campaignsPageTitle}
    >
      {content}
    </AppShell>
  );
}
