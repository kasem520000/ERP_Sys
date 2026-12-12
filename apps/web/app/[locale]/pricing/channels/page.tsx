/**
 * /{locale}/pricing/channels — the sales-channel registry console
 * (PHASE-060 T-09, MASTER-PLAN D-10): the governed channel register — the
 * immutable URL-safe code (the registry key the bound documents' id axis
 * never moves under), the bilingual names, the per-channel price-list
 * link (the channel-price layer D-08's ladder reads), the active/inactive
 * lifecycle (the deactivated channel refuses NEW document bindings).
 * Rides the 0206-seeded `sales.channels` permission + the `crm.depth`
 * feature gate — 403 renders the forbidden state; the price-lists pool
 * degrades to empty.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { SalesChannelsConsole } from "../../../../components/sales-channels";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { PriceListRow, SalesChannelWireRow } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

const PAGE_LIMIT = 200;

export default async function SalesChannelsPage({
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

  const [channels, priceLists] = await Promise.all([
    fetchApi<readonly SalesChannelWireRow[]>(`sales/channels?limit=${PAGE_LIMIT}`),
    fetchApi<readonly PriceListRow[]>("items/price-lists?kind=SALE").catch(() => ({
      ok: true as const,
      status: 200 as number,
      data: [] as readonly PriceListRow[],
    })),
  ]);

  if (!channels.ok && channels.status === 401) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!channels.ok) {
    const forbidden = channels.status === 403 || channels.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, channels.error, channels.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    content = (
      <SalesChannelsConsole
        locale={localeValue}
        initialRows={channels.data}
        priceLists={priceLists.ok ? priceLists.data : []}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="pricing/channels" title={d.salesChannelTitle}>
      {content}
    </AppShell>
  );
}
