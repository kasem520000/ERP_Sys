/**
 * PHASE-066 (W-297 — T-11, D-12 — dated 2026-12-20) —
 * /{locale}/ifrs/going-concern: THE IFRS COMPLIANCE CONSOLE SECTION —
 * the IfrsGoingConcernBoard page (the referrals-page pattern: the server
 * gates the session + probes the family's own permission; the client
 * board renders the register + the acts with the typed refusals
 * localized — never a half board on a 403).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { AppShell } from "../../../../components/app-shell";
import { ErrorState } from "../../../../components/client-ui";
import { InfoNotice } from "../../../../components/notices";
import { IfrsGoingConcernBoard } from "../../../../components/ifrs-going-concern-board";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function IfrsGoingConcernPage({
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

  // The permission probe (an honest 403 renders the family's no-access
  // notice, never a half board — the referrals-page precedent).
  const probe = await fetchApi<readonly unknown[]>("ifrs/going-concern/assessments");
  if (!probe.ok && probe.status === 401) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!probe.ok) {
    const forbidden = probe.status === 403 || probe.error.code === "FORBIDDEN";
    content = forbidden ? (
      <InfoNotice>{d.ifrsNoAccess}</InfoNotice>
    ) : (
      <ErrorState
        title={localizedApiError(d, probe.error, probe.retryAfterSeconds)}
        retry={<RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    content = <IfrsGoingConcernBoard locale={localeValue} />;
  }

  return (
    <AppShell locale={localeValue} pagePath="ifrs/going-concern" title={d.ifrsGcConsoleTitle}>
      {content}
    </AppShell>
  );
}
