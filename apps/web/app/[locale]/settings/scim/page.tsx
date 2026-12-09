/**
 * /{locale}/settings/scim — the ScimTokens screen's server page (PHASE-058
 * W-147 — T-14, D-21, dated 2026-12-09): the register read + the session
 * read ride the BFF; a 401 redirects to login; a 403 renders the honest
 * forbidden ErrorState; the permission flag derives from the session's
 * own permission set (the seeded matrix row `identity.scim`).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { ScimTokensBoard } from "../../../../components/scim-tokens-board";
import { AppShell } from "../../../../components/app-shell";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession, ScimTokenRowView } from "../../../../lib/api-types";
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
  const [tokensResult, session] = await Promise.all([
    fetchApi<{ tokens: readonly ScimTokenRowView[] }>("identity/federation/scim/tokens"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if ((!tokensResult.ok && tokensResult.status === 401) || (!session.ok && session.status === 401)) {
    redirect(`/${locale}/login`);
  }
  const tokens = tokensResult.ok ? tokensResult.data.tokens : [];
  const tokensError = tokensResult.ok
    ? null
    : localizedApiError(d, tokensResult.error, tokensResult.retryAfterSeconds);

  let content: JSX.Element;
  if (!tokensResult.ok && (tokensResult.status === 403 || tokensResult.error.code === "FORBIDDEN")) {
    content = <ErrorState title={d.errorsForbidden} />;
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <ScimTokensBoard
        locale={localeValue}
        initialTokens={tokens}
        tokensError={tokensError}
        canManage={permissions.includes("identity.scim")}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="settings/scim" title={d.scimTokTitle}>
      {content}
    </AppShell>
  );
}
