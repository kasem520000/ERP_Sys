/**
 * /{locale}/billing/payment-links — the payment-links board (PHASE-056
 * W-110 — T-15, D-15, IN-03): the link register (the DATA-SLOT law — the
 * rows render VERBATIM) + the issue dialog + the cancel confirm + the
 * deliver dialog (the 041 channels — the outbox row IS the delivery
 * evidence) + the refund dialog (billing.refunds.manage). The page's
 * register read gates on billing.payment_links.manage (the 0169-seeded
 * matrix row, owner + accountant per the 0142 finance-plane class).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { PaymentLinksBoard } from "../../../../components/payment-links-board";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession, PaymentLinkView } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function PaymentLinksPage({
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

  const [links, session] = await Promise.all([
    fetchApi<readonly PaymentLinkView[]>("billing/payment-links"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if ((!links.ok && links.status === 401) || (!session.ok && session.status === 401)) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!links.ok) {
    const forbidden = links.status === 403 || links.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, links.error, links.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <PaymentLinksBoard
        locale={localeValue}
        initialLinks={links.data}
        linksError={null}
        canManage={permissions.includes("billing.payment_links.manage")}
        canRefund={permissions.includes("billing.refunds.manage")}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="billing/payment-links" title={d.paymentLinksTitle}>
      {content}
    </AppShell>
  );
}
