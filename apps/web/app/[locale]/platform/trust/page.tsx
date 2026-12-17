/**
 * PHASE-065 (W-277 — T-10, CR-35, D-17 — dated 2026-12-18) —
 * /{locale}/platform/trust: THE TRUST CONTENT CONSOLE — the owner
 * sign-off gate over the trust content (the `platform.trust.manage`
 * key, 0239-seeded, matrix §3.41: platform_admin template ONLY — the
 * 0060 law). This surface is the OPERATOR'S REVIEW PLANE:
 *
 * - THE SIGN-OFF PROTOCOL — the placeholder-honest law stated plainly:
 *   a compliance badge flips to "Evidenced" ONLY when the owner
 *   supplies documented evidence AND signs off (a reviewed content
 *   change through the trust registry — the repo IS the sign-off
 *   channel; this console never flips anything itself). A sub-processor
 *   renders only after the owner's disclosure act. The public page can
 *   therefore NEVER show an unevidenced claim — the acceptance #7 law.
 * - THE REGISTRY STATE — the SAME board the public page renders (one
 *   content source, the D-17 content-as-code law; the console never
 *   shows a different truth than the street page) — every badge
 *   honestly "Planned" today.
 * - THE W-278 EXTENSION — THE CHANGELOG AUTHORING BOARD: the public
 *   changelog feed's authoring plane (the 062 register's deferred
 *   binding — D-18): the entry list + the create form + the
 *   publish/unpublish ladder, riding the platform.trust.manage family
 *   at /api/v1/platform/trust/changelog.
 *
 * The gate: the session's own permission set (GET
 * /identity/sessions/current) — an honest 403 notice for anyone without
 * the key, never a half board (the campaigns-page precedent's notice
 * class).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { AppShell } from "../../../../components/app-shell";
import { InfoNotice } from "../../../../components/notices";
import { TrustCenterBoard } from "../../../../components/trust-center-board";
import { PlatformTrustChangelogBoard } from "../../../../components/platform-trust-changelog-board";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession } from "../../../../lib/api-types";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function PlatformTrustPage({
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

  const session = await fetchApi<CurrentSession>("identity/sessions/current");
  if (!session.ok && session.status === 401) {
    redirect(`/${locale}/login`);
  }

  const allowed = session.ok && session.data.permissions.includes("platform.trust.manage");

  const content: JSX.Element = allowed ? (
    <div className="flex flex-col gap-6">
      <section
        aria-labelledby="trust-protocol-heading"
        className="rounded-lg border border-subtle bg-surface-card p-4 shadow-e1"
      >
        <h2
          id="trust-protocol-heading"
          lang={localeValue}
          className="text-md font-semibold text-gray-900"
        >
          {d.trustProtocolHeading}
        </h2>
        <p className="mt-1 text-sm text-gray-800">{d.trustProtocolIntro}</p>
        <ol className="mt-3 flex list-decimal flex-col gap-2 ps-5 text-sm text-gray-800">
          <li>{d.trustProtocolStepEvidence}</li>
          <li>{d.trustProtocolStepPublication}</li>
          <li>{d.trustProtocolStepTelemetry}</li>
        </ol>
        <p className="mt-3 text-xs text-gray-600">{d.trustConsoleStateNote}</p>
      </section>
      <TrustCenterBoard locale={localeValue} />
      <PlatformTrustChangelogBoard locale={localeValue} />
      <p className="text-sm text-gray-700">
        <a
          href={`/${localeValue}/trust`}
          className="font-medium underline-offset-2 hover:underline"
        >
          {d.trustConsolePublicLink}
        </a>
        <span className="ms-3">
          <a
            href={`/${localeValue}/changelog`}
            className="font-medium underline-offset-2 hover:underline"
          >
            {d.trustConsoleChangelogLink}
          </a>
        </span>
      </p>
    </div>
  ) : (
    <InfoNotice>{d.platformNoAccess}</InfoNotice>
  );

  return (
    <AppShell locale={localeValue} pagePath="platform/trust" title={d.trustConsoleTitle}>
      {content}
    </AppShell>
  );
}
