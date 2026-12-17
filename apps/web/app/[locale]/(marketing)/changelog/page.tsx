/**
 * PHASE-065 (W-278 — T-11, CR-35, D-18 — dated 2026-12-18) —
 * /{locale}/changelog (PUBLIC, route group (marketing)): THE PUBLIC
 * CHANGELOG FEED — the anonymous "what's new" reading over the platform
 * tenant's own published 062 changelog_entries rows (DF-48's public
 * plane; UX-02's completion): the published entries newest-first, each
 * with its bilingual title + body + the published date.
 *
 * THE D-18 LAW: the page reads through the BFF at GET
 * /api/v1/public/changelog (the PUBLIC_ROUTES row — rate-limited), which
 * resolves through the 0246 SECURITY DEFINER projection — PUBLISHED
 * rows ONLY (a DRAFT or UNPUBLISHED entry NEVER renders; another
 * tenant's rows are structurally invisible). The pricing/status/kb
 * public-page pattern verbatim: public, bilingual, NO session.
 */
import { notFound } from "next/navigation";
import type { JSX } from "react";

import { ErrorNotice } from "../../../../components/notices";
import { PublicShell } from "../../../../components/public-shell";
import { RetryButton } from "../../../../components/retry-button";
import { ErrorState } from "../../../../components/client-ui";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import { formatDateTime, localizedApiError } from "../../../../lib/messages";
import { fetchApi } from "../../../../lib/server-api";

/** The feed row (the 0246 projection's own shape — the api-types mirror). */
interface PublicChangelogEntryRow {
  readonly id: string;
  readonly entryVersion: string;
  readonly title: { readonly ar?: string; readonly en?: string };
  readonly body: { readonly ar?: string; readonly en?: string };
  readonly publishedAt: string;
}

/** The locale's own member of a bilingual pair (the honest fallback:
 * the other locale renders when a member is absent — never a blank). */
function memberOf(pair: { ar?: string; en?: string }, locale: Locale): string {
  const own = locale === "ar" ? pair.ar : pair.en;
  if (own !== undefined && own.trim().length > 0) {
    return own;
  }
  return pair.ar ?? pair.en ?? "—";
}

export default async function PublicChangelogPage({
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

  // Public route — works with or without a session (the pricing-page
  // pattern: the anonymous reader holds no session and no key).
  const feed = await fetchApi<readonly PublicChangelogEntryRow[]>("public/changelog");

  let content: JSX.Element;
  if (!feed.ok) {
    content = (
      <ErrorState
        title={localizedApiError(d, feed.error, feed.retryAfterSeconds)}
        retry={<RetryButton label={d.retryLabel} />}
      />
    );
  } else if (feed.data.length === 0) {
    content = <ErrorNotice>{d.changelogPublicEmpty}</ErrorNotice>;
  } else {
    content = (
      <div className="flex flex-col gap-4">
        {feed.data.map((row) => (
          <article
            key={row.id}
            className="rounded-lg border border-subtle bg-surface-card p-4 shadow-e1"
          >
            <header className="flex flex-wrap items-center justify-between gap-2">
              <h2 lang={localeValue} className="text-md font-semibold text-gray-900">
                {memberOf(row.title, localeValue)}
              </h2>
              <span
                dir="ltr"
                className="rounded-sm border border-subtle bg-gray-100 px-2 py-1 font-mono text-xs text-gray-900"
              >
                {row.entryVersion}
              </span>
            </header>
            <p className="mt-2 whitespace-pre-line text-sm text-gray-800">
              {memberOf(row.body, localeValue)}
            </p>
            <p className="mt-2 text-xs text-gray-600">
              {d.changelogPublishedOn} {formatDateTime(row.publishedAt, localeValue)}
            </p>
          </article>
        ))}
      </div>
    );
  }

  return (
    <PublicShell
      locale={localeValue}
      pagePath="changelog"
      title={d.changelogPublicTitle}
      layout="page"
    >
      <p className="max-w-3xl text-sm text-gray-600">{d.changelogPublicIntro}</p>
      {content}
    </PublicShell>
  );
}
