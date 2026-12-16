/**
 * /{locale}/ai/ocr — THE OCR REVIEW BOARD (PHASE-064 W-254 — T-07; the
 * registry row `ai.ocr`, the AI group's second item — the review queue
 * over the staged ai_suggestions rows): the supplier-match proposal
 * card + the field-level confidence highlighting + the accept/reject/
 * dismiss acts — the accept creates the AP DRAFT through the EXISTING
 * SupplierInvoiceService under the confirming user's identity.
 *
 * THE HONEST FLOORS (the copilot page's own shape):
 * - THE FLAG FLOOR (fail-closed OFF): a tenant without the ai.ocr
 *   family flag (or a failed entitlements read) renders the honest
 *   not-enabled state — never an error page, never half a board (the
 *   API's own RequireFeature gate stays the enforcement either way).
 * - THE PERMISSION FLOOR: a session without ai.ocr.use renders the
 *   localized forbidden state (the nav row hides for them too — the
 *   registry-driven visibility law); a session with the key gets the
 *   board, and every review act re-checks the key at the api (the
 *   confirm executes under the confirming user's own identity —
 *   INV-045 clause (2); the review states are the tenant's own
 *   ledger, never a client-side guess).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AiOcrBoard, type OcrSuggestionRow } from "../../../../components/ai-ocr-board";
import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { AccountRow, BranchRow, CurrentSession, DerivedEntitlements, PartnerRow } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function AiOcrPage({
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
  const [queue, suppliers, branches, accounts, session, entitlements] = await Promise.all([
    fetchApi<{ rows: OcrSuggestionRow[] }>("ai/ocr/queue?status=pending"),
    fetchApi<readonly PartnerRow[]>("partners/partners?kind=SUPPLIER&limit=100"),
    // The branch registry is a tenancy permission — on failure the
    // review drawer degrades to an empty list (the zatca-devices rule).
    fetchApi<readonly BranchRow[]>("tenancy/branches"),
    fetchApi<readonly AccountRow[]>("accounting/accounts?limit=500"),
    fetchApi<CurrentSession>("identity/sessions/current"),
    fetchApi<DerivedEntitlements>("tenancy/entitlements"),
  ]);
  if ((!queue.ok && queue.status === 401) || (!session.ok && session.status === 401)) {
    redirect(`/${locale}/login`);
  }

  // THE FLAG FLOOR — fail-closed OFF: an unflagged tenant (or a failed
  // entitlements read) renders the honest not-enabled state.
  const ocrFlag = entitlements.ok && entitlements.data.featureKeys.includes("ai.ocr");
  if (!ocrFlag) {
    return (
      <AppShell locale={localeValue} pagePath="ai/ocr" title={d.aiOcrTitle}>
        <h1 className="text-lg font-semibold text-gray-900">{d.aiOcrFlagOffTitle}</h1>
        <p className="text-sm text-gray-600">{d.aiOcrFlagOffNote}</p>
      </AppShell>
    );
  }

  if (!queue.ok) {
    return (
      <AppShell locale={localeValue} pagePath="ai/ocr" title={d.aiOcrTitle}>
        <ErrorState
          title={localizedApiError(d, queue.error, queue.retryAfterSeconds)}
          retry={<RetryButton label={d.retryLabel} />}
        />
      </AppShell>
    );
  }

  // THE PERMISSION FLOOR — the surface key gates the board (the api
  // re-checks every act; the confirm's own actor is the human).
  const canUse = session.ok && session.data.permissions.includes("ai.ocr.use");
  const content = canUse ? (
    <AiOcrBoard
      locale={localeValue}
      initialQueue={queue.data.rows}
      suppliers={suppliers.ok ? suppliers.data : []}
      branches={branches.ok ? branches.data : []}
      expenseAccounts={(accounts.ok ? accounts.data : []).filter((a) => a.type === "EXPENSE" && a.isPostable)}
    />
  ) : (
    <ErrorState title={d.aiOcrErrForbidden} />
  );

  return (
    <AppShell locale={localeValue} pagePath="ai/ocr" title={d.aiOcrTitle}>
      {content}
    </AppShell>
  );
}
