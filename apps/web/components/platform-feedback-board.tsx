"use client";

/**
 * PHASE-065 (W-279 — T-12, CR-35, D-19) — THE FEEDBACK MODERATION BOARD
 * (the operator's queue over the 0238 feature_requests register — the
 * campaigns console pattern): every status (the HIDDEN and DECLINED
 * rows are the operators' own view), the vote-rank order, and the
 * status-ladder transition acts (OPEN → PLANNED/DECLINED · PLANNED →
 * IN_PROGRESS/OPEN · IN_PROGRESS → SHIPPED · the spam hide HIDDEN).
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { Button, useToast } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import { ErrorNotice, InfoNotice } from "./notices";

interface FeedbackQueueRowView {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly category: string | null;
  readonly status: "OPEN" | "PLANNED" | "IN_PROGRESS" | "SHIPPED" | "DECLINED" | "HIDDEN";
  readonly voteCount: number;
}

const STATUS_CLASSES: Record<FeedbackQueueRowView["status"], string> = {
  OPEN: "bg-warning-weak text-warning-text",
  PLANNED: "bg-info-weak text-info-text",
  IN_PROGRESS: "bg-info-weak text-info-text",
  SHIPPED: "bg-success-weak text-success-text",
  DECLINED: "bg-surface-sunken text-gray-600",
  HIDDEN: "bg-danger-weak text-danger-text",
};

export function PlatformFeedbackBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [rows, setRows] = useState<readonly FeedbackQueueRowView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const result = await bffFetch<readonly FeedbackQueueRowView[]>("platform/feedback");
    if (result.ok) {
      setRows(result.data);
      setError(null);
    } else {
      setError(d.feedbackBoardError);
    }
  }, [d]);

  useEffect(() => {
    void load();
  }, [load]);

  async function transition(id: string, status: FeedbackQueueRowView["status"]): Promise<void> {
    setBusy(true);
    const result = await bffFetch<unknown>(`platform/feedback/${id}`, {
      method: "PATCH",
      body: { status },
    });
    setBusy(false);
    if (result.ok) {
      toast({ tone: "success", title: d.feedbackActDone });
      await load();
    } else {
      toast({ tone: "danger", title: d.feedbackActFailed });
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.feedbackQueueTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.feedbackQueueTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.feedbackQueueIntro}</p>
        {rows === null ? (
          <p className="text-sm text-gray-600">{d.feedbackLoading}</p>
        ) : rows.length === 0 ? (
          <InfoNotice>{d.feedbackEmpty}</InfoNotice>
        ) : (
          <div className="max-h-96 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.feedbackColTitle}</th>
                  <th className="px-2 py-1 text-start">{d.feedbackColStatus}</th>
                  <th className="px-2 py-1 text-start">{d.feedbackColVotes}</th>
                  <th className="px-2 py-1 text-start">{d.feedbackColActs}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-subtle">
                    <td className="px-2 py-1">
                      <span className="block font-medium text-gray-900">{row.title}</span>
                      <span className="block max-w-md truncate text-xs text-gray-600">
                        {row.body}
                      </span>
                    </td>
                    <td className="px-2 py-1">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CLASSES[row.status]}`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.voteCount}
                    </td>
                    <td className="px-2 py-1">
                      <span className="flex flex-wrap gap-2">
                        {row.status === "OPEN" ? (
                          <>
                            <Button disabled={busy} onClick={() => void transition(row.id, "PLANNED")}>
                              {d.feedbackPlan}
                            </Button>
                            <Button disabled={busy} onClick={() => void transition(row.id, "DECLINED")}>
                              {d.feedbackDecline}
                            </Button>
                          </>
                        ) : null}
                        {row.status === "PLANNED" ? (
                          <>
                            <Button disabled={busy} onClick={() => void transition(row.id, "IN_PROGRESS")}>
                              {d.feedbackStart}
                            </Button>
                            <Button disabled={busy} onClick={() => void transition(row.id, "OPEN")}>
                              {d.feedbackReopen}
                            </Button>
                          </>
                        ) : null}
                        {row.status === "IN_PROGRESS" ? (
                          <Button disabled={busy} onClick={() => void transition(row.id, "SHIPPED")}>
                            {d.feedbackShip}
                          </Button>
                        ) : null}
                        {row.status !== "HIDDEN" ? (
                          <Button disabled={busy} onClick={() => void transition(row.id, "HIDDEN")}>
                            {d.feedbackHide}
                          </Button>
                        ) : null}
                      </span>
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
