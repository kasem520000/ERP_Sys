/**
 * /{locale}/tax/equity — THE EQUITY & EPS BOARD
 * (PHASE-054 W-79 — T-14, D-16; gated on the 0152-seeded
 * tax.provisions.view key — the EPS rides the provisions keys by the
 * 0152 grant's own letter): the tenant-entered share register with
 * source evidence (REQUIRES_VERIFICATION data, never a seed) + the
 * IAS 33 basic EPS computation (the weighted-average shares + the
 * window's net income + the cleanly-omitted diluted layer).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";
import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { TaxEquityBoard } from "../../../../components/tax-equity-board";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession, EquityShareMovementRow } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function TaxEquityPage({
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

  const [movements, session] = await Promise.all([
    fetchApi<readonly EquityShareMovementRow[]>("tax/equity/share-movements"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if (
    (!movements.ok && movements.status === 401) ||
    (!session.ok && session.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!movements.ok) {
    const forbidden = movements.status === 403 || movements.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, movements.error, movements.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <TaxEquityBoard
        locale={localeValue}
        initialMovements={movements.data}
        movementsError={null}
        canAct={permissions.includes("tax.provisions.run")}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="tax/equity" title={d.taxEquityTitle}>
      {content}
    </AppShell>
  );
}
