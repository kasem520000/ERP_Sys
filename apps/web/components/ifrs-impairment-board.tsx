"use client";

/**
 * PHASE-066 (W-297 — T-11, D-12) — THE IMPAIRMENT CONSOLE BOARD (the
 * islamic-finance two-section pattern): the IAS 36 family's own
 * surface — the CGU register (the W-290 API: define/approve with the
 * D-15 SoD gate — the approver never the author) + the impairment-test
 * workflow (the D-05 worksheet mode: indicators + the recoverable
 * legs — the higher of FVCTS and the evidenced VIU; the posting act
 * rides the OWNER-only approve key, IMPAIRMENT_SOD_REFUSED localized;
 * the BR-109 capped reversal localized).
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { Button, Input, Select, useToast } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import type { ApiErrorBody, IfrsCguRow, IfrsImpairmentTestRow } from "../lib/api-types";
import { localizedApiError } from "../lib/messages";
import { ErrorNotice, InfoNotice } from "./notices";

const CGU_STATUS_CLASSES: Record<IfrsCguRow["status"], string> = {
  DRAFT: "bg-weak text-gray-700",
  ACTIVE: "bg-success-weak text-success-text",
  RETIRED: "bg-danger-weak text-danger-text",
};

const TEST_STATUS_CLASSES: Record<IfrsImpairmentTestRow["status"], string> = {
  DRAFT: "bg-weak text-gray-700",
  IN_PROGRESS: "bg-weak text-gray-700",
  COMPLETED: "bg-success-weak text-success-text",
};

const TEST_TYPES = ["ASSET", "CGU", "GOODWILL"] as const;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DECIMAL_RE = /^\d+(\.\d{1,4})?$/;

/** The acts' typed refusals → the localized message. */
function ifrsImpActError(
  d: ReturnType<typeof getDictionary>,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "IMPAIRMENT_SOD_REFUSED":
    case "CGU_SOD_REFUSED":
      return d.ifrsErrSod;
    case "IMPAIRMENT_CHECKLIST_INCOMPLETE":
    case "CGU_ALLOCATION_REASON_REQUIRED":
    case "IMPAIRMENT_EVIDENCE_REQUIRED":
      return d.ifrsErrChecklist;
    case "IMPAIRMENT_REVERSAL_CAP_EXCEEDED":
      return d.ifrsErrCap;
    case "CGU_CODE_CONFLICT":
    case "IMPAIRMENT_TEST_STATE_INVALID":
      return d.ifrsErrConflict;
    case "IMPAIRMENT_AMOUNT_INVALID":
    case "IMPAIRMENT_CHECKLIST_INVALID":
    case "CGU_CODE_INVALID":
    case "CGU_STATUS_INVALID":
    case "IMPAIRMENT_TEST_NOT_FOUND":
    case "CGU_NOT_FOUND":
      return d.ifrsErrInvalid;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

export function IfrsImpairmentBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [cgus, setCgus] = useState<readonly IfrsCguRow[] | null>(null);
  const [tests, setTests] = useState<readonly IfrsImpairmentTestRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cguCode, setCguCode] = useState("");
  const [cguName, setCguName] = useState("");
  const [testCode, setTestCode] = useState("");
  const [testType, setTestType] = useState<string>("ASSET");
  const [assetId, setAssetId] = useState("");
  const [cguId, setCguId] = useState("");
  const [fvlctsAmount, setFvlctsAmount] = useState("");
  const [fvlctsEvidence, setFvlctsEvidence] = useState("");
  const [viuRate, setViuRate] = useState("");
  const [viuCash, setViuCash] = useState("");
  const [viuEvidence, setViuEvidence] = useState("");
  const [actError, setActError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const cguResult = await bffFetch<readonly IfrsCguRow[]>("ifrs/cgus");
    const testResult = await bffFetch<readonly IfrsImpairmentTestRow[]>(
      "ifrs/impairment-tests",
    );
    if (!cguResult.ok) {
      setError(localizedApiError(d, cguResult.error, cguResult.retryAfterSeconds));
    } else if (!testResult.ok) {
      setError(localizedApiError(d, testResult.error, testResult.retryAfterSeconds));
    } else {
      setCgus(cguResult.data);
      setTests(testResult.data);
      setError(null);
    }
  }, [d]);

  useEffect(() => {
    void load();
  }, [load]);

  /** THE DEFINE ACT — the unit lands DRAFT; the definition's approval
   * is the D-15 SoD gate (a different actor's act, never the insert's). */
  function defineCgu(): void {
    const trimmedCode = cguCode.trim();
    if (trimmedCode.length < 2 || trimmedCode.length > 40 || cguName.trim() === "") {
      setActError(d.ifrsErrInvalid);
      return;
    }
    setBusy(true);
    setActError(null);
    void (async () => {
      const result = await bffFetch<unknown>("ifrs/cgus", {
        method: "POST",
        body: { code: trimmedCode, name: cguName.trim() },
      });
      setBusy(false);
      if (result.ok) {
        toast({ tone: "success", title: d.ifrsImpCguCreateDone });
        setCguCode("");
        setCguName("");
        await load();
      } else {
        setActError(ifrsImpActError(d, result.error, result.retryAfterSeconds));
      }
    })();
  }

  /** THE APPROVE ACT — the D-15 gate (the approver never the author —
   * the API's SoD floor localized, never re-implemented). */
  function approveCgu(id: string): void {
    setBusy(true);
    setActError(null);
    void (async () => {
      const result = await bffFetch<unknown>(`ifrs/cgus/${id}/approve`, {
        method: "POST",
      });
      setBusy(false);
      if (result.ok) {
        toast({ tone: "success", title: d.ifrsImpCguApproveDone });
        await load();
      } else {
        setActError(ifrsImpActError(d, result.error, result.retryAfterSeconds));
      }
    })();
  }

  /** THE TEST-CREATION ACT — the D-05 worksheet mode: the recoverable
   * legs enter with their evidence (the higher-of fold is the
   * service's, never a client-side guess); the row lands DRAFT with
   * ZERO journals. */
  function createTest(): void {
    const trimmedCode = testCode.trim();
    if (trimmedCode.length < 2 || trimmedCode.length > 40) {
      setActError(d.ifrsErrInvalid);
      return;
    }
    const trimmedAsset = assetId.trim();
    const trimmedCgu = cguId.trim();
    if (testType === "ASSET" && !UUID_RE.test(trimmedAsset)) {
      setActError(d.ifrsErrInvalid);
      return;
    }
    if (testType === "CGU" && !UUID_RE.test(trimmedCgu)) {
      setActError(d.ifrsErrInvalid);
      return;
    }
    if (testType === "GOODWILL" && trimmedAsset === "" && trimmedCgu === "") {
      setActError(d.ifrsErrInvalid);
      return;
    }
    const body: Record<string, unknown> = {
      code: trimmedCode,
      testType,
      ...(trimmedAsset === "" ? {} : { assetId: trimmedAsset }),
      ...(trimmedCgu === "" ? {} : { cguId: trimmedCgu }),
    };
    const trimmedFvAmount = fvlctsAmount.trim();
    const trimmedFvEvidence = fvlctsEvidence.trim();
    if (trimmedFvAmount !== "") {
      if (!DECIMAL_RE.test(trimmedFvAmount) || trimmedFvEvidence === "") {
        setActError(trimmedFvEvidence === "" ? d.ifrsErrEvidence : d.ifrsErrInvalid);
        return;
      }
      body.fvlcts = { amount: trimmedFvAmount, evidence: trimmedFvEvidence };
    }
    const trimmedRate = viuRate.trim();
    const trimmedCash = viuCash.trim();
    const trimmedViuEvidence = viuEvidence.trim();
    if (trimmedRate !== "" || trimmedCash !== "") {
      if (
        !DECIMAL_RE.test(trimmedRate) ||
        !DECIMAL_RE.test(trimmedCash) ||
        trimmedViuEvidence === ""
      ) {
        setActError(trimmedViuEvidence === "" ? d.ifrsErrEvidence : d.ifrsErrInvalid);
        return;
      }
      body.viu = {
        projections: [{ period: 1, netCashFlow: trimmedCash }],
        discountRate: trimmedRate,
        evidence: trimmedViuEvidence,
      };
    }
    setBusy(true);
    setActError(null);
    void (async () => {
      const result = await bffFetch<unknown>("ifrs/impairment-tests", {
        method: "POST",
        body,
      });
      setBusy(false);
      if (result.ok) {
        toast({ tone: "success", title: d.ifrsImpTestCreateDone });
        setTestCode("");
        setAssetId("");
        setCguId("");
        setFvlctsAmount("");
        setFvlctsEvidence("");
        setViuRate("");
        setViuCash("");
        setViuEvidence("");
        await load();
      } else {
        setActError(ifrsImpActError(d, result.error, result.retryAfterSeconds));
      }
    })();
  }

  /** THE POSTING ACTS — the loss/reversal postings through the engine
   * (the SoD floor: the worksheet's author never posts). */
  function postTest(id: string, verb: "post" | "reverse", done: string): void {
    setBusy(true);
    setActError(null);
    void (async () => {
      const result = await bffFetch<unknown>(`ifrs/impairment-tests/${id}/${verb}`, {
        method: "POST",
        body: {},
      });
      setBusy(false);
      if (result.ok) {
        toast({ tone: "success", title: done });
        await load();
      } else {
        setActError(ifrsImpActError(d, result.error, result.retryAfterSeconds));
      }
    })();
  }

  return (
    <div className="flex flex-col gap-4">
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.ifrsImpCguTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsImpCguTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsImpCguIntro}</p>
        {cgus === null ? (
          <p className="text-sm text-gray-600">{d.ifrsLoading}</p>
        ) : cgus.length === 0 ? (
          <InfoNotice>{d.ifrsEmpty}</InfoNotice>
        ) : (
          <div className="max-h-72 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.ifrsImpCguColCode}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsImpCguColName}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsImpCguColStatus}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsImpCguColApprovedAt}</th>
                  <th className="px-2 py-1 text-start" aria-label="acts" />
                </tr>
              </thead>
              <tbody>
                {cgus.map((row) => (
                  <tr key={row.id} className="border-b border-subtle">
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                      {row.code}
                    </td>
                    <td className="px-2 py-1 text-gray-700" dir="auto">
                      {row.name}
                    </td>
                    <td className="px-2 py-1">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${CGU_STATUS_CLASSES[row.status]}`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                      {row.approvedAt ?? "—"}
                    </td>
                    <td className="px-2 py-1">
                      {row.status === "DRAFT" ? (
                        <Button
                          variant="secondary"
                          disabled={busy}
                          onClick={() => approveCgu(row.id)}
                        >
                          {d.ifrsImpCguActApprove}
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-3 flex max-w-xl flex-col gap-3">
          <h3 className="text-sm font-semibold text-gray-800">{d.ifrsImpCguCreateTitle}</h3>
          <Input
            id="ifrs-cgu-code"
            label={d.ifrsImpCguCreateCodeLabel}
            type="text"
            value={cguCode}
            onValueChange={setCguCode}
            bidiIsolate
          />
          <Input
            id="ifrs-cgu-name"
            label={d.ifrsImpCguCreateNameLabel}
            type="text"
            value={cguName}
            onValueChange={setCguName}
          />
          <Button variant="primary" disabled={busy} onClick={defineCgu}>
            {d.ifrsImpCguCreateAct}
          </Button>
        </div>
      </section>

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.ifrsImpTestsTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsImpTestsTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsImpTestsIntro}</p>
        {tests === null ? (
          <p className="text-sm text-gray-600">{d.ifrsLoading}</p>
        ) : tests.length === 0 ? (
          <InfoNotice>{d.ifrsEmpty}</InfoNotice>
        ) : (
          <div className="max-h-72 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.ifrsImpTestsColCode}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsImpTestsColTarget}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsImpTestsColCarrying}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsImpTestsColRecoverable}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsImpTestsColLoss}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsImpTestsColReversal}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsImpTestsColStatus}</th>
                  <th className="px-2 py-1 text-start" aria-label="acts" />
                </tr>
              </thead>
              <tbody>
                {tests.map((row) => (
                  <tr key={row.id} className="border-b border-subtle">
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                      {row.code}
                    </td>
                    <td className="px-2 py-1 text-xs text-gray-600">{row.testType}</td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.carryingAmount}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.recoverableAmount ?? "—"}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.impairmentAmount}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.reversalAmount}
                    </td>
                    <td className="px-2 py-1">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${TEST_STATUS_CLASSES[row.status]}`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="px-2 py-1">
                      {row.status === "DRAFT" ? (
                        <Button
                          variant="secondary"
                          disabled={busy}
                          onClick={() => postTest(row.id, "post", d.ifrsImpTestPostDone)}
                        >
                          {d.ifrsImpTestActPost}
                        </Button>
                      ) : row.status === "COMPLETED" && row.reversalAmount === "0" ? (
                        <Button
                          variant="secondary"
                          disabled={busy}
                          onClick={() => postTest(row.id, "reverse", d.ifrsImpTestReverseDone)}
                        >
                          {d.ifrsImpTestActReverse}
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-3 flex max-w-xl flex-col gap-3">
          <h3 className="text-sm font-semibold text-gray-800">{d.ifrsImpTestCreateTitle}</h3>
          <Input
            id="ifrs-test-code"
            label={d.ifrsImpTestCreateCodeLabel}
            type="text"
            value={testCode}
            onValueChange={setTestCode}
            bidiIsolate
          />
          <Select
            id="ifrs-test-type"
            label={d.ifrsImpTestCreateTypeLabel}
            options={TEST_TYPES.map((value) => ({ value, label: value }))}
            value={testType}
            onValueChange={setTestType}
          />
          <Input
            id="ifrs-test-asset"
            label={d.ifrsImpTestCreateTargetLabel}
            type="text"
            value={assetId}
            onValueChange={setAssetId}
            bidiIsolate
          />
          <Input
            id="ifrs-test-cgu"
            label={d.ifrsImpTestCreateCguLabel}
            type="text"
            value={cguId}
            onValueChange={setCguId}
            bidiIsolate
          />
          <Input
            id="ifrs-test-fv"
            label={d.ifrsImpTestCreateFvlctsLabel}
            type="text"
            value={fvlctsAmount}
            onValueChange={setFvlctsAmount}
            bidiIsolate
          />
          <Input
            id="ifrs-test-fv-evidence"
            label={d.ifrsImpTestCreateFvEvidenceLabel}
            type="text"
            value={fvlctsEvidence}
            onValueChange={setFvlctsEvidence}
          />
          <Input
            id="ifrs-test-viu-rate"
            label={d.ifrsImpTestCreateViuRateLabel}
            type="text"
            value={viuRate}
            onValueChange={setViuRate}
            bidiIsolate
          />
          <Input
            id="ifrs-test-viu-cash"
            label={d.ifrsImpTestCreateViuCashLabel}
            type="text"
            value={viuCash}
            onValueChange={setViuCash}
            bidiIsolate
          />
          <Input
            id="ifrs-test-viu-evidence"
            label={d.ifrsImpTestCreateViuEvidenceLabel}
            type="text"
            value={viuEvidence}
            onValueChange={setViuEvidence}
          />
          <Button variant="primary" disabled={busy} onClick={createTest}>
            {d.ifrsImpTestCreateAct}
          </Button>
          {actError !== null ? <ErrorNotice>{actError}</ErrorNotice> : null}
        </div>
      </section>
    </div>
  );
}
