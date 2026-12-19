"use client";

/**
 * PHASE-066 (W-297 — T-11, D-12) — THE HELD-FOR-SALE CONSOLE BOARD (the
 * referrals-console pattern): the IFRS 5 fleet register (the W-289 API
 * surface — GET /ifrs/assets/held-for-sale + the classify/remeasure
 * acts) with the SIX-code criteria checklist rendered as its own
 * honest surface (the API's completeness gate — every criterion present
 * AND met — is the floor; the checklist never fakes a met item) and
 * the typed refusals localized (the incomplete checklist, the expired
 * one-year clock, the BR-112 reversal cap).
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { Button, Checkbox, Input, useToast } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import type { ApiErrorBody, IfrsAssetExtensionRow } from "../lib/api-types";
import { localizedApiError } from "../lib/messages";
import { ErrorNotice, InfoNotice } from "./notices";

const HFS_STATUS_CLASSES: Record<string, string> = {
  CLASSIFIED: "bg-success-weak text-success-text",
  WITHDRAWN: "bg-weak text-gray-500",
};

/** The closed IFRS 5 checklist vocabulary (the W-289 service's own six
 * codes — the completeness gate is the API's floor, never faked here). */
const IFRS5_CRITERIA = [
  "AVAILABLE_IMMEDIATELY",
  "COMMITTED_TO_SELL",
  "ACTIVE_BUYER_SEARCH",
  "MARKETED_REASONABLY",
  "EXPECTED_WITHIN_ONE_YEAR",
  "UNLIKELY_PLAN_CHANGE",
] as const;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DECIMAL_RE = /^\d+(\.\d{1,4})?$/;

