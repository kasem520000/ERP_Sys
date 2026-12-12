/**
 * /{locale}/sales/forecasts — the sales-forecast console (PHASE-060
 * W-185 — T-12, MASTER-PLAN D-13): the current forecast read (the
 * weighted pipeline — INV-043's shared derivation — BESIDE the
 * trailing-closed-months history baseline) + the per-period snapshot
 * register (the 0202 append-only table). Rides the `sales.forecasts`
 * permission + the `crm.depth` feature gate — 403 renders the forbidden
 * state.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { SalesForecastsConsole } from "../../../../components/sales-forecasts";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type {
  CurrentForecastWire,
  ForecastSnapshotWireRow,
} from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function SalesForecastsPage({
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

  // The current forecast read is the primary (the register rides the same
  // rows); both reads degrade to the honest error states, never a blank.
  const [current, snapshots] = await Promise.all([
    fetchApi<CurrentForecastWire>("sales/forecasts/current"),
    fetchApi<readonly ForecastSnapshotWireRow[]>("sales/forecasts?limit=100"),
  ]);

  if (!current.ok && current.status === 401) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!current.ok) {
    const forbidden = current.status === 403 || current.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, current.error, current.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else if (!snapshots.ok) {
    const forbidden = snapshots.status === 403 || snapshots.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, snapshots.error, snapshots.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    content = (
      <SalesForecastsConsole
        locale={localeValue}
        currency="SAR"
        initialCurrent={current.data}
        initialSnapshots={snapshots.data}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="sales/forecasts" title={d.salesForecastTitle}>
      {content}
    </AppShell>
  );
}
