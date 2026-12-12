/**
 * /{locale}/crm/opportunities — the opportunity pipeline board
 * (PHASE-060 T-03, MASTER-PLAN D-01): the tenant's configurable stage
 * columns with drag-between-stages (the audited move endpoint), the
 * weighted header per OPEN column (INV-043's shared derivation — the
 * /opportunities/weighted rows verbatim), the create dialog, the edit
 * dialog (OPEN only — the frozen guard), and the LOST-reason dialog.
 * The board rides the `crm.opportunities` permission + the `crm.depth`
 * feature gate — 403 renders the forbidden state; the supporting reads
 * (users pool, partners pool) degrade to empty. The LEAD board at
 * /crm/pipeline is untouched (audit §21) — the two boards coexist.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { CrmOpportunitiesBoard } from "../../../../components/crm-opportunities";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type {
  OpportunityWireRow,
  PartnerRow,
  PipelineStageWireRow,
  TenantUserRow,
  WeightedPipelineWireRow,
} from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function CrmOpportunitiesPage({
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

  // The board reads (the stages first — the lazy-seed ladder rides the
  // API's own listStages): degrade-empty the supporting pools.
  const [stages, rows, weighted, users, partners] = await Promise.all([
    fetchApi<readonly PipelineStageWireRow[]>("crm/pipeline-stages"),
    fetchApi<readonly OpportunityWireRow[]>("crm/opportunities?limit=200"),
    fetchApi<readonly WeightedPipelineWireRow[]>("crm/opportunities/weighted"),
    fetchApi<readonly TenantUserRow[]>("identity/users").catch(() => ({
      ok: true as const,
      status: 200 as number,
      data: [] as readonly TenantUserRow[],
    })),
    fetchApi<readonly PartnerRow[]>("partners/partners?limit=200").catch(() => ({
      ok: true as const,
      status: 200 as number,
      data: [] as readonly PartnerRow[],
    })),
  ]);

  if (
    (!stages.ok && stages.status === 401) ||
    (!rows.ok && rows.status === 401) ||
    (!weighted.ok && weighted.status === 401)
  ) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!stages.ok) {
    const forbidden = stages.status === 403 || stages.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, stages.error, stages.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else if (!rows.ok) {
    const forbidden = rows.status === 403 || rows.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, rows.error, rows.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else if (!weighted.ok) {
    const forbidden = weighted.status === 403 || weighted.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, weighted.error, weighted.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    content = (
      <CrmOpportunitiesBoard
        locale={localeValue}
        initialStages={stages.data}
        initialRows={rows.data}
        initialWeighted={weighted.data}
        users={users.ok ? users.data : []}
        partners={partners.ok ? partners.data : []}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="crm/opportunities" title={d.crmOppBoardTitle}>
      {content}
    </AppShell>
  );
}
