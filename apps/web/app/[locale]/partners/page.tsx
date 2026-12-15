/**
 * /{locale}/partners — partner directory (requires partners.view; 403 →
 * "no permission" state). The server fetches page one (paginated envelope
 * → rows + cursor meta); the client table owns filters, debounced search
 * and cursor pagination. All mutations happen on the detail page.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../components/client-ui";

import { AppShell } from "../../../components/app-shell";
import { PartnersTable } from "../../../components/partners-table";
import { RetryButton } from "../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../i18n/dictionaries";
import type { CustomFieldDefinitionRow, CurrentSession, PartnerRow } from "../../../lib/api-types";
import { localizedApiError } from "../../../lib/messages";
import { resolveNumeralsPreference } from "../../../lib/numerals-preference";
import { fetchApi, requireSessionToken } from "../../../lib/server-api";

const PAGE_LIMIT = 25;

export default async function PartnersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<JSX.Element> {
  const { locale } = await params;
  const kindParam = (await searchParams).kind;
  const initialKind = typeof kindParam === "string" ? kindParam : "";
  if (!isLocale(locale)) {
    notFound();
  }
  const localeValue = locale as Locale;
  const d = getDictionary(localeValue);

  await requireSessionToken(localeValue);

  const [partners, customFields, session, numerals] = await Promise.all([
    fetchApi<readonly PartnerRow[]>(
      `partners/partners?limit=${PAGE_LIMIT}`,
    ),
    // WEB-036: the partner surface (session route) — dynamic list columns;
    // any failure degrades to the plain table (starter tenants ship zero).
    fetchApi<readonly CustomFieldDefinitionRow[]>(
      "configuration/custom-fields/surface?entityType=partners",
    ),
    // PHASE-062 (W-212 — FD-01): the caller's permission keys — the bulk
    // plane's client intersection input (the session route; a failure
    // degrades to the plain table — the selection column never renders).
    fetchApi<CurrentSession>("identity/sessions/current"),
    // PHASE-063 (W-243 — T-13, OA-01): the per-user numerals preference
    // (the 062-stored flag; the credit-limit cell renders ٠١٢٣٤٥٦٧٨٩ for
    // an arabic-indic user while the CSV export stays ASCII — the law).
    resolveNumeralsPreference(),
  ]);
  if ((!partners.ok && partners.status === 401) || (!session.ok && session.status === 401)) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!partners.ok) {
    const forbidden = partners.status === 403 || partners.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, partners.error, partners.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    content = (
      <PartnersTable
        locale={localeValue}
        initialRows={partners.data}
        initialHasMore={partners.meta?.hasMore ?? false}
        initialNextCursor={partners.meta?.nextCursor}
        customFieldDefinitions={customFields.ok ? customFields.data : []}
        permissions={session.ok ? session.data.permissions : []}
        sessionUserId={session.ok ? session.data.user.id : ""}
        initialKind={initialKind}
        numerals={numerals}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="partners" title={d.navPartnersDirectory}>
      {content}
    </AppShell>
  );
}
