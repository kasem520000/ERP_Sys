/**
 * PHASE-059 (W-164 — T-12, D-13 — dated 2026-12-10) — /{locale}/system-health
 * (session, the BR-039 derived-only law: every tenant member reads their
 * own aggregate — NO permission key, NO feature gate): the tenant plane's
 * system-health panel. The ONE derived payload (GET
 * /api/v1/tenancy/system-health — SESSION_ROUTES 41 → 42): the queues'
 * honest aggregate (pending depth + active + failed + the oldest-pending
 * lag — platform-wide vitals, never another tenant's evidence), the
 * ACTIVE published incident notices (the 0198 floor: dark components
 * never render), and the CALLING tenant's own quota usage bands (the
 * honest null when no row is provisioned). The panel carries NO write
 * path anywhere — it is a read, derived entirely from the caller's own
 * session.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../components/client-ui";

import { AppShell } from "../../../components/app-shell";
import { RetryButton } from "../../../components/retry-button";
import { SystemHealthBoard } from "../../../components/system-health-board";
import { getDictionary, isLocale, type Locale } from "../../../i18n/dictionaries";
import type { SystemHealthPayload } from "../../../lib/api-types";
import { localizedApiError } from "../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../lib/server-api";

export default async function SystemHealthPage({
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

  const payload = await fetchApi<SystemHealthPayload>("tenancy/system-health");
  if (!payload.ok && payload.status === 401) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!payload.ok) {
    content = (
      <ErrorState
        title={localizedApiError(d, payload.error, payload.retryAfterSeconds)}
        retry={<RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    content = <SystemHealthBoard locale={localeValue} payload={payload.data} />;
  }

  return (
    <AppShell locale={localeValue} pagePath="system-health" title={d.systemHealthTitle}>
      {content}
    </AppShell>
  );
}
