/**
 * /{locale}/analytics/builder — the report-builder board (PHASE-057 W-122
 * — T-07, D-19): the governed-dataset picker + the structured picks + the
 * live preview + the saved-reports register (the DATA-SLOT law — the rows
 * render VERBATIM). The page's reads gate on analytics.report_builder (the
 * 0179-seeded key, the owner template's BI-admin class).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { AnalyticsBuilderBoard } from "../../../../components/analytics-builder-board";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type {
  AnalyticsDatasetView,
  CurrentSession,
  ReportDefinitionView,
} from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function AnalyticsBuilderPage({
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

  interface DatasetsEnvelope {
    datasets: readonly AnalyticsDatasetView[];
  }
  interface ReportsEnvelope {
    reports: readonly ReportDefinitionView[];
  }
  const [datasets, reports, session] = await Promise.all([
    fetchApi<DatasetsEnvelope>("analytics/datasets"),
    fetchApi<ReportsEnvelope>("analytics/reports"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if (
    (!datasets.ok && datasets.status === 401) ||
    (!reports.ok && reports.status === 401) ||
    (!session.ok && session.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!datasets.ok) {
    const forbidden = datasets.status === 403 || datasets.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, datasets.error, datasets.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <AnalyticsBuilderBoard
        locale={localeValue}
        datasets={datasets.data.datasets}
        initialReports={reports.ok ? reports.data.reports : []}
        loadError={reports.ok ? null : localizedApiError(d, reports.error, reports.retryAfterSeconds)}
        canManage={permissions.includes("analytics.report_builder")}
        canShare={permissions.includes("analytics.shares")}
        session={session.ok ? session.data : { user: { id: "", email: "", fullName: "", locale: "ar" }, activeTenantId: null, memberships: [], permissions: [] }}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="analytics/builder" title={d.analyticsBuilderTitle}>
      {content}
    </AppShell>
  );
}
