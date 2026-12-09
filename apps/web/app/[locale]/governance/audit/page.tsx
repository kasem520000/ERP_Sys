/**
 * /{locale}/governance/audit — the AuditProgram screen's server page (PHASE-058
 * W-147 — T-14, D-21, dated 2026-12-09): the register read + the session
 * read ride the BFF; a 401 redirects to login; a 403 renders the honest
 * forbidden ErrorState; the permission flag derives from the session's
 * own permission set (the seeded matrix row `governance.audit`).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AuditProgramBoard } from "../../../../components/audit-program-board";
import { AppShell } from "../../../../components/app-shell";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession, AuditRecordRowView } from "../../../../lib/api-types";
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
  const [recordsResult, session] = await Promise.all([
    fetchApi<readonly AuditRecordRowView[]>("governance/audit"),
    fetchApi<CurrentSession>("identity/sessions/current"),
  ]);
  if ((!recordsResult.ok && recordsResult.status === 401) || (!session.ok && session.status === 401)) {
    redirect(`/${locale}/login`);
  }
  const records = recordsResult.ok ? recordsResult.data : [];
  const recordsError = recordsResult.ok
    ? null
    : localizedApiError(d, recordsResult.error, recordsResult.retryAfterSeconds);

  let content: JSX.Element;
  if (!recordsResult.ok && (recordsResult.status === 403 || recordsResult.error.code === "FORBIDDEN")) {
    content = <ErrorState title={d.errorsForbidden} />;
  } else {
    const permissions = session.ok ? session.data.permissions : [];
    content = (
      <AuditProgramBoard
        locale={localeValue}
        initialRecords={records}
        recordsError={recordsError}
        canManage={permissions.includes("governance.audit")}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="governance/audit" title={d.auditProgramTitle}>
      {content}
    </AppShell>
  );
}
