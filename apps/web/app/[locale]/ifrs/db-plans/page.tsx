/**
 * PHASE-067 (W-313 — T-12, D-15 — dated 2026-12-20) —
 * /${locale}/ifrs/db-plans: THE OWNERSHIP & STRUCTURED-REPORTING CONSOLE
 * SECTION — the IfrsDbPlansBoard page (the referrals-page pattern: the server
 * gates the session + probes the family's own permission; the client
 * board renders the register read-only with the typed refusals
 * localized — never a half board on a 403).
 *
 * The IAS 19 defined-benefit register's own web seat (the W-307 surface): the plan register + the net-DB-liability position fold read verbatim over the existing api family routes.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { AppShell } from "../../../../components/app-shell";
import { ErrorState } from "../../../../components/client-ui";
import { InfoNotice } from "../../../../components/notices";
import { IfrsDbPlansBoard } from "../../../../components/ifrs-db-plans-board";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function IfrsDbPlansPage({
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

  // The permission probe (an honest 403 renders the family's no-access
  // notice, never a half board — the referrals-page precedent).
  const probe = await fetchApi<readonly unknown[]>("ifrs/db-plans/plans");
  if (!probe.ok && probe.status === 401) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!probe.ok) {
    const forbidden = probe.status === 403 || probe.error.code === "FORBIDDEN";
    content = forbidden ? (
      <InfoNotice>{d.ifrsOwNoAccess}</InfoNotice>
    ) : (
      <ErrorState
        title={localizedApiError(d, probe.error, probe.retryAfterSeconds)}
        retry={<RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    content = <IfrsDbPlansBoard locale={localeValue} />;
  }

  return (
    <AppShell locale={localeValue} pagePath="ifrs/db-plans" title={d.ifrsDbConsoleTitle}>
      {content}
    </AppShell>
  );
}
