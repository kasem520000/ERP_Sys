/**
 * PHASE-062 (W-221 — T-13, D-12 — dated 2026-12-14) — /{locale}/help
 * (session — every authenticated user, the guidance plane's own
 * accessibility floor: NO permission key, NO feature gate): the
 * in-app help center (TB-17/UX-03) + the user guide's text-first
 * reading (TB-18/UX-04 — the academy videos stay PHASE-065's optional
 * follow-up). The HELP_TOPICS registry renders here AND in the
 * contextual widget — ONE source, never two content planes. The
 * page's own floors: the locale-aware search, the directed deep
 * links (TB-07), the replay-the-tours door (TB-16), and the
 * report-a-problem form (FD-34). The nav item is NAVIGATION_MODEL's
 * home.help row.
 */
import { notFound } from "next/navigation";
import type { JSX } from "react";

import { AppShell } from "../../../components/app-shell";
import { HelpCenterView } from "../../../components/help-center-view";
import { ProblemReportButton } from "../../../components/problem-report-button";
import { ReplayToursButton } from "../../../components/replay-tours-button";
import { getDictionary, isLocale, type Locale } from "../../../i18n/dictionaries";
import { requireSessionToken } from "../../../lib/server-api";

export default async function HelpPage({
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

  return (
    <AppShell locale={localeValue} pagePath="help" title={d.helpTitle}>
      <div className="flex flex-col gap-6">
        <HelpCenterView locale={localeValue} />
        <section className="rounded-lg border border-subtle bg-surface-card p-4 shadow-e1">
          <h2 className="text-md font-semibold text-gray-900">{d.helpMoreTitle}</h2>
          <p className="mt-1 text-sm text-gray-600">{d.helpMoreBody}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <ReplayToursButton locale={localeValue} />
            <ProblemReportButton locale={localeValue} />
            <a
              href={`/${localeValue}/accessibility`}
              className="inline-flex min-h-11 items-center rounded-md border border-default bg-surface-card px-3 text-sm font-medium text-gray-800 underline-offset-2 hover:border-strong hover:underline"
            >
              {d.helpAccessibilityLink}
            </a>
            <a
              href={`/${localeValue}/legal`}
              className="inline-flex min-h-11 items-center rounded-md border border-default bg-surface-card px-3 text-sm font-medium text-gray-800 underline-offset-2 hover:border-strong hover:underline"
            >
              {d.helpLegalLink}
            </a>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
