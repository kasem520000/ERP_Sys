/**
 * /{locale}/pricing/rules — the price-list formula-rules console
 * (PHASE-060 W-188 — T-15, MASTER-PLAN D-09): the W-181 register surface
 * (the rules CRUD over the existing price lists) + THE PREVIEW (the
 * parity law's surface — the SAME derivation the resolution engine
 * freezes into the quote/order line). Rides the `pricing.rules`
 * permission + the `crm.depth` feature gate — 403 renders the forbidden
 * state; the supporting pools (price lists, items) degrade to empty.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { PriceRulesConsole } from "../../../../components/price-rules-console";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { ItemRow, PriceListRow, PriceRuleWireRow } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

const PAGE_LIMIT = 200;

export default async function PricingRulesPage({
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

  const [rules, priceLists, items] = await Promise.all([
    fetchApi<readonly PriceRuleWireRow[]>(`pricing/rules?limit=${PAGE_LIMIT}`),
    fetchApi<readonly PriceListRow[]>(`items/price-lists?limit=${PAGE_LIMIT}`).catch(() => ({
      ok: true as const,
      status: 200 as number,
      data: [] as readonly PriceListRow[],
    })),
    fetchApi<readonly ItemRow[]>(`items/items?limit=${PAGE_LIMIT}`).catch(() => ({
      ok: true as const,
      status: 200 as number,
      data: [] as readonly ItemRow[],
    })),
  ]);

  if (!rules.ok && rules.status === 401) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!rules.ok) {
    const forbidden = rules.status === 403 || rules.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, rules.error, rules.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    content = (
      <PriceRulesConsole
        locale={localeValue}
        initialRules={rules.data}
        priceLists={priceLists.ok ? priceLists.data : []}
        items={items.ok ? items.data : []}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="pricing/rules" title={d.pricingRuleTitle}>
      {content}
    </AppShell>
  );
}
