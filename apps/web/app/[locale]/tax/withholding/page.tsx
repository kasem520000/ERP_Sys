/**
 * /{locale}/tax/withholding — THE WITHHOLDING TAX BOARD
 * (PHASE-054 W-79 — T-14, D-16; gated on the 0152-seeded
 * tax.withholding.manage key — the whole surface is manage-gated):
 * the WHT rules register (the most-specific-wins resolution) + the
 * certificates table (G-72's evidence face). The deduction itself
 * rides the supplier-invoice posting's own seam — never here.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";
import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { WithholdingBoard } from "../../../../components/tax-withholding-board";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type {
  CurrentSession,
  WithholdingCertificateRow,
  WithholdingRuleRow,
} from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function TaxWithholdingPage({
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

  const [rules, certificates, session] = await Promise.all([
    fetchApi<readonly WithholdingRuleRow[]>("tax/withholding/rules"),
    fetchApi<readonly WithholdingCertificateRow[]>("tax/withholding/certificates"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if (
    (!rules.ok && rules.status === 401) ||
    (!certificates.ok && certificates.status === 401) ||
    (!session.ok && session.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!rules.ok) {
    const forbidden = rules.status === 403 || rules.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, rules.error, rules.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <WithholdingBoard
        locale={localeValue}
        initialRules={rules.data}
        rulesError={null}
        initialCertificates={certificates.ok ? certificates.data : null}
        certificatesError={certificates.ok ? null : certificates.error}
        canManage={permissions.includes("tax.withholding.manage")}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="tax/withholding" title={d.taxWithholdingTitle}>
      {content}
    </AppShell>
  );
}
