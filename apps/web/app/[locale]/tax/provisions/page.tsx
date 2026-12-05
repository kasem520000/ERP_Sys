/**
 * /{locale}/tax/provisions — THE TAX PROVISIONS BOARD
 * (PHASE-054 W-79 — T-14, D-16; gated on the 0152-seeded
 * tax.provisions.view key — the acts gate in-board on
 * tax.provisions.run): the CIT provision runs per jurisdiction
 * profile — the rate as tenant data with its source citation (the
 * D-05 rate-honesty floor), the compute act, the verify act (the
 * evidence that flips the profile to VERIFIED), and the G-71
 * balanced accrual posting. The transfer-pricing extracts ride
 * W-80's report contracts — no route yet, no surface here.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";
import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { TaxProvisionsBoard } from "../../../../components/tax-provisions-board";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession, FiscalYearRow, TaxProvisionRunRow } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function TaxProvisionsPage({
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

  const [runs, session, years] = await Promise.all([
    fetchApi<readonly TaxProvisionRunRow[]>("tax/provisions"),
    fetchApi<CurrentSession>("identity/sessions/current"),
    fetchApi<readonly FiscalYearRow[]>("accounting/fiscal-years"),
  ]);
  if (
    (!runs.ok && runs.status === 401) ||
    (!session.ok && session.status === 401) ||
    (!years.ok && years.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!runs.ok) {
    const forbidden = runs.status === 403 || runs.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, runs.error, runs.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <TaxProvisionsBoard
        locale={localeValue}
        initialRuns={runs.data}
        runsError={null}
        years={years.ok ? years.data : []}
        canAct={permissions.includes("tax.provisions.run")}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="tax/provisions" title={d.taxProvisionsTitle}>
      {content}
    </AppShell>
  );
}
