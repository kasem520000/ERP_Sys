/**
 * /{locale}/analytics/shares — the shares register board (PHASE-057
 * W-127 — T-12): the full scoped-token register (the RS- rows verbatim —
 * the W-126 boards wave's own deferred register) + the revoke act (the
 * honest idempotent terminal; the register carries NO delete). The
 * page's reads gate on analytics.shares (the 0179-seeded key — the
 * owner-template class).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { AnalyticsSharesBoard } from "../../../../components/analytics-shares-board";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type {
  CurrentSession,
  ReportDefinitionView,
  ReportShareRowView,
} from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function AnalyticsSharesPage({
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

  interface SharesEnvelope {
    shares: readonly ReportShareRowView[];
  }
  interface ReportsEnvelope {
    reports: readonly ReportDefinitionView[];
  }
  const [shares, reports, session] = await Promise.all([
    fetchApi<SharesEnvelope>("analytics/shares?limit=200"),
    // Best-effort: the definition-name map rides the builder register read
    // (a shares-only holder without analytics.report_builder sees the mono
    // definition ids — the honest 403-tolerated read).
    fetchApi<ReportsEnvelope>("analytics/reports"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if (
    (!shares.ok && shares.status === 401) ||
    (!reports.ok && reports.status === 401) ||
    (!session.ok && session.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!shares.ok) {
    const forbidden = shares.status === 403 || shares.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, shares.error, shares.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <AnalyticsSharesBoard
        locale={localeValue}
        shares={shares.data.shares}
        definitionNames={
          reports.ok
            ? Object.fromEntries(reports.data.reports.map((row) => [row.id, row.name]))
            : {}
        }
        canRevoke={permissions.includes("analytics.shares")}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="analytics/shares" title={d.analyticsSharesTitle}>
      {content}
    </AppShell>
  );
}
