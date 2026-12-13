/**
 * /{locale}/pos/loyalty — the loyalty admin console (PHASE-061 W-203 —
 * T-13, D-14): the programs register + the per-partner accounts + the
 * ledger drill + the adjust/suspend acts (the W-194/W-195 APIs' own web
 * plane). The registry row pos.loyalty (contracts NAV_ITEMS, the
 * SEVENTEENTH group) drives the sidebar + ⌘K. The W-187 console
 * conventions: every pool degrades to empty (a 403 renders its
 * forbidden state, never a crash; the partner picker pool degrades
 * gracefully — enrollment's floor is its own typed validation).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";
import { AppShell } from "../../../../components/app-shell";
import { PosLoyaltyConsole } from "../../../../components/pos-loyalty-console";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { LoyaltyAccountRow, LoyaltyProgramRow, PartnerRow } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function PosLoyaltyPage({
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

  const [programs, accounts, partners] = await Promise.all([
    fetchApi<readonly LoyaltyProgramRow[]>("pos/loyalty/programs?limit=200"),
    fetchApi<readonly LoyaltyAccountRow[]>("pos/loyalty/accounts?limit=200"),
    fetchApi<readonly PartnerRow[]>("partners/partners?limit=200").catch(() => ({
      ok: true as const,
      status: 200 as number,
      data: [] as readonly PartnerRow[],
    })),
  ]);
  if (!programs.ok && programs.status === 401) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!programs.ok) {
    const forbidden = programs.status === 403 || programs.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, programs.error, programs.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    content = (
      <PosLoyaltyConsole
        locale={localeValue}
        initialPrograms={programs.data}
        initialAccounts={accounts.ok ? accounts.data : []}
        partners={partners.ok ? partners.data : []}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="pos/loyalty" title={d.posLoyaltyTitle}>
      {content}
    </AppShell>
  );
}
