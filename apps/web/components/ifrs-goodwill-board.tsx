"use client";

/**
 * PHASE-066 (W-297 — T-11, D-12) — THE GOODWILL CONSOLE BOARD (the
 * islamic-finance two-section pattern): the IFRS 3 register (the W-291
 * API surface) — the CGU-allocated balances (empty-capable by design,
 * D-07 — never a fabricated opening balance) + the annual-test due
 * board + the run sweep (the honest no-balances EMPTY outcome rendered
 * as its own state, never an error).
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { Button, Input, useToast } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import type { ApiErrorBody, IfrsGoodwillDueRow, IfrsGoodwillRow } from "../lib/api-types";
import { localizedApiError } from "../lib/messages";
import { ErrorNotice, InfoNotice } from "./notices";

const GW_STATUS_CLASSES: Record<IfrsGoodwillRow["status"], string> = {
  DRAFT: "bg-weak text-gray-700",
  ACTIVE: "bg-success-weak text-success-text",
  RETIRED: "bg-danger-weak text-danger-text",
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DECIMAL_RE = /^\d+(\.\d{1,4})?$/;

/** The acts' typed refusals → the localized message. */
function ifrsGwActError(
  d: ReturnType<typeof getDictionary>,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "GOODWILL_ACCUMULATED_READ_ONLY":
    case "GOODWILL_CODE_INVALID":
    case "GOODWILL_AMOUNT_INVALID":
    case "GOODWILL_NOT_FOUND":
      return d.ifrsErrInvalid;
    case "GOODWILL_CODE_CONFLICT":
      return d.ifrsErrConflict;
    case "GOODWILL_ANNUAL_TEST_STATE_INVALID":
    case "GOODWILL_STATUS_INVALID":
      return d.ifrsGwErrState;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

export function IfrsGoodwillBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [rows, setRows] = useState<readonly IfrsGoodwillRow[] | null>(null);
  const [due, setDue] = useState<readonly IfrsGoodwillDueRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [cguId, setCguId] = useState("");
  const [grossAmount, setGrossAmount] = useState("");
  const [reason, setReason] = useState("");
  const [actError, setActError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const register = await bffFetch<readonly IfrsGoodwillRow[]>("ifrs/goodwill");
    const dueResult = await bffFetch<readonly IfrsGoodwillDueRow[]>(
      "ifrs/goodwill/annual-test/due",
    );
    if (!register.ok) {
      setError(localizedApiError(d, register.error, register.retryAfterSeconds));
    } else if (!dueResult.ok) {
      setError(localizedApiError(d, dueResult.error, dueResult.retryAfterSeconds));
    } else {
      setRows(register.data);
      setDue(dueResult.data);
      setError(null);
    }
  }, [d]);

  useEffect(() => {
    void load();
  }, [load]);

  /** THE REGISTERING ACT — the CGU-allocated balance with its documented
   * reason (the accumulated fold is read-only by construction). */
  function create(): void {
    const trimmedCode = code.trim();
    if (trimmedCode.length < 2 || trimmedCode.length > 40 || description.trim() === "") {
      setActError(d.ifrsErrInvalid);
      return;
    }
    if (!UUID_RE.test(cguId.trim())) {
      setActError(d.ifrsErrInvalid);
      return;
    }
    if (!DECIMAL_RE.test(grossAmount.trim())) {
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
      const result = await bffFetch<unknown>("ifrs/goodwill", {
        method: "POST",
        body: {
          code: trimmedCode,
          description: description.trim(),
          cguId: cguId.trim(),
          grossAmount: grossAmount.trim(),
          reason: reason.trim(),
        },
      });
      setBusy(false);
      if (result.ok) {
        toast({ tone: "success", title: d.ifrsGwCreateDone });
        setCode("");
        setDescription("");
        setCguId("");
        setGrossAmount("");
        setReason("");
        await load();
      } else {
        setActError(ifrsGwActError(d, result.error, result.retryAfterSeconds));
      }
    })();
  }

  /** THE ANNUAL SWEEP — the honest outcome ladder (EMPTY/DUE/NOT_DUE)
   * is the API's own; the board renders the register's answer. */
  function runAnnual(): void {
    setBusy(true);
    setActError(null);
    void (async () => {
      const result = await bffFetch<unknown>("ifrs/goodwill/annual-test/run", {
        method: "POST",
        body: {},
      });
      setBusy(false);
      if (result.ok) {
        toast({ tone: "success", title: d.ifrsGwAnnualRunDone });
        await load();
      } else {
        setActError(ifrsGwActError(d, result.error, result.retryAfterSeconds));
      }
    })();
  }

  return (
    <div className="flex flex-col gap-4">
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.ifrsGwBoardTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsGwBoardTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsGwIntro}</p>
        {rows === null ? (
          <p className="text-sm text-gray-600">{d.ifrsLoading}</p>
        ) : rows.length === 0 ? (
          <InfoNotice>{d.ifrsEmpty}</InfoNotice>
        ) : (
          <div className="max-h-72 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.ifrsGwColCode}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsGwColCgu}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsGwColGross}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsGwColAccumulated}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsGwColCarrying}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsGwColNextTest}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsGwColStatus}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-subtle">
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                      {row.code}
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                      {row.cguCode ?? row.cguId}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.grossAmount}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.accumulatedImpairment}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.carrying}
                    </td>
                    <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                      {row.nextAnnualTestAt ?? "—"}
                    </td>
                    <td className="px-2 py-1">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${GW_STATUS_CLASSES[row.status]}`}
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
          <h3 className="text-sm font-semibold text-gray-800">{d.ifrsGwCreateTitle}</h3>
          <Input
            id="ifrs-gw-code"
            label={d.ifrsGwCreateCodeLabel}
            type="text"
            value={code}
            onValueChange={setCode}
            bidiIsolate
          />
          <Input
            id="ifrs-gw-description"
            label={d.ifrsGwCreateDescriptionLabel}
            type="text"
            value={description}
            onValueChange={setDescription}
          />
          <Input
            id="ifrs-gw-cgu"
            label={d.ifrsGwCreateCguLabel}
            type="text"
            value={cguId}
            onValueChange={setCguId}
            bidiIsolate
          />
          <Input
            id="ifrs-gw-amount"
            label={d.ifrsGwCreateAmountLabel}
            type="text"
            value={grossAmount}
            onValueChange={setGrossAmount}
            bidiIsolate
          />
          <Input
            id="ifrs-gw-reason"
            label={d.ifrsGwCreateReasonLabel}
            type="text"
            value={reason}
            onValueChange={setReason}
          />
          <Button variant="primary" disabled={busy} onClick={create}>
            {d.ifrsGwCreateAct}
          </Button>
        </div>
      </section>

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.ifrsGwDueTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsGwDueTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsGwDueIntro}</p>
        {due === null ? (
          <p className="text-sm text-gray-600">{d.ifrsLoading}</p>
        ) : due.length === 0 ? (
          <InfoNotice>{d.ifrsEmpty}</InfoNotice>
        ) : (
          <div className="max-h-72 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.ifrsGwDueColCode}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsGwDueColCgu}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsGwDueColDueAt}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsGwDueColCarrying}</th>
                </tr>
              </thead>
              <tbody>
                {due.map((row) => (
                  <tr key={row.goodwillId} className="border-b border-subtle">
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                      {row.code}
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                      {row.cguCode ?? row.cguId}
                    </td>
                    <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                      {row.nextAnnualTestAt ?? "—"}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.carrying}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-3 flex max-w-xl flex-col gap-3">
          <h3 className="text-sm font-semibold text-gray-800">{d.ifrsGwAnnualRunTitle}</h3>
          <Button variant="secondary" disabled={busy} onClick={runAnnual}>
            {d.ifrsGwAnnualRunAct}
          </Button>
          {actError !== null ? <ErrorNotice>{actError}</ErrorNotice> : null}
        </div>
      </section>
    </div>
  );
}
