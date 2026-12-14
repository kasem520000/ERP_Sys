/**
 * PHASE-062 (W-221 — T-13, D-12 — dated 2026-12-14) — /{locale}/accessibility
 * (session): the published WCAG AA accessibility statement's in-app
 * reading (TB-13 — the token-contrast CI gate's public face): the
 * conformance target, the standing measures (the AA contrast check
 * in BOTH light and dark — the blocking CI gate; the full keyboard
 * floor; the reduced-motion respect; the RTL/AR-first design), the
 * known honest limits, and the feedback door. The canonical
 * statement lives in docs/legal/ACCESSIBILITY_STATEMENT.md — this
 * page renders the same content in-app (the user-facing copy).
 */
import { notFound } from "next/navigation";
import type { JSX } from "react";

import { AppShell } from "../../../components/app-shell";
import { ProblemReportButton } from "../../../components/problem-report-button";
import { getDictionary, isLocale, type Locale } from "../../../i18n/dictionaries";
import { requireSessionToken } from "../../../lib/server-api";

export default async function AccessibilityPage({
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
    <AppShell locale={localeValue} pagePath="help" title={d.accessibilityTitle}>
      <div className="flex flex-col gap-4">
        <section className="rounded-lg border border-subtle bg-surface-card p-4 shadow-e1">
          <h2 className="text-md font-semibold text-gray-900">{d.accessibilityIntroTitle}</h2>
          <p className="mt-1 text-sm text-gray-800">{d.accessibilityIntroBody}</p>
        </section>
        <section className="rounded-lg border border-subtle bg-surface-card p-4 shadow-e1">
          <h2 className="text-md font-semibold text-gray-900">{d.accessibilityMeasuresTitle}</h2>
          <ul className="mt-2 flex list-disc flex-col gap-2 ps-5 text-sm text-gray-800">
            <li>{d.accessibilityMeasureContrast}</li>
            <li>{d.accessibilityMeasureKeyboard}</li>
            <li>{d.accessibilityMeasureMotion}</li>
            <li>{d.accessibilityMeasureRtl}</li>
            <li>{d.accessibilityMeasureScreenReader}</li>
          </ul>
        </section>
        <section className="rounded-lg border border-subtle bg-surface-card p-4 shadow-e1">
          <h2 className="text-md font-semibold text-gray-900">{d.accessibilityLimitsTitle}</h2>
          <p className="mt-1 text-sm text-gray-800">{d.accessibilityLimitsBody}</p>
          <div className="mt-3">
            <ProblemReportButton locale={localeValue} />
          </div>
        </section>
      </div>
    </AppShell>
  );
}
