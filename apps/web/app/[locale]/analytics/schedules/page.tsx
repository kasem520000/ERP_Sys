/**
 * /{locale}/analytics/schedules — the scheduled-delivery board (PHASE-057
 * W-127 — T-12): the cron register (the SC- rows verbatim) + the manage
 * acts (the pause/resume on the honest PATCH active axis, the manual fire
 * through the SAME fireSchedule the sweep rides, the delete) — THE F-7
 * CLOSURE's own register face. The page's reads gate on
 * analytics.schedules (the 0179-seeded key).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { AnalyticsSchedulesBoard } from "../../../../components/analytics-schedules-board";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type {
  CurrentSession,
  ReportDefinitionView,
  ReportScheduleView,
} from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function AnalyticsSchedulesPage({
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

  interface SchedulesEnvelope {
    schedules: readonly ReportScheduleView[];
  }
  interface ReportsEnvelope {
    reports: readonly ReportDefinitionView[];
  }
  const [schedules, reports, session] = await Promise.all([
    fetchApi<SchedulesEnvelope>("analytics/schedules"),
    // Best-effort: the definition-name map rides the builder register read
    // (a schedules-only holder without analytics.report_builder sees the
    // mono definition ids — the honest 403-tolerated read).
    fetchApi<ReportsEnvelope>("analytics/reports"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if (
    (!schedules.ok && schedules.status === 401) ||
    (!reports.ok && reports.status === 401) ||
    (!session.ok && session.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!schedules.ok) {
    const forbidden = schedules.status === 403 || schedules.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, schedules.error, schedules.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <AnalyticsSchedulesBoard
        locale={localeValue}
        schedules={schedules.data.schedules}
        definitionNames={
          reports.ok
            ? Object.fromEntries(reports.data.reports.map((row) => [row.id, row.name]))
            : {}
        }
        canManage={permissions.includes("analytics.schedules")}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="analytics/schedules" title={d.analyticsSchedulesTitle}>
      {content}
    </AppShell>
  );
}
