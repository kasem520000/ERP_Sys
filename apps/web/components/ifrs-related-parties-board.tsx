"use client";

/**
 * PHASE-066 (W-297 — T-11, D-12) — THE RELATED-PARTY CONSOLE BOARD (the
 * referrals-console pattern verbatim): the IAS 24 relation register (the
 * W-287 API surface — GET/POST /ifrs/related-parties + the
 * approve/retire acts) with the typed refusals surfaced localized. The
 * SoD register floor (the author never approves what they authored) and
 * the D-05 evidence law are the API's own floors — this board never
 * re-implements them, it renders the API's own answers and localizes
 * the typed refusals.
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { Button, Input, Select, useToast } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import type { ApiErrorBody, IfrsRelatedPartyRow } from "../lib/api-types";
import { localizedApiError } from "../lib/messages";
import { ErrorNotice, InfoNotice } from "./notices";

const STATUS_CLASSES: Record<IfrsRelatedPartyRow["status"], string> = {
  DRAFT: "bg-weak text-gray-700",
  ACTIVE: "bg-success-weak text-success-text",
  RETIRED: "bg-danger-weak text-danger-text",
};

const PARTY_TYPES = ["PARTNER", "EMPLOYEE", "GROUP_ENTITY"] as const;
const RELATED_TYPES = ["OWNERSHIP", "CONTROL", "KMP", "FAMILY"] as const;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The acts' typed refusals → the localized message (the honest code
 * vocabulary: the SoD refusal + the D-05 evidence floor + the wire
 * shapes; everything else walks the house localizedApiError). */
