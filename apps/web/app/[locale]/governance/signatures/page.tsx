/**
 * /{locale}/governance/signatures — the Signature screen's server page (PHASE-058
 * W-147 — T-14, D-21, dated 2026-12-09): the register read + the session
 * read ride the BFF; a 401 redirects to login; a 403 renders the honest
 * forbidden ErrorState; the permission flag derives from the session's
 * own permission set (the seeded matrix row `governance.signatures`).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { SignatureBoard } from "../../../../components/signature-board";
import { AppShell } from "../../../../components/app-shell";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession, SignatureRequestRowView } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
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
  const [requestsResult, session] = await Promise.all([
    fetchApi<readonly SignatureRequestRowView[]>("governance/signatures"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if ((!requestsResult.ok && requestsResult.status === 401) || (!session.ok && session.status === 401)) {
    redirect(`/${locale}/login`);
  }
  const requests = requestsResult.ok ? requestsResult.data : [];
  const requestsError = requestsResult.ok
    ? null
    : localizedApiError(d, requestsResult.error, requestsResult.retryAfterSeconds);

  let content: JSX.Element;
  if (!requestsResult.ok && (requestsResult.status === 403 || requestsResult.error.code === "FORBIDDEN")) {
    content = <ErrorState title={d.errorsForbidden} />;
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <SignatureBoard
        locale={localeValue}
        initialRequests={requests}
        requestsError={requestsError}
        canManage={permissions.includes("governance.signatures")}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="governance/signatures" title={d.esignTitle}>
      {content}
    </AppShell>
  );
}
