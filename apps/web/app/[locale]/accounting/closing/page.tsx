/**
 * /{locale}/accounting/closing — THE CLOSING CHECKLIST CONSOLE
 * (PHASE-053 W-63 — T-12's web half, PP-09; requires the W-52-seeded
 * accounting.periods.compare key — the period close/compare plane):
 * the tenant's own persisted close plan per period with the LIVE
 * overlay, the verify/waive acts (the reason MANDATORY), THE CLOSE
 * ACT (the ladder + the live PC-04 gate + the drive through the
 * standing machinery), and the group-close orchestration board
 * (A-04 — the advisory read over the per-member coordination scope).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AccountingClosingConsole } from "../../../../components/accounting-closing-console";
import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type {
  AccountRow,
  ClosingChecklistView,
  CurrentSession,
  FiscalPeriodRow,
  FiscalYearRow,
  ReconciliationRunRow,
} from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { resolveCalendarSurface } from "../../../../lib/calendar-preference";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function ClosingConsolePage({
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

  const [years, session, accounts, drafts, pending, approved, reconRuns, calendarSurface] = await Promise.all([
    fetchApi<readonly FiscalYearRow[]>("accounting/fiscal-years"),
    fetchApi<CurrentSession>("identity/sessions/current"),
    // PHASE-062 (W-217 — T-09): the polish panels' data-slot reads — the
    // CoA pool (PP-07's what-if picker) + the health counts (PP-10:
    // the draft-family reads + the reconciliation runs; every refused
    // read degrades to its honest null, never a fabricated zero).
    fetchApi<readonly AccountRow[]>("accounting/accounts?limit=500"),
    fetchApi<readonly unknown[]>("accounting/journal-entries?status=DRAFT&limit=200"),
    fetchApi<readonly unknown[]>("accounting/journal-entries?status=PENDING_APPROVAL&limit=200"),
    fetchApi<readonly unknown[]>("accounting/journal-entries?status=APPROVED&limit=200"),
    fetchApi<readonly ReconciliationRunRow[]>("accounting/reconciliation/runs"),
    // PHASE-063 (W-232 — T-02): the flag-gated calendar preference +
    // the family flag (the PP-09 closing labels + closing notes + the
    // Hijri month filter on the closing checklist surface).
    resolveCalendarSurface(),
  ]);
  if ((!years.ok && years.status === 401) || (!session.ok && session.status === 401)) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!years.ok) {
    const forbidden = years.status === 403 || years.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, years.error, years.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    // The first year's first plan (the console refetches per the picker).
    let initialPlan: ClosingChecklistView | null = null;
    let planError = null;
    const firstYear = years.data[0];
    if (firstYear !== undefined) {
      const periods = await fetchApi<readonly FiscalPeriodRow[]>(
        `accounting/fiscal-years/${firstYear.id}/periods`,
      );
      const firstPeriod = periods.ok ? periods.data[0] : undefined;
      if (firstPeriod !== undefined) {
        const plan = await fetchApi<ClosingChecklistView>(
          `accounting/periods/${firstPeriod.id}/closing-checklist`,
        );
        if (plan.ok) {
          initialPlan = plan.data;
        } else if (plan.status !== 404) {
          planError = plan.error;
        }
      }
    }
    content = (
      <AccountingClosingConsole
        locale={localeValue}
        initialYears={years.data}
        yearsError={null}
        initialPlan={initialPlan}
        planError={planError}
        canAct={permissions.includes("accounting.periods.compare")}
        initialGroupStatus={null}
        groupStatusError={null}
        polishAccounts={accounts.ok ? accounts.data.filter((account) => account.isPostable) : []}
        calendar={calendarSurface.calendar}
        hijriFamily={calendarSurface.hijriFamily}
        healthCounts={{
          unpostedDraft: drafts.ok ? drafts.data.length : null,
          unpostedApproval: pending.ok ? pending.data.length : null,
          unpostedApproved: approved.ok ? approved.data.length : null,
          brokenRuns: reconRuns.ok
            ? reconRuns.data.filter((run) => run.status === "BROKEN" || run.diffCount > 0).length
            : null,
        }}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="accounting/closing" title={d.accountingClosingTitle}>
      {content}
    </AppShell>
  );
}
