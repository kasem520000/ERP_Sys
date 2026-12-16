/**
 * /{locale}/manufacturing/mrp — the material-requirements-planning screen
 * (PHASE-043 T-13, matrix §3.20; archetype list-search): the run
 * configuration (warehouse, bucket size, horizon, mode, transfers, scope),
 * the run history table and the suggestions board (accept → converted
 * document; dismiss-with-reason — BR-079). Planning data only — no run ever
 * posts a journal; acceptance converts through the owning modules' own
 * services. Runs are the primary resource — 403 renders the forbidden
 * state; the suggestions board (same permission) rides along; the warehouse
 * + item pools degrade to empty (the boms-page rule).
 *
 * PHASE-064 (W-258 — T-10): THE SMART REORDER RECOMMENDATIONS ADJACENCY —
 * the board's own suggestions table gains the seasonality-aware
 * recommendations panel, riding the SAME fail-closed floor the OCR/bank-rec
 * surfaces own: the page computes the plane from the tenant's ai.suggest
 * family flag AND the session's ai.suggestions.review key (a failed read
 * keeps the board EXACTLY as before; the api re-checks both at every call
 * either way — the panel's generate/resolve acts stay server-gated).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AppShell } from "../../../../components/app-shell";
import { ManufacturingMrp } from "../../../../components/manufacturing-mrp";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type {
  AiReorderRecommendationRow,
  CurrentSession,
  DerivedEntitlements,
  ItemRow,
  MrpRunRow,
  MrpSuggestionRow,
  WarehouseRow,
} from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function ManufacturingMrpPage({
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

  const [runs, suggestions, warehouses, items, session, entitlements] = await Promise.all([
    fetchApi<readonly MrpRunRow[]>("manufacturing/mrp/runs?limit=50"),
    fetchApi<readonly MrpSuggestionRow[]>("manufacturing/mrp/suggestions?limit=200"),
    // Supporting reads: the run-config warehouse select + the item-scope
    // picker (STOCK items only) degrade to empty on failure.
    fetchApi<readonly WarehouseRow[]>("inventory/warehouses?limit=100"),
    fetchApi<readonly ItemRow[]>("items/items?limit=200"),
    // PHASE-064 (W-258): the recommendations plane's own floor — the
    // session + the entitlements reads degrade the panel OFF (the
    // fail-closed law; the api re-checks both at every call either way).
    fetchApi<CurrentSession>("identity/sessions/current"),
    fetchApi<DerivedEntitlements>("tenancy/entitlements"),
  ]);
  if ((!runs.ok && runs.status === 401) || (!suggestions.ok && suggestions.status === 401)) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!runs.ok) {
    const forbidden = runs.status === 403 || runs.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, runs.error, runs.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    // PHASE-064 (W-258 — T-10): THE FLAG + PERMISSION FLOOR — fail-closed
    // OFF: the recommendations panel renders ONLY for a tenant carrying
    // the ai.suggest family flag AND a session carrying the
    // ai.suggestions.review key (a failed read keeps the board exactly as
    // before; the api re-checks both at every call either way).
    const recommendationsEnabled =
      entitlements.ok &&
      entitlements.data.featureKeys.includes("ai.suggest") &&
      session.ok &&
      session.data.permissions.includes("ai.suggestions.review");
    // The pending queue pre-load (the panel's own refresh rides the
    // same read client-side); a failed read degrades to the empty
    // panel — never an error page (the fail-closed law).
    const recommendations = recommendationsEnabled
      ? await fetchApi<readonly AiReorderRecommendationRow[]>(
          "ai/suggestions?type=reorder_recommendation&status=pending",
        )
      : null;
    content = (
      <ManufacturingMrp
        locale={localeValue}
        initialRuns={runs.data}
        initialSuggestions={suggestions.ok ? suggestions.data : []}
        warehouses={(warehouses.ok ? warehouses.data : []).filter((warehouse) => warehouse.isActive)}
        items={(items.ok ? items.data : []).filter((item) => item.kind === "STOCK")}
        recommendationsEnabled={recommendationsEnabled}
        initialRecommendations={
          recommendations !== null && recommendations.ok ? recommendations.data : []
        }
      />
    );
  }

  return (
    <AppShell
      locale={localeValue}
      pagePath="manufacturing/mrp"
      title={d.mfgMrpTitle}
    >
      {content}
    </AppShell>
  );
}
