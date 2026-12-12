/**
 * /{locale}/sales/territories — the territories console (PHASE-060 T-05,
 * MASTER-PLAN D-06): the geographic/rule tree + the partner/rep
 * assignment windows with THE OVERLAP LAW (the service's clear error
 * rendered at the notice plane). Rides the `sales.territories`
 * permission + the `crm.depth` feature gate — 403 renders the
 * forbidden state; the supporting pools (partners, users) degrade to
 * empty.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { SalesTerritoriesConsole } from "../../../../components/sales-territories";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { PartnerRow, TenantUserRow, TerritoryWireRow } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function SalesTerritoriesPage({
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

  const [territories, partners, users] = await Promise.all([
    fetchApi<readonly TerritoryWireRow[]>("sales/territories"),
    fetchApi<readonly PartnerRow[]>("partners/partners?limit=200").catch(() => ({
      ok: true as const,
      status: 200 as number,
      data: [] as readonly PartnerRow[],
    })),
    fetchApi<readonly TenantUserRow[]>("identity/users").catch(() => ({
      ok: true as const,
      status: 200 as number,
      data: [] as readonly TenantUserRow[],
    })),
  ]);

  if (!territories.ok && territories.status === 401) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!territories.ok) {
    const forbidden = territories.status === 403 || territories.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, territories.error, territories.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    content = (
      <SalesTerritoriesConsole
        locale={localeValue}
        initialTerritories={territories.data}
        partners={partners.ok ? partners.data : []}
        users={users.ok ? users.data : []}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="sales/territories" title={d.salesTerritoryTitle}>
      {content}
    </AppShell>
  );
}
