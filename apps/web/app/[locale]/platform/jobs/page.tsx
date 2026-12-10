/**
 * PHASE-059 (W-159 — T-07, CR-29/PL-05) — /{locale}/platform/jobs
 * (platform ops): THE JOBS CONSOLE — the operator's board over pg-boss
 * (the queue of record): the queue list with the live per-state counts
 * (this server read), the dead-letter inspection + THE RETRY ACT in the
 * client board (POST /api/v1/platform/jobs/... — every act audited on
 * the platform ledger). Permission-gated on platform.jobs (the 0060
 * law: platform_admin only); the nav row carries the
 * platform.ops_console feature key (matrix §3.35's documented
 * entitlement/authorization divergence).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { JobsConsoleBoard, type JobsQueueWire } from "../../../../components/jobs-console-board";
import { InfoNotice } from "../../../../components/notices";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function PlatformJobsPage({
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

  const board = await fetchApi<readonly JobsQueueWire[]>("platform/jobs/queues");
  if (!board.ok && board.status === 401) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!board.ok) {
    const forbidden = board.status === 403 || board.error.code === "FORBIDDEN";
    content = forbidden ? (
      <InfoNotice>{d.platformNoAccess}</InfoNotice>
    ) : (
      <ErrorState
        title={localizedApiError(d, board.error, board.retryAfterSeconds)}
        retry={<RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    content = (
      <div className="flex flex-col gap-4">
        <p lang={localeValue} className="max-w-3xl text-sm text-gray-600">
          {d.jobsConsoleSubtitle}
        </p>
        <JobsConsoleBoard locale={localeValue} queues={board.data} />
      </div>
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="platform/jobs" title={d.jobsConsoleTitle}>
      {content}
    </AppShell>
  );
}
