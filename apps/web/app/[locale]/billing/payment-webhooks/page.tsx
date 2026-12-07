/**
 * /{locale}/billing/payment-webhooks — the payment webhook console
 * (PHASE-056 W-110 — T-15, D-15, IN-05): the provider-events board (the
 * 055 delivery console pattern — the W-101 ingestion ledger's own face:
 * the rows render VERBATIM, the payload viewer shows the recorded bytes,
 * the register is append-evidence — no re-fire, no edit, no delete). The
 * page's register read gates on billing.payment_links.manage (the
 * 0169-seeded matrix row — the console is the links rail's ledger face).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { PaymentWebhookConsole } from "../../../../components/payment-webhook-console";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession, PaymentProviderEventRow } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function PaymentWebhooksPage({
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

  const [events, session] = await Promise.all([
    fetchApi<readonly PaymentProviderEventRow[]>("billing/payment-webhook-events"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if ((!events.ok && events.status === 401) || (!session.ok && session.status === 401)) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!events.ok) {
    const forbidden = events.status === 403 || events.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, events.error, events.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <PaymentWebhookConsole
        locale={localeValue}
        initialEvents={events.data}
        eventsError={null}
        canView={permissions.includes("billing.payment_links.manage")}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="billing/payment-webhooks" title={d.paymentEventsTitle}>
      {content}
    </AppShell>
  );
}
