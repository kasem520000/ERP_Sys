/**
 * PHASE-059 (W-163 — T-11, CR-29/PL-20, D-12/D-01) — /{locale}/kb
 * (PUBLIC, route group (marketing)): THE PUBLIC BILINGUAL KNOWLEDGE
 * BASE — the published articles list (the 0199 definer projections:
 * PUBLISHED rows only — a DRAFT or ARCHIVED article NEVER renders).
 */
import { notFound } from "next/navigation";
import type { JSX } from "react";

import { ErrorNotice } from "../../../../components/notices";
import { PublicShell } from "../../../../components/public-shell";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi } from "../../../../lib/server-api";
import type { PublicKbArticleRow } from "../../../../lib/api-types";

export default async function KbPage({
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

  const articles = await fetchApi<readonly PublicKbArticleRow[]>("public/support/kb");
  if (!articles.ok) {
    return (
      <PublicShell locale={localeValue} pagePath="kb" title={d.kbPublicTitle} layout="page">
        <ErrorNotice>{localizedApiError(d, articles.error, articles.retryAfterSeconds)}</ErrorNotice>
      </PublicShell>
    );
  }

  const rows = [...articles.data].sort((a, b) =>
    localeValue === "ar" ? a.title_ar.localeCompare(b.title_ar, "ar") : a.title.localeCompare(b.title),
  );

  return (
    <PublicShell locale={localeValue} pagePath="kb" title={d.kbPublicTitle} layout="page">
      <p className="max-w-2xl text-sm text-gray-600">{d.kbPublicIntro}</p>
      {rows.length === 0 ? (
        <p className="text-sm text-gray-600">{d.kbPublicEmpty}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((row) => (
            <li key={row.id}>
              <a
                href={`/${locale}/kb/${encodeURIComponent(row.slug)}`}
                className="flex flex-col gap-1 rounded-lg border border-subtle bg-surface-card p-4 hover:border-strong"
              >
                <span className="text-md font-semibold text-gray-900">
                  {localeValue === "ar" ? row.title_ar : row.title}
                </span>
                <span className="flex flex-wrap gap-2 text-xs text-gray-500">
                  <span>{row.category}</span>
                  <span dir="ltr">· {row.helpful_count} {d.kbPublicHelpfulCount}</span>
                  <span dir="ltr">· {row.view_count} {d.kbPublicViews}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </PublicShell>
  );
}
