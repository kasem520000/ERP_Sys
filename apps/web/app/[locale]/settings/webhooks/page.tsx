/**
 * /{locale}/settings/webhooks — the webhooks console (PHASE-055 W-91 —
 * T-11, D-15, IN-21/UX-09): the endpoints board (the register listing,
 * the DATA-SLOT law) + the delivery console (the per-endpoint history,
 * the payload viewer, the manual resend — the SAME row re-fired, the seq
 * never moves) + the sealed-secret rotation (the show-once law,
 * INV-040's own class). The page's register read gates on
 * api.webhooks.manage (the 0158-seeded matrix row); the console's read
 * family gates on api.deliveries.view via the session-derived flag.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { WebhooksConsole } from "../../../../components/webhooks-console";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession, WebhookEndpointView } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function WebhooksSettingsPage({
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

  const [endpoints, session] = await Promise.all([
    fetchApi<readonly WebhookEndpointView[]>("platform/webhooks"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if ((!endpoints.ok && endpoints.status === 401) || (!session.ok && session.status === 401)) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!endpoints.ok) {
    const forbidden = endpoints.status === 403 || endpoints.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, endpoints.error, endpoints.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <WebhooksConsole
        locale={localeValue}
        initialEndpoints={endpoints.data}
        endpointsError={null}
        canManage={permissions.includes("api.webhooks.manage")}
        canViewDeliveries={permissions.includes("api.deliveries.view")}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="settings/webhooks" title={d.webhooksSettingsTitle}>
      {content}
    </AppShell>
  );
}
