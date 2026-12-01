/**
 * /{locale}/treasury/vaults — THE VAULT REGISTERS (PHASE-053 W-63 —
 * T-14, T-07/T-08/D-12; gated on the W-52-seeded
 * treasury.vaults.manage key): the safes with the custody assignment
 * + the multi-currency cash boxes + the transactions' own ledger (the
 * W-60 routes' own web half). The cash-account picker rides the
 * standing treasury.accounts.view read when the session holds it —
 * the raw uuid input otherwise (the netting board's own precedent).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { TreasuryVaultsBoard } from "../../../../components/treasury-vaults-board";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type {
  CashAccountRow,
  CurrentSession,
  VaultRow,
} from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function VaultsBoardPage({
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

  const [vaults, cashAccounts, session] = await Promise.all([
    fetchApi<readonly VaultRow[]>("treasury/vaults"),
    // The transaction act's cash-account picker's own source; a refusal
    // here degrades to the raw uuid input at the board (the netting
    // partner-picker precedent).
    fetchApi<readonly CashAccountRow[]>("treasury/cash-accounts"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if (
    (!vaults.ok && vaults.status === 401) ||
    (!cashAccounts.ok && cashAccounts.status === 401) ||
    (!session.ok && session.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!vaults.ok) {
    const forbidden = vaults.status === 403 || vaults.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, vaults.error, vaults.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <TreasuryVaultsBoard
        locale={localeValue}
        initialVaults={vaults.data}
        vaultsError={null}
        initialCashAccounts={cashAccounts.ok ? cashAccounts.data : null}
        canAct={permissions.includes("treasury.vaults.manage")}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="treasury/vaults" title={d.treasuryVaultTitle}>
      {content}
    </AppShell>
  );
}
