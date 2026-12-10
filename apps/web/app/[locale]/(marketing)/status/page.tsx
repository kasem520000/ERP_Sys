/**
 * PHASE-059 (W-162 — T-10, CR-29/PL-19, D-10/D-01) — /{locale}/status
 * (PUBLIC, route group (marketing)): THE PUBLIC STATUS PAGE — the
 * anonymous trust surface: the components' uptime, the incidents feed,
 * and the published SLA table (the acceptance #5's public arm). The
 * pricing-page pattern verbatim: public, bilingual, NO session — the
 * page reads through the BFF at GET /api/v1/public/status (the
 * PUBLIC_ROUTES row; rate-limited), which resolves through the 0198
 * pre-session SECURITY DEFINER projections (the show_publicly floor AT
 * the database function — a dark component or an internal incident
 * NEVER renders; the P-T1/P-T2 isolation arms prove the direct reads
 * stay 0 rows).
 *
 * The incident feed accepts MANUAL ENTRY now (the platform.status ops
 * console — the operators' register is the source); the 055
 * event/webhook feed joins when the event plane carries incident
 * automation — the §3 soft-edge degradation disclosed on the board
 * itself, never hidden.
 */
import { notFound } from "next/navigation";
import type { JSX } from "react";

import { ErrorNotice } from "../../../../components/notices";
import { PublicShell } from "../../../../components/public-shell";
import { StatusPageBoard } from "../../../../components/status-page-board";
import type { PublicStatusComponentRow, PublicStatusIncidentRow } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import { fetchApi } from "../../../../lib/server-api";

interface PublicStatusPayload {
  components: readonly PublicStatusComponentRow[];
  incidents: readonly PublicStatusIncidentRow[];
}

export default async function StatusPage({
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

  // Public route — works with or without a session (the pricing-page
  // pattern: the anonymous reader holds no session and no key).
  const page = await fetchApi<PublicStatusPayload>("public/status");

  if (!page.ok) {
    return (
      <PublicShell locale={localeValue} pagePath="status" title={d.statusPageTitle} layout="page">
        <ErrorNotice>{localizedApiError(d, page.error, page.retryAfterSeconds)}</ErrorNotice>
      </PublicShell>
    );
  }

  return (
    <PublicShell locale={localeValue} pagePath="status" title={d.statusPageTitle} layout="page">
      <p className="max-w-3xl text-sm text-gray-600">{d.statusPageIntro}</p>
      <StatusPageBoard
        locale={localeValue}
        components={page.data.components}
        incidents={page.data.incidents}
      />
    </PublicShell>
  );
}
