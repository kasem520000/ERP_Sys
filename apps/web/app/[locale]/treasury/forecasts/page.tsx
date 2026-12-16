/**
 * /{locale}/treasury/forecasts — THE CASH-FLOW FORECAST BOARD
 * (PHASE-053 W-63 — T-14, A-08/D-11; gated on the W-52-seeded
 * treasury.forecasts.manage key): the DRAFT working documents +
 * THE FREEZE + THE VARIANCE (the W-59 routes' own web half).
 *
 * PHASE-064 (W-259 — T-11): THE CASH-FLOW PREDICTION ADJACENCY — the
 * ADVISORY panel beneath the board (the history-calibrated
 * three-scenario projection; never a posting, never a commitment);
 * riding the SAME fail-closed floor: the tenant's ai.suggest family
 * flag + the session's forecasts key (a failed read keeps the page
 * exactly as before; the api re-checks both at every call either
 * way).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { TreasuryForecastsBoard } from "../../../../components/treasury-forecasts-board";
import { CashFlowPredictionPanel } from "../../../../components/cash-flow-prediction-panel";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession, DerivedEntitlements, ForecastRow } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function ForecastsBoardPage({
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

  const [documents, session, entitlements] = await Promise.all([
    fetchApi<readonly ForecastRow[]>("treasury/forecasts"),
    fetchApi<CurrentSession>("identity/sessions/current"),
    // PHASE-064 (W-259): the prediction panel's own floor — the
    // entitlements read degrades the panel OFF (fail-closed).
    fetchApi<DerivedEntitlements>("tenancy/entitlements"),
  ]);
  if (
    (!documents.ok && documents.status === 401) ||
    (!session.ok && session.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!documents.ok) {
    const forbidden = documents.status === 403 || documents.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, documents.error, documents.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    // PHASE-064 (W-259 — T-11): the ADVISORY prediction panel's floor —
    // the ai.suggest family flag + the forecasts key (fail-closed OFF
    // on a failed read; the api re-checks both at every call either way).
    const predictionEnabled =
      entitlements.ok &&
      entitlements.data.featureKeys.includes("ai.suggest") &&
      permissions.includes("treasury.forecasts.manage");
    content = (
      <div className="flex flex-col gap-4">
        <TreasuryForecastsBoard
          locale={localeValue}
          initialDocuments={documents.data}
          documentsError={null}
          canAct={permissions.includes("treasury.forecasts.manage")}
        />
        {predictionEnabled && <CashFlowPredictionPanel locale={localeValue} />}
      </div>
    );
  }

  return (
    <AppShell
      locale={localeValue}
      pagePath="treasury/forecasts"
      title={d.treasuryForecastTitle}
    >
      {content}
    </AppShell>
  );
}
