/**
 * /{locale}/pricing/agreements — the price-agreements console
 * (PHASE-060 T-07, MASTER-PLAN D-08): the contract price register + THE
 * RESOLUTION PRECEDENCE ENGINE's probe (the full trace — every layer's
 * candidate + rejection). Rides the `pricing.agreements` permission +
 * the `crm.depth` feature gate — 403 renders the forbidden state; the
 * supporting pools (partners, items, tiers) degrade to empty.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { PricingAgreementsConsole } from "../../../../components/pricing-agreements";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type {
  ItemRow,
  PartnerRow,
  PriceAgreementWireRow,
} from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

const PAGE_LIMIT = 200;

export default async function PricingAgreementsPage({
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

  const [agreements, partners, items, tiers] = await Promise.all([
    fetchApi<readonly PriceAgreementWireRow[]>(`pricing/agreements?limit=${PAGE_LIMIT}`),
    fetchApi<readonly PartnerRow[]>(`partners/partners?limit=${PAGE_LIMIT}`).catch(() => ({
      ok: true as const,
      status: 200 as number,
      data: [] as readonly PartnerRow[],
    })),
    fetchApi<readonly ItemRow[]>(`items/items?limit=${PAGE_LIMIT}`).catch(() => ({
      ok: true as const,
      status: 200 as number,
      data: [] as readonly ItemRow[],
    })),
    fetchApi<readonly { id: string; code: string; name: string }[]>("distribution/tiers").catch(() => ({
      ok: true as const,
      status: 200 as number,
      data: [] as readonly { id: string; code: string; name: string }[],
    })),
  ]);

  if (!agreements.ok && agreements.status === 401) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!agreements.ok) {
    const forbidden = agreements.status === 403 || agreements.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, agreements.error, agreements.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    content = (
      <PricingAgreementsConsole
        locale={localeValue}
        initialRows={agreements.data}
        partners={partners.ok ? partners.data : []}
        items={items.ok ? items.data : []}
        tiers={tiers.ok ? tiers.data : []}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="pricing/agreements" title={d.pricingAgreementTitle}>
      {content}
    </AppShell>
  );
}
