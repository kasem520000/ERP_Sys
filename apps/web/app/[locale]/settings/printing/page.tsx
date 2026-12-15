/**
 * /{locale}/settings/printing — the print studio console's server page
 * (PHASE-062 W-218 — T-10, D-09): the session read + the payroll runs
 * picker read ride the BFF; a 401 redirects to login. THE HONEST
 * DEGRADES: the runs read's 403 (no payroll.runs.view) renders the
 * manual run-id input (the payslip tab's own fallback — never a
 * fabricated picker); the feature flag (ux.print_studio) gates the
 * plane's writes at the API, the console renders its honest permission
 * notes.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { PrintStudioBoard } from "../../../../components/print-studio-board";
import { AppShell } from "../../../../components/app-shell";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession, PayrollRunListRow } from "../../../../lib/api-types";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";
import { resolvePrayerHintsSurface } from "../../../../lib/calendar-preference";

export default async function Page({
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
  const [session, runs, prayerHints] = await Promise.all([
    fetchApi<CurrentSession>("identity/sessions/current"),
    fetchApi<readonly PayrollRunListRow[]>("payroll/runs"),
    // PHASE-063 (W-233 — T-03, D-11): the prayer-hints plane's OWN
    // entitlements read, fail-closed OFF (a failed read or an
    // ungranted sub-flag keeps the console byte-identical; hints
    // only — the chip never gates the batch print or any act).
    resolvePrayerHintsSurface(),
  ]);
  if ((!session.ok && session.status === 401) || (!runs.ok && runs.status === 401)) {
    redirect(`/${locale}/login`);
  }
  if (!session.ok && (session.status === 403 || session.error.code === "FORBIDDEN")) {
    return (
      <AppShell locale={localeValue} pagePath="settings/printing" title={d.printStudioTitle}>
        <ErrorState title={d.errorsForbidden} />
      </AppShell>
    );
  }

  const canManageTemplates = session.ok
    ? session.data.permissions.includes("ux.print-templates.manage")
    : false;
  const canManageLabels = session.ok
    ? session.data.permissions.includes("ux.labels.manage")
    : false;
  // The runs read's honest degrade: a 403 (no payroll.runs.view — the
  // picker's own key) renders the manual run-id input; never fabricated.
  const runRows = runs.ok ? runs.data : null;

  return (
    <AppShell locale={localeValue} pagePath="settings/printing" title={d.printStudioTitle}>
      <PrintStudioBoard
        locale={localeValue}
        canManageTemplates={canManageTemplates}
        canManageLabels={canManageLabels}
        runs={runRows}
        prayerHints={prayerHints}
      />
    </AppShell>
  );
}
