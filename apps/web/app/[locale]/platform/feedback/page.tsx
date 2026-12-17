/**
 * PHASE-065 (W-279 — T-12, CR-35, D-19 — dated 2026-12-18) —
 * /{locale}/platform/feedback: THE FEEDBACK MODERATION CONSOLE — the
 * operator's queue over the 0238 feature_requests register (the growth
 * page pattern — the server gates the session + the permission; the
 * client board renders the register + the ladder acts). The PUBLIC
 * voting board rides the marketing group at /{locale}/feedback —
 * this row points at the CONSOLE only.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { AppShell } from "../../../../components/app-shell";
import { ErrorState } from "../../../../components/client-ui";
import { InfoNotice } from "../../../../components/notices";
import { PlatformFeedbackBoard } from "../../../../components/platform-feedback-board";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function PlatformFeedbackPage({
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
  const probe = await fetchApi<readonly unknown[]>("platform/feedback");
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
    content = <PlatformFeedbackBoard locale={localeValue} />;
  }

  return (
    <AppShell locale={localeValue} pagePath="platform/feedback" title={d.feedbackConsoleTitle}>
      {content}
    </AppShell>
  );
}
