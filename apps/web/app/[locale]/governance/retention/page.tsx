/**
 * /{locale}/governance/retention — the Retention screen's server page (PHASE-058
 * W-147 — T-14, D-21, dated 2026-12-09): the register read + the session
 * read ride the BFF; a 401 redirects to login; a 403 renders the honest
 * forbidden ErrorState; the permission flag derives from the session's
 * own permission set (the seeded matrix row `governance.retention`).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { RetentionBoard } from "../../../../components/retention-board";
import { AppShell } from "../../../../components/app-shell";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession, RetentionPolicyRowView } from "../../../../lib/api-types";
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
  const [policiesResult, session] = await Promise.all([
    fetchApi<readonly RetentionPolicyRowView[]>("governance/retention"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if ((!policiesResult.ok && policiesResult.status === 401) || (!session.ok && session.status === 401)) {
    redirect(`/${locale}/login`);
  }
  const policies = policiesResult.ok ? policiesResult.data : [];
  const policiesError = policiesResult.ok
    ? null
    : localizedApiError(d, policiesResult.error, policiesResult.retryAfterSeconds);

  let content: JSX.Element;
  if (!policiesResult.ok && (policiesResult.status === 403 || policiesResult.error.code === "FORBIDDEN")) {
    content = <ErrorState title={d.errorsForbidden} />;
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <RetentionBoard
        locale={localeValue}
        initialPolicies={policies}
        policiesError={policiesError}
        canManage={permissions.includes("governance.retention")}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="governance/retention" title={d.retentionTitle}>
      {content}
    </AppShell>
  );
}
