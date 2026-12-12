"use client";

/**
 * PHASE-060 (W-187 — T-14, MASTER-PLAN D-15) — the credit-scoring console
 * at /partners/credit: the score register (the LATEST append-only row per
 * partner + the 039 credit-risk profile) + the per-row compute act (the
 * factor fold through the engine — the rows render the API's derivation
 * verbatim, never a client-side recomputation) + the score history drill
 * (the append-only register) + the bounded sweep action (the nightly job's
 * own pass, on demand). The honest N/A badges render for the absent
 * factors (no invoice history · no credit limit) — the renormalization
 * law's own surface.
 */
import { useMemo, useState } from "react";
import type { JSX } from "react";

import { Decimal } from "@erp/domain-core";

import { Badge, Button, Dialog, Select } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  CreditScoreRegisterWireRow,
  CreditScoreWireRow,
  PartnerRow,
} from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { localizedApiError } from "../lib/messages";
import { ErrorNotice, SuccessNotice } from "./notices";

function formatMoney(value: string, locale: Locale): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return value;
  return new Intl.NumberFormat(locale === "ar" ? "ar-SA" : "en-US", {
    maximumFractionDigits: 0,
  }).format(n);
}

/** A share rendered as an integer percent — half-up through Decimal
 * (ADR-0009 — JS float rounding is forbidden even at the surface). */
function percent(value: number): string {
  return `${new Decimal(value).times(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber()}%`;
}

function formatDate(iso: string, locale: Locale): string {
  const n = Date.parse(iso);
  if (Number.isNaN(n)) return iso;
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-SA" : "en-US", {
    dateStyle: "medium",
  }).format(new Date(n));
}

// The class badge rides the closed two-tone registry (A/B primary —
// the healthy pair; C/D neutral — the watch pair; the triggers badge
// rides neutral too — the console never invents a third tone).
const CLASS_TONES: Record<string, "primary" | "neutral"> = {
  A: "primary",
  B: "primary",
  C: "neutral",
  D: "neutral",
};

