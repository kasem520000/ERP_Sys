/**
 * PHASE-059 (W-167 — T-15, CR-29/PL-12) — /{locale}/platform/finops
 * (platform ops): THE FINOPS CONSOLE — the operator's board over the
 * 0194 cloud-billing ingestion register: the allocation board (the
 * per-tenant/module views — the shared pool split by the documented
 * four-axis-mean formula, docs/operations/FINOPS.md §3) + the
 * ingestion act (the documented CSV shape — validation-first,
 * idempotent on the natural key, append-only evidence) + the evidence
 * page (the register rows in the operator's chosen scope).
 * Permission-gated on platform.finops (the 0060 law: platform_admin
 * only); the nav row carries the platform.ops_console feature key (the
 * W-159 precedent's documented divergence).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { FinopsConsoleBoard, type FinopsAllocationWire } from "../../../../components/finops-console-board";
import { InfoNotice } from "../../../../components/notices";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function PlatformFinopsPage({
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

  // The current billing period at the server's own clock (the board's
  // first read; the operator re-picks through the board's input).
  const now = new Date();
  const period = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;

  const board = await fetchApi<FinopsAllocationWire>(
    `platform/finops/allocation?period=${period}`,
  );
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
          {d.finopsConsoleSubtitle}
        </p>
        <FinopsConsoleBoard locale={localeValue} allocation={board.data} period={period} />
      </div>
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="platform/finops" title={d.finopsConsoleTitle}>
      {content}
    </AppShell>
  );
}
