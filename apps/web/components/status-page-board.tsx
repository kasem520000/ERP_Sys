import type { JSX } from "react";

import {
  formatDateTime,
  localizedName,
  statusComponentLabel,
  statusIncidentLabel,
  statusSeverityLabel,
} from "../lib/messages";
import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { PublicStatusComponentRow, PublicStatusIncidentRow } from "../lib/api-types";

/**
 * PHASE-059 (W-162 — T-10, CR-29/PL-19, D-10/D-01) — THE PUBLIC STATUS
 * PAGE BOARD: the anonymous trust surface's presentational render (the
 * server component's own shape — the pricing-page pattern: public,
 * bilingual, NO session; the page reads ONLY the published rows
 * through the 0198 definer projections, so every row here is already
 * visibility-floored at the database function — a dark component or
 * an internal incident NEVER reaches this board).
 *
 * THE BANNER: derived from the components' own statuses (all
 * OPERATIONAL/MAINTENANCE → green banner; any DEGRADED → the degraded
 * banner; any PARTIAL_OUTAGE/OUTAGE → the outage banner — the honest
 * rollup, never a hand-set string).
 *
 * THE SLA PUBLICATION: the target column is the commitment, the
 * measured column is the recorded 90-day evidence — the honest note
 * renders under the table (the measured value is a record, never a
 * promise).
 *
 * THE FEED: the active incidents first (the unresolved ladder —
 * severity-badged, the updates timeline per incident), then the
 * recently resolved; the manual-entry disclosure renders at the feed's
 * head (the §3 soft edge — the operators' console is the source today,
 * the 055 event feed joins when present).
 */

/** The banner's honest rollup (derived, never hand-set). */
function bannerShape(
  components: readonly PublicStatusComponentRow[],
): "operational" | "degraded" | "outage" {
  const outage = components.some(
    (row) => row.status === "PARTIAL_OUTAGE" || row.status === "OUTAGE",
  );
  if (outage) {
    return "outage";
  }
  const degraded = components.some((row) => row.status === "DEGRADED");
  if (degraded) {
    return "degraded";
  }
  return "operational";
}

const BANNER_CLASSES: Record<string, string> = {
  operational: "border-success-border bg-success-bg text-success-text",
  degraded: "border-warning-border bg-warning-bg text-warning-text",
  outage: "border-danger-border bg-danger-bg text-danger-text",
};

