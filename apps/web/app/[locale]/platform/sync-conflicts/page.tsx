/**
 * /{locale}/platform/sync-conflicts — the sync conflict resolution
 * console's server page (PHASE-062 W-223 — T-15, D-14; TB-34): the
 * conflict list (the existing inbox_commands REJECTED rows with the
 * resolution state) + the resolutions register, both gated at the
 * API on the sync-admin family's own key (sync.settings.manage —
 * the health console's key, the conflict console is the health
 * plane's deeper drill). A 401 redirects to login; a 403 renders
 * the honest forbidden ErrorState (the sync-admin family's own
 * shape). THE NAV LAW: direct route + the sync-health door (no
 * NAV_ITEMS row this phase — the plan's own NAV budget).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import {
  SyncConflictsBoard,
  type ConflictRowView,
  type ResolutionRowView,
} from "../../../../components/sync-conflicts-board";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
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
  const [conflictsResult, resolutionsResult] = await Promise.all([
    fetchApi<readonly ConflictRowView[]>("ux/sync-conflicts"),
    fetchApi<readonly ResolutionRowView[]>("ux/sync-conflicts/resolutions"),
  ]);
  if (
    (!conflictsResult.ok && conflictsResult.status === 401) ||
    (!resolutionsResult.ok && resolutionsResult.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }
  if (
    (!conflictsResult.ok &&
      (conflictsResult.status === 403 || conflictsResult.error.code === "FORBIDDEN")) ||
    (!resolutionsResult.ok &&
      (resolutionsResult.status === 403 || resolutionsResult.error.code === "FORBIDDEN"))
  ) {
    return (
      <AppShell locale={localeValue} pagePath="platform/sync-conflicts" title={d.syncConflictsTitle}>
        <ErrorState title={d.errorsForbidden} />
      </AppShell>
    );
  }
  const conflicts: readonly ConflictRowView[] = conflictsResult.ok ? conflictsResult.data : [];
  const resolutions: readonly ResolutionRowView[] = resolutionsResult.ok
    ? resolutionsResult.data
    : [];

  return (
    <AppShell locale={localeValue} pagePath="platform/sync-conflicts" title={d.syncConflictsTitle}>
      <SyncConflictsBoard
        initial={conflicts}
        resolutions={resolutions}
        labels={{
          title: d.syncConflictsTitle,
          subtitle: d.syncConflictsSubtitle,
          empty: d.syncConflictsEmpty,
          entityLabel: d.syncConflictsEntityLabel,
          reasonLabel: d.syncConflictsReasonLabel,
          resolvedLabel: d.syncConflictsResolvedLabel,
          unresolvedLabel: d.syncConflictsUnresolvedLabel,
          resolveAction: d.syncConflictsResolveAction,
          keepServer: d.syncConflictsKeepServer,
          keepClient: d.syncConflictsKeepClient,
          manualMerge: d.syncConflictsManualMerge,
          noteLabel: d.syncConflictsNoteLabel,
          notePlaceholder: d.syncConflictsNotePlaceholder,
          submit: d.syncConflictsSubmit,
          noticeResolved: d.syncConflictsNoticeResolved,
          actionFailed: d.syncConflictsActionFailed,
          registerTitle: d.syncConflictsRegisterTitle,
          registerEmpty: d.syncConflictsRegisterEmpty,
        }}
      />
    </AppShell>
  );
}
