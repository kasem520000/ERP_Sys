/**
 * /{locale}/tax/audit-file — THE SAF-T-STYLE AUDIT-FILE EXPORT
 * WIZARD (PHASE-054 W-79 — T-15, D-16; gated on the 0152-seeded
 * tax.audit_file.export key — the export act itself): the window
 * step + the export act + the result card (the file face: the
 * schema version, the signed URL, the sha256 digest, the byte
 * size, the expiry) + the download link. A SAF-T-STYLE map per the
 * documented schema — never a national-conformance claim.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";
import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { TaxAuditFileWizard } from "../../../../components/tax-audit-file-wizard";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CurrentSession } from "../../../../lib/api-types";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function TaxAuditFilePage({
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

  // A pure act surface — the only read is the session (the page's own
  // gate: an unentitled viewer sees the honest forbidden state).
  const session = await fetchApi<CurrentSession>("identity/sessions/current");
  if (!session.ok && session.status === 401) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!session.ok) {
    const forbidden = session.status === 403 || session.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={forbidden ? d.errorsForbidden : d.errorsGeneric}
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    const permissions = session.data.permissions;
    content = (
      <TaxAuditFileWizard
        locale={localeValue}
        canExport={permissions.includes("tax.audit_file.export")}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="tax/audit-file" title={d.taxAuditFileTitle}>
      {content}
    </AppShell>
  );
}
