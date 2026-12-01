/**
 * /{locale}/treasury/guarantees — THE BANK-GUARANTEES REGISTER
 * (PHASE-053 W-63 — T-14, T-10/D-12; gated on the W-52-seeded
 * treasury.guarantees.manage key): issue/expiry/margin tracking with
 * the expiry alerts + the release/cancel acts (the W-60 routes' own
 * web half).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { TreasuryGuaranteesBoard } from "../../../../components/treasury-guarantees-board";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession, GuaranteeRow } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function GuaranteesBoardPage({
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

  const [guarantees, session] = await Promise.all([
    fetchApi<readonly GuaranteeRow[]>("treasury/guarantees"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if (
    (!guarantees.ok && guarantees.status === 401) ||
    (!session.ok && session.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!guarantees.ok) {
    const forbidden = guarantees.status === 403 || guarantees.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, guarantees.error, guarantees.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <TreasuryGuaranteesBoard
        locale={localeValue}
        initialGuarantees={guarantees.data}
        guaranteesError={null}
        canAct={permissions.includes("treasury.guarantees.manage")}
      />
    );
  }

  return (
    <AppShell
      locale={localeValue}
      pagePath="treasury/guarantees"
      title={d.treasuryGuaranteeTitle}
    >
      {content}
    </AppShell>
  );
}