export function StatusPageBoard({
  locale,
  components,
  incidents,
}: {
  locale: Locale;
  components: readonly PublicStatusComponentRow[];
  incidents: readonly PublicStatusIncidentRow[];
}): JSX.Element {
  const d = getDictionary(locale);
  const active = incidents.filter((row) => row.resolved_at === null);
  const resolved = incidents.filter((row) => row.resolved_at !== null);
  const banner = bannerShape(components);

  return (
    <div className="flex flex-col gap-6">
      {/* THE BANNER — the honest rollup (never a hand-set string). */}
      <div
        role="status"
        aria-live="polite"
        className={`rounded-lg border px-4 py-3 text-sm font-medium ${BANNER_CLASSES[banner]}`}
      >
        {banner === "operational"
          ? d.statusPageAllOperational
          : banner === "degraded"
            ? d.statusPageDegradedBanner
            : d.statusPageOutageBanner}
      </div>

      {/* THE COMPONENTS + THE SLA PUBLICATION. */}
      <section aria-labelledby="status-components-heading" className="flex flex-col gap-3">
        <h2 id="status-components-heading" className="text-lg font-semibold text-gray-900">
          {d.statusPageComponentsHeading}
        </h2>
        {components.length === 0 ? (
          <p className="text-sm text-gray-600">{d.statusPageNoComponents}</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-subtle bg-surface-card">
            <table className="w-full min-w-120 border-collapse text-sm">
              <thead>
                <tr className="border-b border-subtle">
                  <th scope="col" className="px-3 py-2 text-start font-semibold text-gray-800">
                    {d.statusPageColComponent}
                  </th>
                  <th scope="col" className="px-3 py-2 text-start font-semibold text-gray-800">
                    {d.statusPageColStatus}
                  </th>
                  <th scope="col" className="px-3 py-2 text-end font-semibold text-gray-800">
                    {d.statusPageColSlaTarget}
                  </th>
                  <th scope="col" className="px-3 py-2 text-end font-semibold text-gray-800">
                    {d.statusPageColUptime}
                  </th>
                </tr>
              </thead>
              <tbody>
                {components.map((row) => (
                  <tr key={row.id} className="border-t border-subtle">
                    <th scope="row" className="px-3 py-2 text-start font-normal text-gray-700">
                      <span className="flex flex-col">
                        <span>{localizedName(row.name, row.name_ar, locale)}</span>
                        {row.description !== null && (
                          <span className="text-xs text-gray-500">
                            {localizedName(row.description, row.description_ar, locale)}
                          </span>
                        )}
                      </span>
                    </th>
                    <td className="px-3 py-2">{statusComponentLabel(d, row.status)}</td>
                    <td dir="ltr" className="px-3 py-2 text-end font-mono tabular-nums">
                      {row.sla_target_pct !== null ? `${row.sla_target_pct}%` : "—"}
                    </td>
                    <td dir="ltr" className="px-3 py-2 text-end font-mono tabular-nums">
                      {row.uptime_90d !== null ? `${row.uptime_90d}%` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="max-w-3xl text-xs text-gray-500">{d.statusPageSlaNote}</p>
      </section>

      {/* THE ACTIVE INCIDENTS FEED. */}
      <section aria-labelledby="status-active-heading" className="flex flex-col gap-3">
        <h2 id="status-active-heading" className="text-lg font-semibold text-gray-900">
          {d.statusPageIncidentsHeading}
        </h2>
        <p className="max-w-3xl text-xs text-gray-500">{d.statusPageFeedNote}</p>
        {active.length === 0 ? (
          <p className="text-sm text-gray-600">{d.statusPageNoIncidents}</p>
        ) : (
          <div className="flex flex-col gap-3">
            {active.map((row) => (
              <article
                key={row.id}
                aria-label={localizedName(row.title, row.title_ar, locale)}
                className="flex flex-col gap-2 rounded-lg border border-subtle bg-surface-card p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-md font-semibold text-gray-900">
                    {localizedName(row.title, row.title_ar, locale)}
                  </h3>
                  <span className="flex items-center gap-1">
                    <span className="rounded-sm border border-danger-border bg-danger-bg px-1.5 py-0.5 text-xs text-danger-text">
                      {statusSeverityLabel(d, row.severity)}
                    </span>
                    <span className="rounded-sm border border-warning-border bg-warning-bg px-1.5 py-0.5 text-xs text-warning-text">
                      {statusIncidentLabel(d, row.status)}
                    </span>
                  </span>
                </div>
                <p className="text-sm text-gray-600">
                  {localizedName(row.component_name, row.component_name_ar, locale)}
                  <span className="mx-2 text-gray-400">·</span>
                  <span dir={locale === "ar" ? "rtl" : "ltr"}>
                    {d.statusPageStartedAt} {formatDateTime(row.started_at, locale)}
                  </span>
                </p>
                {row.impact !== null && (
                  <p className="text-sm text-gray-700">
                    {localizedName(row.impact, row.impact_ar, locale)}
                  </p>
                )}
                {row.updates.length > 0 && (
                  <details className="text-sm">
                    <summary className="cursor-pointer text-gray-700 underline-offset-2 hover:underline">
                      {d.statusPageUpdatesHeading} ({row.updates.length})
                    </summary>
                    <ol className="mt-2 flex flex-col gap-2 border-s-2 border-subtle ps-3">
                      {row.updates.map((entry, index) => (
                        <li key={`${row.id}-update-${index}`} className="flex flex-col">
                          <span dir="ltr" className="text-xs text-gray-500">
                            {formatDateTime(entry.at, locale)}
                            {entry.status !== null ? ` — ${statusIncidentLabel(d, entry.status)}` : ""}
                          </span>
                          <span className="text-gray-700">{entry.body}</span>
                        </li>
                      ))}
                    </ol>
                  </details>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {/* THE RECENTLY RESOLVED. */}
      <section aria-labelledby="status-resolved-heading" className="flex flex-col gap-3">
        <h2 id="status-resolved-heading" className="text-lg font-semibold text-gray-900">
          {d.statusPageResolvedHeading}
        </h2>
        {resolved.length === 0 ? (
          <p className="text-sm text-gray-600">{d.statusPageNoResolved}</p>
        ) : (
          <div className="flex flex-col gap-2">
            {resolved.map((row) => (
              <article
                key={row.id}
                aria-label={localizedName(row.title, row.title_ar, locale)}
                className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg border border-subtle bg-surface-card px-4 py-2 text-sm"
              >
                <span className="flex flex-wrap items-baseline gap-2">
                  <span className="font-medium text-gray-900">
                    {localizedName(row.title, row.title_ar, locale)}
                  </span>
                  <span className="text-gray-600">
                    {localizedName(row.component_name, row.component_name_ar, locale)}
                  </span>
                </span>
                <span dir={locale === "ar" ? "rtl" : "ltr"} className="text-xs text-gray-500">
                  {d.statusPageResolvedAt} {formatDateTime(row.resolved_at, locale)}
                </span>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
