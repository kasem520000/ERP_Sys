/**
 * /{locale}/ai/audit — THE AI AUDIT BOARD (PHASE-064 W-263 — T-15; the
 * registry row `ai.audit`, the EIGHTEENTH group الذكاء الاصطناعي /
 * AI): the owner's audit view over the family's append-only trio —
 * GET /api/v1/ai/audit/summary (the month-to-date spend) + GET
 * /ai/audit/interactions?limit=50 (every model call's actor, feature,
 * provider/model, tokens, disposition + the outcome — INV-045 clause
 * (3)) + GET /ai/audit/costs?period= (the per-period cost ledger —
 * clause (4)). NO family flag — the audit reads ride their own
 * permission only (the W-250 controller's own disclosed one-key law).
 *
 * THE HONEST FLOORS:
 * - THE PERMISSION FLOOR: the page gates on ai.audit.view — a 403 (or
 *   FORBIDDEN) read renders the localized forbidden state; the api
 *   re-checks the key on every audit read either way.
 * - THE PER-SECTION DEGRADATION: each of the trio's reads degrades
 *   independently (a failed section renders its own localized error,
 *   never a broken board — the honest fail-open-for-presentation law).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AiAuditBoard } from "../../../../components/ai-audit-board";
import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { AiAuditCostRow, AiAuditInteractionRow, AiAuditSummary } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function AiAuditPage({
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
  const [summary, interactions, costs] = await Promise.all([
    fetchApi<AiAuditSummary>("ai/audit/summary"),
    fetchApi<{ rows: AiAuditInteractionRow[] }>("ai/audit/interactions?limit=50"),
    fetchApi<{ rows: AiAuditCostRow[] }>("ai/audit/costs"),
  ]);
  const unauthenticated =
    (!summary.ok && summary.status === 401) ||
    (!interactions.ok && interactions.status === 401) ||
    (!costs.ok && costs.status === 401);
  if (unauthenticated) {
    redirect(`/${locale}/login`);
  }

  // THE PERMISSION FLOOR — the honest forbidden state (the api's own
  // ai.audit.view gate on the trio; a 403 on any read is a 403 on the
  // board). A NON-forbidden failure of the WHOLE trio renders the
  // shared error state; a partial failure degrades per-section below.
  const forbidden =
    (!summary.ok && (summary.status === 403 || summary.error.code === "FORBIDDEN")) ||
    (!interactions.ok && (interactions.status === 403 || interactions.error.code === "FORBIDDEN")) ||
    (!costs.ok && (costs.status === 403 || costs.error.code === "FORBIDDEN"));
  if (forbidden) {
    return (
      <AppShell locale={localeValue} pagePath="ai/audit" title={d.aiAuditTitle}>
        <ErrorState title={d.aiAuditErrForbidden} />
      </AppShell>
    );
  }
  if (!summary.ok && !interactions.ok && !costs.ok) {
    return (
      <AppShell locale={localeValue} pagePath="ai/audit" title={d.aiAuditTitle}>
        <ErrorState
          title={localizedApiError(d, summary.error, summary.retryAfterSeconds)}
          retry={<RetryButton label={d.retryLabel} />}
        />
      </AppShell>
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="ai/audit" title={d.aiAuditTitle}>
      <AiAuditBoard
        locale={localeValue}
        summary={summary.ok ? summary.data : null}
        summaryError={
          summary.ok ? null : localizedApiError(d, summary.error, summary.retryAfterSeconds)
        }
        interactions={interactions.ok ? interactions.data.rows : []}
        interactionsError={
          interactions.ok
            ? null
            : localizedApiError(d, interactions.error, interactions.retryAfterSeconds)
        }
        costs={costs.ok ? costs.data.rows : []}
        costsError={
          costs.ok ? null : localizedApiError(d, costs.error, costs.retryAfterSeconds)
        }
      />
    </AppShell>
  );
}
