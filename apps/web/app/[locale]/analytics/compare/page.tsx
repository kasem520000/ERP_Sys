/**
 * /{locale}/analytics/compare — the comparison surface (PHASE-057 W-125
 * — T-10, D-13/D-14): the SAME saved report re-run twice side by side —
 * two periods, two same-tenant companies/branches, or a named what-if
 * scenario — with the variance table (absolute + percentage, PP-25) and
 * the snapshot-annotations (PP-23). The page's reads gate on
 * analytics.report_builder (the 0179-seeded key — the comparison surface
 * is the builder's own family); the tenancy branches read is
 * best-effort (the company mode's axis — the empty fallback renders the
 * honest hint, the period mode always available).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { AnalyticsCompareBoard } from "../../../../components/analytics-compare-board";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession, ReportDefinitionView } from "../../../../lib/api-types";
import type { BranchRow } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function AnalyticsComparePage({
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

  interface ReportsEnvelope {
    reports: readonly ReportDefinitionView[];
  }
  const [reports, branches, session] = await Promise.all([
    fetchApi<ReportsEnvelope>("analytics/reports"),
    // The company mode's own axis — best-effort: a user without the
    // tenancy branches key still compares periods (the honest fallback).
    fetchApi<readonly BranchRow[]>("tenancy/branches"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if (
    (!reports.ok && reports.status === 401) ||
    (!session.ok && session.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!reports.ok) {
    const forbidden = reports.status === 403 || reports.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, reports.error, reports.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    const branchOptions = branches.ok
      ? branches.data.map((branch) => ({ id: branch.id, name: branch.name }))
      : [];
    content = (
      <AnalyticsCompareBoard
        locale={localeValue}
        reports={reports.data.reports}
        branches={branchOptions}
        loadError={null}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="analytics/compare" title={d.analyticsCompareTitle}>
      {content}
    </AppShell>
  );
}
