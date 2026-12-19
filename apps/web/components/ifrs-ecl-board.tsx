"use client";

/**
 * PHASE-066 (W-297 — T-11, D-12) — THE ECL CONSOLE BOARD (the ECL
 * board — the plan's own shape: "rates matrix, runs, movement
 * schedule"): the IFRS 9 provision-matrix console over the W-294 API
 * surface — the evidenced-rate register (the D-13 closed five buckets ×
 * the D-05/BR-113 evidence law) + the BR-113 worksheet read (the
 * preview: a READ, zero journals) + the run ledger (the append-only
 * ledger with the engine's entry nos) + the §2.10 movement schedule
 * (the charge/release lines feeding the W-295 provision-movements
 * contract). The missing-evidence refusal and the zero-delta no-op are
 * the API's own typed floors — localized, never re-implemented.
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { Button, Input, Select, useToast } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import type {
  ApiErrorBody,
  IfrsEclMovementLine,
  IfrsEclPreview,
  IfrsEclRateRow,
  IfrsEclRunRow,
} from "../lib/api-types";
import { localizedApiError } from "../lib/messages";
import { ErrorNotice, InfoNotice } from "./notices";

const RUN_STATUS_CLASSES: Record<IfrsEclRunRow["status"], string> = {
  DRAFT: "bg-weak text-gray-700",
  COMPLETED: "bg-success-weak text-success-text",
  REFUSED: "bg-danger-weak text-danger-text",
};

const BUCKETS = ["not_due", "1_30", "31_60", "61_90", "90_plus"] as const;

const DECIMAL_RE = /^\d+(\.\d{1,6})?$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** The acts' typed refusals → the localized message. */
function ifrsEclActError(
  d: ReturnType<typeof getDictionary>,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "ECL_RATE_EVIDENCE_REQUIRED":
    case "ECL_RUN_EVIDENCE_MISSING":
      return d.ifrsErrEvidence;
    case "ECL_RUN_NO_OP":
      return d.ifrsErrNoOp;
    case "ECL_RATE_CONFLICT":
    case "ECL_RUN_CODE_CONFLICT":
      return d.ifrsErrConflict;
    case "ECL_RATE_BUCKET_INVALID":
    case "ECL_RATE_LOSS_RATE_INVALID":
    case "ECL_RATE_EFFECTIVE_INVALID":
    case "ECL_RUN_CODE_INVALID":
    case "ECL_RUN_AS_OF_INVALID":
      return d.ifrsErrInvalid;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

export function IfrsEclBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [rates, setRates] = useState<readonly IfrsEclRateRow[] | null>(null);
  const [preview, setPreview] = useState<IfrsEclPreview | null>(null);
  const [runs, setRuns] = useState<readonly IfrsEclRunRow[] | null>(null);
  const [movements, setMovements] = useState<readonly IfrsEclMovementLine[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [rateBucket, setRateBucket] = useState<string>("not_due");
  const [lossRate, setLossRate] = useState("");
  const [rateEvidence, setRateEvidence] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState("");
  const [previewAsOf, setPreviewAsOf] = useState("");
  const [runCode, setRunCode] = useState("");
  const [runAsOf, setRunAsOf] = useState("");
  const [actError, setActError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const ratesResult = await bffFetch<readonly IfrsEclRateRow[]>("ifrs/ecl/rates");
    const runsResult = await bffFetch<readonly IfrsEclRunRow[]>("ifrs/ecl/runs");
    const movementsResult = await bffFetch<readonly IfrsEclMovementLine[]>(
      "ifrs/ecl/movements",
    );
    if (!ratesResult.ok) {
      setError(localizedApiError(d, ratesResult.error, ratesResult.retryAfterSeconds));
    } else if (!runsResult.ok) {
      setError(localizedApiError(d, runsResult.error, runsResult.retryAfterSeconds));
    } else if (!movementsResult.ok) {
      setError(localizedApiError(d, movementsResult.error, movementsResult.retryAfterSeconds));
    } else {
      setRates(ratesResult.data);
      setRuns(runsResult.data);
      setMovements(movementsResult.data);
      setError(null);
    }
  }, [d]);

  useEffect(() => {
    void load();
  }, [load]);

  /** THE WORKSHEET READ — the BR-113 preview (zero journals, zero
   * writes; the missing-evidence list rendered as its own honest
   * disclosure). */
  const loadPreview = useCallback(
    async (asOf: string) => {
      if (!ISO_DATE_RE.test(asOf)) {
        setPreview(null);
        return;
      }
      const result = await bffFetch<IfrsEclPreview>(`ifrs/ecl/preview?asOf=${asOf}`);
      if (result.ok) {
        setPreview(result.data);
      } else {
        setPreview(null);
        setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      }
    },
    [d],
  );

  useEffect(() => {
    void loadPreview(previewAsOf);
  }, [loadPreview, previewAsOf]);

  /** THE AUTHORING ACT — the evidenced rate on the register (no rate
   * without its citation — the BR-113 schema floor). */
  function createRate(): void {
    if (!DECIMAL_RE.test(lossRate.trim())) {
      setActError(d.ifrsErrInvalid);
      return;
    }
    if (rateEvidence.trim() === "") {
      setActError(d.ifrsErrEvidence);
      return;
    }
    if (!ISO_DATE_RE.test(effectiveFrom.trim())) {
      setActError(d.ifrsErrInvalid);
      return;
    }
    setBusy(true);
    setActError(null);
    void (async () => {
      const result = await bffFetch<unknown>("ifrs/ecl/rates", {
        method: "POST",
        body: {
          bucket: rateBucket,
          lossRate: lossRate.trim(),
          sourceEvidence: rateEvidence.trim(),
          effectiveFrom: effectiveFrom.trim(),
        },
      });
      setBusy(false);
      if (result.ok) {
        toast({ tone: "success", title: d.ifrsEclRateCreateDone });
        setLossRate("");
        setRateEvidence("");
        setEffectiveFrom("");
        await load();
      } else {
        setActError(ifrsEclActError(d, result.error, result.retryAfterSeconds));
      }
    })();
  }

  /** THE RUN ACT — one engine journal per run (the charge OR the
   * release; the missing-evidence + zero-delta refusals localized). */
  function run(): void {
    const trimmedCode = runCode.trim();
    if (trimmedCode.length < 2 || trimmedCode.length > 40) {
      setActError(d.ifrsErrInvalid);
      return;
    }
    if (!ISO_DATE_RE.test(runAsOf.trim())) {
      setActError(d.ifrsErrInvalid);
      return;
    }
    setBusy(true);
    setActError(null);
    void (async () => {
      const result = await bffFetch<unknown>("ifrs/ecl/runs", {
        method: "POST",
        body: { code: trimmedCode, asOf: runAsOf.trim() },
      });
      setBusy(false);
      if (result.ok) {
        toast({ tone: "success", title: d.ifrsEclRunDone });
        setRunCode("");
        setRunAsOf("");
        await load();
      } else {
        setActError(ifrsEclActError(d, result.error, result.retryAfterSeconds));
      }
    })();
  }

  return (
    <div className="flex flex-col gap-4">
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.ifrsEclRatesTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsEclRatesTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsEclRatesIntro}</p>
        {rates === null ? (
          <p className="text-sm text-gray-600">{d.ifrsLoading}</p>
        ) : rates.length === 0 ? (
          <InfoNotice>{d.ifrsEmpty}</InfoNotice>
        ) : (
          <div className="max-h-64 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.ifrsEclRatesColBucket}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsEclRatesColLossRate}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsEclRatesColEvidence}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsEclRatesColEffective}</th>
                </tr>
              </thead>
              <tbody>
                {rates.map((row) => (
                  <tr key={row.id} className="border-b border-subtle">
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                      {row.bucket}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.lossRate}
                    </td>
                    <td className="max-w-56 truncate px-2 py-1 text-gray-600" dir="auto">
                      {row.sourceEvidence}
                    </td>
                    <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                      {row.effectiveFrom}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-3 flex max-w-xl flex-col gap-3">
          <h3 className="text-sm font-semibold text-gray-800">{d.ifrsEclRateCreateTitle}</h3>
          <Select
            id="ifrs-ecl-rate-bucket"
            label={d.ifrsEclRateCreateBucketLabel}
            options={BUCKETS.map((value) => ({ value, label: value }))}
            value={rateBucket}
            onValueChange={setRateBucket}
          />
          <Input
            id="ifrs-ecl-rate-value"
            label={d.ifrsEclRateCreateRateLabel}
            type="text"
            value={lossRate}
            onValueChange={setLossRate}
            bidiIsolate
          />
          <Input
            id="ifrs-ecl-rate-evidence"
            label={d.ifrsEclRateCreateEvidenceLabel}
            type="text"
            value={rateEvidence}
            onValueChange={setRateEvidence}
          />
          <Input
            id="ifrs-ecl-rate-effective"
            label={d.ifrsEclRateCreateEffectiveLabel}
            type="text"
            value={effectiveFrom}
            onValueChange={setEffectiveFrom}
            bidiIsolate
          />
          <Button variant="primary" disabled={busy} onClick={createRate}>
            {d.ifrsEclRateCreateAct}
          </Button>
        </div>
      </section>

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.ifrsEclPreviewTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsEclPreviewTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsEclPreviewIntro}</p>
        <div className="flex max-w-xl flex-col gap-3">
          <Input
            id="ifrs-ecl-preview-asof"
            label={d.ifrsEclRunAsOfLabel}
            type="text"
            value={previewAsOf}
            onValueChange={setPreviewAsOf}
            bidiIsolate
          />
          {preview === null ? null : (
            <>
              <div className="max-h-64 overflow-y-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="border-b border-subtle text-gray-700">
                      <th className="px-2 py-1 text-start">{d.ifrsEclPreviewColBucket}</th>
                      <th className="px-2 py-1 text-start">{d.ifrsEclPreviewColExposure}</th>
                      <th className="px-2 py-1 text-start">{d.ifrsEclPreviewColRate}</th>
                      <th className="px-2 py-1 text-start">{d.ifrsEclPreviewColAllowance}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((row) => (
                      <tr key={row.bucket} className="border-b border-subtle">
                        <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                          {row.bucket}
                        </td>
                        <td dir="ltr" className="px-2 py-1 tabular-nums">
                          {row.exposure}
                        </td>
                        <td dir="ltr" className="px-2 py-1 tabular-nums">
                          {row.lossRate}
                        </td>
                        <td dir="ltr" className="px-2 py-1 tabular-nums">
                          {row.allowance}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <dl className="grid max-w-md grid-cols-1 gap-1 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-gray-600">{d.ifrsEclPreviewTotal}</dt>
                  <dd dir="ltr" className="tabular-nums font-medium">
                    {preview.totalAllowance}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-gray-600">{d.ifrsEclPreviewStanding}</dt>
                  <dd dir="ltr" className="tabular-nums">
                    {preview.standingAllowance}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-gray-600">{d.ifrsEclPreviewDelta}</dt>
                  <dd dir="ltr" className="tabular-nums">
                    {preview.projectedDelta}
                  </dd>
                </div>
              </dl>
              {preview.missingEvidence.length > 0 ? (
                <InfoNotice>
                  {d.ifrsEclPreviewMissing}: {preview.missingEvidence.join(" · ")}
                </InfoNotice>
              ) : null}
            </>
          )}
        </div>
      </section>

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.ifrsEclRunsTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsEclRunsTitle}</h2>
        {runs === null ? (
          <p className="text-sm text-gray-600">{d.ifrsLoading}</p>
        ) : runs.length === 0 ? (
          <InfoNotice>{d.ifrsEmpty}</InfoNotice>
        ) : (
          <div className="max-h-64 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.ifrsEclRunsColCode}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsEclRunsColAsOf}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsEclRunsColAllowance}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsEclRunsColCharge}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsEclRunsColRelease}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsEclRunsColEntry}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsEclRunsColStatus}</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((row) => (
                  <tr key={row.id} className="border-b border-subtle">
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                      {row.code}
                    </td>
                    <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                      {row.asOf}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.totalAllowance}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.chargeAmount}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.releaseAmount}
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                      {row.journalEntryNo ?? "—"}
                    </td>
                    <td className="px-2 py-1">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${RUN_STATUS_CLASSES[row.status]}`}
                      >
                        {row.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-3 flex max-w-xl flex-col gap-3">
          <Input
            id="ifrs-ecl-run-code"
            label={d.ifrsEclRunsColCode}
            type="text"
            value={runCode}
            onValueChange={setRunCode}
            bidiIsolate
          />
          <Input
            id="ifrs-ecl-run-asof"
            label={d.ifrsEclRunAsOfLabel}
            type="text"
            value={runAsOf}
            onValueChange={setRunAsOf}
            bidiIsolate
          />
          <Button variant="primary" disabled={busy} onClick={run}>
            {d.ifrsEclRunAct}
          </Button>
        </div>
      </section>

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.ifrsEclMovementsTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsEclMovementsTitle}</h2>
        {movements === null ? (
          <p className="text-sm text-gray-600">{d.ifrsLoading}</p>
        ) : movements.length === 0 ? (
          <InfoNotice>{d.ifrsEmpty}</InfoNotice>
        ) : (
          <div className="max-h-64 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.ifrsEclMovementsColCode}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsEclMovementsColCharge}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsEclMovementsColRelease}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsEclMovementsColEntry}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsEclMovementsColMovedAt}</th>
                </tr>
              </thead>
              <tbody>
                {movements.map((row) => (
                  <tr key={`${row.runId}-${row.kind}`} className="border-b border-subtle">
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                      {row.runCode}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.kind === "ECL_CHARGE" ? row.amount : "—"}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.kind === "ECL_RELEASE" ? row.amount : "—"}
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                      {row.journalEntryNo ?? "—"}
                    </td>
                    <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                      {row.journalEntryDate ?? row.asOf}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {actError !== null ? <ErrorNotice>{actError}</ErrorNotice> : null}
      </section>
    </div>
  );
}
