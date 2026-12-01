/**
 * /{locale}/treasury/position — THE DAILY CASH-POSITION BOARD
 * (PHASE-053 W-63 — T-14, T-02/D-11; gated on the W-52-seeded
 * treasury.position.view key): the per-account drill-down with the
 * per-currency posted balances + the pending planes + the AR/AP
 * open-items face (the W-59 route's own web half).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { TreasuryPositionBoard } from "../../../../components/treasury-position-board";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CashPositionView } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function PositionBoardPage({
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

  const today = new Date().toISOString().slice(0, 10);
  const position = await fetchApi<CashPositionView>(`treasury/cash-position?asOf=${today}`);
  if (!position.ok && position.status === 401) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!position.ok) {
    const forbidden = position.status === 403 || position.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, position.error, position.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    content = (
      <TreasuryPositionBoard
        locale={localeValue}
        initialPosition={position.data}
        positionError={null}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="treasury/position" title={d.treasuryPositionTitle}>
      {content}
    </AppShell>
  );
}
