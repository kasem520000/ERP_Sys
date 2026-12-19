"use client";

/**
 * PHASE-066 (W-297 — T-11, D-12) — THE GOVERNMENT-GRANTS CONSOLE BOARD
 * (the referrals-console pattern verbatim): the IAS 20 register (the
 * W-288 API surface) with both recognition methods + the recognize and
 * forfeit acts. The BR-111 forfeiture flip (the forfeiture reverses the
 * recognition method's posted pattern) and the D-05 evidence law are the
 * API's own floors — localized here, never re-implemented.
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { Button, Input, Select, useToast } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import type { ApiErrorBody, IfrsGrantRow } from "../lib/api-types";
import { localizedApiError } from "../lib/messages";
import { ErrorNotice, InfoNotice } from "./notices";

const STATUS_CLASSES: Record<IfrsGrantRow["status"], string> = {
  DRAFT: "bg-weak text-gray-700",
  RECOGNIZED: "bg-success-weak text-success-text",
  FORFEITED: "bg-danger-weak text-danger-text",
  RETIRED: "bg-weak text-gray-500",
};

const METHODS = ["DEFERRED_INCOME", "DEDUCTION_FROM_ASSET"] as const;

const DECIMAL_RE = /^\d+(\.\d{1,4})?$/;

/** The acts' typed refusals → the localized message. */
function ifrsGrantActError(
  d: ReturnType<typeof getDictionary>,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "GRANT_FORFEITURE_FLIPS_RECOGNITION":
      return d.ifrsGrantErrForfeit;
    case "GRANT_EVIDENCE_REQUIRED":
      return d.ifrsErrEvidence;
    case "GRANT_CODE_CONFLICT":
      return d.ifrsErrConflict;
    case "GRANT_INPUT_INVALID":
    case "GRANT_METHOD_INVALID":
    case "GRANT_AMOUNT_INVALID":
    case "GRANT_VESTING_INVALID":
    case "GRANT_CURRENCY_UNSUPPORTED":
    case "GRANT_STATUS_INVALID":
      return d.ifrsErrInvalid;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

export function IfrsGrantsBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [rows, setRows] = useState<readonly IfrsGrantRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const [grantor, setGrantor] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [currencyCode, setCurrencyCode] = useState("SAR");
  const [method, setMethod] = useState<string>("DEFERRED_INCOME");
  const [vestingMonths, setVestingMonths] = useState("");
  const [evidence, setEvidence] = useState("");
  const [actError, setActError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await bffFetch<readonly IfrsGrantRow[]>("ifrs/grants");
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

  /** The client-side typed belt (the API's zod + service floors are the
   * braces): the code shape, the positive ≤4dp amount, the 3-letter
   * currency, and the 1..600 vesting band. */
  function create(): void {
    const trimmedCode = code.trim();
    if (trimmedCode.length < 2 || trimmedCode.length > 40) {
      setActError(d.ifrsErrInvalid);
      return;
    }
    if (grantor.trim() === "" || description.trim() === "") {
      setActError(d.ifrsErrInvalid);
      return;
    }
    if (!DECIMAL_RE.test(amount.trim())) {
      setActError(d.ifrsErrInvalid);
      return;
    }
    if (!/^[A-Z]{3}$/.test(currencyCode.trim())) {
      setActError(d.ifrsErrInvalid);
      return;
    }
    const body: Record<string, unknown> = {
      code: trimmedCode,
      grantor: grantor.trim(),
      description: description.trim(),
      amount: amount.trim(),
      currencyCode: currencyCode.trim(),
      recognitionMethod: method,
    };
    const trimmedVesting = vestingMonths.trim();
    if (trimmedVesting !== "") {
      const months = Number.parseInt(trimmedVesting, 10);
      if (!Number.isInteger(months) || months < 1 || months > 600) {
        setActError(d.ifrsErrInvalid);
        return;
      }
      body.vestingMonths = months;
    }
    if (evidence.trim() === "") {
      setActError(d.ifrsErrEvidence);
      return;
    }
    body.evidence = evidence.trim();
    setBusy(true);
    setActError(null);
    void (async () => {
      const result = await bffFetch<unknown>("ifrs/grants", {
        method: "POST",
        body,
      });
      setBusy(false);
      if (result.ok) {
        toast({ tone: "success", title: d.ifrsGrantCreateDone });
        setCode("");
        setGrantor("");
        setDescription("");
        setAmount("");
        setVestingMonths("");
        setEvidence("");
        await load();
      } else {
        setActError(ifrsGrantActError(d, result.error, result.retryAfterSeconds));
      }
    })();
  }

  /** The recognition/forfeiture acts (the engine postings' own plane —
   * the BR-111 flip included). */
  function act(id: string, verb: "recognize" | "forfeit", done: string): void {
    setBusy(true);
    setActError(null);
    void (async () => {
      const result = await bffFetch<unknown>(`ifrs/grants/${id}/${verb}`, {
        method: "POST",
        body: {},
      });
      setBusy(false);
      if (result.ok) {
        toast({ tone: "success", title: done });
        await load();
      } else {
        setActError(ifrsGrantActError(d, result.error, result.retryAfterSeconds));
      }
    })();
  }

  return (
    <div className="flex flex-col gap-4">
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.ifrsGrantBoardTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsGrantBoardTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsGrantIntro}</p>
        {rows === null ? (
          <p className="text-sm text-gray-600">{d.ifrsLoading}</p>
        ) : rows.length === 0 ? (
          <InfoNotice>{d.ifrsEmpty}</InfoNotice>
        ) : (
          <div className="max-h-96 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.ifrsGrantColCode}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsGrantColGrantor}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsGrantColAmount}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsGrantColMethod}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsGrantColVesting}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsGrantColConditionStatus}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsGrantColForfeiture}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsGrantColStatus}</th>
                  <th className="px-2 py-1 text-start" aria-label="acts" />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-subtle">
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                      {row.code}
                    </td>
                    <td className="px-2 py-1 text-gray-700" dir="auto">
                      {row.grantor}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.amount} {row.currencyCode}
                    </td>
                    <td className="px-2 py-1 text-xs text-gray-600">{row.recognitionMethod}</td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.vestingMonths ?? "—"}
                    </td>
                    <td className="px-2 py-1 text-xs text-gray-600">{row.conditionStatus}</td>
                    <td className="px-2 py-1 text-center">
                      {row.forfeitureRisk ? "⚠" : "—"}
                    </td>
                    <td className="px-2 py-1">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CLASSES[row.status]}`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="px-2 py-1">
                      {row.status === "DRAFT" ? (
                        <Button
                          variant="secondary"
                          disabled={busy}
                          onClick={() => act(row.id, "recognize", d.ifrsGrantRecognizeDone)}
                        >
                          {d.ifrsGrantActRecognize}
                        </Button>
                      ) : row.status === "RECOGNIZED" ? (
                        <Button
                          variant="secondary"
                          disabled={busy}
                          onClick={() => act(row.id, "forfeit", d.ifrsGrantForfeitDone)}
                        >
                          {d.ifrsGrantActForfeit}
                        </Button>
                      ) : null}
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
        aria-label={d.ifrsGrantCreateTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsGrantCreateTitle}</h2>
        <div className="flex max-w-xl flex-col gap-3">
          <Input
            id="ifrs-grant-code"
            label={d.ifrsGrantCreateCodeLabel}
            type="text"
            value={code}
            onValueChange={setCode}
            bidiIsolate
          />
          <Input
            id="ifrs-grant-grantor"
            label={d.ifrsGrantCreateGrantorLabel}
            type="text"
            value={grantor}
            onValueChange={setGrantor}
          />
          <Input
            id="ifrs-grant-description"
            label={d.ifrsGrantCreateDescriptionLabel}
            type="text"
            value={description}
            onValueChange={setDescription}
          />
          <Input
            id="ifrs-grant-amount"
            label={d.ifrsGrantCreateAmountLabel}
            type="text"
            value={amount}
            onValueChange={setAmount}
            bidiIsolate
          />
          <Input
            id="ifrs-grant-currency"
            label={d.ifrsGrantCreateCurrencyLabel}
            type="text"
            value={currencyCode}
            onValueChange={setCurrencyCode}
            bidiIsolate
          />
          <Select
            id="ifrs-grant-method"
            label={d.ifrsGrantCreateMethodLabel}
            options={METHODS.map((value) => ({ value, label: value }))}
            value={method}
            onValueChange={setMethod}
          />
          <Input
            id="ifrs-grant-vesting"
            label={d.ifrsGrantCreateVestingLabel}
            type="text"
            value={vestingMonths}
            onValueChange={setVestingMonths}
            bidiIsolate
          />
          <Input
            id="ifrs-grant-evidence"
            label={d.ifrsGrantCreateEvidenceLabel}
            type="text"
            value={evidence}
            onValueChange={setEvidence}
          />
          <Button variant="primary" disabled={busy} onClick={create}>
            {d.ifrsGrantCreateAct}
          </Button>
          {actError !== null ? <ErrorNotice>{actError}</ErrorNotice> : null}
        </div>
      </section>
    </div>
  );
}
