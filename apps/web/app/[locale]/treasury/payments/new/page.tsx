/**
 * /{locale}/treasury/payments/new — the money-out transaction entry
 * (transaction-entry archetype; requires purchasing.payments.create):
 * mirror of the receipt form with the AP allocation panel (supplier open
 * items). Saving creates the DRAFT then PUTs the allocations.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../../components/client-ui";

import { AppShell } from "../../../../../components/app-shell";
import { RetryButton } from "../../../../../components/retry-button";
import { TreasuryDocForm } from "../../../../../components/treasury-doc-form";
import { getDictionary, isLocale, type Locale } from "../../../../../i18n/dictionaries";
import type {
  CashAccountRow,
  CurrentSession,
  DerivedEntitlements,
  PartnerRow,
  TenantProfile,
} from "../../../../../lib/api-types";
import { localizedApiError } from "../../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../../lib/server-api";

export default async function NewPaymentPage({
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

  const [cashAccounts, partners, profile, session, entitlements] = await Promise.all([
    fetchApi<readonly CashAccountRow[]>("treasury/cash-accounts"),
    fetchApi<readonly PartnerRow[]>("partners/partners?limit=100"),
    fetchApi<TenantProfile>("tenancy/profile"),
    // PHASE-064 (W-262 — T-14): the voice-assist plane's own floor — the session + entitlements reads degrade the mic OFF (the fail-closed law; the api re-checks both at every call).
    fetchApi<CurrentSession>("identity/sessions/current"),
    fetchApi<DerivedEntitlements>("tenancy/entitlements"),
  ]);
  if (
    (!cashAccounts.ok && cashAccounts.status === 401) ||
    (!partners.ok && partners.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!cashAccounts.ok) {
    const forbidden = cashAccounts.status === 403 || cashAccounts.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, cashAccounts.error, cashAccounts.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    // PHASE-064 (W-262 — T-14, D-13): THE VOICE FLOOR — fail-closed OFF: the mic renders only for an ai.suggest-flagged tenant + the quick payment form's own key (the triple gate's first two legs; the third rides the service's pre-call gate).
    const permissions = session.ok ? session.data.permissions : [];
    const voiceAssistEnabled =
      entitlements.ok &&
      entitlements.data.featureKeys.includes("ai.suggest") &&
      permissions.includes("purchasing.payments.create");
    content = (
      <TreasuryDocForm
        locale={localeValue}
        kind="payments"
        side="AP"
        baseCurrency={profile.ok ? profile.data.baseCurrency : ""}
        cashAccounts={cashAccounts.data}
        partners={partners.ok ? partners.data : []}
        voiceAssistEnabled={voiceAssistEnabled}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="treasury/payments/new" title={d.treasuryPaymentsNew}>
      {content}
    </AppShell>
  );
}
