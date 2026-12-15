/**
 * /{locale}/accounting/islamic-finance — THE ISLAMIC FINANCE BOARD
 * (PHASE-063 W-239 — T-09, DF-10; the registry row
 * `localization.islamic-finance`, group 8 المحاسبة — the budgets
 * adjacency beside the seasons): the murabaha/tawarruq family's own
 * management surface (the products/contracts tabs + the create/author
 * forms + the SoD-gated acts).
 *
 * THE HONEST FLOORS (the season-packs board page's own laws):
 * - THE FLAG FLOOR (fail-closed OFF): a tenant without the
 *   localization.islamic_finance family flag (or a failed entitlements
 *   read) renders the honest not-enabled state — never an error page,
 *   never half a board (the API's own RequireFeature gates stay the
 *   enforcement either way).
 * - THE PERMISSION FLOOR: the register read's own 403 (no
 *   localization.islamic-finance.manage) renders the localized
 *   forbidden state; a session with the authoring key gets the board +
 *   the authoring affordances, and a session with the SoD poster key
 *   (localization.islamic-finance.post) additionally gets the posting
 *   act's affordance — the API re-checks every act.
 * - THE PICKER DEGRADES: the create forms' account/customer reads ride
 *   their OWN permission keys; a 403 on either degrades to the
 *   manual-id inputs inside the forms (the print-studio manual run-id
 *   precedent) — never a fabricated picker, never a broken page.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { InfoNotice } from "../../../../components/notices";
import { RetryButton } from "../../../../components/retry-button";
import { IslamicFinanceBoard } from "../../../../components/islamic-finance-board";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type {
  AccountRow,
  CurrentSession,
  IslamicFinanceContractView,
  IslamicFinanceProductView,
  PartnerRow,
} from "../../../../lib/api-types";
import {
  resolveCalendarPreference,
  resolveIslamicFinanceSurface,
} from "../../../../lib/calendar-preference";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function IslamicFinancePage({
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
  const [session, products, contracts, calendar, familyFlag, accounts, customers] = await Promise.all([
    fetchApi<CurrentSession>("identity/sessions/current"),
    fetchApi<readonly IslamicFinanceProductView[]>("localization/islamic-finance/products"),
    fetchApi<readonly IslamicFinanceContractView[]>("localization/islamic-finance/contracts"),
    resolveCalendarPreference(),
    resolveIslamicFinanceSurface(),
    fetchApi<readonly AccountRow[]>("accounting/accounts"),
    fetchApi<readonly PartnerRow[]>("partners/partners?kind=CUSTOMER&limit=100"),
  ]);
  if (
    (!session.ok && session.status === 401) ||
    (!products.ok && products.status === 401) ||
    (!contracts.ok && contracts.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  // THE FLAG FLOOR — fail-closed OFF: an unflagged tenant (or a failed
  // entitlements read) renders the honest not-enabled state.
  if (!familyFlag) {
    return (
      <AppShell locale={localeValue} pagePath="accounting/islamic-finance" title={d.islamicFinanceTitle}>
        <h1 className="text-lg font-semibold text-gray-900">{d.islamicFinanceFlagOffTitle}</h1>
        <InfoNotice>{d.islamicFinanceFlagOffNote}</InfoNotice>
      </AppShell>
    );
  }

  if (!session.ok) {
    return (
      <AppShell locale={localeValue} pagePath="accounting/islamic-finance" title={d.islamicFinanceTitle}>
        <ErrorState
          title={localizedApiError(d, session.error, session.retryAfterSeconds)}
          retry={<RetryButton label={d.retryLabel} />}
        />
      </AppShell>
    );
  }

  let content: JSX.Element;
  if (!products.ok) {
    const forbidden = products.status === 403 || products.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, products.error, products.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else if (!contracts.ok) {
    const forbidden = contracts.status === 403 || contracts.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, contracts.error, contracts.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    // The picker reads' honest degrades: a 403 on either register
    // (their own permission keys) leaves the forms' manual-id inputs.
    const accountRows = accounts.ok ? accounts.data : [];
    const customerRows = customers.ok ? customers.data : [];
    const permissions = session.data.permissions;
    content = (
      <IslamicFinanceBoard
        locale={localeValue}
        initialProducts={products.data}
        initialContracts={contracts.data}
        calendar={calendar}
        canManage={permissions.includes("localization.islamic-finance.manage")}
        canPost={permissions.includes("localization.islamic-finance.post")}
        sessionUserId={session.data.user.id}
        accounts={accountRows}
        customers={customerRows}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="accounting/islamic-finance" title={d.islamicFinanceTitle}>
      {content}
    </AppShell>
  );
}
