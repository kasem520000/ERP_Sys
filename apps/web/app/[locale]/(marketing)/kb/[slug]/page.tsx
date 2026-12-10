/**
 * PHASE-059 (W-163 — T-11, D-12/D-01) — /{locale}/kb/[slug] (PUBLIC):
 * one published bilingual article (the 0199 projection by slug; the
 * view counter is the KB's own designed axis) + the helpful vote
 * button (the reader's own — rate-limited at the API).
 */
import { notFound } from "next/navigation";
import type { JSX } from "react";

import { PublicShell } from "../../../../../components/public-shell";
import { KbHelpfulButton } from "../../../../../components/kb-helpful-button";
import { getDictionary, isLocale, type Locale } from "../../../../../i18n/dictionaries";
import { formatDateTime, localizedName } from "../../../../../lib/messages";
import { fetchApi } from "../../../../../lib/server-api";
import type { PublicKbArticleBodyRow } from "../../../../../lib/api-types";

export default async function KbArticlePage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<JSX.Element> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) {
    notFound();
  }
  const localeValue = locale as Locale;
  const d = getDictionary(localeValue);

  const article = await fetchApi<PublicKbArticleBodyRow | null>(
    `public/support/kb/${encodeURIComponent(slug)}`,
  );
  if (!article.ok) {
    return (
      <PublicShell locale={localeValue} pagePath="kb" title={d.kbPublicTitle} layout="page">
        <p className="text-sm text-gray-600">{d.kbPublicEmpty}</p>
      </PublicShell>
    );
  }
  if (article.data === null) {
    // The A7 parity: unknown/draft/archived render the identical empty.
    notFound();
  }

  const row = article.data;

  return (
    <PublicShell locale={localeValue} pagePath="kb" title={d.kbPublicTitle} layout="page">
      <a href={`/${locale}/kb`} className="text-sm text-primary-700 underline-offset-2 hover:underline">
        ← {d.kbPublicBack}
      </a>
      <article className="flex flex-col gap-3">
        <h1 lang={localeValue} className="text-xl font-semibold text-gray-900">
          {localizedName(row.title, row.title_ar, localeValue)}
        </h1>
        <p className="flex flex-wrap gap-2 text-xs text-gray-500">
          <span dir={localeValue === "ar" ? "rtl" : "ltr"}>
            {d.kbPublishedOn} {formatDateTime(row.published_at, localeValue)}
          </span>
          <span dir="ltr">· {row.view_count} {d.kbPublicViews}</span>
          <span dir="ltr">· {row.helpful_count} {d.kbPublicHelpfulCount}</span>
        </p>
        <div
          lang={localeValue}
          className="whitespace-pre-wrap text-sm leading-6 text-gray-800"
        >
          {localizedName(row.body, row.body_ar, localeValue)}
        </div>
        <KbHelpfulButton locale={localeValue} slug={row.slug} />
      </article>
    </PublicShell>
  );
}
