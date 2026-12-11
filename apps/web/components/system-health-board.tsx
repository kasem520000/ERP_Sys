"use client";

/**
 * PHASE-059 (W-164 — T-12, D-13) — THE SYSTEM-HEALTH PANEL board (the
 * tenant plane's self-scoped read — SESSION_ROUTES, the BR-039
 * derived-only law: every tenant member reads their own aggregate):
 * the queues' honest aggregate (pending depth + active + failed + the
 * OLDEST-PENDING age — the lag), the ACTIVE published incident notices
 * (the 0198 floor: dark components never render), and the caller's own
 * quota utilization bands (the honest absent shape when no row is
 * provisioned). The board is READ-ONLY — the panel carries no write
 * path anywhere.
 */
import type { JSX } from "react";

import { Card } from "./card";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  HealthIncidentRow,
  HealthQuotaArm,
  HealthQueueRow,
} from "../lib/api-types";
import { formatDateTime, statusIncidentLabel, statusSeverityLabel } from "../lib/messages";
import { InfoNotice } from "./notices";

/** The lag rendered human-learned: "3m" / "2h 05m" / "now" (the
 * coarse-grained honest window — the panel never claims sub-second
 * precision on an aggregate read; the ToInt32 `| 0` precedent, ADR-0009's
 * own carve-out for non-money integer division). */
