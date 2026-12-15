/**
 * /{locale}/accounting/season-packs/[id] — THE SEASON PACK CARD
 * (PHASE-063 W-236 — T-06, DF-02): the pack's own tabbed entity card
 * (the W-215 TabbedEntityCard pattern) — the four planes the wave's
 * step-2 contract names:
 *
 * - THE OVERVIEW TAB: the pack's own fields (the bilingual names, the
 *   kind, the Gregorian window through the DUAL-DATE discipline — the
 *   per-user calendar preference, the fiscal machinery stays
 *   Gregorian, the bilingual notes).
 * - THE PROFILES TAB: the 043 feed's own authoring register (the
 *   per-item uplift/factor upsert + the honest remove).
 * - THE BUDGET TAB: the seasonal budget MATERIALIZATION (the
 *   template readout + the fiscal-year act through the EXISTING
 *   budgeting planes).
 * - THE SHIFT TAB: the seasonal shift pattern (the 7-slot readout +
 *   the in-state authoring + the 045 roster engine's apply).
 *
 * THE HONEST FLOORS (the board page's own laws): the family flag
 * fail-closed OFF state; the detail read's own 404 → notFound; the
 * profile/picker reads' 403s degrade honestly (each tab's own fallback
 * — never a broken card).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../../components/client-ui";

import { AppShell } from "../../../../../components/app-shell";
import { DefList, type DefItem } from "../../../../../components/def-list";
import { DualDate } from "../../../../../components/dual-date";
import { InfoNotice } from "../../../../../components/notices";
import { LinkButton } from "../../../../../components/link-button";
import { RetryButton } from "../../../../../components/retry-button";
import { SeasonPackBudget } from "../../../../../components/season-pack-budget";
import { SeasonPackLifecycleActions } from "../../../../../components/season-pack-lifecycle-actions";
import { SeasonPackProfiles } from "../../../../../components/season-pack-profiles";
import { SeasonPackShift } from "../../../../../components/season-pack-shift";
import { TabbedEntityCard } from "../../../../../components/tabbed-entity-card";
import { getDictionary, isLocale, type Locale } from "../../../../../i18n/dictionaries";
import type {
  AccountRow,
  CurrentSession,
  EmployeeListRow,
  FiscalYearRow,
  HrShiftRow,
  ItemRow,
  SeasonDemandProfileView,
  SeasonPackView,
} from "../../../../../lib/api-types";
import {
  resolveCalendarPreference,
  resolveSeasonsSurface,
} from "../../../../../lib/calendar-preference";
import {
  formatMessage,
  localizedApiError,
  localizedName,
} from "../../../../../lib/messages";
import {
  seasonKindLabel,
  seasonStatusLabel,
} from "../../../../../lib/season-packs-labels";
import { fetchApi, requireSessionToken } from "../../../../../lib/server-api";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function SeasonPackCardPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}): Promise<JSX.Element> {
  const { locale, id } = await params;
  if (!isLocale(locale) || !UUID_RE.test(id)) {
    notFound();
  }
  const localeValue = locale as Locale;
  const d = getDictionary(localeValue);

  await requireSessionToken(localeValue);
  const [session, pack, profiles, calendar, seasonsFlag, accounts, years, shifts, items, employees] =
    await Promise.all([
      fetchApi<CurrentSession>("identity/sessions/current"),
      fetchApi<SeasonPackView>(`localization/season-packs/${id}`),
      fetchApi<readonly SeasonDemandProfileView[]>(
        `localization/season-packs/${id}/demand-profiles`,
      ),
      resolveCalendarPreference(),
      resolveSeasonsSurface(),
      fetchApi<readonly AccountRow[]>("accounting/accounts"),
      fetchApi<readonly FiscalYearRow[]>("accounting/fiscal-years"),
      fetchApi<readonly HrShiftRow[]>("hr/shifts?active=true"),
      fetchApi<readonly ItemRow[]>("items/items?limit=200"),
      fetchApi<readonly EmployeeListRow[]>("payroll/employees?status=ACTIVE"),
    ]);
  if (
    (!session.ok && session.status === 401) ||
    (!pack.ok && pack.status === 401) ||
    (!profiles.ok && profiles.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  // THE FLAG FLOOR — fail-closed OFF (the board page's own law).
  if (!seasonsFlag) {
    return (
      <AppShell
        locale={localeValue}
        pagePath={`accounting/season-packs/${id}`}
        title={d.seasonPacksTitle}
      >
        <h1 className="text-lg font-semibold text-gray-900">{d.seasonPacksFlagOffTitle}</h1>
        <InfoNotice>{d.seasonPacksFlagOffNote}</InfoNotice>
      </AppShell>
    );
  }

  if (!pack.ok) {
    if (pack.status === 404) {
      notFound();
    }
    const forbidden = pack.status === 403 || pack.error.code === "FORBIDDEN";
    return (
      <AppShell
        locale={localeValue}
        pagePath={`accounting/season-packs/${id}`}
        title={d.seasonPacksTitle}
      >
        <ErrorState
          title={
            forbidden
              ? d.errorsForbidden
              : localizedApiError(d, pack.error, pack.retryAfterSeconds)
          }
          retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
        />
      </AppShell>
    );
  }

  const detail = pack.data;
  const canManage = session.ok
    ? session.data.permissions.includes("localization.seasons.manage")
    : false;

  const windowDays =
    (Date.parse(`${detail.windowEnd}T00:00:00Z`) -
      Date.parse(`${detail.windowStart}T00:00:00Z`)) /
      86_400_000 +
    1;

  const overview: DefItem[] = [
    { term: d.seasonPacksNameLabel, children: detail.name },
    {
      term: d.seasonPacksNameArLabel,
      children: detail.nameAr ?? "—",
    },
    { term: d.seasonPacksKindLabel, children: seasonKindLabel(d, detail.kind) },
    {
      term: d.seasonPacksColWindow,
      children: (
        <span className="inline-flex flex-col gap-0" data-testid="season-pack-card-window">
          <DualDate iso={detail.windowStart} calendar={calendar} locale={localeValue} />
          <DualDate iso={detail.windowEnd} calendar={calendar} locale={localeValue} />
        </span>
      ),
    },
    {
      term: d.seasonPacksDerivationLengthLabel,
      children: formatMessage(d.seasonPacksWindowDays, { count: windowDays }),
    },
    { term: d.seasonPacksColStatus, children: seasonStatusLabel(d, detail.status) },
    { term: d.seasonPacksNoteLabel, children: detail.note ?? "—" },
    { term: d.seasonPacksNoteArLabel, children: detail.noteAr ?? "—" },
  ];

  const profileRows = profiles.ok ? profiles.data : [];

  return (
    <AppShell
      locale={localeValue}
      pagePath={`accounting/season-packs/${id}`}
      title={localizedName(detail.name, detail.nameAr, localeValue)}
    >
      <div className="flex flex-col gap-3">
        <div>
          <LinkButton href={`/${locale}/accounting/season-packs`} variant="ghost">
            {d.seasonPacksCardBackLink}
          </LinkButton>
        </div>
        <TabbedEntityCard
          title={localizedName(detail.name, detail.nameAr, localeValue)}
          subtitle={
            <span className="inline-flex flex-wrap items-center gap-2">
              <span>{seasonKindLabel(d, detail.kind)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums" dir="ltr">
                {detail.windowStart} … {detail.windowEnd}
              </span>
              <span aria-hidden="true">·</span>
              <span>{seasonStatusLabel(d, detail.status)}</span>
            </span>
          }
          badges={[
            { label: seasonKindLabel(d, detail.kind), mono: true },
            { label: seasonStatusLabel(d, detail.status), tone: detail.status === "active" ? ("primary" as const) : "neutral" },
          ]}
          kpis={[
            {
              id: "profiles",
              label: d.seasonPacksProfilesCountLabel,
              value: String(detail.profileCount),
            },
            {
              id: "template-lines",
              label: d.seasonPacksTemplateLinesCount,
              value: String(detail.budgetTemplate.lines.length),
            },
            {
              id: "window-days",
              label: d.seasonPacksDerivationLengthLabel,
              value: String(windowDays),
            },
          ]}
          kpiAriaLabel={d.seasonPacksProfilesCountLabel}
          actions={
            <SeasonPackLifecycleActions locale={localeValue} pack={detail} canManage={canManage} />
          }
          items={[
            { value: "overview", label: d.seasonPacksCardOverviewTab },
            { value: "profiles", label: d.seasonPacksCardProfilesTab },
            { value: "budget", label: d.seasonPacksCardBudgetTab },
            { value: "shift", label: d.seasonPacksCardShiftTab },
          ]}
        >
          <div data-slot="overview" className="pt-4">
            <DefList items={overview} />
          </div>
          <div data-slot="profiles" className="pt-4">
            <SeasonPackProfiles
              locale={localeValue}
              packId={detail.id}
              packStatus={detail.status}
              initialProfiles={profileRows}
              items={items.ok ? items.data : []}
              canManage={canManage}
            />
          </div>
          <div data-slot="budget" className="pt-4">
            <SeasonPackBudget
              locale={localeValue}
              pack={detail}
              accounts={accounts.ok ? accounts.data : []}
              fiscalYears={years.ok ? years.data : []}
              canManage={canManage}
            />
          </div>
          <div data-slot="shift" className="pt-4">
            <SeasonPackShift
              locale={localeValue}
              pack={detail}
              shiftTemplates={shifts.ok ? shifts.data : []}
              employees={employees.ok ? employees.data : []}
              canManage={canManage}
            />
          </div>
        </TabbedEntityCard>
      </div>
    </AppShell>
  );
}
