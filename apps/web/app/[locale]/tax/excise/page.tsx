/**
 * /{locale}/tax/excise — THE EXCISE BOARD
 * (PHASE-054 W-79 — T-14, D-16; gated on the 0152-seeded
 * tax.excise.manage key — the whole surface is manage-gated):
 * the excise-tagged items' positions register (one live position per
 * item + jurisdiction) feeding the excise declarations.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";
import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { TaxExciseBoard } from "../../../../components/tax-excise-board";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession, ExcisePositionRow } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function TaxExcisePage({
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

  const [positions, session] = await Promise.all([
    fetchApi<readonly ExcisePositionRow[]>("tax/excise/positions"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if (
    (!positions.ok && positions.status === 401) ||
    (!session.ok && session.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!positions.ok) {
    const forbidden = positions.status === 403 || positions.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, positions.error, positions.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <TaxExciseBoard
        locale={localeValue}
        initialPositions={positions.data}
        positionsError={null}
        canManage={permissions.includes("tax.excise.manage")}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="tax/excise" title={d.taxExciseTitle}>
      {content}
    </AppShell>
  );
}
