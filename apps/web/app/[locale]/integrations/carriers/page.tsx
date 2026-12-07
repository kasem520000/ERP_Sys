/**
 * /{locale}/integrations/carriers — the carriers board (PHASE-056 W-110 —
 * T-15, D-15, S-13/IN-09/IN-10): the invoice shipment panel (the quote
 * form — the carrier's own rate, never a fabricated tariff; the label act
 * — the LABEL_CREATED transition; the track act — the milestone sweep +
 * the 041-channel notifications) over the per-invoice shipments register
 * (D-12's own shape: the API's per-invoice panel, the honest empty state
 * before an invoice is entered). The page's acts gate on
 * integrations.carriers.manage (the 0169-seeded matrix row, owner-only
 * per the 0158 integration-admin class).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { CarriersBoard } from "../../../../components/carriers-board";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession } from "../../../../lib/api-types";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function CarriersPage({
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

  // The register is invoice-scoped (the D-12 panel) — no tenant-wide fetch;
  // the session read alone guards the page plane.
  const session = await fetchApi<CurrentSession>("identity/sessions/current");
  if (!session.ok && session.status === 401) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!session.ok) {
    const forbidden = session.status === 403 || session.error.code === "FORBIDDEN";
    content = (
      <ErrorState title={forbidden ? d.errorsForbidden : d.errorsGeneric} />
    );
  } else {
    const permissions = session.data.permissions;
    content = (
      <CarriersBoard
        locale={localeValue}
        canManage={permissions.includes("integrations.carriers.manage")}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="integrations/carriers" title={d.carriersTitle}>
      {content}
    </AppShell>
  );
}
