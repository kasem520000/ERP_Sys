"use client";

/**
 * PHASE-066 (W-297 — T-11, D-12) — THE PROVISIONS CONSOLE BOARD (the
 * islamic-finance multi-section pattern): the IAS 37 family's own
 * surface — the typed register with the BR-110 recognition trio
 * (the present-obligation/probable-outflow/reliable-estimate
 * checkboxes rendered as its own honest surface — the API's gate is
 * the floor, never faked here) + the append-only movements ledger
 * (per-provision: addition/use/release/reversal with the engine's
 * entry nos) + the disclosure-only contingencies register (no journal
 * column by construction).
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { Button, Checkbox, Input, Select, useToast } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import type {
  ApiErrorBody,
  IfrsContingencyRow,
  IfrsProvisionMovementRow,
  IfrsProvisionRow,
} from "../lib/api-types";
import { localizedApiError } from "../lib/messages";
import { ErrorNotice, InfoNotice } from "./notices";

const PROVISION_STATUS_CLASSES: Record<IfrsProvisionRow["status"], string> = {
  DRAFT: "bg-weak text-gray-700",
  RECOGNIZED: "bg-success-weak text-success-text",
  COMPLETED: "bg-weak text-gray-500",
  RETIRED: "bg-danger-weak text-danger-text",
};

const CONTINGENCY_STATUS_CLASSES: Record<IfrsContingencyRow["status"], string> = {
  DRAFT: "bg-weak text-gray-700",
  ACTIVE: "bg-success-weak text-success-text",
  RESOLVED: "bg-weak text-gray-500",
  RETIRED: "bg-danger-weak text-danger-text",
};

const PROVISION_TYPES = [
  "WARRANTY",
  "LITIGATION",
  "ONEROUS_CONTRACT",
  "RESTRUCTURING",
  "OTHER",
] as const;
const MOVEMENT_KINDS = ["ADDITION", "USE", "RELEASE", "REVERSAL"] as const;
const OUTFLOWS = ["REMOTE", "POSSIBLE", "PROBABLE"] as const;

const DECIMAL_RE = /^\d+(\.\d{1,4})?$/;

/** The acts' typed refusals → the localized message. */
function ifrsProvActError(
  d: ReturnType<typeof getDictionary>,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "PROVISION_CHECKLIST_INCOMPLETE":
      return d.ifrsErrChecklist;
    case "PROVISION_BALANCE_INVALID":
      return d.ifrsProvErrBalance;
    case "PROVISION_EVIDENCE_REQUIRED":
    case "CONTINGENCY_EVIDENCE_REQUIRED":
      return d.ifrsErrEvidence;
    case "PROVISION_CODE_CONFLICT":
    case "CONTINGENCY_CODE_CONFLICT":
      return d.ifrsErrConflict;
    case "PROVISION_TYPE_INVALID":
    case "PROVISION_AMOUNT_INVALID":
    case "PROVISION_CODE_INVALID":
    case "PROVISION_MEASUREMENT_BASIS_REQUIRED":
    case "PROVISION_MOVEMENT_KIND_INVALID":
    case "PROVISION_MOVEMENT_STATE_INVALID":
    case "PROVISION_STATUS_INVALID":
    case "CONTINGENCY_OUTFLOW_INVALID":
    case "CONTINGENCY_NATURE_INVALID":
      return d.ifrsErrInvalid;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

export function IfrsProvisionsBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [rows, setRows] = useState<readonly IfrsProvisionRow[] | null>(null);
  const [contingencies, setContingencies] = useState<readonly IfrsContingencyRow[] | null>(
    null,
  );
  const [movements, setMovements] = useState<readonly IfrsProvisionMovementRow[] | null>(
    null,
  );
  const [movementsProvision, setMovementsProvision] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const [type, setType] = useState<string>("WARRANTY");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [currencyCode, setCurrencyCode] = useState("SAR");
  const [measurementBasis, setMeasurementBasis] = useState("");
  const [evidence, setEvidence] = useState("");
  const [presentObligation, setPresentObligation] = useState(false);
  const [probableOutflow, setProbableOutflow] = useState(false);
  const [reliableEstimate, setReliableEstimate] = useState(false);
  const [movementKind, setMovementKind] = useState<string>("USE");
  const [movementAmount, setMovementAmount] = useState("");
  const [movementNote, setMovementNote] = useState("");
  const [contCode, setContCode] = useState("");
  const [contNature, setContNature] = useState("");
  const [contDescription, setContDescription] = useState("");
  const [contOutflow, setContOutflow] = useState<string>("POSSIBLE");
  const [contEstimate, setContEstimate] = useState("");
  const [contEvidence, setContEvidence] = useState("");
  const [actError, setActError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const register = await bffFetch<readonly IfrsProvisionRow[]>("ifrs/provisions");
    const contResult = await bffFetch<readonly IfrsContingencyRow[]>(
      "ifrs/contingencies",
    );
    if (!register.ok) {
      setError(localizedApiError(d, register.error, register.retryAfterSeconds));
    } else if (!contResult.ok) {
      setError(localizedApiError(d, contResult.error, contResult.retryAfterSeconds));
    } else {
      setRows(register.data);
      setContingencies(contResult.data);
      setError(null);
    }
  }, [d]);

  useEffect(() => {
    void load();
  }, [load]);

  /** The movements ledger read (the selected provision's own append-only
   * ledger — the register's answer, never a client-side fold). */
  const loadMovements = useCallback(
    async (provisionId: string) => {
      if (provisionId === "") {
        setMovements(null);
        return;
      }
      const result = await bffFetch<readonly IfrsProvisionMovementRow[]>(
        `ifrs/provisions/${provisionId}/movements`,
      );
      if (result.ok) {
        setMovements(result.data);
      } else {
        setMovements(null);
        setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      }
    },
    [d],
  );

  useEffect(() => {
    void loadMovements(movementsProvision);
  }, [loadMovements, movementsProvision]);

  /** THE REGISTERING ACT — the typed row with the recognition trio (the
   * BR-110 gate checks completeness at the recognition act — the
   * checkboxes never fake a met item). */
  function create(): void {
    const trimmedCode = code.trim();
    if (trimmedCode.length < 2 || trimmedCode.length > 40 || description.trim() === "") {
      setActError(d.ifrsErrInvalid);
      return;
    }
    if (measurementBasis.trim() === "") {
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
    if (evidence.trim() === "") {
      setActError(d.ifrsErrEvidence);
      return;
    }
    setBusy(true);
    setActError(null);
    void (async () => {
      const result = await bffFetch<unknown>("ifrs/provisions", {
        method: "POST",
        body: {
          code: trimmedCode,
          type,
          description: description.trim(),
          measurementBasis: measurementBasis.trim(),
          amount: amount.trim(),
          currencyCode: currencyCode.trim(),
          recognitionChecklist: {
            presentObligation,
            probableOutflow,
            reliableEstimate,
          },
          evidence: evidence.trim(),
        },
      });
      setBusy(false);
      if (result.ok) {
        toast({ tone: "success", title: d.ifrsProvCreateDone });
        setCode("");
        setDescription("");
        setAmount("");
        setMeasurementBasis("");
        setEvidence("");
        setPresentObligation(false);
        setProbableOutflow(false);
        setReliableEstimate(false);
        await load();
      } else {
        setActError(ifrsProvActError(d, result.error, result.retryAfterSeconds));
      }
    })();
  }

  /** THE RECOGNITION ACT — the BR-110 gate's own posting (the addition
   * journal rides the engine). */
  function recognize(id: string): void {
    setBusy(true);
    setActError(null);
    void (async () => {
      const result = await bffFetch<unknown>(`ifrs/provisions/${id}/recognize`, {
        method: "POST",
        body: {},
      });
      setBusy(false);
      if (result.ok) {
        toast({ tone: "success", title: d.ifrsProvRecognizeDone });
        await load();
      } else {
        setActError(ifrsProvActError(d, result.error, result.retryAfterSeconds));
      }
    })();
  }

  /** THE MOVEMENT ACT — the append-only ledger's own write (use/
   * release/reversal with their signed amounts; the balance is the SUM,
   * never a mutated column). */
  function move(): void {
    if (movementsProvision === "") {
      setActError(d.ifrsErrInvalid);
      return;
    }
    if (!DECIMAL_RE.test(movementAmount.trim())) {
      setActError(d.ifrsErrInvalid);
      return;
    }
    setBusy(true);
    setActError(null);
    void (async () => {
      const result = await bffFetch<unknown>(
        `ifrs/provisions/${movementsProvision}/movements`,
        {
          method: "POST",
          body: {
            kind: movementKind,
            amount: movementAmount.trim(),
            ...(movementNote.trim() === "" ? {} : { note: movementNote.trim() }),
          },
        },
      );
      setBusy(false);
      if (result.ok) {
        toast({ tone: "success", title: d.ifrsProvMovementsTitle });
        setMovementAmount("");
        setMovementNote("");
        await load();
        await loadMovements(movementsProvision);
      } else {
        setActError(ifrsProvActError(d, result.error, result.retryAfterSeconds));
      }
    })();
  }

  /** THE CONTINGENCY REGISTERING ACT — disclosure-only by construction
   * (no journal column exists at all in the register). */
  function createContingency(): void {
    const trimmedCode = contCode.trim();
    if (
      trimmedCode.length < 2 ||
      trimmedCode.length > 40 ||
      contNature.trim() === "" ||
      contDescription.trim() === "" ||
      contEvidence.trim() === ""
    ) {
      setActError(contEvidence.trim() === "" ? d.ifrsErrEvidence : d.ifrsErrInvalid);
      return;
    }
    const body: Record<string, unknown> = {
      code: trimmedCode,
      nature: contNature.trim(),
      description: contDescription.trim(),
      possibleOutflow: contOutflow,
      currencyCode: "SAR",
      evidence: contEvidence.trim(),
    };
    const trimmedEstimate = contEstimate.trim();
    if (trimmedEstimate !== "") {
      if (!DECIMAL_RE.test(trimmedEstimate)) {
        setActError(d.ifrsErrInvalid);
        return;
      }
      body.amountEstimate = trimmedEstimate;
    }
    setBusy(true);
    setActError(null);
    void (async () => {
      const result = await bffFetch<unknown>("ifrs/contingencies", {
        method: "POST",
        body,
      });
      setBusy(false);
      if (result.ok) {
        toast({ tone: "success", title: d.ifrsProvContCreateDone });
        setContCode("");
        setContNature("");
        setContDescription("");
        setContEstimate("");
        setContEvidence("");
        await load();
      } else {
        setActError(ifrsProvActError(d, result.error, result.retryAfterSeconds));
      }
    })();
  }

  return (
    <div className="flex flex-col gap-4">
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.ifrsProvBoardTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsProvBoardTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsProvIntro}</p>
        {rows === null ? (
          <p className="text-sm text-gray-600">{d.ifrsLoading}</p>
        ) : rows.length === 0 ? (
          <InfoNotice>{d.ifrsEmpty}</InfoNotice>
        ) : (
          <div className="max-h-72 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.ifrsProvColCode}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsProvColType}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsProvColAmount}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsProvColBasis}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsProvColStatus}</th>
                  <th className="px-2 py-1 text-start" aria-label="acts" />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-subtle">
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                      {row.code}
                    </td>
                    <td className="px-2 py-1 text-xs text-gray-600">{row.type}</td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.amount} {row.currencyCode}
                    </td>
                    <td className="max-w-56 truncate px-2 py-1 text-gray-600" dir="auto">
                      {row.measurementBasis}
                    </td>
                    <td className="px-2 py-1">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${PROVISION_STATUS_CLASSES[row.status]}`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="px-2 py-1">
                      {row.status === "DRAFT" ? (
                        <Button
                          variant="secondary"
                          disabled={busy}
                          onClick={() => recognize(row.id)}
                        >
                          {d.ifrsProvActRecognize}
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
          <h3 className="text-sm font-semibold text-gray-800">{d.ifrsProvCreateTitle}</h3>
          <Input
            id="ifrs-prov-code"
            label={d.ifrsProvCreateCodeLabel}
            type="text"
            value={code}
            onValueChange={setCode}
            bidiIsolate
          />
          <Select
            id="ifrs-prov-type"
            label={d.ifrsProvCreateTypeLabel}
            options={PROVISION_TYPES.map((value) => ({ value, label: value }))}
            value={type}
            onValueChange={setType}
          />
          <Input
            id="ifrs-prov-description"
            label={d.ifrsProvCreateDescriptionLabel}
            type="text"
            value={description}
            onValueChange={setDescription}
          />
          <Input
            id="ifrs-prov-amount"
            label={d.ifrsProvCreateAmountLabel}
            type="text"
            value={amount}
            onValueChange={setAmount}
            bidiIsolate
          />
          <Input
            id="ifrs-prov-currency"
            label={d.ifrsProvCreateCurrencyLabel}
            type="text"
            value={currencyCode}
            onValueChange={setCurrencyCode}
            bidiIsolate
          />
          <Input
            id="ifrs-prov-basis"
            label={d.ifrsProvCreateBasisLabel}
            type="text"
            value={measurementBasis}
            onValueChange={setMeasurementBasis}
          />
          <fieldset className="flex flex-col gap-1">
            <legend className="text-sm font-medium text-gray-700">{d.ifrsErrChecklist}</legend>
            <Checkbox
              label={d.ifrsProvChecklistPresentLabel}
              checked={presentObligation}
              onCheckedChange={(checked) => setPresentObligation(checked === true)}
            />
            <Checkbox
              label={d.ifrsProvChecklistOutflowLabel}
              checked={probableOutflow}
              onCheckedChange={(checked) => setProbableOutflow(checked === true)}
            />
            <Checkbox
              label={d.ifrsProvChecklistEstimateLabel}
              checked={reliableEstimate}
              onCheckedChange={(checked) => setReliableEstimate(checked === true)}
            />
          </fieldset>
          <Input
            id="ifrs-prov-evidence"
            label={d.ifrsProvCreateEvidenceLabel}
            type="text"
            value={evidence}
            onValueChange={setEvidence}
          />
          <Button variant="primary" disabled={busy} onClick={create}>
            {d.ifrsProvCreateAct}
          </Button>
        </div>
      </section>

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.ifrsProvMovementsTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsProvMovementsTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsProvMovementsIntro}</p>
        <div className="flex max-w-xl flex-col gap-3">
          <Select
            id="ifrs-prov-movements-provision"
            label={d.ifrsProvMovementsColCode}
            options={[
              { value: "", label: "—" },
              ...(rows ?? []).map((row) => ({ value: row.id, label: row.code })),
            ]}
            value={movementsProvision}
            onValueChange={setMovementsProvision}
          />
          {movements === null ? null : movements.length === 0 ? (
            <InfoNotice>{d.ifrsEmpty}</InfoNotice>
          ) : (
            <div className="max-h-64 overflow-y-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-subtle text-gray-700">
                    <th className="px-2 py-1 text-start">{d.ifrsProvMovementsColKind}</th>
                    <th className="px-2 py-1 text-start">{d.ifrsProvMovementsColAmount}</th>
                    <th className="px-2 py-1 text-start">{d.ifrsProvMovementsColEntry}</th>
                    <th className="px-2 py-1 text-start">{d.ifrsProvMovementsColMovedAt}</th>
                  </tr>
                </thead>
                <tbody>
                  {movements.map((row) => (
                    <tr key={row.id} className="border-b border-subtle">
                      <td className="px-2 py-1 text-xs text-gray-700">{row.kind}</td>
                      <td dir="ltr" className="px-2 py-1 tabular-nums">
                        {row.amount}
                      </td>
                      <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                        {row.journalEntryNo ?? "—"}
                      </td>
                      <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                        {row.movedAt}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Select
            id="ifrs-prov-movement-kind"
            label={d.ifrsProvMovementsColKind}
            options={MOVEMENT_KINDS.map((value) => ({ value, label: value }))}
            value={movementKind}
            onValueChange={setMovementKind}
          />
          <Input
            id="ifrs-prov-movement-amount"
            label={d.ifrsProvMovementsColAmount}
            type="text"
            value={movementAmount}
            onValueChange={setMovementAmount}
            bidiIsolate
          />
          <Input
            id="ifrs-prov-movement-note"
            label={d.ifrsProvMovementsColNote}
            type="text"
            value={movementNote}
            onValueChange={setMovementNote}
          />
          <Button variant="secondary" disabled={busy || movementsProvision === ""} onClick={move}>
            {d.ifrsProvMovementsTitle}
          </Button>
        </div>
      </section>

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.ifrsProvContingenciesTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">
          {d.ifrsProvContingenciesTitle}
        </h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsProvContingenciesIntro}</p>
        {contingencies === null ? (
          <p className="text-sm text-gray-600">{d.ifrsLoading}</p>
        ) : contingencies.length === 0 ? (
          <InfoNotice>{d.ifrsEmpty}</InfoNotice>
        ) : (
          <div className="max-h-64 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.ifrsProvContColCode}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsProvContColNature}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsProvContColOutflow}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsProvContColEstimate}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsProvContColStatus}</th>
                </tr>
              </thead>
              <tbody>
                {contingencies.map((row) => (
                  <tr key={row.id} className="border-b border-subtle">
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                      {row.code}
                    </td>
                    <td className="px-2 py-1 text-gray-700" dir="auto">
                      {row.nature}
                    </td>
                    <td className="px-2 py-1 text-xs text-gray-600">{row.possibleOutflow}</td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.amountEstimate ?? "—"}
                    </td>
                    <td className="px-2 py-1">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${CONTINGENCY_STATUS_CLASSES[row.status]}`}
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
          <h3 className="text-sm font-semibold text-gray-800">{d.ifrsProvContCreateTitle}</h3>
          <Input
            id="ifrs-cont-code"
            label={d.ifrsProvContCreateCodeLabel}
            type="text"
            value={contCode}
            onValueChange={setContCode}
            bidiIsolate
          />
          <Input
            id="ifrs-cont-nature"
            label={d.ifrsProvContCreateNatureLabel}
            type="text"
            value={contNature}
            onValueChange={setContNature}
          />
          <Select
            id="ifrs-cont-outflow"
            label={d.ifrsProvContCreateOutflowLabel}
            options={OUTFLOWS.map((value) => ({ value, label: value }))}
            value={contOutflow}
            onValueChange={setContOutflow}
          />
          <Input
            id="ifrs-cont-estimate"
            label={d.ifrsProvContCreateEstimateLabel}
            type="text"
            value={contEstimate}
            onValueChange={setContEstimate}
            bidiIsolate
          />
          <Input
            id="ifrs-cont-evidence"
            label={d.ifrsProvContCreateEvidenceLabel}
            type="text"
            value={contEvidence}
            onValueChange={setContEvidence}
          />
          <Button variant="primary" disabled={busy} onClick={createContingency}>
            {d.ifrsProvContCreateAct}
          </Button>
          {actError !== null ? <ErrorNotice>{actError}</ErrorNotice> : null}
        </div>
      </section>
    </div>
  );
}
