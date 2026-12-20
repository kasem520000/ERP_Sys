/**
 * PHASE-067 (W-313 — T-12, D-15 — dated 2026-12-20) —
 * /${locale}/ifrs/actuarial: THE OWNERSHIP & STRUCTURED-REPORTING CONSOLE
 * SECTION — the IfrsActuarialBoard page (the referrals-page pattern: the server
 * gates the session + probes the family's own permission; the client
 * board renders the register read-only with the typed refusals
 * localized — never a half board on a 403).
 *
 * The actuarial assumptions board's own web seat (the W-308 surface). The probe rides the db-plans register read — the actuarial console's own plan axis (the 0265 seed grants both keys to the same OWNER+ACCOUNTANT class; the actuarial boards are plan-scoped by the API's own design).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { AppShell } from "../../../../components/app-shell";
import { ErrorState } from "../../../../components/client-ui";
import { InfoNotice } from "../../../../components/notices";
import { IfrsActuarialBoard } from "../../../../components/ifrs-actuarial-board";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function IfrsActuarialPage({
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
    content = <IfrsActuarialBoard locale={localeValue} />;
  }

  return (
    <AppShell locale={localeValue} pagePath="ifrs/actuarial" title={d.ifrsActConsoleTitle}>
      {content}
    </AppShell>
  );
}
