/**
 * /{locale}/tax/zatca — THE ZATCA PHASE-2 DASHBOARD
 * (PHASE-054 W-79 — T-15, D-16; gated on the 0152-seeded
 * tax.zatca.submit key — the CSID section additionally degrades on
 * tax.zatca.manage, both owner-only by the 0152 role grants): the
 * clearance/reporting submissions pipeline with the structured
 * rejection triage + the resubmission chaining + the CSID
 * certificate lifecycle (the recorded-enrollment surface under the
 * GATE law). The live submission refuses with the explicit
 * UNVERIFIED error while the regime stays unverified — rendered
 * through the dedicated typed-refusal sentence.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";
import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { TaxZatcaDashboard } from "../../../../components/tax-zatca-dashboard";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession, ZatcaCsidRow, ZatcaSubmissionRow } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function TaxZatcaPage({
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

  const [submissions, csids, session] = await Promise.all([
    fetchApi<readonly ZatcaSubmissionRow[]>("tax/zatca/submissions"),
    fetchApi<readonly ZatcaCsidRow[]>("tax/zatca/csid"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if (
    (!submissions.ok && submissions.status === 401) ||
    (!session.ok && session.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!submissions.ok) {
    const forbidden = submissions.status === 403 || submissions.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, submissions.error, submissions.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <TaxZatcaDashboard
        locale={localeValue}
        initialSubmissions={submissions.data}
        submissionsError={null}
        initialCsids={csids.ok ? csids.data : null}
        csidsError={csids.ok ? null : csids.error}
        canSubmit={permissions.includes("tax.zatca.submit")}
        canManage={permissions.includes("tax.zatca.manage")}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="tax/zatca" title={d.taxZatcaTitle}>
      {content}
    </AppShell>
  );
}
