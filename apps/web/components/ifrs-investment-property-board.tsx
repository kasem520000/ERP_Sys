"use client";

/**
 * PHASE-066 (W-297 — T-11, D-12) — THE INVESTMENT-PROPERTY CONSOLE
 * BOARD (the referrals-console pattern): the IAS 40 fleet register
 * (the W-289 API surface — GET /ifrs/assets/investment-property + the
 * elect/fair-value acts) with the per-property model election (the
 * first election is final — the re-election refusal localized) and the
 * fair-value update riding the standing 026 revaluation machinery (the
 * audited reason required, BR-044).
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { Button, Input, Select, useToast } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import type { ApiErrorBody, IfrsAssetExtensionRow } from "../lib/api-types";
import { localizedApiError } from "../lib/messages";
import { ErrorNotice, InfoNotice } from "./notices";

const IP_MODELS = [
  { value: "fair_value", label: "FAIR_VALUE" },
  { value: "cost", label: "COST" },
] as const;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DECIMAL_RE = /^\d+(\.\d{1,4})?$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** The acts' typed refusals → the localized message. */
function ifrsIpActError(
  d: ReturnType<typeof getDictionary>,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "IP_MODEL_REELECTION_REFUSED":
      return d.ifrsIpErrModel;
    case "IP_FAIR_VALUE_NOT_ALLOWED":
      return d.ifrsIpErrFairValue;
    case "IP_MODEL_INVALID":
    case "ASSET_EXTENSION_NOT_FOUND":
      return d.ifrsErrInvalid;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

export function IfrsInvestmentPropertyBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [rows, setRows] = useState<readonly IfrsAssetExtensionRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [electAsset, setElectAsset] = useState("");
  const [model, setModel] = useState<string>("fair_value");
  const [electEvidence, setElectEvidence] = useState("");
  const [fvAsset, setFvAsset] = useState("");
  const [revaluationDate, setRevaluationDate] = useState("");
  const [newGrossValue, setNewGrossValue] = useState("");
  const [newAccumulated, setNewAccumulated] = useState("");
  const [reason, setReason] = useState("");
  const [actError, setActError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await bffFetch<readonly IfrsAssetExtensionRow[]>(
      "ifrs/assets/investment-property",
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

  /** THE MODEL ELECTION — the first election is final (the re-election
   * refusal is the API's own typed floor). */
  function elect(): void {
    if (!UUID_RE.test(electAsset.trim())) {
      setActError(d.ifrsErrInvalid);
      return;
    }
    setBusy(true);
    setActError(null);
    void (async () => {
      const result = await bffFetch<unknown>(
        `ifrs/assets/${electAsset.trim()}/investment-property/elect`,
        {
          method: "POST",
          body: {
            model,
            ...(electEvidence.trim() === "" ? {} : { evidence: electEvidence.trim() }),
          },
        },
      );
      setBusy(false);
      if (result.ok) {
        toast({ tone: "success", title: d.ifrsIpElectDone });
        setElectAsset("");
        setElectEvidence("");
        await load();
      } else {
        setActError(ifrsIpActError(d, result.error, result.retryAfterSeconds));
      }
    })();
  }

  /** THE FAIR-VALUE UPDATE — riding the standing revaluation machinery
   * (the audited reason required). */
  function fairValue(): void {
    if (!UUID_RE.test(fvAsset.trim())) {
      setActError(d.ifrsErrInvalid);
      return;
    }
    if (!ISO_DATE_RE.test(revaluationDate.trim())) {
      setActError(d.ifrsErrInvalid);
      return;
    }
    if (!DECIMAL_RE.test(newGrossValue.trim()) || !DECIMAL_RE.test(newAccumulated.trim())) {
      setActError(d.ifrsErrInvalid);
      return;
    }
    if (reason.trim() === "") {
      setActError(d.ifrsErrInvalid);
      return;
    }
    setBusy(true);
    setActError(null);
    void (async () => {
      const result = await bffFetch<unknown>(
        `ifrs/assets/${fvAsset.trim()}/investment-property/fair-value`,
        {
          method: "POST",
          body: {
            revaluationDate: revaluationDate.trim(),
            newGrossValue: newGrossValue.trim(),
            newAccumulated: newAccumulated.trim(),
            reason: reason.trim(),
          },
        },
      );
      setBusy(false);
      if (result.ok) {
        toast({ tone: "success", title: d.ifrsIpFairValueDone });
        setFvAsset("");
        setRevaluationDate("");
        setNewGrossValue("");
        setNewAccumulated("");
        setReason("");
        await load();
      } else {
        setActError(ifrsIpActError(d, result.error, result.retryAfterSeconds));
      }
    })();
  }

  return (
    <div className="flex flex-col gap-4">
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.ifrsIpBoardTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsIpBoardTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsIpIntro}</p>
        {rows === null ? (
          <p className="text-sm text-gray-600">{d.ifrsLoading}</p>
        ) : rows.length === 0 ? (
          <InfoNotice>{d.ifrsEmpty}</InfoNotice>
        ) : (
          <div className="max-h-96 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.ifrsIpColCode}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsIpColAsset}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsIpColCost}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsIpColModel}</th>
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
                    <td className="px-2 py-1 text-xs text-gray-600">
                      {row.ipModel ?? "—"}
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
        aria-label={d.ifrsIpElectTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsIpElectTitle}</h2>
        <div className="flex max-w-xl flex-col gap-3">
          <Input
            id="ifrs-ip-elect-asset"
            label={d.ifrsIpAssetLabel}
            type="text"
            value={electAsset}
            onValueChange={setElectAsset}
            bidiIsolate
          />
          <Select
            id="ifrs-ip-elect-model"
            label={d.ifrsIpModelLabel}
            options={IP_MODELS.map((option) => ({ value: option.value, label: option.label }))}
            value={model}
            onValueChange={setModel}
          />
          <Input
            id="ifrs-ip-elect-evidence"
            label={d.ifrsErrEvidence}
            type="text"
            value={electEvidence}
            onValueChange={setElectEvidence}
          />
          <Button variant="primary" disabled={busy} onClick={elect}>
            {d.ifrsIpElectAct}
          </Button>
        </div>
      </section>

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.ifrsIpFairValueTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsIpFairValueTitle}</h2>
        <div className="flex max-w-xl flex-col gap-3">
          <Input
            id="ifrs-ip-fv-asset"
            label={d.ifrsIpAssetLabel}
            type="text"
            value={fvAsset}
            onValueChange={setFvAsset}
            bidiIsolate
          />
          <Input
            id="ifrs-ip-fv-date"
            label={d.ifrsIpFairValueDateLabel}
            type="text"
            value={revaluationDate}
            onValueChange={setRevaluationDate}
            bidiIsolate
          />
          <Input
            id="ifrs-ip-fv-gross"
            label={d.ifrsIpFairValueGrossLabel}
            type="text"
            value={newGrossValue}
            onValueChange={setNewGrossValue}
            bidiIsolate
          />
          <Input
            id="ifrs-ip-fv-accumulated"
            label={d.ifrsIpFairValueAccumulatedLabel}
            type="text"
            value={newAccumulated}
            onValueChange={setNewAccumulated}
            bidiIsolate
          />
          <Input
            id="ifrs-ip-fv-reason"
            label={d.ifrsIpFairValueReasonLabel}
            type="text"
            value={reason}
            onValueChange={setReason}
          />
          <Button variant="primary" disabled={busy} onClick={fairValue}>
            {d.ifrsIpFairValueAct}
          </Button>
          {actError !== null ? <ErrorNotice>{actError}</ErrorNotice> : null}
        </div>
      </section>
    </div>
  );
}