/** The acts' typed refusals → the localized message. */
function ifrsHfsActError(
  d: ReturnType<typeof getDictionary>,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "HFS_CRITERIA_INCOMPLETE":
      return d.ifrsHfsErrCriteria;
    case "HFS_CLOCK_EXPIRED":
      return d.ifrsHfsErrClock;
    case "HFS_REVERSAL_CAP_EXCEEDED":
      return d.ifrsErrCap;
    case "HFS_REMEASURE_NO_OP":
      return d.ifrsErrNoOp;
    case "HFS_EVIDENCE_REQUIRED":
      return d.ifrsErrEvidence;
    case "HFS_AMOUNT_INVALID":
    case "HFS_CRITERIA_INVALID":
    case "HFS_STATUS_INVALID":
      return d.ifrsErrInvalid;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

export function IfrsHeldForSaleBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [rows, setRows] = useState<readonly IfrsAssetExtensionRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [classifyAsset, setClassifyAsset] = useState("");
  const [criteria, setCriteria] = useState<readonly boolean[]>(
    IFRS5_CRITERIA.map(() => false),
  );
  const [costsToSell, setCostsToSell] = useState("");
  const [classifyEvidence, setClassifyEvidence] = useState("");
  const [remeasureAsset, setRemeasureAsset] = useState("");
  const [fairValue, setFairValue] = useState("");
  const [remeasureCosts, setRemeasureCosts] = useState("");
  const [remeasureEvidence, setRemeasureEvidence] = useState("");
  const [actError, setActError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await bffFetch<readonly IfrsAssetExtensionRow[]>(
      "ifrs/assets/held-for-sale",
    );
    if (result.ok) {
      setRows(result.data);
      setError(null);
    } else {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
    }
  }, [d]);

  useEffect(() => {
    void load();
  }, [load]);

  /** THE CLASSIFICATION ACT — the six-code checklist (every item met, or
   * the API's typed refusal) + the costs-to-sell amount + the D-05
   * evidence citation. */
  function classify(): void {
    if (!UUID_RE.test(classifyAsset.trim())) {
      setActError(d.ifrsErrInvalid);
      return;
    }
    if (criteria.some((met) => !met)) {
      setActError(d.ifrsHfsErrCriteria);
      return;
    }
    if (!DECIMAL_RE.test(costsToSell.trim())) {
      setActError(d.ifrsErrInvalid);
      return;
    }
    if (classifyEvidence.trim() === "") {
      setActError(d.ifrsErrEvidence);
      return;
    }
    setBusy(true);
    setActError(null);
    void (async () => {
      const result = await bffFetch<unknown>(
        `ifrs/assets/${classifyAsset.trim()}/hfs/classify`,
        {
          method: "POST",
          body: {
            criteria: {
              items: IFRS5_CRITERIA.map((code, index) => ({
                code,
                met: criteria[index],
              })),
            },
            costsToSell: costsToSell.trim(),
            evidence: classifyEvidence.trim(),
          },
        },
      );
      setBusy(false);
      if (result.ok) {
        toast({ tone: "success", title: d.ifrsHfsClassifyDone });
        setClassifyAsset("");
        setCriteria(IFRS5_CRITERIA.map(() => false));
        setCostsToSell("");
        setClassifyEvidence("");
        await load();
      } else {
        setActError(ifrsHfsActError(d, result.error, result.retryAfterSeconds));
      }
    })();
  }

  /** THE REMEASUREMENT ACT — fair value − costs to sell (the write-down
   * rides the engine; a no-op delta refuses typed). */
  function remeasure(): void {
    if (!UUID_RE.test(remeasureAsset.trim())) {
      setActError(d.ifrsErrInvalid);
      return;
    }
    if (!DECIMAL_RE.test(fairValue.trim()) || !DECIMAL_RE.test(remeasureCosts.trim())) {
      setActError(d.ifrsErrInvalid);
      return;
    }
    if (remeasureEvidence.trim() === "") {
      setActError(d.ifrsErrEvidence);
      return;
    }
    setBusy(true);
    setActError(null);
    void (async () => {
      const result = await bffFetch<unknown>(
        `ifrs/assets/${remeasureAsset.trim()}/hfs/remeasure`,
        {
          method: "POST",
          body: {
            fairValue: fairValue.trim(),
            costsToSell: remeasureCosts.trim(),
            evidence: remeasureEvidence.trim(),
          },
        },
      );
      setBusy(false);
      if (result.ok) {
        toast({ tone: "success", title: d.ifrsHfsRemeasureDone });
        setRemeasureAsset("");
        setFairValue("");
        setRemeasureCosts("");
        setRemeasureEvidence("");
        await load();
      } else {
        setActError(ifrsHfsActError(d, result.error, result.retryAfterSeconds));
      }
    })();
  }

  return (
    <div className="flex flex-col gap-4">
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.ifrsHfsBoardTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsHfsBoardTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsHfsIntro}</p>
        {rows === null ? (
          <p className="text-sm text-gray-600">{d.ifrsLoading}</p>
        ) : rows.length === 0 ? (
          <InfoNotice>{d.ifrsEmpty}</InfoNotice>
        ) : (
          <div className="max-h-96 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.ifrsHfsColCode}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsHfsColAsset}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsHfsColCost}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsHfsColStatus}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsHfsColCostsToSell}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsHfsColClassifiedAt}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-subtle">
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                      {row.code}
                    </td>
                    <td className="px-2 py-1 text-gray-700" dir="auto">
                      {row.name}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.cost}
                    </td>
                    <td className="px-2 py-1">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                          HFS_STATUS_CLASSES[row.hfsStatus ?? "WITHDRAWN"]
                        }`}
                      >
                        {row.hfsStatus ?? "—"}
                      </span>
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.hfsCostsToSell ?? "—"}
                    </td>
                    <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                      {row.hfsClassifiedAt ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.ifrsHfsClassifyTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsHfsClassifyTitle}</h2>
        <fieldset className="flex max-w-xl flex-col gap-3">
          <legend className="text-sm font-medium text-gray-700">{d.ifrsHfsCriteriaLabel}</legend>
          {IFRS5_CRITERIA.map((code, index) => (
            <Checkbox
              key={code}
              label={code}
              checked={criteria[index] === true}
              onCheckedChange={(checked) =>
                setCriteria((current) =>
                  current.map((met, i) => (i === index ? checked === true : met)),
                )
              }
            />
          ))}
          <Input
            id="ifrs-hfs-asset"
            label={d.ifrsHfsAssetLabel}
            type="text"
            value={classifyAsset}
            onValueChange={setClassifyAsset}
            bidiIsolate
          />
          <Input
            id="ifrs-hfs-costs"
            label={d.ifrsHfsCostsLabel}
            type="text"
            value={costsToSell}
            onValueChange={setCostsToSell}
            bidiIsolate
          />
          <Input
            id="ifrs-hfs-evidence"
            label={d.ifrsErrEvidence}
            type="text"
            value={classifyEvidence}
            onValueChange={setClassifyEvidence}
          />
          <Button variant="primary" disabled={busy} onClick={classify}>
            {d.ifrsHfsClassifyAct}
          </Button>
        </fieldset>
      </section>

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.ifrsHfsRemeasureTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsHfsRemeasureTitle}</h2>
        <div className="flex max-w-xl flex-col gap-3">
          <Input
            id="ifrs-hfs-remeasure-asset"
            label={d.ifrsHfsAssetLabel}
            type="text"
            value={remeasureAsset}
            onValueChange={setRemeasureAsset}
            bidiIsolate
          />
          <Input
            id="ifrs-hfs-remeasure-fv"
            label={d.ifrsHfsRemeasureFairValueLabel}
            type="text"
            value={fairValue}
            onValueChange={setFairValue}
            bidiIsolate
          />
          <Input
            id="ifrs-hfs-remeasure-costs"
            label={d.ifrsHfsRemeasureCostsLabel}
            type="text"
            value={remeasureCosts}
            onValueChange={setRemeasureCosts}
            bidiIsolate
          />
          <Input
            id="ifrs-hfs-remeasure-evidence"
            label={d.ifrsErrEvidence}
            type="text"
            value={remeasureEvidence}
            onValueChange={setRemeasureEvidence}
          />
          <Button variant="primary" disabled={busy} onClick={remeasure}>
            {d.ifrsHfsRemeasureAct}
          </Button>
          {actError !== null ? <ErrorNotice>{actError}</ErrorNotice> : null}
        </div>
      </section>
    </div>
  );
}
