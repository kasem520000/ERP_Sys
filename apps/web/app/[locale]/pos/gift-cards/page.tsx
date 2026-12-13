/**
 * /{locale}/pos/gift-cards — the gift-card console (PHASE-061 W-203 —
 * T-13, D-14): the card register + the issue/top-up/void acts + the
 * per-card ledger drill + THE LIABILITY READ (the G-78 GL-vs-register
 * tie through the W-203 route — the same derivation the period-close
 * golden asserts, rendered verbatim). The registry row pos.gift_cards
 * (contracts NAV_ITEMS, the SEVENTEENTH group) drives the sidebar +
 * ⌘K. The W-187 console conventions: every pool degrades to empty (a
 * 403 renders its forbidden state, never a crash; the picker pools
 * degrade gracefully — the issue act's floor is its own typed
 * validation).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";
import { AppShell } from "../../../../components/app-shell";
import { PosGiftCardsConsole } from "../../../../components/pos-gift-cards-console";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type {
  CashAccountRow,
  GiftCardLiabilityTieRow,
  GiftCardRow,
  PartnerRow,
} from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function PosGiftCardsPage({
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

  const [cards, liability, partners, cashAccounts] = await Promise.all([
    fetchApi<readonly GiftCardRow[]>("pos/gift-cards/cards?limit=200"),
    fetchApi<{ liability: GiftCardLiabilityTieRow }>("pos/gift-cards/liability"),
    fetchApi<readonly PartnerRow[]>("partners/partners?limit=200").catch(() => ({
      ok: true as const,
      status: 200 as number,
      data: [] as readonly PartnerRow[],
    })),
    fetchApi<readonly CashAccountRow[]>("treasury/cash-accounts").catch(() => ({
      ok: true as const,
      status: 200 as number,
      data: [] as readonly CashAccountRow[],
    })),
  ]);
  if (!cards.ok && cards.status === 401) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!cards.ok) {
    const forbidden = cards.status === 403 || cards.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, cards.error, cards.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    content = (
      <PosGiftCardsConsole
        locale={localeValue}
        initialCards={cards.data}
        liability={liability.ok ? liability.data.liability : null}
        partners={partners.ok ? partners.data : []}
        cashAccounts={cashAccounts.ok ? cashAccounts.data : []}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="pos/gift-cards" title={d.posGiftCardsTitle}>
      {content}
    </AppShell>
  );
}
