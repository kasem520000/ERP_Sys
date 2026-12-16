/**
 * /{locale}/ai/settings — THE AI SETTINGS BOARD (PHASE-064 W-263 — T-15;
 * the registry row `ai.settings`, the EIGHTEENTH group الذكاء
 * الاصطناعي / AI): the owner's control plane over GET/PUT
 * /api/v1/ai/settings — the opt-in toggle (DEFAULT OFF — INV-045's own
 * floor), the provider select (the model-adapter registry's closed
 * catalog: scripted/http-openai), the model + baseUrl + the WRITE-ONLY
 * apiKey (sealed at the api, never returned — apiKeyConfigured renders
 * as a badge), the monthly cost cap + the alert threshold + the
 * currency, the bilingual notes, and the no-training ack the live
 * provider demands. NO family flag — the settings are the owner's
 * control plane (the W-250 controller's own disclosed reading: an
 * unentitled tenant configures but never uses — the flags + the
 * opt_in + the cap stand together, INV-045's three floors).
 *
 * THE HONEST FLOORS:
 * - THE PERMISSION FLOOR: the page gates on ai.settings.manage — a 403
 *   (or FORBIDDEN) read renders the localized forbidden state; the api
 *   re-checks the key on the PUT either way (every write audited).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AiSettingsBoard } from "../../../../components/ai-settings-board";
import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { AiSettingsView } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function AiSettingsPage({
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
  const view = await fetchApi<AiSettingsView>("ai/settings");
  if (!view.ok && view.status === 401) {
    redirect(`/${locale}/login`);
  }

  if (!view.ok) {
    // THE PERMISSION FLOOR — the honest forbidden state (the api's own
    // ai.settings.manage gate; the PUT re-checks it either way).
    const forbidden = view.status === 403 || view.error.code === "FORBIDDEN";
    return (
      <AppShell locale={localeValue} pagePath="ai/settings" title={d.aiSettingsTitle}>
        <ErrorState
          title={forbidden ? d.aiSettingsErrForbidden : localizedApiError(d, view.error, view.retryAfterSeconds)}
          retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
        />
      </AppShell>
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="ai/settings" title={d.aiSettingsTitle}>
      <AiSettingsBoard locale={localeValue} initialView={view.data} />
    </AppShell>
  );
}
