/**
 * /{locale}/settings/locales — the locales & numerals surface's
 * server page (PHASE-062 W-222 — T-14, D-13): the packs register +
 * the substrate examples + the numerals preference read ride the
 * BFF (all SESSION-plane reads); a 401 redirects to login; the
 * other failures degrade honestly (the empty register renders —
 * the surface's own empty state, never an error page). The WRITES
 * fail closed at the API (platform.locales.manage + the
 * platform.theming.locales flag); the board surfaces the typed
 * refusal — the branding studio's own honest shape.
 *
 * THE NAV LAW (the master plan's own letter): this surface rides
 * DIRECT ROUTES + the settings hub's door (the W-221 legal-link
 * precedent) — NAV_ITEMS gains NO row this wave (the phase's NAV
 * budget stayed branding + printing; disclosed at the wave's
 * gates).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { AppShell } from "../../../../components/app-shell";
import { CalendarPicker } from "../../../../components/calendar-picker";
import { HijriCalendarInfoPanel } from "../../../../components/hijri-calendar-info-panel";
import { LocalePacksBoard, type LocalePackExampleView, type LocalePackView } from "../../../../components/locale-packs-board";
import { NumeralsPicker, type NumeralsPreference } from "../../../../components/numerals-picker";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import { calendarPreferenceOf, type CalendarPreference } from "../../../../lib/hijri-calendar";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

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
  const [packsResult, examplesResult, preferencesResult] = await Promise.all([
    fetchApi<readonly LocalePackView[]>("ux/locale-packs"),
    fetchApi<readonly LocalePackExampleView[]>("ux/locale-packs/examples"),
    fetchApi<{ numerals?: unknown; calendar?: unknown }>("ux/preferences"),
  ]);
  if (
    (!packsResult.ok && packsResult.status === 401) ||
    (!examplesResult.ok && examplesResult.status === 401) ||
    (!preferencesResult.ok && preferencesResult.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  const packs: readonly LocalePackView[] = packsResult.ok ? packsResult.data : [];
  const examples: readonly LocalePackExampleView[] = examplesResult.ok
    ? examplesResult.data
    : [];
  const numerals: NumeralsPreference =
    preferencesResult.ok && preferencesResult.data.numerals === "arabic-indic"
      ? "arabic-indic"
      : "western";
  // PHASE-063 (W-232 — T-02, D-02): the calendar preference read (the
  // self-plane's own column; the honest DEFAULT 'dual' when the read
  // degrades — never a crash, never a fabricated member).
  const calendar: CalendarPreference = preferencesResult.ok
    ? calendarPreferenceOf(preferencesResult.data.calendar)
    : "dual";

  return (
    <AppShell locale={localeValue} pagePath="settings/locales" title={d.localesTitle}>
      <div className="flex flex-col gap-6">
        <LocalePacksBoard
          locale={localeValue}
          initial={packs}
          examples={examples}
          labels={{
            title: d.localesTitle,
            subtitle: d.localesSubtitle,
            installedTitle: d.localesInstalledTitle,
            installedEmpty: d.localesInstalledEmpty,
            examplesTitle: d.localesExamplesTitle,
            codeLabel: d.localesCodeLabel,
            nameLabel: d.localesNameLabel,
            directionLabel: d.localesDirectionLabel,
            directionLtr: d.localesDirectionLtr,
            directionRtl: d.localesDirectionRtl,
            versionLabel: d.localesVersionLabel,
            keysLabel: d.localesKeysLabel,
            enabledLabel: d.localesEnabledLabel,
            disabledLabel: d.localesDisabledLabel,
            enableAction: d.localesEnableAction,
            disableAction: d.localesDisableAction,
            installAction: d.localesInstallAction,
            uninstallAction: d.localesUninstallAction,
            uninstallConfirm: d.localesUninstallConfirm,
            noticeInstalled: d.localesNoticeInstalled,
            noticeUpdated: d.localesNoticeUpdated,
            noticeRemoved: d.localesNoticeRemoved,
            actionFailed: d.localesActionFailed,
            canonicalNote: d.localesCanonicalNote,
            previewTitle: d.localesPreviewTitle,
            previewNote: d.localesPreviewNote,
            previewAction: d.localesPreviewAction,
          }}
        />
        <NumeralsPicker
          initial={numerals}
          labels={{
            title: d.localesNumeralsTitle,
            western: d.localesNumeralsWestern,
            arabicIndic: d.localesNumeralsArabicIndic,
            saved: d.localesNumeralsSaved,
            renderNote: d.localesNumeralsRenderNote,
            groupLabel: d.localesNumeralsTitle,
            // PHASE-063 (W-243 — T-13, OA-01): the completion's two
            // standing-law notes (the digit-shape law + the exports'
            // ASCII law) — the plan's own letter, beside the preference.
            shapeNote: d.localesNumeralsShapeNote,
            exportNote: d.localesNumeralsExportNote,
          }}
        />
        {/* PHASE-063 (W-232 — T-02, D-02/D-03; CR-33 DF-01): the
         * dual-calendar family on the settings surface — the calendar
         * preference picker (the self-plane's own column) + the Umm
         * al-Qura info panel (the shipped range + the provenance + the
         * official source + the edge policy — the disclosure surface
         * the phase doc's honesty laws mandate). */}
        <CalendarPicker
          initial={calendar}
          labels={{
            title: d.localesCalendarTitle,
            gregorian: d.localesCalendarGregorian,
            hijri: d.localesCalendarHijri,
            dual: d.localesCalendarDual,
            saved: d.localesCalendarSaved,
            renderNote: d.localesCalendarRenderNote,
            groupLabel: d.localesCalendarTitle,
          }}
        />
        <HijriCalendarInfoPanel locale={localeValue} />
      </div>
    </AppShell>
  );
}
