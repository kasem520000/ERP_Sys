/**
 * /{locale}/treasury/bank-rec — the bank reconciliation wizard (requires
 * treasury.bank_reconciliation.manage on every route): statement import →
 * statements list → match workspace + aging + reconcile, plus the INV-019
 * on-demand cash check.
 *
 * PHASE-064 (W-257 — T-09): THE SUGGESTED-MATCHES AFFORDANCE'S OWN FLOOR
 * (the OCR page's fail-closed shape, applied to the EXISTING board — the
 * surface itself never changes for an unflagged tenant): the page computes
 * suggestionsEnabled from the tenant's ai.suggest family flag (the
 * entitlements read) AND the session's ai.suggestions.review permission — a
 * failed read renders the board EXACTLY as before (fail-closed OFF, never
 * an error page, never half a board; the api's own RequireFeature +
 * RequirePermissions gates stay the enforcement either way — every call
 * re-checked server-side).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { TreasuryBankRec } from "../../../../components/treasury-bank-rec";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type {
  CashAccountRow,
  CurrentSession,
  DerivedEntitlements,
  ImportAdapterRow,
  StatementRow,
} from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function TreasuryBankRecPage({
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

  const [statements, cashAccounts, adapters, session, entitlements] = await Promise.all([
    fetchApi<readonly StatementRow[]>("treasury/bank-statements"),
    fetchApi<readonly CashAccountRow[]>("treasury/cash-accounts"),
    fetchApi<readonly ImportAdapterRow[]>("treasury/import-adapters"),
    fetchApi<CurrentSession>("identity/sessions/current"),
    fetchApi<DerivedEntitlements>("tenancy/entitlements"),
  ]);
  if (!statements.ok && statements.status === 401) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!statements.ok) {
    const forbidden = statements.status === 403 || statements.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, statements.error, statements.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    // PHASE-064 (W-257 — T-09): THE FLAG + PERMISSION FLOOR — fail-closed
    // OFF: the suggestions affordance renders ONLY for a tenant carrying
    // the ai.suggest family flag AND a session carrying the
    // ai.suggestions.review key (a failed read keeps the board exactly as
    // before; the api re-checks both at every call either way).
    const suggestionsEnabled =
      entitlements.ok &&
      entitlements.data.featureKeys.includes("ai.suggest") &&
      session.ok &&
      session.data.permissions.includes("ai.suggestions.review");
    content = (
      <TreasuryBankRec
        locale={localeValue}
        cashAccounts={cashAccounts.ok ? cashAccounts.data : []}
        adapters={adapters.ok ? adapters.data : []}
        initialStatements={statements.data}
        suggestionsEnabled={suggestionsEnabled}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="treasury/bank-rec" title={d.treasuryBankRecTitle}>
      {content}
    </AppShell>
  );
}
