/**
 * /{locale}/governance/resolutions — the Resolutions screen's server page (PHASE-058
 * W-147 — T-14, D-21, dated 2026-12-09): the register read + the session
 * read ride the BFF; a 401 redirects to login; a 403 renders the honest
 * forbidden ErrorState; the permission flag derives from the session's
 * own permission set (the seeded matrix row `governance.resolutions`).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { ResolutionsBoard } from "../../../../components/resolutions-board";
import { AppShell } from "../../../../components/app-shell";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession, BoardResolutionRowView } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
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
  const [resolutionsResult, session] = await Promise.all([
    fetchApi<readonly BoardResolutionRowView[]>("governance/resolutions"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if ((!resolutionsResult.ok && resolutionsResult.status === 401) || (!session.ok && session.status === 401)) {
    redirect(`/${locale}/login`);
  }
  const resolutions = resolutionsResult.ok ? resolutionsResult.data : [];
  const resolutionsError = resolutionsResult.ok
    ? null
    : localizedApiError(d, resolutionsResult.error, resolutionsResult.retryAfterSeconds);

  let content: JSX.Element;
  if (!resolutionsResult.ok && (resolutionsResult.status === 403 || resolutionsResult.error.code === "FORBIDDEN")) {
    content = <ErrorState title={d.errorsForbidden} />;
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <ResolutionsBoard
        locale={localeValue}
        initialResolutions={resolutions}
        resolutionsError={resolutionsError}
        canManage={permissions.includes("governance.resolutions")}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="governance/resolutions" title={d.boardResTitle}>
      {content}
    </AppShell>
  );
}