export function PartnerCreditConsole({
  locale,
  initialRegister,
  partners,
}: {
  locale: Locale;
  initialRegister: readonly CreditScoreRegisterWireRow[];
  partners: readonly PartnerRow[];
}): JSX.Element {
  const d = getDictionary(locale);
  const [rows, setRows] = useState<readonly CreditScoreRegisterWireRow[]>(initialRegister);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // The compute dialog (the axis-free picker — any customer the tenant
  // can reach; the engine derives the rest).
  const [computeOpen, setComputeOpen] = useState(false);
  const [computePartner, setComputePartner] = useState("");
  // The history drill (the append-only register per partner).
  const [historyPartner, setHistoryPartner] = useState<CreditScoreRegisterWireRow | null>(null);
  const [historyRows, setHistoryRows] = useState<readonly CreditScoreWireRow[]>([]);

  const customerOptions = useMemo(
    () =>
      partners
        .filter((partner) => partner.kind === "CUSTOMER" && partner.status === "ACTIVE")
        .map((partner) => ({
          value: partner.id,
          label: `${partner.code} — ${partner.name}`,
        })),
    [partners],
  );

  async function refresh(): Promise<void> {
    const res = await bffFetch<readonly CreditScoreRegisterWireRow[]>("sales/credit-scores");
    if (res.ok) setRows(res.data);
    else setError(localizedApiError(d, res.error));
  }

  async function submitCompute(): Promise<void> {
    setBusy(true);
    setError(null);
    const res = await bffFetch<unknown>(`sales/credit-scores/${computePartner}/compute`, {
      method: "POST",
      body: {},
    });
    setBusy(false);
    if (!res.ok) {
      setError(localizedApiError(d, res.error));
      return;
    }
    setComputeOpen(false);
    setComputePartner("");
    setNotice(d.partnerCreditComputedNotice);
    await refresh();
  }

  async function runSweep(): Promise<void> {
    setBusy(true);
    setError(null);
    const res = await bffFetch<unknown>("sales/credit-scores/sweep", {
      method: "POST",
      body: {},
    });
    setBusy(false);
    if (!res.ok) {
      setError(localizedApiError(d, res.error));
      return;
    }
    setNotice(d.partnerCreditSweepNotice);
    await refresh();
  }

  async function openHistory(row: CreditScoreRegisterWireRow): Promise<void> {
    setHistoryPartner(row);
    setHistoryRows([]);
    const res = await bffFetch<readonly CreditScoreWireRow[]>(
      `sales/credit-scores/${row.partnerId}/history`,
    );
    if (res.ok) setHistoryRows(res.data);
    else setError(localizedApiError(d, res.error));
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">{d.partnerCreditTitle}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            disabled={busy}
            onClick={() => {
              setComputeOpen(true);
            }}
          >
            {d.partnerCreditCompute}
          </Button>
          <Button
            disabled={busy}
            onClick={() => {
              void runSweep();
            }}
          >
            {d.partnerCreditSweep}
          </Button>
        </div>
      </div>
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}
      {notice !== null ? <SuccessNotice>{notice}</SuccessNotice> : null}

      <div className="overflow-x-auto rounded-xl border border-border bg-background shadow-e1">
        <table className="w-full min-w-200 text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/30 text-start">
              <th className="p-3 text-start font-semibold">{d.partnerCreditPartnerLabel}</th>
              <th className="p-3 text-end font-semibold">{d.partnerCreditScoreLabel}</th>
              <th className="p-3 text-center font-semibold">{d.partnerCreditClassLabel}</th>
              <th className="p-3 text-end font-semibold">{d.partnerCreditOnTimeLabel}</th>
              <th className="p-3 text-end font-semibold">{d.partnerCreditExposureLabel}</th>
              <th className="p-3 text-end font-semibold">{d.partnerCreditAgingLabel}</th>
              <th className="p-3 text-end font-semibold">{d.partnerCreditOpenArLabel}</th>
              <th className="p-3 text-start font-semibold">{d.partnerCreditTriggersLabel}</th>
              <th className="p-3 text-end font-semibold">{d.partnerCreditComputedLabel}</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={10} className="p-3 text-muted-foreground">
                  {d.partnerCreditEmpty}
                </td>
              </tr>
            ) : null}
            {rows.map((row) => {
              const aged = Number(row.factors.aging.d61_90) > 0 || Number(row.factors.aging.over90) > 0;
              const agedAmount =
                Number(row.factors.aging.d31_60) +
                Number(row.factors.aging.d61_90) +
                Number(row.factors.aging.over90);
              return (
                <tr key={row.id} className="border-b border-subtle">
                  <td className="p-3">
                    <span className="font-medium">{row.partnerCode}</span>
                    <span className="ms-2 text-muted-foreground">
                      {locale === "ar" && row.partnerNameAr !== null ? row.partnerNameAr : row.partnerName}
                    </span>
                  </td>
                  <td className="p-3 text-end tabular-nums">{row.score}</td>
                  <td className="p-3 text-center">
                    <Badge tone={CLASS_TONES[row.scoreClass] ?? "neutral"}>{row.scoreClass}</Badge>
                  </td>
                  <td className="p-3 text-end tabular-nums">
                    {row.factors.onTimeRatio === null ? (
                      <span className="text-xs text-muted-foreground" title={d.partnerCreditNa}>
                        {d.partnerCreditNa}
                      </span>
                    ) : (
                      percent(row.factors.onTimeRatio)
                    )}
                  </td>
                  <td className="p-3 text-end tabular-nums">
                    {row.factors.exposureRatio === null ? (
                      <span className="text-xs text-muted-foreground" title={d.partnerCreditNa}>
                        {d.partnerCreditNa}
                      </span>
                    ) : (
                      percent(row.factors.exposureRatio)
                    )}
                  </td>
                  <td className="p-3 text-end tabular-nums">
                    <span className={aged ? "font-semibold text-foreground" : "text-muted-foreground"}>
                      {formatMoney(String(agedAmount), locale)}
                    </span>
                  </td>
                  <td className="p-3 text-end tabular-nums">{formatMoney(row.factors.openArBase, locale)}</td>
                  <td className="p-3">
                    {(row.factors.triggers ?? []).length === 0 ? (
                      <span className="text-xs text-muted-foreground">—</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {(row.factors.triggers ?? []).map((trigger) => (
                          <Badge key={trigger} tone="neutral">
                            {trigger === "EXPOSURE_AT_LIMIT"
                              ? d.partnerCreditTriggerExposure
                              : trigger === "ON_TIME_BELOW_FLOOR"
                                ? d.partnerCreditTriggerOnTime
                                : trigger === "CLASS_D"
                                  ? d.partnerCreditTriggerClassD
                                  : d.partnerCreditTriggerAged}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="p-3 text-end">{formatDate(row.computedAt, locale)}</td>
                  <td className="p-3 text-end">
                    <Button
                      variant="ghost"
                      disabled={busy}
                      onClick={() => {
                        void openHistory(row);
                      }}
                    >
                      {d.partnerCreditHistory}
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">{d.partnerCreditFactorHint}</p>
      <p className="text-xs text-muted-foreground">{d.partnerCreditDunningHint}</p>

      <Dialog open={computeOpen} onOpenChange={setComputeOpen} title={d.partnerCreditComputeTitle}>
        <div className="flex flex-col gap-3">
          <Select
            label={d.partnerCreditPartnerLabel}
            value={computePartner}
            onValueChange={setComputePartner}
            options={customerOptions}
          />
          <p className="text-xs text-muted-foreground">{d.partnerCreditComputeHint}</p>
          <Button disabled={busy || computePartner === ""} onClick={submitCompute}>
            {d.partnerCreditComputeSubmit}
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={historyPartner !== null}
        onOpenChange={(open) => {
          if (!open) setHistoryPartner(null);
        }}
        title={`${d.partnerCreditHistoryTitle} — ${historyPartner?.partnerCode ?? ""}`}
      >
        <div className="flex flex-col gap-2">
          {historyRows.length === 0 ? (
            <p className="text-sm text-muted-foreground">{d.partnerCreditHistoryEmpty}</p>
          ) : null}
          {historyRows.map((row) => (
            <div
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-subtle p-2"
            >
              <span className="text-sm">{formatDate(row.computedAt, locale)}</span>
              <span className="text-sm tabular-nums">{row.score}</span>
              <Badge tone={CLASS_TONES[row.scoreClass] ?? "neutral"}>{row.scoreClass}</Badge>
              <span className="text-xs text-muted-foreground">
                {row.reviewTaskId === null ? "" : d.partnerCreditTaskLinked}
              </span>
            </div>
          ))}
        </div>
      </Dialog>
    </div>
  );
}
