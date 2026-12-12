/**
 * /{locale}/crm/campaigns — the campaigns console (PHASE-060 T-04,
 * MASTER-PLAN D-04): the register + the LEAD|PARTNER attribution
 * members + the memo costs (never auto-posted — the honest boundary) +
 * the ROI read (the documented 30-day attribution window). The console
 * rides the `crm.campaigns` permission + the `crm.depth` feature gate —
 * 403 renders the forbidden state; the supporting pools (partners,
 * leads) degrade to empty. The opportunity board at /crm/opportunities
 * and the LEAD board at /crm/pipeline are untouched (audit §21).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { CrmCampaignsConsole } from "../../../../components/crm-campaigns";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { CampaignWireRow, LeadRow, PartnerRow } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function CrmCampaignsPage({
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

  // The register read is the primary; the member-dialog pools (partners +
  // leads) degrade to empty (their own permission planes).
  const [campaigns, partners, leads] = await Promise.all([
    fetchApi<readonly CampaignWireRow[]>("crm/campaigns?limit=200"),
    fetchApi<readonly PartnerRow[]>("partners/partners?limit=200").catch(() => ({
      ok: true as const,
      status: 200 as number,
      data: [] as readonly PartnerRow[],
    })),
    fetchApi<readonly LeadRow[]>("crm/leads?limit=200").catch(() => ({
      ok: true as const,
      status: 200 as number,
      data: [] as readonly LeadRow[],
    })),
  ]);

  if (!campaigns.ok && campaigns.status === 401) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!campaigns.ok) {
    const forbidden = campaigns.status === 403 || campaigns.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, campaigns.error, campaigns.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    content = (
      <CrmCampaignsConsole
        locale={localeValue}
        initialCampaigns={campaigns.data}
        partners={partners.ok ? partners.data : []}
        leads={leads.ok ? leads.data : []}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="crm/campaigns" title={d.crmCampaignTitle}>
      {content}
    </AppShell>
  );
}
