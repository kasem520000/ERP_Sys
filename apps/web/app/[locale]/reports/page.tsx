/**
 * /{locale}/reports — the PHASE-013 report workspace (report archetype §7):
 * the registry snapshot + the run history load server-side; the client
 * component owns the catalog, parameter bar, saved views, run/poll, result
 * envelope, exports and print preview. The workspace itself requires
 * reporting.reports.run (the snapshot route's own guard — a 403 renders the
 * honest forbidden state); per-report rows are filtered against the
 * session's permission set, and exports additionally need
 * reporting.reports.export (derived as canExport, enforced server-side).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../components/client-ui";

import { AppShell } from "../../../components/app-shell";
import { ReportWorkspace } from "../../../components/report-workspace";
import { RetryButton } from "../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../i18n/dictionaries";
import type {
  CurrentSession,
  DerivedEntitlements,
  ReportRegistryItem,
  ReportRunSummary,
} from "../../../lib/api-types";
import { localizedApiError } from "../../../lib/messages";
import { resolveCalendarSurface } from "../../../lib/calendar-preference";
import { resolveNumeralsPreference } from "../../../lib/numerals-preference";
import { fetchApi, requireSessionToken } from "../../../lib/server-api";

export default async function ReportsPage({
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

  const [registry, runs, session, calendarSurface, numerals, entitlements] = await Promise.all([
    fetchApi<readonly ReportRegistryItem[]>("reporting/reports"),
    fetchApi<readonly ReportRunSummary[]>("reporting/report-runs?limit=20"),
    fetchApi<CurrentSession>("identity/sessions/current"),
    // PHASE-063 (W-232 — T-02): the flag-gated calendar preference +
    // the family flag (the REPORT surface's dual render + the
    // Hijri-aware period filter).
    resolveCalendarSurface(),
    // PHASE-063 (W-243 — T-13, OA-01): the per-user numerals
    // preference (the REPORT surface's numeric cells + totals
    // render ٠١٢٣٤٥٦٧٨٩ for an arabic-indic user — the 062-stored
    // flag; the EXPORT paths stay ASCII by law, the api's own
    // renderers never localize digits).
    resolveNumeralsPreference(),
    // PHASE-064 (W-261 — T-13, DF-32): the narration plane's own
    // floor — the entitlements read degrades the narration act OFF
    // (the fail-closed law; the api re-checks the family flag + the
    // workspace's own key at every call either way).
    fetchApi<DerivedEntitlements>("tenancy/entitlements"),
  ]);
  if (
    (!registry.ok && registry.status === 401) ||
    (!runs.ok && runs.status === 401) ||
    (!session.ok && session.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!registry.ok) {
    const forbidden = registry.status === 403 || registry.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, registry.error, registry.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    // PHASE-064 (W-261 — T-13, DF-32): THE NARRATION FLOOR — fail-closed
    // OFF: the narration act renders ONLY for a tenant carrying the
    // ai.suggest family flag AND a session already inside the
    // workspace's own reporting.reports.run key (a failed read keeps
    // the workspace EXACTLY as before; the api re-checks both at
    // every call either way — the triple gate).
    const narrationEnabled =
      entitlements.ok &&
      entitlements.data.featureKeys.includes("ai.suggest") &&
      permissions.includes("reporting.reports.run");
    content = (
      <ReportWorkspace
        locale={localeValue}
        registry={registry.data}
        initialRuns={runs.ok ? runs.data : []}
        permissions={permissions}
        canExport={permissions.includes("reporting.reports.export")}
        calendar={calendarSurface.calendar}
        hijriFamily={calendarSurface.hijriFamily}
        numerals={numerals}
        narrationEnabled={narrationEnabled}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="reports" title={d.reportWorkspaceTitle}>
      {content}
    </AppShell>
  );
}
