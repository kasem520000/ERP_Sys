/**
 * PHASE-065 (W-278 — T-11, CR-35, D-17 — dated 2026-12-18) —
 * /{locale}/legal (PUBLIC, route group (marketing)): THE PUBLIC LEGAL
 * LIBRARY — UX-02's public completion (the phase doc §2 item 6: «legal
 * library bilingual public pages (Terms/DPA/SLA/AUP)»).
 *
 * THE SUPERSESSION (disclosed): the 062 W-221 interim in-app reading
 * (the session-gated AppShell page whose own header said «the PUBLIC
 * pages complete in PHASE-065») is superseded by THIS public library —
 * the same path /legal now serves EVERY reader (anonymous + sessioned;
 * the login footer + the settings + help doors keep working unchanged).
 * The canonical drafts live in docs/legal/ (PRIVACY_NOTICES.md +
 * GOVERNANCE.md + ACCESSIBILITY_STATEMENT.md) — the DRAFT-pending-
 * legal-review posture renders HONESTLY on every page (the banner
 * states it plainly, per DR-024-02's own law: nothing is presented as
 * final legal content until counsel signs off; the contact + retention
 * numbers are the documented deployment-time placeholders).
 *
 * THE D-17 LAW: STATIC bilingual content (code + i18n — NO api rows, no
 * new public routes). The pricing-page pattern verbatim.
 */
import { notFound } from "next/navigation";
import type { JSX } from "react";

import { PublicShell } from "../../../../components/public-shell";
import {
  getDictionary,
  isLocale,
  type Dictionary,
  type Locale,
} from "../../../../i18n/dictionaries";

/** The library's closed doc set (the [doc] route's own vocabulary). */
const LEGAL_DOCS = ["privacy", "terms", "dpa", "sla", "aup"] as const;

/** The doc → title-key map (typed — never a stringly access). */
const DOC_TITLE_KEYS: Readonly<Record<(typeof LEGAL_DOCS)[number], keyof Dictionary>> = {
  privacy: "legalDocTitlePrivacy",
  terms: "legalDocTitleTerms",
  dpa: "legalDocTitleDpa",
  sla: "legalDocTitleSla",
  aup: "legalDocTitleAup",
};

/** The doc → summary-key map (typed). */
const DOC_SUMMARY_KEYS: Readonly<Record<(typeof LEGAL_DOCS)[number], keyof Dictionary>> = {
  privacy: "legalDocSummaryPrivacy",
  terms: "legalDocSummaryTerms",
  dpa: "legalDocSummaryDpa",
  sla: "legalDocSummarySla",
  aup: "legalDocSummaryAup",
};

export default async function LegalLibraryPage({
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
    <PublicShell locale={localeValue} pagePath="legal" title={d.legalLibraryTitle} layout="page">
      <p
        role="note"
        className="max-w-3xl rounded-md border border-warning-border bg-warning-bg px-3 py-2 text-sm text-warning-text"
      >
        {d.legalDraftNote}
      </p>
      <p className="max-w-3xl text-sm text-gray-600">{d.legalLibraryIntro}</p>
      <div className="flex flex-col gap-3">
        {LEGAL_DOCS.map((doc) => (
          <a
            key={doc}
            href={`/${localeValue}/legal/${doc}`}
            className="rounded-lg border border-subtle bg-surface-card p-4 shadow-e1 outline-none hover:bg-surface-sunken focus-visible:ring-2 focus-visible:ring-primary-500"
          >
            <h2 lang={localeValue} className="text-md font-semibold text-gray-900">
              {d[DOC_TITLE_KEYS[doc]]}
            </h2>
            <p className="mt-1 text-sm text-gray-800">{d[DOC_SUMMARY_KEYS[doc]]}</p>
          </a>
        ))}
      </div>
    </PublicShell>
  );
}