function ifrsRpActError(
  d: ReturnType<typeof getDictionary>,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "RELATED_PARTY_SOD_REFUSED":
      return d.ifrsErrSod;
    case "RELATED_PARTY_EVIDENCE_REQUIRED":
      return d.ifrsErrEvidence;
    case "RELATED_PARTY_STATUS_INVALID":
    case "RELATED_PARTY_CODE_CONFLICT":
      return d.ifrsErrConflict;
    case "RELATED_PARTY_CODE_INVALID":
    case "RELATED_PARTY_PARTY_TYPE_INVALID":
    case "RELATED_PARTY_RELATION_TYPE_INVALID":
    case "RELATED_PARTY_SHARE_INVALID":
      return d.ifrsErrInvalid;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

export function IfrsRelatedPartiesBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [rows, setRows] = useState<readonly IfrsRelatedPartyRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const [partyType, setPartyType] = useState<string>("PARTNER");
  const [partyRef, setPartyRef] = useState("");
  const [relatedType, setRelatedType] = useState<string>("OWNERSHIP");
  const [relatedPartyRef, setRelatedPartyRef] = useState("");
  const [details, setDetails] = useState("");
  const [sharePct, setSharePct] = useState("");
  const [evidence, setEvidence] = useState("");
  const [actError, setActError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await bffFetch<readonly IfrsRelatedPartyRow[]>("ifrs/related-parties");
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
   * braces): the code's 2..40 shape, the uuid party refs, and the
   * share band as a loose wire shape. */
  function create(): void {
    const trimmedCode = code.trim();
    if (trimmedCode.length < 2 || trimmedCode.length > 40) {
      setActError(d.ifrsErrInvalid);
      return;
    }
    if (!UUID_RE.test(partyRef.trim())) {
      setActError(d.ifrsErrInvalid);
      return;
    }
    const trimmedRelatedRef = relatedPartyRef.trim();
    if (trimmedRelatedRef !== "" && !UUID_RE.test(trimmedRelatedRef)) {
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
      const result = await bffFetch<unknown>("ifrs/related-parties", {
        method: "POST",
        body: {
          code: trimmedCode,
          partyType,
          partyRef: partyRef.trim(),
          relatedType,
          ...(trimmedRelatedRef === "" ? {} : { relatedPartyRef: trimmedRelatedRef }),
          ...(details.trim() === "" ? {} : { relationDetails: details.trim() }),
          ...(sharePct.trim() === "" ? {} : { sharePct: sharePct.trim() }),
          evidence: evidence.trim(),
        },
      });
      setBusy(false);
      if (result.ok) {
        toast({ tone: "success", title: d.ifrsRpCreateDone });
        setCode("");
        setPartyRef("");
        setRelatedPartyRef("");
        setDetails("");
        setSharePct("");
        setEvidence("");
        await load();
      } else {
        setActError(ifrsRpActError(d, result.error, result.retryAfterSeconds));
      }
    })();
  }

  /** The lifecycle acts (the register's own acts — the approve is the
   * API's SoD floor, never a client-side guess). */
  function act(id: string, verb: "approve" | "retire", done: string): void {
    setBusy(true);
    setActError(null);
    void (async () => {
      const result = await bffFetch<unknown>(`ifrs/related-parties/${id}/${verb}`, {
        method: "POST",
      });
      setBusy(false);
      if (result.ok) {
        toast({ tone: "success", title: done });
        await load();
      } else {
        setActError(ifrsRpActError(d, result.error, result.retryAfterSeconds));
      }
    })();
  }

  return (
    <div className="flex flex-col gap-4">
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.ifrsRpBoardTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsRpBoardTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsRpIntro}</p>
        {rows === null ? (
          <p className="text-sm text-gray-600">{d.ifrsLoading}</p>
        ) : rows.length === 0 ? (
          <InfoNotice>{d.ifrsEmpty}</InfoNotice>
        ) : (
          <div className="max-h-96 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.ifrsRpColCode}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsRpColPartyType}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsRpColRelatedType}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsRpColSharePct}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsRpColDetails}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsRpColEvidence}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsRpColStatus}</th>
                  <th className="px-2 py-1 text-start" aria-label="acts" />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-subtle">
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                      {row.code}
                    </td>
                    <td className="px-2 py-1 text-gray-700">{row.partyType}</td>
                    <td className="px-2 py-1 text-gray-700">{row.relatedType}</td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.sharePct ?? "—"}
                    </td>
                    <td className="max-w-56 truncate px-2 py-1 text-gray-700" dir="auto">
                      {row.relationDetails ?? "—"}
                    </td>
                    <td className="max-w-56 truncate px-2 py-1 text-gray-600" dir="auto">
                      {row.evidence ?? "—"}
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
                          onClick={() => act(row.id, "approve", d.ifrsRpApproveDone)}
                        >
                          {d.ifrsRpActApprove}
                        </Button>
                      ) : row.status === "ACTIVE" ? (
                        <Button
                          variant="secondary"
                          disabled={busy}
                          onClick={() => act(row.id, "retire", d.ifrsRpRetireDone)}
                        >
                          {d.ifrsRpActRetire}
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
        aria-label={d.ifrsRpCreateTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsRpCreateTitle}</h2>
        <div className="flex max-w-xl flex-col gap-3">
          <Input
            id="ifrs-rp-code"
            label={d.ifrsRpCreateCodeLabel}
            type="text"
            value={code}
            onValueChange={setCode}
            bidiIsolate
          />
          <Select
            id="ifrs-rp-party-type"
            label={d.ifrsRpCreatePartyTypeLabel}
            options={PARTY_TYPES.map((value) => ({ value, label: value }))}
            value={partyType}
            onValueChange={setPartyType}
          />
          <Input
            id="ifrs-rp-party-ref"
            label={d.ifrsRpCreatePartyRefLabel}
            type="text"
            value={partyRef}
            onValueChange={setPartyRef}
            bidiIsolate
          />
          <Select
            id="ifrs-rp-related-type"
            label={d.ifrsRpCreateRelatedTypeLabel}
            options={RELATED_TYPES.map((value) => ({ value, label: value }))}
            value={relatedType}
            onValueChange={setRelatedType}
          />
          <Input
            id="ifrs-rp-related-ref"
            label={d.ifrsRpCreateRelatedPartyRefLabel}
            type="text"
            value={relatedPartyRef}
            onValueChange={setRelatedPartyRef}
            bidiIsolate
          />
          <Input
            id="ifrs-rp-details"
            label={d.ifrsRpCreateDetailsLabel}
            type="text"
            value={details}
            onValueChange={setDetails}
          />
          <Input
            id="ifrs-rp-share"
            label={d.ifrsRpCreateShareLabel}
            type="text"
            value={sharePct}
            onValueChange={setSharePct}
            bidiIsolate
          />
          <Input
            id="ifrs-rp-evidence"
            label={d.ifrsRpCreateEvidenceLabel}
            type="text"
            value={evidence}
            onValueChange={setEvidence}
          />
          <Button variant="primary" disabled={busy} onClick={create}>
            {d.ifrsRpCreateAct}
          </Button>
          {actError !== null ? <ErrorNotice>{actError}</ErrorNotice> : null}
        </div>
      </section>
    </div>
  );
}
