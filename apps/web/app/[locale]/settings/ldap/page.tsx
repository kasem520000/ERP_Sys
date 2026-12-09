/**
 * /{locale}/settings/ldap — the Ldapconfigs screen's server page (PHASE-058
 * W-147 — T-14, D-21, dated 2026-12-09): the register read + the session
 * read ride the BFF; a 401 redirects to login; a 403 renders the honest
 * forbidden ErrorState; the permission flag derives from the session's
 * own permission set (the seeded matrix row `identity.ldap`).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { LdapConfigsBoard } from "../../../../components/ldap-configs-board";
import { AppShell } from "../../../../components/app-shell";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession, LdapConfigRowView } from "../../../../lib/api-types";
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
  const [configsResult, session] = await Promise.all([
    fetchApi<readonly LdapConfigRowView[]>("identity/federation/ldap"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if ((!configsResult.ok && configsResult.status === 401) || (!session.ok && session.status === 401)) {
    redirect(`/${locale}/login`);
  }
  const configs = configsResult.ok ? configsResult.data : [];
  const configsError = configsResult.ok
    ? null
    : localizedApiError(d, configsResult.error, configsResult.retryAfterSeconds);

  let content: JSX.Element;
  if (!configsResult.ok && (configsResult.status === 403 || configsResult.error.code === "FORBIDDEN")) {
    content = <ErrorState title={d.errorsForbidden} />;
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <LdapConfigsBoard
        locale={localeValue}
        initialConfigs={configs}
        configsError={configsError}
        canManage={permissions.includes("identity.ldap")}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="settings/ldap" title={d.ldapCfgTitle}>
      {content}
    </AppShell>
  );
}
