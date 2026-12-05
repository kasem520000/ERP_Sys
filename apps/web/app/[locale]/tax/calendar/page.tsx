/**
 * /{locale}/tax/calendar — THE TAX CALENDAR BOARD
 * (PHASE-054 W-79 — T-14, D-16; gated on the 0152-seeded
 * tax.calendar.view key — the acts gate in-board on
 * tax.calendar.manage): the jurisdiction-aware obligation
 * definitions + the materialized obligations tracker (G-08) with
 * the completion states and the reminder lead days — the reminder
 * sweep itself is the server-side job (the `tax` notifications
 * category's writer).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";
import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { TaxCalendarBoard } from "../../../../components/tax-calendar-board";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession, TaxCalendarRow, TaxObligationRow } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function TaxCalendarPage({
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

  const [definitions, obligations, session] = await Promise.all([
    fetchApi<readonly TaxCalendarRow[]>("tax/calendar/definitions"),
    fetchApi<readonly TaxObligationRow[]>("tax/calendar/obligations"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if (
    (!definitions.ok && definitions.status === 401) ||
    (!obligations.ok && obligations.status === 401) ||
    (!session.ok && session.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!definitions.ok) {
    const forbidden = definitions.status === 403 || definitions.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, definitions.error, definitions.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else if (!obligations.ok) {
    const forbidden = obligations.status === 403 || obligations.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, obligations.error, obligations.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <TaxCalendarBoard
        locale={localeValue}
        initialDefinitions={definitions.data}
        definitionsError={null}
        initialObligations={obligations.data}
        obligationsError={null}
        canManage={permissions.includes("tax.calendar.manage")}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="tax/calendar" title={d.taxCalendarTitle}>
      {content}
    </AppShell>
  );
}
