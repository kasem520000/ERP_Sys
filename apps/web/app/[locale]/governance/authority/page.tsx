/**
 * /{locale}/governance/authority — the Authority screen's server page (PHASE-058
 * W-147 — T-14, D-21, dated 2026-12-09): the register read + the session
 * read ride the BFF; a 401 redirects to login; a 403 renders the honest
 * forbidden ErrorState; the permission flag derives from the session's
 * own permission set (the seeded matrix row `governance.authority`).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AuthorityBoard } from "../../../../components/authority-board";
import { AppShell } from "../../../../components/app-shell";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession, AuthorityRuleRowView } from "../../../../lib/api-types";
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
  const [rulesResult, session] = await Promise.all([
    fetchApi<readonly AuthorityRuleRowView[]>("governance/authority/rules"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if ((!rulesResult.ok && rulesResult.status === 401) || (!session.ok && session.status === 401)) {
    redirect(`/${locale}/login`);
  }
  const rules = rulesResult.ok ? rulesResult.data : [];
  const rulesError = rulesResult.ok
    ? null
    : localizedApiError(d, rulesResult.error, rulesResult.retryAfterSeconds);

  let content: JSX.Element;
  if (!rulesResult.ok && (rulesResult.status === 403 || rulesResult.error.code === "FORBIDDEN")) {
    content = <ErrorState title={d.errorsForbidden} />;
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <AuthorityBoard
        locale={localeValue}
        initialRules={rules}
        rulesError={rulesError}
        canManage={permissions.includes("governance.authority")}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="governance/authority" title={d.authorityRegTitle}>
      {content}
    </AppShell>
  );
}
