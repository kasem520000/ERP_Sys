/**
 * PHASE-059 (W-163 — T-11, D-11) — /{locale}/platform/support (platform
 * ops): THE SUPPORT AGENT WORKSPACE — permission-gated on
 * platform.support (the 0060 law); the nav row carries the
 * platform.ops_console feature key (the W-159 precedent's documented
 * divergence). The PUBLIC /support page (the marketing group) is
 * ungated — this row points at the CONSOLE only.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { AppShell } from "../../../../components/app-shell";
import { SupportConsoleBoard } from "../../../../components/support-console-board";
import { ErrorState } from "../../../../components/client-ui";
import { InfoNotice } from "../../../../components/notices";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";
import type { SupportTicketConsoleRow } from "../../../../lib/api-types";

export default async function PlatformSupportPage({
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

  const tickets = await fetchApi<readonly SupportTicketConsoleRow[]>("platform/support/tickets");
  if (!tickets.ok && tickets.status === 401) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!tickets.ok) {
    const forbidden = tickets.status === 403 || tickets.error.code === "FORBIDDEN";
    content = forbidden ? (
      <InfoNotice>{d.platformNoAccess}</InfoNotice>
    ) : (
      <ErrorState
        title={localizedApiError(d, tickets.error, tickets.retryAfterSeconds)}
        retry={<RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    content = (
      <div className="flex flex-col gap-4">
        <p lang={localeValue} className="max-w-3xl text-sm text-gray-600">
          {d.supportConsoleSubtitle}
        </p>
        <SupportConsoleBoard locale={localeValue} tickets={tickets.data} />
      </div>
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="platform/support" title={d.supportConsoleTitle}>
      {content}
    </AppShell>
  );
}
