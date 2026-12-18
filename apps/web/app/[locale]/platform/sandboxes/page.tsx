/**
 * PHASE-059 (W-161 — T-09, CR-29/PL-08) — /{locale}/platform/sandboxes
 * (platform ops): THE SANDBOX LIFECYCLE CONSOLE — the operator's board
 * over the 0060 SANDBOX plane: every sandbox tenant with its live
 * state (status · expiry · the quota cap · the owner contact · the
 * template), the expired flag, and the demo-data-purge evidence (the
 * sweep's own record on the platform audit ledger). Permission-gated
 * on platform.sandboxes (the 0060 law: platform_admin only); the nav
 * row carries the platform.ops_console feature key (the W-159
 * precedent's documented divergence — matrix §3.35). READS ONLY: the
 * expiry seam is the pg-boss scheduled lane (infrastructure/
 * sandbox-expiry.job.ts), never a console button (the 040 provisioning
 * plane stands untouched; no extend/act surface is bound).
 *
 * PHASE-065 (W-280 — T-13, D-20): THE CONVERSION WIZARD joins — the
 * board's rows gain the convert-to-paid act (the guided plan selection
 * + the dry-run verification + the cutover through the EXISTING
 * provisioning seam). The page pre-fetches the PUBLIC plans read
 * server-side (the /checkout picker's own source — CR-04's public
 * plans row, never a second plans surface) and hands the pick list to
 * the client board.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import {
  SandboxesConsoleBoard,
  type SandboxPlanPick,
  type SandboxRowWire,
} from "../../../../components/sandboxes-console-board";
import { InfoNotice } from "../../../../components/notices";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";
import type { PublicPlanRow } from "../../../../lib/api-types";

export default async function PlatformSandboxesPage({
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

  const [board, plansResult] = await Promise.all([
    fetchApi<readonly SandboxRowWire[]>("platform/sandboxes"),
    // PHASE-065 (W-280 — T-13, D-20): the wizard's plan pick list —
    // the PUBLIC plans read (the /checkout picker's own source; the
    // placeholder prices ride the OQ-002 badge at the panel).
    fetchApi<readonly PublicPlanRow[]>("public/plans"),
  ]);
  if ((!board.ok && board.status === 401) || (!plansResult.ok && plansResult.status === 401)) {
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
    // The wizard degrades honestly when the public plans read fails:
    // the board renders without the convert act's pick list (the
    // error state carries the plans error, never a silent empty).
    const plans: readonly SandboxPlanPick[] = plansResult.ok
      ? plansResult.data.map((plan) => ({
          key: plan.key,
          name: plan.name,
          nameAr: plan.nameAr,
          priceAmount: plan.priceAmount,
          currencyCode: plan.currencyCode,
        }))
      : [];
    content = (
      <div className="flex flex-col gap-4">
        <p lang={localeValue} className="max-w-3xl text-sm text-gray-600">
          {d.sandboxesConsoleSubtitle}
        </p>
        {!plansResult.ok && (
          <ErrorState
            title={localizedApiError(d, plansResult.error, plansResult.retryAfterSeconds)}
            retry={<RetryButton label={d.retryLabel} />}
          />
        )}
        <SandboxesConsoleBoard locale={localeValue} sandboxes={board.data} plans={plans} />
      </div>
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="platform/sandboxes" title={d.sandboxesConsoleTitle}>
      {content}
    </AppShell>
  );
}
