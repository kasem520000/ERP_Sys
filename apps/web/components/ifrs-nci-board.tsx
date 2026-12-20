"use client";

/**
 * PHASE-067 (W-313 — T-12, D-15) — THE NCI OWNERSHIP BOARD (the plan's
 * own shape: "NCI ownership"): the IFRS 10 register's READ-ONLY web seat
 * over the W-310 API surface — the ownership register (the 034
 * machinery's own group_entities register read through the ownership
 * plane: the ownership percentage per group entity + the formalized NCI
 * + the D-05 ownership evidence + the honest NULL state — not formalized
 * yet is a real state, never a guessed split) + THE PARTIAL-GOODWILL
 * CONSISTENCY PROBE (every COMPLETED PARTIAL-election combination
 * re-derived through the W-304 pure fold + the 066 register's own gross
 * + the formalized ownership; the verdicts listed, never fabricated).
 * The boards render the engines' figures VERBATIM — never a number
 * re-derived, never a write.
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import type { IfrsNciConsistencyRow, IfrsNciOwnershipRow } from "../lib/api-types";
import { localizedApiError } from "../lib/messages";
import { ErrorNotice, InfoNotice } from "./notices";

/** The goodwill-method arm localized (the election alone never
 * fabricates the arm — PARTIAL only when the acquisition-time NCI > 0). */
function armLabel(
  d: ReturnType<typeof getDictionary>,
  arm: IfrsNciConsistencyRow["arm"],
): string {
  return arm === "PARTIAL" ? d.ifrsNciArmPartial : d.ifrsNciArmFull;
}

/** The goodwill verdict localized (the read-only probe's own verdict —
 * listed, never fabricated). */
function goodwillVerdictLabel(
  d: ReturnType<typeof getDictionary>,
  verdict: IfrsNciConsistencyRow["goodwillVerdict"],
): string {
  switch (verdict) {
    case "CONSISTENT":
      return d.ifrsNciVerdictConsistent;
    case "INCONSISTENT":
      return d.ifrsNciVerdictInconsistent;
    case "NO_GOODWILL_RECORD":
      return d.ifrsNciVerdictNoRecord;
  }
}

/** The ownership verdict localized (NOT_FORMALIZED is an honest state —
 * the NULL register's own reading). */
function ownershipVerdictLabel(
  d: ReturnType<typeof getDictionary>,
  verdict: IfrsNciConsistencyRow["ownershipVerdict"],
): string {
  switch (verdict) {
    case "CONSISTENT":
      return d.ifrsNciVerdictConsistent;
    case "NOT_FORMALIZED":
      return d.ifrsNciVerdictNotFormalized;
    case "INCONSISTENT":
      return d.ifrsNciVerdictInconsistent;
  }
}

export function IfrsNciBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const [ownership, setOwnership] = useState<readonly IfrsNciOwnershipRow[] | null>(null);
  const [consistency, setConsistency] = useState<readonly IfrsNciConsistencyRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const ownershipResult = await bffFetch<readonly IfrsNciOwnershipRow[]>(
      "ifrs/nci/group-entities",
    );
    const consistencyResult = await bffFetch<readonly IfrsNciConsistencyRow[]>(
      "ifrs/nci/goodwill-consistency",
    );
    if (!ownershipResult.ok) {
      setError(
        localizedApiError(d, ownershipResult.error, ownershipResult.retryAfterSeconds),
      );
    } else if (!consistencyResult.ok) {
      setError(
        localizedApiError(d, consistencyResult.error, consistencyResult.retryAfterSeconds),
      );
    } else {
      setOwnership(ownershipResult.data);
      setConsistency(consistencyResult.data);
      setError(null);
    }
  }, [d]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="flex flex-col gap-4">
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.ifrsNciBoardTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsNciBoardTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsNciBoardIntro}</p>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsNciHonestNullNote}</p>
        {ownership === null ? (
          <p className="text-sm text-gray-600">{d.ifrsLoading}</p>
        ) : ownership.length === 0 ? (
          <InfoNotice>{d.ifrsEmpty}</InfoNotice>
        ) : (
          <div className="max-h-72 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.ifrsNciColGroup}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsNciColMember}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsNciColOwnership}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsNciColNci}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsOwColEvidence}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsNciColFormalizedAt}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsNciColIncludeFrom}</th>
                </tr>
              </thead>
              <tbody>
                {ownership.map((row) => (
                  <tr key={row.id} className="border-b border-subtle">
                    <td className="max-w-40 truncate px-2 py-1 text-gray-700" dir="auto">
                      {row.groupName}
                    </td>
                    <td className="max-w-40 truncate px-2 py-1 text-gray-700" dir="auto">
                      {row.memberName ?? "—"}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.ownershipPercent}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.nciPercentage === null ? d.ifrsNciNotFormalized : row.nciPercentage}
                    </td>
                    <td
                      className="max-w-56 truncate px-2 py-1 text-xs text-gray-600"
                      dir="auto"
                    >
                      {row.ownershipEvidence ?? "—"}
                    </td>
                    <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                      {row.ownershipFormalizedAt ?? "—"}
                    </td>
                    <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                      {row.includeFrom ?? "—"}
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
        aria-label={d.ifrsNciConsistencyTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsNciConsistencyTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsNciConsistencyIntro}</p>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.ifrsNciSplitNote}</p>
        {consistency === null ? (
          <p className="text-sm text-gray-600">{d.ifrsLoading}</p>
        ) : consistency.length === 0 ? (
          <InfoNotice>{d.ifrsNciConsistencyEmpty}</InfoNotice>
        ) : (
          <div className="max-h-64 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.ifrsSbpColCode}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsCombColDate}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsNciColArm}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsNciColNciAtAcquisition}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsNciColComputedGoodwill}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsNciColRegisterGoodwill}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsNciColGoodwillVerdict}</th>
                  <th className="px-2 py-1 text-start">{d.ifrsNciColOwnershipVerdict}</th>
                </tr>
              </thead>
              <tbody>
                {consistency.map((row) => (
                  <tr key={row.combinationId} className="border-b border-subtle">
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-700">
                      {row.code}
                    </td>
                    <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                      {row.acquisitionDate}
                    </td>
                    <td className="px-2 py-1 text-xs text-gray-700">
                      {armLabel(d, row.arm)}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.nciAtAcquisition ?? "—"}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.computedGoodwill}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.registerGoodwill ?? "—"}
                    </td>
                    <td className="px-2 py-1 text-xs text-gray-700">
                      {goodwillVerdictLabel(d, row.goodwillVerdict)}
                    </td>
                    <td className="px-2 py-1 text-xs text-gray-700">
                      {ownershipVerdictLabel(d, row.ownershipVerdict)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
