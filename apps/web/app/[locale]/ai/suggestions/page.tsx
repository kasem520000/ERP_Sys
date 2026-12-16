/**
 * /{locale}/ai/suggestions — THE AI SUGGESTIONS REVIEW BOARD (PHASE-064
 * W-263 — T-15; the registry row `ai.suggestions`, the EIGHTEENTH
 * group الذكاء الاصطناعي / AI): the family's SHARED review plane over
 * the staged ai_suggestions rows — GET /api/v1/ai/suggestions?type=&status=
 * (every staged type: gl_account · bank_match · reorder_recommendation ·
 * ocr_invoice_draft) + the resolve act (POST /ai/suggestions/:id/resolve
 * {status, note?}) under the reviewing user's identity — the review-pair
 * law (only pending rows transition; the recorded row IS the
 * deterministic loop's learning signal, D-05 + D-06).
 *
 * THE HONEST FLOORS (the W-258 MRP precedent's own shape — the flag +
 * permission plane computed at the page):
 * - THE FLAG + PERMISSION FLOOR (fail-closed OFF): the board renders
 *   ONLY for a tenant carrying the ai.suggest family flag AND a session
 *   carrying the ai.suggestions.review key — a failed read of either
 *   keeps the board OFF (the honest not-enabled state, never an error
 *   page; the api re-checks both at every call either way).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AiSuggestionsBoard } from "../../../../components/ai-suggestions-board";
import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { AiSuggestionQueueRow, CurrentSession, DerivedEntitlements } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function AiSuggestionsPage({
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
  const [queue, session, entitlements] = await Promise.all([
    fetchApi<{ rows: AiSuggestionQueueRow[] }>("ai/suggestions?status=pending"),
    fetchApi<CurrentSession>("identity/sessions/current"),
    fetchApi<DerivedEntitlements>("tenancy/entitlements"),
  ]);
  if ((!queue.ok && queue.status === 401) || (!session.ok && session.status === 401)) {
    redirect(`/${locale}/login`);
  }

  // THE FLAG + PERMISSION FLOOR — fail-closed OFF (the W-258 MRP
  // precedent): the ai.suggest family flag AND the session's
  // ai.suggestions.review key — a failed read keeps the board OFF.
  const suggestionsEnabled =
    entitlements.ok &&
    entitlements.data.featureKeys.includes("ai.suggest") &&
    session.ok &&
    session.data.permissions.includes("ai.suggestions.review");
  if (!suggestionsEnabled) {
    return (
      <AppShell locale={localeValue} pagePath="ai/suggestions" title={d.aiSuggestionsTitle}>
        <h1 className="text-lg font-semibold text-gray-900">{d.aiSuggestionsFlagOffTitle}</h1>
        <p className="text-sm text-gray-600">{d.aiSuggestionsFlagOffNote}</p>
      </AppShell>
    );
  }

  if (!queue.ok) {
    return (
      <AppShell locale={localeValue} pagePath="ai/suggestions" title={d.aiSuggestionsTitle}>
        <ErrorState
          title={localizedApiError(d, queue.error, queue.retryAfterSeconds)}
          retry={<RetryButton label={d.retryLabel} />}
        />
      </AppShell>
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="ai/suggestions" title={d.aiSuggestionsTitle}>
      <AiSuggestionsBoard locale={localeValue} initialQueue={queue.data.rows} />
    </AppShell>
  );
}
