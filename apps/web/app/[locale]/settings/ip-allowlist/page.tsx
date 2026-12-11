/**
 * /{locale}/settings/ip-allowlist — the tenant session-plane IP
 * allowlist manager (PHASE-059 W-168 — T-16, D-19): the current
 * register rendered verbatim (the exact-match law's own shape — the
 * empty list = allow-all) + the one-exact-IP-per-line editor with the
 * whole-list PUT replacement (the before/after pair audited
 * server-side). The register's read gates on the 0200-seeded
 * tenancy.ip_allowlist.manage key (the 0158 integration-admin class:
 * owner only — the allowlist is the lockout plane, hence its own key).
 * The board renders the recovery footnote (WAF_DDOS_RUNBOOK §3) — a
 * list omitting the operator's own address refuses their sessions too.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { TenantIpBoard, type TenantIpAllowlistWire } from "../../../../components/tenant-ip-board";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function TenantIpAllowlistSettingsPage({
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

  const [allowlist, session] = await Promise.all([
    fetchApi<TenantIpAllowlistWire>("tenancy/ip-allowlist"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if ((!allowlist.ok && allowlist.status === 401) || (!session.ok && session.status === 401)) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!allowlist.ok) {
    const forbidden = allowlist.status === 403 || allowlist.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.tenantIpAllowlistGateNotice
            : localizedApiError(d, allowlist.error, allowlist.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <TenantIpBoard
        locale={localeValue}
        initial={allowlist.data}
        canManage={permissions.includes("tenancy.ip_allowlist.manage")}
      />
    );
  }

  return (
    <AppShell
      locale={localeValue}
      pagePath="settings/ip-allowlist"
      title={d.tenantIpAllowlistTitle}
    >
      {content}
    </AppShell>
  );
}
