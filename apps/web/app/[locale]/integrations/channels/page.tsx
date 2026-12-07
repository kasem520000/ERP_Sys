/**
 * /{locale}/integrations/channels — the store channels board (PHASE-056
 * W-110 — T-15, D-15, N-04/IN-07): the commerce connections register (the
 * DATA-SLOT law — the honest health state renders exactly as recorded)
 * + the connect dialog (the per-platform credential shapes) + the token
 * refresh + the health check + the disconnect confirm. The page's
 * register read gates on integrations.channels.manage (the 0169-seeded
 * matrix row, owner-only per the 0158 integration-admin class).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { CommerceChannelsBoard } from "../../../../components/commerce-channels-board";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CommerceChannelView, CurrentSession } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function ChannelsPage({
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

  const [channels, session] = await Promise.all([
    fetchApi<readonly CommerceChannelView[]>("integrations/channels"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if ((!channels.ok && channels.status === 401) || (!session.ok && session.status === 401)) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!channels.ok) {
    const forbidden = channels.status === 403 || channels.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, channels.error, channels.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <CommerceChannelsBoard
        locale={localeValue}
        initialChannels={channels.data}
        channelsError={null}
        canManage={permissions.includes("integrations.channels.manage")}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="integrations/channels" title={d.channelsTitle}>
      {content}
    </AppShell>
  );
}
