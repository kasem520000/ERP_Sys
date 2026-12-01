/**
 * /{locale}/accounting/intercompany — THE INTERCOMPANY BOARD
 * (PHASE-053 W-63 — T-13, A-10/D-09/D-15, G-70; gated on the
 * W-52-seeded accounting.intercompany.manage key): the paired
 * per-tenant vouchers + the counterparty inbox (the trade links) +
 * the clearance statement (كشف المقاصة) — zero cross-tenant writes,
 * the platform plane's own acts.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AccountingIntercompanyBoard } from "../../../../components/accounting-intercompany-board";
import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type {
  CurrentSession,
  IcTradeLinkRow,
  IcVoucherRow,
} from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function IntercompanyBoardPage({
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

  const [vouchers, links, session] = await Promise.all([
    fetchApi<readonly IcVoucherRow[]>("accounting/intercompany/vouchers"),
    fetchApi<readonly IcTradeLinkRow[]>("accounting/intercompany/trade/links"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if (
    (!vouchers.ok && vouchers.status === 401) ||
    (!links.ok && links.status === 401) ||
    (!session.ok && session.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!vouchers.ok) {
    const forbidden = vouchers.status === 403 || vouchers.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, vouchers.error, vouchers.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <AccountingIntercompanyBoard
        locale={localeValue}
        initialVouchers={vouchers.data}
        vouchersError={null}
        initialLinks={links.ok ? links.data : null}
        linksError={links.ok ? null : links.error}
        canAct={permissions.includes("accounting.intercompany.manage")}
      />
    );
  }

  return (
    <AppShell
      locale={localeValue}
      pagePath="accounting/intercompany"
      title={d.accountingIcTitle}
    >
      {content}
    </AppShell>
  );
}
