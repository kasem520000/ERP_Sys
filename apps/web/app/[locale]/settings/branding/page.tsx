/**
 * /{locale}/settings/branding — the white-label branding studio's server
 * page (PHASE-062 W-211 — T-03, D-04): the branding read + the session
 * read ride the BFF; a 401 redirects to login; a 403 (no key / no flag)
 * renders the honest forbidden ErrorState — the nav item gates
 * discovery, the API fails closed on the write.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { BrandingStudioBoard, type BrandingRowView } from "../../../../components/branding-studio-board";
import { AppShell } from "../../../../components/app-shell";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession } from "../../../../lib/api-types";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function Page({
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
  const [brandingResult, session] = await Promise.all([
    fetchApi<BrandingRowView>("ux/branding"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if (
    (!brandingResult.ok && brandingResult.status === 401) ||
    (!session.ok && session.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }
  if (
    !brandingResult.ok &&
    (brandingResult.status === 403 || brandingResult.error.code === "FORBIDDEN")
  ) {
    return (
      <AppShell locale={localeValue} pagePath="settings/branding" title={d.brandingTitle}>
        <ErrorState title={d.errorsForbidden} />
      </AppShell>
    );
  }
  const branding: BrandingRowView = brandingResult.ok
    ? brandingResult.data
    : {
        logoStorageKey: null,
        accentPrimary: null,
        accentSecondary: null,
        loginConfig: {},
        enabled: false,
      };

  return (
    <AppShell locale={localeValue} pagePath="settings/branding" title={d.brandingTitle}>
      <BrandingStudioBoard
        initial={branding}
        labels={{
          title: d.brandingTitle,
          subtitle: d.brandingSubtitle,
          logo: d.brandingLogo,
          logoHint: d.brandingLogoHint,
          primary: d.brandingPrimary,
          secondary: d.brandingSecondary,
          tagline: d.brandingTagline,
          enable: d.brandingEnable,
          enabled: d.brandingEnabled,
          disabled: d.brandingDisabled,
          save: d.brandingSave,
          saving: d.brandingSaving,
          saved: d.brandingSaved,
          enableNeedsColorOrLogo: d.brandingNeedsColorOrLogo,
          hexHint: d.brandingHexHint,
        }}
      />
    </AppShell>
  );
}
