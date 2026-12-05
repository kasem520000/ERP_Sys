/**
 * /{locale}/tax/declarations — THE TAX DECLARATIONS BOARD
 * (PHASE-054 W-79 — T-14, D-16; gated on the 0152-seeded
 * tax.declarations.view key — the acts gate in-board on
 * tax.declarations.file): the non-VAT declaration family
 * (CIT/ZAKAT/WHT/EXCISE/STAMP) with the filing workflow
 * prepare → verify → reject → file → archive and INV-039's
 * immutability once FILED. The excise positions and the stamp
 * registers have their own boards (/tax/excise, /tax/stamp) —
 * the routes' own boards per D-16.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";
import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { TaxDeclarationsBoard } from "../../../../components/tax-declarations-board";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession, TaxDeclarationRow } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function TaxDeclarationsPage({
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

  const [declarations, session] = await Promise.all([
    fetchApi<readonly TaxDeclarationRow[]>("tax/declarations"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if (
    (!declarations.ok && declarations.status === 401) ||
    (!session.ok && session.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!declarations.ok) {
    const forbidden = declarations.status === 403 || declarations.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, declarations.error, declarations.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <TaxDeclarationsBoard
        locale={localeValue}
        initialDeclarations={declarations.data}
        declarationsError={null}
        canFile={permissions.includes("tax.declarations.file")}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="tax/declarations" title={d.taxDeclarationsTitle}>
      {content}
    </AppShell>
  );
}