function formatLag(seconds: number | null, noneLabel: string): string {
  if (seconds === null) {
    return noneLabel;
  }
  if (seconds < 60) {
    return `${seconds}s`;
  }
  const minutes = (seconds / 60) | 0;
  if (minutes < 60) {
    return `${minutes}m`;
  }
  const hours = (minutes / 60) | 0;
  const rest = minutes % 60;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

/** The tone classes (the status-page-board span pattern — the ui Badge's
 * own neutral/primary vocabulary is too coarse for the health axes). */
const TONE_CLASSES: Record<"success" | "warning" | "danger" | "neutral", string> = {
  success: "border-success-border bg-success-bg text-success-text",
  warning: "border-warning-border bg-warning-bg text-warning-text",
  danger: "border-danger-border bg-danger-bg text-danger-text",
  neutral: "border-subtle bg-surface-sunken text-gray-700",
};

/** One honest badge span. */
function ToneBadge({ tone, children }: { tone: "success" | "warning" | "danger" | "neutral"; children: React.ReactNode }): JSX.Element {
  return (
    <span className={`rounded-sm border px-1.5 py-0.5 text-xs ${TONE_CLASSES[tone]}`}>
      {children}
    </span>
  );
}

/** The utilization band's tone: the warning threshold is the caller's
 * own configured line (the honest line, never a hard-coded guess). */
function bandTone(pct: number, warningThresholdPct: number): "success" | "warning" | "danger" {
  if (pct >= 100) {
    return "danger";
  }
  if (pct >= warningThresholdPct) {
    return "warning";
  }
  return "success";
}

export function SystemHealthBoard({
  locale,
  payload,
}: {
  locale: Locale;
  payload: { queues: readonly HealthQueueRow[]; incidents: readonly HealthIncidentRow[]; quotas: HealthQuotaArm | null };
}): JSX.Element {
  const d = getDictionary(locale);
  // The local alias: TS's narrowing of `quotas !== null` persists into
  // the map callbacks only through a const binding.
  const { queues, incidents } = payload;
  const quotas = payload.quotas;

  const axisLabel = (axis: string): string => {
    const map: Record<string, string> = {
      storage_bytes: d.systemHealthAxisStorage,
      document_count: d.systemHealthAxisDocuments,
      api_calls_monthly: d.systemHealthAxisApiCalls,
      report_runs_monthly: d.systemHealthAxisReportRuns,
    };
    return map[axis] ?? axis;
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="max-w-3xl text-sm text-gray-600">{d.systemHealthIntro}</p>

      <Card title={d.systemHealthQueuesTitle}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-subtle text-start text-xs text-gray-600">
                <th scope="col" className="px-3 py-2 text-start font-medium">{d.systemHealthColQueue}</th>
                <th scope="col" className="px-3 py-2 text-end font-medium">{d.systemHealthColPending}</th>
                <th scope="col" className="px-3 py-2 text-end font-medium">{d.systemHealthColActive}</th>
                <th scope="col" className="px-3 py-2 text-end font-medium">{d.systemHealthColFailed}</th>
                <th scope="col" className="px-3 py-2 text-end font-medium">{d.systemHealthColLag}</th>
              </tr>
            </thead>
            <tbody>
              {queues.map((row) => (
                <tr key={row.name} className="border-b border-subtle last:border-0">
                  <td className="px-3 py-2 font-mono text-xs" dir="ltr">{row.name}</td>
                  <td className="px-3 py-2 text-end font-mono text-xs tabular-nums" dir="ltr">{row.pending}</td>
                  <td className="px-3 py-2 text-end font-mono text-xs tabular-nums" dir="ltr">{row.active}</td>
                  <td className="px-3 py-2 text-end">
                    <ToneBadge tone={row.failed > 0 ? "danger" : "neutral"}>{row.failed}</ToneBadge>
                  </td>
                  <td className="px-3 py-2 text-end" dir="ltr">
                    <ToneBadge
                      tone={
                        row.oldestPendingSeconds === null
                          ? "success"
                          : row.oldestPendingSeconds > 300
                            ? "warning"
                            : "neutral"
                      }
                    >
                      {formatLag(row.oldestPendingSeconds, d.systemHealthLagNow)}
                    </ToneBadge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-gray-500">{d.systemHealthQueuesNote}</p>
      </Card>

      <Card title={d.systemHealthIncidentsTitle}>
        {incidents.length === 0 ? (
          <p className="px-1 py-2 text-sm text-gray-600">{d.systemHealthIncidentsEmpty}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {incidents.map((row) => (
              <li key={row.id} className="rounded-md border border-subtle bg-surface-card p-3 text-sm">
                <span className="flex flex-wrap items-center gap-2">
                  <ToneBadge
                    tone={
                      row.severity === "MINOR"
                        ? "neutral"
                        : row.severity === "MAJOR"
                          ? "danger"
                          : "warning"
                    }
                  >
                    {statusSeverityLabel(d, row.severity)}
                  </ToneBadge>
                  <ToneBadge tone="neutral">{statusIncidentLabel(d, row.status)}</ToneBadge>
                  <span className="text-xs text-gray-500" dir="ltr">
                    {row.componentKey} · {formatDateTime(row.startedAt, locale)}
                  </span>
                </span>
                <span className="mt-1 block font-medium">{locale === "ar" && row.titleAr !== null ? row.titleAr : row.title}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-gray-500">{d.systemHealthIncidentsNote}</p>
      </Card>

      <Card title={d.systemHealthQuotaTitle}>
        {quotas === null ? (
          <InfoNotice>{d.systemHealthQuotaAbsence}</InfoNotice>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-subtle text-xs text-gray-600">
                    <th scope="col" className="px-3 py-2 text-start font-medium">{d.systemHealthQuotaColAxis}</th>
                    <th scope="col" className="px-3 py-2 text-end font-medium">{d.systemHealthQuotaColUsed}</th>
                    <th scope="col" className="px-3 py-2 text-end font-medium">{d.systemHealthQuotaColBand}</th>
                  </tr>
                </thead>
                <tbody>
                  {quotas.bands.map((band) => (
                    <tr key={band.axis} className="border-b border-subtle last:border-0">
                      <td className="px-3 py-2">{axisLabel(band.axis)}</td>
                      <td className="px-3 py-2 text-end font-mono text-xs tabular-nums" dir="ltr">
                        {band.used} / {band.limit}
                      </td>
                      <td className="px-3 py-2 text-end">
                        <ToneBadge tone={bandTone(band.pct, quotas.warningThresholdPct)}>
                          {band.pct.toFixed(1)}%
                        </ToneBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-gray-500">
              <span>{d.systemHealthQuotaSweptAt}:</span>{" "}
              <span dir="ltr">{quotas.lastSweepAt !== null ? formatDateTime(quotas.lastSweepAt, locale) : "—"}</span>
            </p>
          </div>
        )}
      </Card>
    </div>
  );
}
