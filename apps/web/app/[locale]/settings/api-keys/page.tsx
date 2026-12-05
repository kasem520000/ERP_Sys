/**
 * /{locale}/settings/api-keys — the API-key manager (PHASE-055 W-91 —
 * T-11, D-15): the register listing (the DATA-SLOT law — the rows render
 * VERBATIM, zero client-side recomputation) + the issue dialog with the
 * show-once reveal + the rotation pair + the revocation + the scope
 * picker (the issuing principal's own set — D-07's privilege floor) + the
 * allowlist editor (the exact-match law) + the usage panel (the W-85
 * counters' own read). The page's register read gates on api.keys.manage
 * (the 0158-seeded matrix row, the W-84 namespace law); the in-screen acts
 * gate on their own keys via the session-derived flags
 * (api.keys.rotate · api.scopes.manage · api.allowlists.manage ·
 * api.usage.view).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { ApiKeysBoard } from "../../../../components/api-keys-board";
import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { ApiKeyRegisterRow, CurrentSession } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function ApiKeysSettingsPage({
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

  const [keys, session] = await Promise.all([
    fetchApi<readonly ApiKeyRegisterRow[]>("platform/api-keys"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if ((!keys.ok && keys.status === 401) || (!session.ok && session.status === 401)) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!keys.ok) {
    const forbidden = keys.status === 403 || keys.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, keys.error, keys.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <ApiKeysBoard
        locale={localeValue}
        initialKeys={keys.data}
        keysError={null}
        canManage={permissions.includes("api.keys.manage")}
        canRotate={permissions.includes("api.keys.rotate")}
        canManageScopes={permissions.includes("api.scopes.manage")}
        canManageAllowlists={permissions.includes("api.allowlists.manage")}
        canViewUsage={permissions.includes("api.usage.view")}
        sessionPermissions={permissions}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="settings/api-keys" title={d.apiKeysSettingsTitle}>
      {content}
    </AppShell>
  );
}
