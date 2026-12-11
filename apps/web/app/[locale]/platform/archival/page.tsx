/**
 * PHASE-059 (W-167 — T-15, CR-29/PL-17/TB-33) — /{locale}/platform/archival
 * (platform ops): THE COLD-STORAGE ARCHIVAL CONSOLE — the operator's
 * board over the 0194 policy register for ONE operated tenant (picked
 * through the ?tenant= query param): the job register page (the ladder
 * with the artifact discipline — URI + SHA-256 + row count), the
 * policy create (the entity class from the documented export catalog +
 * the retention years; the cutoff derived at the DB's own clock), the
 * cancel act, the sealed artifact's download presign, and the
 * restore-note act (recorded against a byte-verified artifact only).
 * THE ARCHIVAL LAW carried visibly: the cold archive is an ADDITIONAL
 * copy — nothing here deletes (the INV-042 discipline).
 * Permission-gated on platform.archival (the 0060 law: platform_admin
 * only); the nav row carries the platform.ops_console feature key (the
 * W-159 precedent's documented divergence).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { ArchivalConsoleBoard, type ArchivalJobWire } from "../../../../components/archival-console-board";
import { InfoNotice } from "../../../../components/notices";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { ConsoleTenantSummary } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function PlatformArchivalPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<JSX.Element> {
  const { locale } = await params;
  if (!isLocale(locale)) {
    notFound();
  }
  const localeValue = locale as Locale;
  const d = getDictionary(localeValue);

  await requireSessionToken(localeValue);

  // The operated tenant (the ?tenant= picker; the console's own tenant
  // list read — the platform tenants board the operator already owns).
  const query = await searchParams;
  const rawTenant = query.tenant;
  const tenantId = typeof rawTenant === "string" ? rawTenant.trim() : "";

  const tenants = await fetchApi<readonly ConsoleTenantSummary[]>("platform/tenants?limit=200");
  if (!tenants.ok && tenants.status === 401) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!tenants.ok) {
    const forbidden = tenants.status === 403 || tenants.error.code === "FORBIDDEN";
    content = forbidden ? (
      <InfoNotice>{d.platformNoAccess}</InfoNotice>
    ) : (
      <ErrorState
        title={localizedApiError(d, tenants.error, tenants.retryAfterSeconds)}
        retry={<RetryButton label={d.retryLabel} />}
      />
    );
  } else if (tenantId === "") {
    // The honest empty pick: the tenant list to choose from (each row a
    // link into the operated board — the platform console's own law:
    // the acts are per-tenant, the pick is explicit, never implicit).
    const rows = tenants.data.filter((tenant) => !tenant.isPlatformTenant);
    content = (
      <div className="flex flex-col gap-4">
        <p lang={localeValue} className="max-w-3xl text-sm text-gray-600">
          {d.archivalConsoleSubtitle}
        </p>
        <ul className="flex max-h-96 flex-col gap-2 overflow-y-auto">
          {rows.length === 0 ? (
            <li className="text-sm text-muted-foreground">{d.archivalConsoleEmpty}</li>
          ) : (
            rows.map((tenant) => (
              <li key={tenant.id}>
                <a
                  className="block rounded-md border border-subtle bg-surface-card p-3 text-sm hover:bg-surface-sunken"
                  href={`/${locale}/platform/archival?tenant=${encodeURIComponent(tenant.id)}`}
                >
                  <span className="font-medium">{tenant.name}</span>
                  <span className="block text-xs text-muted-foreground" dir="ltr">
                    {tenant.id}
                  </span>
                </a>
              </li>
            ))
          )}
        </ul>
      </div>
    );
  } else {
    const jobs = await fetchApi<{ rows: readonly ArchivalJobWire[] }>(
      `platform/archival/jobs/${encodeURIComponent(tenantId)}`,
    );
    if (!jobs.ok) {
      const forbidden = jobs.status === 403 || jobs.error.code === "FORBIDDEN";
      content = forbidden ? (
        <InfoNotice>{d.platformNoAccess}</InfoNotice>
      ) : (
        <ErrorState
          title={localizedApiError(d, jobs.error, jobs.retryAfterSeconds)}
          retry={<RetryButton label={d.retryLabel} />}
        />
      );
    } else {
      const operated = tenants.data.find((tenant) => tenant.id === tenantId);
      const tenantName = operated?.name ?? tenantId;
      content = (
        <div className="flex flex-col gap-4">
          <p lang={localeValue} className="max-w-3xl text-sm text-gray-600">
            {d.archivalConsoleSubtitle}
          </p>
          <ArchivalConsoleBoard
            locale={localeValue}
            tenantId={tenantId}
            tenantName={tenantName}
            jobs={jobs.data.rows}
          />
        </div>
      );
    }
  }

  return (
    <AppShell locale={localeValue} pagePath="platform/archival" title={d.archivalConsoleTitle}>
      {content}
    </AppShell>
  );
}
