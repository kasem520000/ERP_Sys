/**
 * PHASE-059 (W-162 — T-10, CR-29/PL-19, D-10) — /{locale}/platform/status
 * (platform ops): THE STATUS OPS CONSOLE — the operator's board over
 * the 0193 trust registers: the components register (the uptime axes +
 * the SLA publication + the visibility lever) + the incidents register
 * (the manual entry — the acceptance #5's act arm — + the forward-only
 * lifecycle ladder + the append-with-stamp timeline). Permission-gated
 * on platform.status (the 0060 law: platform_admin only); the nav row
 * carries the platform.ops_console feature key (the W-159 precedent's
 * documented divergence — matrix §3.35). Every act lands its own
 * platform-audit row (the server's law); the boards re-read after every
 * act. The PUBLIC page (/status, the marketing group) reads ONLY the
 * published rows through the 0198 definer projections — never this
 * console's plane.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { StatusConsoleBoard } from "../../../../components/status-console-board";
import { InfoNotice } from "../../../../components/notices";
import { RetryButton } from "../../../../components/retry-button";
import type { StatusComponentConsoleRow, StatusIncidentConsoleRow } from "../../../../lib/api-types";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function PlatformStatusPage({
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

  const [components, incidents] = await Promise.all([
    fetchApi<readonly StatusComponentConsoleRow[]>("platform/status/components"),
    fetchApi<readonly StatusIncidentConsoleRow[]>("platform/status/incidents"),
  ]);
  if (
    (!components.ok && components.status === 401) ||
    (!incidents.ok && incidents.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!components.ok) {
    const forbidden = components.status === 403 || components.error.code === "FORBIDDEN";
    content = forbidden ? (
      <InfoNotice>{d.platformNoAccess}</InfoNotice>
    ) : (
      <ErrorState
        title={localizedApiError(d, components.error, components.retryAfterSeconds)}
        retry={<RetryButton label={d.retryLabel} />}
      />
    );
  } else if (!incidents.ok) {
    const forbidden = incidents.status === 403 || incidents.error.code === "FORBIDDEN";
    content = forbidden ? (
      <InfoNotice>{d.platformNoAccess}</InfoNotice>
    ) : (
      <ErrorState
        title={localizedApiError(d, incidents.error, incidents.retryAfterSeconds)}
        retry={<RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    content = (
      <div className="flex flex-col gap-4">
        <p lang={localeValue} className="max-w-3xl text-sm text-gray-600">
          {d.statusConsoleSubtitle}
        </p>
        <StatusConsoleBoard
          locale={localeValue}
          components={components.data}
          incidents={incidents.data}
        />
      </div>
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="platform/status" title={d.statusConsoleTitle}>
      {content}
    </AppShell>
  );
}
