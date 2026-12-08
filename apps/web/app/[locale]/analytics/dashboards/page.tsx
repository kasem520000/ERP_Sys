/**
 * /{locale}/analytics/dashboards — the self-service dashboards board
 * (PHASE-057 W-124 — T-09, D-16): the widget-grid layouts (the resolution
 * order user → role → empty) + the KPI tiles (the honest snapshot reads) +
 * the report widgets (the same runDefinition the builder rides). The
 * page's reads gate on analytics.dashboards (the 0179-seeded key, the
 * viewer tier's own read).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { AnalyticsDashboardsBoard } from "../../../../components/analytics-dashboards-board";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type {
  CurrentSession,
  DashboardCatalogView,
  DashboardLayoutView,
} from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function AnalyticsDashboardsPage({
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

  const [catalog, layout, session] = await Promise.all([
    fetchApi<DashboardCatalogView>("analytics/dashboards/catalog"),
    fetchApi<DashboardLayoutView>("analytics/dashboards/layout"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if (
    (!catalog.ok && catalog.status === 401) ||
    (!layout.ok && layout.status === 401) ||
    (!session.ok && session.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!catalog.ok) {
    const forbidden = catalog.status === 403 || catalog.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, catalog.error, catalog.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    const resolved: DashboardLayoutView = layout.ok
      ? layout.data
      : { axis: "EMPTY", name: null, widgets: [] };
    content = (
      <AnalyticsDashboardsBoard
        locale={localeValue}
        catalog={catalog.data}
        layout={resolved}
        loadError={
          layout.ok
            ? null
            : localizedApiError(d, layout.error, layout.retryAfterSeconds)
        }
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="analytics/dashboards" title={d.analyticsDashboardsTitle}>
      {content}
    </AppShell>
  );
}
