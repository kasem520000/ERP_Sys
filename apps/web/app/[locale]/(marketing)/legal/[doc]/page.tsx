/**
 * PHASE-065 (W-278 — T-11, CR-35, D-17 — dated 2026-12-18) —
 * /{locale}/legal/[doc] (PUBLIC, route group (marketing)): THE LEGAL
 * LIBRARY'S DOC PAGES — the five bilingual public readings (Privacy ·
 * Terms · DPA · SLA · AUP), each an HONEST summary of what the platform
 * does (the verifiable codebase + docs/legal/ canonical drafts) with
 * the DRAFT-pending-legal-review banner stated plainly (DR-024-02's own
 * law: nothing is presented as final legal content until counsel signs
 * off — the retention + contact numbers are the documented
 * deployment-time placeholders, never fabricated commitments).
 *
 * THE CLOSED SET: the doc param accepts EXACTLY the library's five
 * members; anything else renders 404 (never an existence oracle — there
 * is nothing to probe beyond the closed vocabulary).
 */
import { notFound } from "next/navigation";
import type { JSX } from "react";

import { PublicShell } from "../../../../../components/public-shell";
import {
  getDictionary,
  isLocale,
  type Dictionary,
  type Locale,
} from "../../../../../i18n/dictionaries";

const LEGAL_DOCS = ["privacy", "terms", "dpa", "sla", "aup"] as const;
type LegalDoc = (typeof LEGAL_DOCS)[number];

function isLegalDoc(value: string): value is LegalDoc {
  return (LEGAL_DOCS as readonly string[]).includes(value);
}

const DOC_TITLE_KEYS: Readonly<Record<LegalDoc, keyof Dictionary>> = {
  privacy: "legalDocTitlePrivacy",
  terms: "legalDocTitleTerms",
  dpa: "legalDocTitleDpa",
  sla: "legalDocTitleSla",
  aup: "legalDocTitleAup",
};

/** The doc → sections map (typed keys only — never stringly access). */
const DOC_SECTIONS: Readonly<
  Record<LegalDoc, readonly { heading: keyof Dictionary; body: keyof Dictionary }[]>
> = {
  privacy: [
    { heading: "legalPrivacyDataHeading", body: "legalPrivacyDataBody" },
    { heading: "legalPrivacyRetentionHeading", body: "legalPrivacyRetentionBody" },
    { heading: "legalPrivacyRightsHeading", body: "legalPrivacyRightsBody" },
  ],
  terms: [
    { heading: "legalTermsServiceHeading", body: "legalTermsServiceBody" },
    { heading: "legalTermsBoundariesHeading", body: "legalTermsBoundariesBody" },
    { heading: "legalTermsChangesHeading", body: "legalTermsChangesBody" },
  ],
  dpa: [
    { heading: "legalDpaRolesHeading", body: "legalDpaRolesBody" },
    { heading: "legalDpaSubprocessorsHeading", body: "legalDpaSubprocessorsBody" },
    { heading: "legalDpaSecurityHeading", body: "legalDpaSecurityBody" },
  ],
  sla: [
    { heading: "legalSlaTargetsHeading", body: "legalSlaTargetsBody" },
    { heading: "legalSlaMeasurementHeading", body: "legalSlaMeasurementBody" },
    { heading: "legalSlaSupportHeading", body: "legalSlaSupportBody" },
  ],
  aup: [
    { heading: "legalAupProhibitedHeading", body: "legalAupProhibitedBody" },
    { heading: "legalAupFairUseHeading", body: "legalAupFairUseBody" },
    { heading: "legalAupEnforcementHeading", body: "legalAupEnforcementBody" },
  ],
};

export default async function LegalDocPage({
  params,
}: {
  params: Promise<{ locale: string; doc: string }>;
}): Promise<JSX.Element> {
  const { locale, doc } = await params;
  if (!isLocale(locale) || !isLegalDoc(doc)) {
    notFound();
  }
  const localeValue = locale as Locale;
  const d = getDictionary(localeValue);

  return (
    <PublicShell
      locale={localeValue}
      pagePath={`legal/${doc}`}
      title={d[DOC_TITLE_KEYS[doc]]}
      layout="page"
    >
      <p
        role="note"
        className="max-w-3xl rounded-md border border-warning-border bg-warning-bg px-3 py-2 text-sm text-warning-text"
      >
        {d.legalDraftNote}
      </p>
      <div className="flex flex-col gap-4">
        {DOC_SECTIONS[doc].map((section) => (
          <section
            key={String(section.heading)}
            aria-labelledby={`legal-${doc}-${String(section.heading)}`}
            className="rounded-lg border border-subtle bg-surface-card p-4 shadow-e1"
          >
            <h2
              id={`legal-${doc}-${String(section.heading)}`}
              lang={localeValue}
              className="text-md font-semibold text-gray-900"
            >
              {d[section.heading]}
            </h2>
            <p className="mt-1 whitespace-pre-line text-sm text-gray-800">{d[section.body]}</p>
          </section>
        ))}
      </div>
      <p className="text-sm text-gray-700">
        <a
          href={`/${localeValue}/legal`}
          className="font-medium underline-offset-2 hover:underline"
        >
          {d.legalBackToLibrary}
        </a>
      </p>
    </PublicShell>
  );
}
