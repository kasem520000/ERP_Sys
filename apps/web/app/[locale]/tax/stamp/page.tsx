/**
 * /{locale}/tax/stamp — THE STAMP DUTY BOARD
 * (PHASE-054 W-79 — T-14, D-16; gated on the 0152-seeded
 * tax.stamp.manage key — the whole surface is manage-gated):
 * the stamped-document classes' register (the ad-valorem/fixed XOR
 * law) feeding the stamp declarations.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";
import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { TaxStampBoard } from "../../../../components/tax-stamp-board";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession, StampRegisterRow } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function TaxStampPage({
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

  const [registers, session] = await Promise.all([
    fetchApi<readonly StampRegisterRow[]>("tax/stamp/registers"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if (
    (!registers.ok && registers.status === 401) ||
    (!session.ok && session.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!registers.ok) {
    const forbidden = registers.status === 403 || registers.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, registers.error, registers.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <TaxStampBoard
        locale={localeValue}
        initialRegisters={registers.data}
        registersError={null}
        canManage={permissions.includes("tax.stamp.manage")}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="tax/stamp" title={d.taxStampTitle}>
      {content}
    </AppShell>
  );
}
