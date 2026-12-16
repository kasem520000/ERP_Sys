/**
 * /{locale}/accounting/journals/[id] — journal detail: the draft document
 * with its lines and lifecycle actions (submit/approve/post from here for
 * a single entry), or — once posted — the immutable ledger entry view via
 * the GL drill-down endpoint (lines + source chain, INV-006).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../../components/client-ui";

import { AppShell } from "../../../../../components/app-shell";
import { JournalDetailPanel } from "../../../../../components/journal-detail-panel";
import { RetryButton } from "../../../../../components/retry-button";
import { WorkflowTimeline } from "../../../../../components/workflow-timeline";
import { getDictionary, isLocale, type Locale } from "../../../../../i18n/dictionaries";
import type {
  AccountRow,
  CurrentSession,
  DerivedEntitlements,
  JournalEntryRow,
  JournalLineRow,
  ManualJournalRow,
  TafqeetLine,
} from "../../../../../lib/api-types";
import { localizedApiError } from "../../../../../lib/messages";
import { resolveCalendarPreference } from "../../../../../lib/calendar-preference";
import { fetchApi, requireSessionToken } from "../../../../../lib/server-api";

export default async function JournalDetailPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}): Promise<JSX.Element> {
  const { locale, id } = await params;
  if (!isLocale(locale)) {
    notFound();
  }
  const localeValue = locale as Locale;
  const d = getDictionary(localeValue);

  await requireSessionToken(localeValue);

  const [draft, entry, accounts, session, calendar, entitlements] = await Promise.all([
    // PHASE-063 (W-235 — T-05): the GET detail payload may carry the
    // on-screen amount-in-words line (the api's flag-gated +
    // fail-closed enrichment — the Σ debit total narrated in the
    // entry's own currency through the W-234 platform).
    fetchApi<{
      draft: ManualJournalRow;
      lines: Array<{ direction: string; amount: string; accountId: string; memo: string | null }>;
      tafqeet?: TafqeetLine;
    }>(`accounting/journal-entries/${id}`),
    // Posted view through the GL drill-down (works once the id is a ledger entry).
    fetchApi<{ entry: JournalEntryRow; lines: JournalLineRow[] }>(`accounting/gl/entries/${id}`),
    fetchApi<readonly AccountRow[]>("accounting/accounts?limit=500"),
    fetchApi<CurrentSession>("identity/sessions/current"),
    // PHASE-063 (W-232 — T-02): the flag-gated calendar preference (the
    // sampled TIMELINE surface's dual render).
    resolveCalendarPreference(),
    // PHASE-064 (W-261 — T-13, PP-16): the entry-narrative plane's own
    // floor — the entitlements read degrades the PP-16 act OFF (the
    // fail-closed law; the api re-checks the family flag + the
    // journal surface's own key at every call either way).
    fetchApi<DerivedEntitlements>("tenancy/entitlements"),
  ]);
  if (
    (!draft.ok && draft.status === 401) ||
    (!entry.ok && entry.status === 401) ||
    (!session.ok && session.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!draft.ok) {
    const forbidden = draft.status === 403 || draft.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, draft.error, draft.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    // PHASE-064 (W-261 — T-13, PP-16): THE ENTRY-NARRATIVE FLOOR —
    // fail-closed OFF: the «why this entry exists» act renders ONLY for
    // a tenant carrying the ai.suggest family flag AND a session
    // carrying the journal surface's own view key (a failed read keeps
    // the panel EXACTLY as before; the api re-checks both at every
    // call either way — the triple gate).
    const narrationEnabled =
      entitlements.ok &&
      entitlements.data.featureKeys.includes("ai.suggest") &&
      permissions.includes("accounting.journal_entries.view");
    content = (
      <div className="flex flex-col gap-4">
        <JournalDetailPanel
          locale={localeValue}
          journalId={id}
          draft={draft.data.draft}
          draftLines={draft.data.lines}
          posted={entry.ok ? entry.data : null}
          accounts={accounts.ok ? accounts.data : []}
          canApprove={permissions.includes("accounting.journal_entries.approve")}
          canPost={permissions.includes("accounting.journal_entries.post")}
          canReverse={permissions.includes("accounting.journal_entries.reverse")}
          tafqeet={draft.data.tafqeet ?? null}
          narrationEnabled={narrationEnabled}
        />
        {/* PHASE-052 (W-48 — T-12, PP-17): the workflow timeline embedded
         * on the FIRST bound detail surface (the manual journals — the
         * bridge's parity target); the read gates on workflow.history.view
         * (the 0130-seeded matrix §3.30 key — the section never renders for
         * a reader without it; the flag floor rides the API's own gate). */}
        {permissions.includes("workflow.history.view") ? (
          <WorkflowTimeline
            locale={localeValue}
            triggerEntity="manual_journal"
            documentId={id}
            calendar={calendar}
          />
        ) : null}
      </div>
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="accounting/journals" title={d.accountingPreviewTitle}>
      {content}
    </AppShell>
  );
}
