/**
 * /{locale}/governance/contracts — the ContractObligations screen's server page (PHASE-058
 * W-147 — T-14, D-21, dated 2026-12-09): the register read + the session
 * read ride the BFF; a 401 redirects to login; a 403 renders the honest
 * forbidden ErrorState; the permission flag derives from the session's
 * own permission set (the seeded matrix row `governance.contracts`).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { ContractObligationsBoard } from "../../../../components/contract-obligations-board";
import { AppShell } from "../../../../components/app-shell";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession, ContractObligationRowView } from "../../../../lib/api-types";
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
  const [obligationsResult, session] = await Promise.all([
    fetchApi<readonly ContractObligationRowView[]>("governance/contracts"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if ((!obligationsResult.ok && obligationsResult.status === 401) || (!session.ok && session.status === 401)) {
    redirect(`/${locale}/login`);
  }
  const obligations = obligationsResult.ok ? obligationsResult.data : [];
  const obligationsError = obligationsResult.ok
    ? null
    : localizedApiError(d, obligationsResult.error, obligationsResult.retryAfterSeconds);

  let content: JSX.Element;
  if (!obligationsResult.ok && (obligationsResult.status === 403 || obligationsResult.error.code === "FORBIDDEN")) {
    content = <ErrorState title={d.errorsForbidden} />;
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <ContractObligationsBoard
        locale={localeValue}
        initialObligations={obligations}
        obligationsError={obligationsError}
        canManage={permissions.includes("governance.contracts")}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="governance/contracts" title={d.obligationTitle}>
      {content}
    </AppShell>
  );
}
