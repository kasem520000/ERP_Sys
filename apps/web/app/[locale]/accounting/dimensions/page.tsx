/**
 * /{locale}/accounting/dimensions — THE ANALYTIC-DIMENSIONS ADMIN
 * (PHASE-053 W-63 — T-13, A-01/D-05; gated on the W-52-seeded
 * accounting.dimensions.manage key): the definitions register (the
 * audited-configuration lifecycle — deactivation, never deletion) +
 * THE INV-038 CONFIGURATION SURFACE (the per-account
 * required-dimensions the posting engine enforces at its 6c
 * verification).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AccountingDimensionsAdmin } from "../../../../components/accounting-dimensions-admin";
import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type {
  AccountRow,
  CurrentSession,
  DimensionDefinitionAdminRow,
} from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function DimensionsAdminPage({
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

  const [definitions, accounts, session] = await Promise.all([
    fetchApi<readonly DimensionDefinitionAdminRow[]>("accounting/dimensions"),
    fetchApi<readonly AccountRow[]>("accounting/accounts"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if (
    (!definitions.ok && definitions.status === 401) ||
    (!accounts.ok && accounts.status === 401) ||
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
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <AccountingDimensionsAdmin
        locale={localeValue}
        initialDefinitions={definitions.data}
        definitionsError={null}
        initialAccounts={accounts.ok ? accounts.data : null}
        accountsError={accounts.ok ? null : accounts.error}
        canAct={permissions.includes("accounting.dimensions.manage")}
      />
    );
  }

  return (
    <AppShell
      locale={localeValue}
      pagePath="accounting/dimensions"
      title={d.accountingDimensionsTitle}
    >
      {content}
    </AppShell>
  );
}
