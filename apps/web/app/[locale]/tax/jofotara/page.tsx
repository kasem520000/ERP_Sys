/**
 * /{locale}/tax/jofotara — THE JOFOTARA (JORDAN) E-INVOICING GATE
 * BOARD (PHASE-063 W-242 — T-12, D-08; gated on the W-230
 * closed-catalog family flag localization.jofotara at the api's
 * RequireFeature + the country-pack family's 0231-seeded key
 * localization.country-packs.manage at the routes): the stub's own
 * honest status record — the four unmet gate items, the five-step
 * owner-driven live-integration path, and the gate law, rendered
 * VERBATIM (the api's ONLY status surface while the GATE law holds).
 * No clearance affordance ever renders here: the clearance act
 * ALWAYS refuses typed JOFOTARA_REQUIRES_VERIFICATION — the absent
 * affordance, never a fake one. The honest floors: a failed
 * entitlements/permission read renders the localized typed-refusal
 * state through the api's own error surface (never a fabricated
 * board — the surface has no acts, so no session-permission read is
 * needed; the gate record is the whole surface).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";
import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { JofotaraGateBoard } from "../../../../components/jofotara-gate-board";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { JofotaraGateRecord } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function TaxJofotaraPage({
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

  const gate = await fetchApi<JofotaraGateRecord>("localization/jofotara/gate");
  if (!gate.ok && gate.status === 401) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!gate.ok) {
    const forbidden = gate.status === 403 || gate.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, gate.error, gate.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    content = <JofotaraGateBoard locale={localeValue} gate={gate.data} />;
  }

  return (
    <AppShell locale={localeValue} pagePath="tax/jofotara" title={d.taxJofotaraTitle}>
      {content}
    </AppShell>
  );
}
