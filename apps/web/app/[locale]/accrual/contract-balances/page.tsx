/**
 * PHASE-068 (W-330 — T-12, D-12 — dated 2026-12-21) —
 * /${locale}/accrual/contract-balances: THE ACCRUAL & RECURRING-COMMERCE CONSOLE
 * SECTION — the AccrualContractBalancesBoard page (the referrals-page pattern: the server
 * gates the session + probes the family's own permission; the client
 * board renders the register read-only with the typed refusals
 * localized — never a half board on a 403).
 *
 * The contract asset/liability stamp register + the RPO disclosure board — the board reads the W-320…W-328 engines'
 * own figures verbatim over the existing api family routes — ZERO new
 * api routes at this web wave.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { AppShell } from "../../../../components/app-shell";
import { ErrorState } from "../../../../components/client-ui";
import { InfoNotice } from "../../../../components/notices";
import { AccrualContractBalancesBoard } from "../../../../components/accrual-contract-balances-board";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function AccrualContractBalancesBoardPage({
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

  // The permission probe (an honest 403 renders the family's no-access
  // notice, never a half board — the referrals-page precedent).
  const probe = await fetchApi<unknown>("sales/contract-balances");
  if (!probe.ok && probe.status === 401) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!probe.ok) {
    const forbidden = probe.status === 403 || probe.error.code === "FORBIDDEN";
    content = forbidden ? (
      <InfoNotice>{d.acrNoAccess}</InfoNotice>
    ) : (
      <ErrorState
        title={localizedApiError(d, probe.error, probe.retryAfterSeconds)}
        retry={<RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    content = <AccrualContractBalancesBoard locale={localeValue} />;
  }

  return (
    <AppShell locale={localeValue} pagePath="accrual/contract-balances" title={d.acrCbConsoleTitle}>
      {content}
    </AppShell>
  );
}
