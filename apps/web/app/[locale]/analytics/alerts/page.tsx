/**
 * /{locale}/analytics/alerts — the report-alerts board (PHASE-057 W-127 —
 * T-12): the threshold-conditions register (the RA- rows verbatim) + the
 * manage acts (the pause/resume on the honest PATCH active axis, the
 * manual evaluation through the SAME evaluateAlert the sweep rides, the
 * delete). The page's reads gate on analytics.alerts (the 0179-seeded
 * key).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { AnalyticsAlertsBoard } from "../../../../components/analytics-alerts-board";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession, ReportAlertView } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function AnalyticsAlertsPage({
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

  interface AlertsEnvelope {
    alerts: readonly ReportAlertView[];
  }
  const [alerts, session] = await Promise.all([
    fetchApi<AlertsEnvelope>("analytics/alerts"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if (
    (!alerts.ok && alerts.status === 401) ||
    (!session.ok && session.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!alerts.ok) {
    const forbidden = alerts.status === 403 || alerts.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, alerts.error, alerts.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <AnalyticsAlertsBoard
        locale={localeValue}
        alerts={alerts.data.alerts}
        canManage={permissions.includes("analytics.alerts")}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="analytics/alerts" title={d.analyticsAlertsTitle}>
      {content}
    </AppShell>
  );
}
