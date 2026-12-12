/**
 * /{locale}/sales/targets — the sales-targets console (PHASE-060 T-05,
 * MASTER-PLAN D-05): the period's target register paired with the
 * vs-actual read (the 057 dataset law — the API executes the governed
 * dataset; the rows render verbatim). Rides the `sales.targets`
 * permission + the `crm.depth` feature gate — 403 renders the forbidden
 * state; the supporting pools (users, territories) degrade to empty.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { SalesTargetsConsole } from "../../../../components/sales-targets";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type {
  TargetVsActualWireRow,
  TenantUserRow,
  TerritoryWireRow,
} from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function SalesTargetsPage({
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

  // The vs-actual read is the primary (the period's current year — the
  // register rides the same rows); the dialog pools degrade gracefully.
  const year = new Date().getUTCFullYear();
  const [vsActual, users, territories] = await Promise.all([
    fetchApi<readonly TargetVsActualWireRow[]>(`sales/targets/vs-actual?year=${year}`),
    fetchApi<readonly TenantUserRow[]>("identity/users").catch(() => ({
      ok: true as const,
      status: 200 as number,
      data: [] as readonly TenantUserRow[],
    })),
    fetchApi<readonly TerritoryWireRow[]>("sales/territories").catch(() => ({
      ok: true as const,
      status: 200 as number,
      data: [] as readonly TerritoryWireRow[],
    })),
  ]);

  if (!vsActual.ok && vsActual.status === 401) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!vsActual.ok) {
    const forbidden = vsActual.status === 403 || vsActual.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, vsActual.error, vsActual.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    content = (
      <SalesTargetsConsole
        locale={localeValue}
        initialVsActual={vsActual.data}
        users={users.ok ? users.data : []}
        territories={territories.ok ? territories.data : []}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="sales/targets" title={d.salesTargetTitle}>
      {content}
    </AppShell>
  );
}
