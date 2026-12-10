/**
 * PHASE-059 (W-163 — T-11, D-12) — /{locale}/platform/kb (platform
 * ops): THE KB AUTHORING CONSOLE — permission-gated on platform.kb
 * (the 0060 law); the nav row carries the platform.ops_console feature
 * key. The PUBLIC /kb page (the marketing group) is ungated — this row
 * points at the AUTHORING console only.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { AppShell } from "../../../../components/app-shell";
import { KbConsoleBoard } from "../../../../components/kb-console-board";
import { ErrorState } from "../../../../components/client-ui";
import { InfoNotice } from "../../../../components/notices";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";
import type { KbArticleConsoleRow } from "../../../../lib/api-types";

export default async function PlatformKbPage({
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

  const articles = await fetchApi<readonly KbArticleConsoleRow[]>("platform/kb/articles");
  if (!articles.ok && articles.status === 401) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!articles.ok) {
    const forbidden = articles.status === 403 || articles.error.code === "FORBIDDEN";
    content = forbidden ? (
      <InfoNotice>{d.platformNoAccess}</InfoNotice>
    ) : (
      <ErrorState
        title={localizedApiError(d, articles.error, articles.retryAfterSeconds)}
        retry={<RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    content = (
      <div className="flex flex-col gap-4">
        <p lang={localeValue} className="max-w-3xl text-sm text-gray-600">
          {d.kbConsoleSubtitle}
        </p>
        <KbConsoleBoard locale={localeValue} articles={articles.data} />
      </div>
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="platform/kb" title={d.kbConsoleTitle}>
      {content}
    </AppShell>
  );
}
