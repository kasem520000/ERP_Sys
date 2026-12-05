/**
 * /{locale}/tax/eta — THE EGYPT ETA MIRROR BOARD
 * (PHASE-054 W-79 — T-15, D-16; gated on the 0152-seeded
 * tax.eta.manage key — owner-only): the submission pipeline over the
 * 0150 eta_submissions MIRROR register (SUBMITTED → ACCEPTED with
 * the structured rejection triage + the resubmission chaining). The
 * documented stub refuses live submission until the verification
 * log's ETA rows turn VERIFIED — the gate note renders on the
 * board, the refusal through the dedicated typed sentence.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";
import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { TaxEtaBoard } from "../../../../components/tax-eta-board";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession, EtaSubmissionRow } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function TaxEtaPage({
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

  const [submissions, session] = await Promise.all([
    fetchApi<readonly EtaSubmissionRow[]>("tax/eta/submissions"),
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
      <TaxEtaBoard
        locale={localeValue}
        initialSubmissions={submissions.data}
        submissionsError={null}
        canManage={permissions.includes("tax.eta.manage")}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="tax/eta" title={d.taxEtaTitle}>
      {content}
    </AppShell>
  );
}
