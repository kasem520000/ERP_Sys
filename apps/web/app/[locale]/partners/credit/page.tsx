/**
 * /{locale}/partners/credit — the credit-scoring console (PHASE-060 T-14,
 * MASTER-PLAN D-15): the score register (the latest append-only row per
 * partner + the 039 credit-risk profile) + the per-row compute act + the
 * history drill + the bounded sweep. Rides the `partners.credit_scoring`
 * permission + the `crm.depth` feature gate — 403 renders the forbidden
 * state; the partner-picker pool degrades to empty.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { PartnerCreditConsole } from "../../../../components/partner-credit-console";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CreditScoreRegisterWireRow, PartnerRow } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function PartnerCreditPage({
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

  // The register is the primary read; the partner picker (the compute
  // dialog's pool) degrades gracefully.
  const [register, partners] = await Promise.all([
    fetchApi<readonly CreditScoreRegisterWireRow[]>("sales/credit-scores"),
    fetchApi<readonly PartnerRow[]>("partners/partners?limit=500").catch(() => ({
      ok: true as const,
      status: 200 as number,
      data: [] as readonly PartnerRow[],
    })),
  ]);

  if (!register.ok && register.status === 401) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!register.ok) {
    const forbidden = register.status === 403 || register.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, register.error, register.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    content = (
      <PartnerCreditConsole
        locale={localeValue}
        initialRegister={register.data}
        partners={partners.ok ? partners.data : []}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="partners/credit" title={d.partnerCreditTitle}>
      {content}
    </AppShell>
  );
}
