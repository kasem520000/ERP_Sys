/**
 * /{locale}/governance/fraud — the Fraud screen's server page (PHASE-058
 * W-147 — T-14, D-21, dated 2026-12-09): the register read + the session
 * read ride the BFF; a 401 redirects to login; a 403 renders the honest
 * forbidden ErrorState; the permission flag derives from the session's
 * own permission set (the seeded matrix row `governance.fraud`).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { FraudBoard } from "../../../../components/fraud-board";
import { AppShell } from "../../../../components/app-shell";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession, FraudCaseRowView, FraudRuleRowView } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function Page({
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
  const [rulesResult, casesResult, session] = await Promise.all([
    fetchApi<readonly FraudRuleRowView[]>("governance/fraud/rules"),
    fetchApi<readonly FraudCaseRowView[]>("governance/fraud/cases"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if (
    (!rulesResult.ok && rulesResult.status === 401) ||
    (!casesResult.ok && casesResult.status === 401) ||
    (!session.ok && session.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }
  const boardError = !rulesResult.ok
    ? localizedApiError(d, rulesResult.error, rulesResult.retryAfterSeconds)
    : !casesResult.ok
      ? localizedApiError(d, casesResult.error, casesResult.retryAfterSeconds)
      : null;
  const forbidden =
    (!rulesResult.ok && (rulesResult.status === 403 || rulesResult.error.code === "FORBIDDEN")) ||
    (!casesResult.ok && (casesResult.status === 403 || casesResult.error.code === "FORBIDDEN"));

  let content: JSX.Element;
  if (forbidden) {
    content = <ErrorState title={d.errorsForbidden} />;
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <FraudBoard
        locale={localeValue}
        initialRules={rulesResult.ok ? rulesResult.data : []}
        initialCases={casesResult.ok ? casesResult.data : []}
        boardError={boardError}
        canManage={permissions.includes("governance.fraud")}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="governance/fraud" title={d.fraudRegTitle}>
      {content}
    </AppShell>
  );
}
