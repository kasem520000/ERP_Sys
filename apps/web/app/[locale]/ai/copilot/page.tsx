/**
 * /{locale}/ai/copilot — THE AI COPILOT BOARD (PHASE-064 W-252 — T-04;
 * the registry row `ai.copilot`, the EIGHTEENTH group الذكاء الاصطناعي /
 * AI — the family's first FEATURE surface): the chat board over
 * POST /api/v1/ai/copilot/ask — the questions + the tool-backed answer
 * cards with their source links + the distinct refusal cards.
 *
 * THE HONEST FLOORS (the season-packs page's own shape):
 * - THE FLAG FLOOR (fail-closed OFF): a tenant without the ai.copilot
 *   family flag (or a failed entitlements read) renders the honest
 *   not-enabled state — never an error page, never half a board (the
 *   API's own RequireFeature gate stays the enforcement either way).
 * - THE PERMISSION FLOOR: a session without ai.copilot.use renders the
 *   localized forbidden state (the nav row hides for them too — the
 *   registry-driven visibility law); a session with the key gets the
 *   board, and EVERY ask re-checks the acting user's OWN data
 *   permissions at the tool layer (the dual-scoping law — the surface
 *   key alone never unlocks a customer statement).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AiCopilotBoard } from "../../../../components/ai-copilot-board";
import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession, DerivedEntitlements } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function AiCopilotPage({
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
  const [session, entitlements] = await Promise.all([
    fetchApi<CurrentSession>("identity/sessions/current"),
    fetchApi<DerivedEntitlements>("tenancy/entitlements"),
  ]);
  if (!session.ok && session.status === 401) {
    redirect(`/${locale}/login`);
  }

  // THE FLAG FLOOR — fail-closed OFF: an unflagged tenant (or a failed
  // entitlements read) renders the honest not-enabled state.
  const copilotFlag = entitlements.ok && entitlements.data.featureKeys.includes("ai.copilot");
  if (!copilotFlag) {
    return (
      <AppShell locale={localeValue} pagePath="ai/copilot" title={d.aiCopilotTitle}>
        <h1 className="text-lg font-semibold text-gray-900">{d.aiCopilotFlagOffTitle}</h1>
        <p className="text-sm text-gray-600">{d.aiCopilotFlagOffNote}</p>
      </AppShell>
    );
  }

  if (!session.ok) {
    return (
      <AppShell locale={localeValue} pagePath="ai/copilot" title={d.aiCopilotTitle}>
        <ErrorState
          title={localizedApiError(d, session.error, session.retryAfterSeconds)}
          retry={<RetryButton label={d.retryLabel} />}
        />
      </AppShell>
    );
  }

  // THE PERMISSION FLOOR — the surface key gates the board (the API
  // re-checks every ask; the dual-scoping law re-checks every TOOL).
  const canUse = session.data.permissions.includes("ai.copilot.use");
  const content = canUse ? (
    <AiCopilotBoard locale={localeValue} />
  ) : (
    <ErrorState title={d.aiCopilotErrForbidden} />
  );

  return (
    <AppShell locale={localeValue} pagePath="ai/copilot" title={d.aiCopilotTitle}>
      {content}
    </AppShell>
  );
}
