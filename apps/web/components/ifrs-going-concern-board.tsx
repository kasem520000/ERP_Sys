"use client";

/**
 * PHASE-066 (W-297 — T-11, D-12) — THE GOING-CONCERN CONSOLE BOARD (the
 * referrals-console pattern): the IAS 1 assessment register at period
 * close (the W-293 API surface) — ONE per (tenant, fiscal period); the
 * conclusion ladder with the D-16 material-uncertainty gate (the
 * bilingual disclosure draft authored, never auto-generated — the
 * completion refusal localized); ZERO journals exist on this register
 * ever (the conclusion is a disclosure input, never a posting).
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { Button, Input, Select, useToast } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import type { ApiErrorBody, IfrsGoingConcernRow } from "../lib/api-types";
import { localizedApiError } from "../lib/messages";
import { ErrorNotice, InfoNotice } from "./notices";

const GC_STATUS_CLASSES: Record<IfrsGoingConcernRow["status"], string> = {
  DRAFT: "bg-weak text-gray-700",
  COMPLETED: "bg-success-weak text-success-text",
  RETIRED: "bg-danger-weak text-danger-text",
};

const CONCLUSIONS = ["GOING_CONCERN", "MATERIAL_UNCERTAINTY"] as const;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The acts' typed refusals → the localized message. */
function ifrsGcActError(
  d: ReturnType<typeof getDictionary>,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "GOING_CONCERN_DISCLOSURE_DRAFT_REQUIRED":
      return d.ifrsGcErrDisclosure;
    case "GOING_CONCERN_PERIOD_CONFLICT":
      return d.ifrsGcErrPeriod;
    case "GOING_CONCERN_CHECKLIST_INCOMPLETE":
      return d.ifrsErrChecklist;
    case "GOING_CONCERN_EVALUATION_REQUIRED":
    case "GOING_CONCERN_CODE_CONFLICT":
      return d.ifrsErrConflict;
    case "GOING_CONCERN_CODE_INVALID":
    case "GOING_CONCERN_PERIOD_INVALID":
    case "GOING_CONCERN_CONCLUSION_INVALID":
    case "GOING_CONCERN_CHECKLIST_INVALID":
    case "GOING_CONCERN_STATUS_INVALID":
    case "GOING_CONCERN_NOT_FOUND":
      return d.ifrsErrInvalid;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

export function IfrsGoingConcernBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [rows, setRows] = useState<readonly IfrsGoingConcernRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const [periodId, setPeriodId] = useState("");
  const [conclusion, setConclusion] = useState<string>("GOING_CONCERN");
  const [managementEvaluation, setManagementEvaluation] = useState("");
  const [riskRegisterLink, setRiskRegisterLink] = useState("");
  const [disclosureDraft, setDisclosureDraft] = useState("");
  const [actError, setActError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await bffFetch<readonly IfrsGoingConcernRow[]>(
      "ifrs/going-concern/assessments",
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

  /** THE OPENING ACT — the template at period close (the row lands
   * DRAFT; the disclosure draft is authored content per D-16, required
   * with the material-uncertainty conclusion). */
  function create(): void {
    const trimmedCode = code.trim();
    if (trimmedCode.length < 2 || trimmedCode.length > 40) {
      setActError(d.ifrsErrInvalid);
      return;
    }
    if (!UUID_RE.test(periodId.trim())) {
      setActError(d.ifrsErrInvalid);
      return;
    }
    if (managementEvaluation.trim() === "") {
      setActError(d.ifrsGcErrDisclosure);
      return;
    }
    if (conclusion === "MATERIAL_UNCERTAINTY" && disclosureDraft.trim() === "") {
      setActError(d.ifrsGcErrDisclosure);
      return;
    }
    const trimmedRisk = riskRegisterLink.trim();
    if (trimmedRisk !== "" && !UUID_RE.test(trimmedRisk)) {
      setActError(d.ifrsErrInvalid);
      return;
    }
    setBusy(true);
    setActError(null);
    void (async () => {
      const result = await bffFetch<unknown>("ifrs/going-concern/assessments", {
        method: "POST",
        body: {
          code: trimmedCode,
          periodId: periodId.trim(),
          conclusion,
          managementEvaluation: managementEvaluation.trim(),
          ...(trimmedRisk === "" ? {} : { riskRegisterLink: trimmedRisk }),
          ...(conclusion === "MATERIAL_UNCERTAINTY"
            ? { disclosureDraft: disclosureDraft.trim() }
            : {}),
        },
      });
      setBusy(false);
      if (result.ok) {
        toast({ tone: "success", title: d.ifrsGcCreateDone });
        setCode("");
        setPeriodId("");
        setManagementEvaluation("");
        setRiskRegisterLink("");
        setDisclosureDraft("");
        await load();
      } else {
        setActError(ifrsGcActError(d, result.error, result.retryAfterSeconds));
      }
    })();
  }

  /** THE COMPLETION ACT — the checklist completeness + the
   * material-uncertainty disclosure gate (both typed refusals
   * localized). */
  function complete(id: string): void {
    setBusy(true);
    setActError(null);
    void (async () => {
      const result = await bffFetch<unknown>(
        `ifrs/going-concern/assessments/${id}/complete`,
        { method: "POST" },
      );
      setBusy(false);
      if (result.ok) {
        toast({ tone: "success", title: d.ifrsGcCompleteDone });
        await load();
      } else {
        setActError(ifrsGcActError(d, result.error, result.retryAfterSeconds));
      }
    })();
  }

  return (
    <div className="flex flex-col gap-4">
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.ifrsGcBoardTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsGcBoardTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsGcIntro}</p>
        {rows === null ? (
          <p className="text-sm text-gray-600">{d.ifrsLoading}</p>
        ) : rows.length === 0 ? (
          <InfoNotice>{d.ifrsEmpty}</InfoNotice>
        ) : (
          <div className="max-h-72 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.ifrsGcColCode}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsGcColPeriod}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsGcColConclusion}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsGcColStatus}</th>
                  <th className="px-2 py-1 text-start" aria-label="acts" />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-subtle">
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                      {row.code}
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                      {row.periodId}
                    </td>
                    <td className="px-2 py-1 text-xs text-gray-700">{row.conclusion}</td>
                    <td className="px-2 py-1">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${GC_STATUS_CLASSES[row.status]}`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="px-2 py-1">
                      {row.status === "DRAFT" ? (
                        <Button
                          variant="secondary"
                          disabled={busy}
                          onClick={() => complete(row.id)}
                        >
                          {d.ifrsGcActComplete}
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
          <h3 className="text-sm font-semibold text-gray-800">{d.ifrsGcCreateTitle}</h3>
          <Input
            id="ifrs-gc-code"
            label={d.ifrsGcCreateCodeLabel}
            type="text"
            value={code}
            onValueChange={setCode}
            bidiIsolate
          />
          <Input
            id="ifrs-gc-period"
            label={d.ifrsGcCreatePeriodLabel}
            type="text"
            value={periodId}
            onValueChange={setPeriodId}
            bidiIsolate
          />
          <Select
            id="ifrs-gc-conclusion"
            label={d.ifrsGcCreateConclusionLabel}
            options={CONCLUSIONS.map((value) => ({ value, label: value }))}
            value={conclusion}
            onValueChange={setConclusion}
          />
          <Input
            id="ifrs-gc-evaluation"
            label={d.ifrsGcCreateEvaluationLabel}
            type="text"
            value={managementEvaluation}
            onValueChange={setManagementEvaluation}
          />
          <Input
            id="ifrs-gc-risk"
            label={d.ifrsGcCreateRiskLinkLabel}
            type="text"
            value={riskRegisterLink}
            onValueChange={setRiskRegisterLink}
            bidiIsolate
          />
          {conclusion === "MATERIAL_UNCERTAINTY" ? (
            <Input
              id="ifrs-gc-disclosure"
              label={d.ifrsGcCreateDisclosureLabel}
              type="text"
              value={disclosureDraft}
              onValueChange={setDisclosureDraft}
            />
          ) : null}
          <Button variant="primary" disabled={busy} onClick={create}>
            {d.ifrsGcCreateAct}
          </Button>
          {actError !== null ? <ErrorNotice>{actError}</ErrorNotice> : null}
        </div>
      </section>
    </div>
  );
}
