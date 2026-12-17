/**
 * PHASE-065 (W-279 — T-12, CR-35, D-17/D-19 — dated 2026-12-18) —
 * /{locale}/feedback (PUBLIC, route group (marketing)): THE PUBLIC
 * FEATURE-REQUEST VOTING BOARD + THE ROADMAP — the anonymous feedback
 * lane over the 0238 registers (DF-50/UX-02's voting board + the public
 * roadmap): the visible rows with the vote act (the fingerprint
 * deduped at the API's edge — the client holds no identity), the
 * roadmap sections (PLANNED · IN_PROGRESS · SHIPPED), and the
 * honeypotted submit form.
 *
 * THE D-17 LAW: the page rides the BFF at the PUBLIC_ROUTES trio
 * (GET + POST /api/v1/public/feature-requests + POST
 * /api/v1/public/feature-requests/:id/votes — rate-limited), which
 * resolves through the 0247 SECURITY DEFINER functions — the visible
 * statuses ONLY (a HIDDEN or DECLINED row NEVER renders; the
 * unknown/hidden/declined vote renders the IDENTICAL no-op — no
 * existence oracle). The pricing/status/kb public-page pattern
 * verbatim: public, bilingual, NO session.
 */
import { notFound } from "next/navigation";
import type { JSX } from "react";

import { PublicShell } from "../../../../components/public-shell";
import { PublicFeedbackBoard } from "../../../../components/public-feedback-board";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";

export default async function PublicFeedbackPage({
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

  return (
    <PublicShell locale={localeValue} pagePath="feedback" title={d.feedbackTitle} layout="page">
      <p className="max-w-3xl text-sm text-gray-600">{d.feedbackIntro}</p>
      <PublicFeedbackBoard locale={localeValue} />
    </PublicShell>
  );
}
