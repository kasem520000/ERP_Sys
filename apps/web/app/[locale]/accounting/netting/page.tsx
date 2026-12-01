/**
 * /{locale}/accounting/netting — THE PARTNER-NETTING DOCUMENT UI
 * (PHASE-053 W-63 — T-13, A-09/D-08, G-69; gated on the W-52-seeded
 * accounting.netting.manage key): the dual-role partner's AR/AP open
 * items + the pairs builder + the approval-gated lifecycle (the
 * posting's G-69 zero-sum the engine itself stamps).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AccountingNettingBoard } from "../../../../components/accounting-netting-board";
import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type {
  CurrentSession,
  NettingDocumentRow,
  PartnerRow,
} from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function NettingBoardPage({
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

  const [documents, partners, session] = await Promise.all([
    fetchApi<readonly NettingDocumentRow[]>("accounting/netting/documents"),
    // The dual-role partner picker's own source (kind BOTH — the
    // netting register's own law); a refusal here degrades to the raw
    // uuid input at the board (the group-close precedent).
    fetchApi<readonly PartnerRow[]>("partners?kind=BOTH&limit=200"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if (
    (!documents.ok && documents.status === 401) ||
    (!partners.ok && partners.status === 401) ||
    (!session.ok && session.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!documents.ok) {
    const forbidden = documents.status === 403 || documents.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, documents.error, documents.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <AccountingNettingBoard
        locale={localeValue}
        initialDocuments={documents.data}
        documentsError={null}
        initialPartners={partners.ok ? partners.data : null}
        canAct={permissions.includes("accounting.netting.manage")}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="accounting/netting" title={d.accountingNettingTitle}>
      {content}
    </AppShell>
  );
}
