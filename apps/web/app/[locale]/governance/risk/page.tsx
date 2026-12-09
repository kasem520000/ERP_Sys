/**
 * /{locale}/governance/risk — the Risk screen's server page (PHASE-058
 * W-147 — T-14, D-21, dated 2026-12-09): the register read + the session
 * read ride the BFF; a 401 redirects to login; a 403 renders the honest
 * forbidden ErrorState; the permission flag derives from the session's
 * own permission set (the seeded matrix row `governance.risk`).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { RiskBoard } from "../../../../components/risk-board";
import { AppShell } from "../../../../components/app-shell";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession, RiskEntryRowView } from "../../../../lib/api-types";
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
  const [entriesResult, session] = await Promise.all([
    fetchApi<readonly RiskEntryRowView[]>("governance/risk"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if ((!entriesResult.ok && entriesResult.status === 401) || (!session.ok && session.status === 401)) {
    redirect(`/${locale}/login`);
  }
  const entries = entriesResult.ok ? entriesResult.data : [];
  const entriesError = entriesResult.ok
    ? null
    : localizedApiError(d, entriesResult.error, entriesResult.retryAfterSeconds);

  let content: JSX.Element;
  if (!entriesResult.ok && (entriesResult.status === 403 || entriesResult.error.code === "FORBIDDEN")) {
    content = <ErrorState title={d.errorsForbidden} />;
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <RiskBoard
        locale={localeValue}
        initialEntries={entries}
        entriesError={entriesError}
        canManage={permissions.includes("governance.risk")}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="governance/risk" title={d.riskRegTitle}>
      {content}
    </AppShell>
  );
}
