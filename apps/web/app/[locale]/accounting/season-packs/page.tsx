/**
 * /{locale}/accounting/season-packs — THE SEASON PACKS BOARD (PHASE-063
 * W-236 — T-06, DF-02; the registry row `localization.seasons`, group 8
 * المحاسبة — the budgets adjacency): the seasonal register's own
 * management surface (the pack list + the frozen lifecycle acts + the
 * create editor with the Umm al-Qura season-windows readout).
 *
 * THE HONEST FLOORS:
 * - THE FLAG FLOOR (fail-closed OFF — the resolveTafqeetSurface
 *   precedent): a tenant without the localization.seasons family flag
 *   (or a failed entitlements read) renders the honest not-enabled
 *   state — never an error page, never half a board (the API's own
 *   RequireFeature gates stay the enforcement either way).
 * - THE PERMISSION FLOOR: the register read's own 403 (no
 *   localization.seasons.manage) renders the localized forbidden
 *   state; a session with the key gets the board + the write
 *   affordances (the API re-checks every act).
 * - THE PICKER DEGRADES: the create form's account/shift-template
 *   reads ride their OWN permission keys; a 403 on either degrades to
 *   the manual-id input inside the form (the print-studio manual
 *   run-id precedent) — never a fabricated picker, never a broken
 *   page.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { InfoNotice } from "../../../../components/notices";
import { RetryButton } from "../../../../components/retry-button";
import { SeasonPacksBoard } from "../../../../components/season-packs-board";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { AccountRow, CurrentSession, HrShiftRow, SeasonPackView } from "../../../../lib/api-types";
import {
  resolveCalendarPreference,
  resolveSeasonsSurface,
} from "../../../../lib/calendar-preference";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function SeasonPacksPage({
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
  const [session, packs, calendar, seasonsFlag, accounts, shifts] = await Promise.all([
    fetchApi<CurrentSession>("identity/sessions/current"),
    fetchApi<readonly SeasonPackView[]>("localization/season-packs"),
    resolveCalendarPreference(),
    resolveSeasonsSurface(),
    fetchApi<readonly AccountRow[]>("accounting/accounts"),
    fetchApi<readonly HrShiftRow[]>("hr/shifts?active=true"),
  ]);
  if (
    (!session.ok && session.status === 401) ||
    (!packs.ok && packs.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  // THE FLAG FLOOR — fail-closed OFF: an unflagged tenant (or a failed
  // entitlements read) renders the honest not-enabled state.
  if (!seasonsFlag) {
    return (
      <AppShell locale={localeValue} pagePath="accounting/season-packs" title={d.seasonPacksTitle}>
        <h1 className="text-lg font-semibold text-gray-900">{d.seasonPacksFlagOffTitle}</h1>
        <InfoNotice>{d.seasonPacksFlagOffNote}</InfoNotice>
      </AppShell>
    );
  }

  if (!session.ok) {
    return (
      <AppShell locale={localeValue} pagePath="accounting/season-packs" title={d.seasonPacksTitle}>
        <ErrorState
          title={localizedApiError(d, session.error, session.retryAfterSeconds)}
          retry={<RetryButton label={d.retryLabel} />}
        />
      </AppShell>
    );
  }

  let content: JSX.Element;
  if (!packs.ok) {
    const forbidden = packs.status === 403 || packs.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, packs.error, packs.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    // The picker reads' honest degrades: a 403 on either register
    // (their own permission keys) leaves the form's manual-id inputs.
    const accountRows = accounts.ok ? accounts.data : [];
    const shiftRows = shifts.ok ? shifts.data : [];
    content = (
      <SeasonPacksBoard
        locale={localeValue}
        initialPacks={packs.data}
        calendar={calendar}
        canManage={session.data.permissions.includes("localization.seasons.manage")}
        accounts={accountRows}
        shiftTemplates={shiftRows}
        sessionUserId={session.data.user.id}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="accounting/season-packs" title={d.seasonPacksTitle}>
      {content}
    </AppShell>
  );
}
