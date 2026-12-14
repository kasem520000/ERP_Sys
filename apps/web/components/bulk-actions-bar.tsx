"use client";

/**
 * PHASE-062 (W-212 — T-04, CR-32; FD-01 — the L1-21 batch-operations
 * home since v3.1/CR-46; PP-32 the live progress; FD-10 the
 * reversal-only undo): THE ROW-SELECTION FRAMEWORK'S ACTION BAR — the
 * client half of the INTERSECTION LAW:
 *
 * - THE CLIENT INTERSECTION MENU: row selection exposes ONLY the
 *   operations the user is permitted on EVERY selected row (the
 *   registry's binding data from @erp/contracts — the permission key
 *   held + every row inside the op's appliesTo). A mixed selection
 *   renders the honest "no operation applies" notice, never a button
 *   that will refuse rows.
 * - THE SERVER RE-CHECK (the law's own letter): the menu is
 *   display-only — the act posts to the runner which re-checks every
 *   row's permission + state server-side at execution; a refusal
 *   surfaces in the job's per-row results, never a silent drop.
 * - THE LIVE PROGRESS: the panel polls the job row while it runs
 *   (the realtime channel pushes the same counters at W-220) and
 *   refreshes the list on finish.
 * - THE HONEST UNDO: only the ops whose registry undoOp is non-null
 *   render the affordance (the archive's terminal has none); the undo
 *   composes a NEW reversal job server-side (the succeeded rows
 *   re-driven through the reversal op) — never a fake client-side
 *   revert.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { JSX } from "react";

import { Badge, Button } from "@erp/ui";
import { findBulkOperation, intersectionBulkOperations } from "@erp/contracts";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { BulkOperationJobView } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { formatMessage, localizedApiError } from "../lib/messages";
import { useRealtimeBulkProgress } from "./realtime-provider";

export interface BulkSelectableRow {
  readonly id: string;
  readonly status: string;
  readonly deletedAt: string | null;
}

const POLL_MS = 1500;
const HISTORY_LIMIT = 5;

type HistoryReply = readonly BulkOperationJobView[];

function statusTone(status: BulkOperationJobView["status"]): "neutral" | "primary" {
  // The Badge component's own two-tone vocabulary (the status label beside
  // the badge carries the completed/errors distinction — the web's own
  // statusTone convention).
  if (status === "running" || status === "completed") {
    return "primary";
  }
  return "neutral";
}

export function BulkActionsBar({
  locale,
  surfaceKey,
  rows,
  selected,
  permissions,
  onChanged,
}: {
  locale: Locale;
  surfaceKey: string;
  /** The visible rows' applicability state (id + status + deletedAt). */
  rows: readonly BulkSelectableRow[];
  /** The selected row ids (the parent table's own state). */
  selected: ReadonlySet<string>;
  /** The session's permission keys (the client intersection's input). */
  permissions: readonly string[];
  /** The list refresh on job finish (the row states changed). */
  onChanged: () => void;
}): JSX.Element {
  const d = getDictionary(locale);
  const [history, setHistory] = useState<readonly BulkOperationJobView[]>([]);
  const [activeJob, setActiveJob] = useState<BulkOperationJobView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const notifiedFinish = useRef<string | null>(null);

  const labelOf = useCallback(
    (key: string): string => (d as unknown as Record<string, string>)[key] ?? key,
    [d],
  );

  const selectedRows = useMemo(
    () => rows.filter((row) => selected.has(row.id)),
    [rows, selected],
  );

  /** THE CLIENT INTERSECTION (display-only — the server re-checks). */
  const ops = useMemo(
    () => intersectionBulkOperations(surfaceKey, new Set(permissions), selectedRows),
    [surfaceKey, permissions, selectedRows],
  );

  const loadHistory = useCallback(async () => {
    const result = await bffFetch<HistoryReply>(`ux/bulk-operations?limit=${HISTORY_LIMIT}`);
    if (result.ok) {
      setHistory(result.data);
      const first = result.data[0];
      if (
        first !== undefined &&
        (first.status === "pending" || first.status === "running")
      ) {
        setActiveJob(first);
      }
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  // PHASE-062 (W-220 — T-12, D-11; PP-31): THE LIVE PROGRESS PUSH — the
  // realtime channel pushes the same counters the poll reads (the
  // store's own in-UoW publish law); a frame for the ACTIVE job updates
  // it without a poll tick, and the terminal transition lands the
  // history + the parent's list refresh exactly like the poll's own
  // finished transition (the poll stays the floor — live is the
  // enhancement, the same honest ladder as the bell).
  useRealtimeBulkProgress((progress) => {
    setActiveJob((current) => {
      if (current === null || current.id !== progress.jobId) {
        return current;
      }
      return {
        ...current,
        status: progress.status,
        progressDone: progress.progressDone,
        progressTotal: progress.progressTotal,
      };
    });
  });

  /** The live-progress poll (PP-32): while a job is pending/running,
   * poll the row; on the finished transition refresh the list + the
   * history (the row states changed — the parent re-reads). */
  useEffect(() => {
    if (activeJob === null) {
      return;
    }
    if (activeJob.status !== "pending" && activeJob.status !== "running") {
      if (notifiedFinish.current !== activeJob.id) {
        notifiedFinish.current = activeJob.id;
        void loadHistory();
        onChanged();
      }
      return;
    }
    const timer = setInterval(() => {
      void (async () => {
        const result = await bffFetch<BulkOperationJobView>(
          `ux/bulk-operations/${activeJob.id}`,
        );
        if (result.ok) {
          setActiveJob(result.data);
        }
      })();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [activeJob, loadHistory, onChanged]);

  const runOp = useCallback(
    async (op: string) => {
      setBusy(true);
      setError(null);
      const result = await bffFetch<BulkOperationJobView>("ux/bulk-operations", {
        method: "POST",
        body: { op, targetIds: [...selected] },
      });
      setBusy(false);
      if (!result.ok) {
        if (result.error.code === "tenancy/feature-not-entitled") {
          setError(d.bulkNeedsFeature);
        } else {
          setError(localizedApiError(d, result.error, result.retryAfterSeconds));
        }
        return;
      }
      setActiveJob(result.data);
      void loadHistory();
    },
    [selected, d, loadHistory],
  );

  const undoJob = useCallback(
    async (job: BulkOperationJobView) => {
      setBusy(true);
      setError(null);
      const result = await bffFetch<BulkOperationJobView>(`ux/bulk-operations/${job.id}/undo`, {
        method: "POST",
      });
      setBusy(false);
      if (!result.ok) {
        setError(localizedApiError(d, result.error, result.retryAfterSeconds));
        return;
      }
      setActiveJob(result.data);
      void loadHistory();
    },
    [d, loadHistory],
  );

  const cancelJob = useCallback(
    async (job: BulkOperationJobView) => {
      setBusy(true);
      setError(null);
      const result = await bffFetch<BulkOperationJobView>(`ux/bulk-operations/${job.id}/cancel`, {
        method: "POST",
      });
      setBusy(false);
      if (!result.ok) {
        setError(localizedApiError(d, result.error, result.retryAfterSeconds));
        return;
      }
      setActiveJob(result.data);
      void loadHistory();
    },
    [d, loadHistory],
  );

  const statusLabel = useCallback(
    (status: BulkOperationJobView["status"]): string => {
      if (status === "pending") return d.bulkPending;
      if (status === "running") return d.bulkRunning;
      if (status === "completed") return d.bulkCompleted;
      if (status === "completed_with_errors") return d.bulkCompletedWithErrors;
      return d.bulkCancelled;
    },
    [d],
  );

  const activeUndoable =
    activeJob !== null ? findBulkOperation(activeJob.op)?.undoOp ?? null : null;
  const activeSucceeded =
    activeJob !== null ? activeJob.results.filter((result) => result.ok).length : 0;

  return (
    <section aria-labelledby="bulk-actions-title" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="bulk-actions-title" className="text-sm font-semibold text-gray-900">
          {d.bulkActionsTitle}
        </h2>
        {selected.size === 0 ? (
          <span className="text-xs text-gray-500">{d.bulkSelectionRequired}</span>
        ) : ops.length === 0 ? (
          <span className="text-xs text-gray-500">{d.bulkNoApplicableOp}</span>
        ) : (
          ops.map((entry) => (
            <Button
              key={entry.op}
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => void runOp(entry.op)}
            >
              {labelOf(entry.labelKey)}
            </Button>
          ))
        )}
        {error !== null ? (
          <span role="alert" className="text-xs text-danger-700">
            {error}
          </span>
        ) : null}
      </div>

      {activeJob !== null && (
        <div
          aria-live="polite"
          className="flex flex-wrap items-center gap-2 rounded-md border border-subtle bg-surface-sunken px-3 py-2"
          data-testid="bulk-active-job"
        >
          <Badge tone={statusTone(activeJob.status)}>{statusLabel(activeJob.status)}</Badge>
          <span className="font-mono text-xs text-gray-700">{activeJob.op}</span>
          <span className="text-xs text-gray-700">
            {formatMessage(d.bulkProgressOf, {
              done: activeJob.progressDone,
              total: activeJob.progressTotal,
            })}
          </span>
          {activeJob.status === "pending" ? (
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => void cancelJob(activeJob)}
            >
              {d.bulkCancelJob}
            </Button>
          ) : null}
          {(activeJob.status === "completed" || activeJob.status === "completed_with_errors") &&
          activeUndoable !== null &&
          activeSucceeded > 0 ? (
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => void undoJob(activeJob)}>
              {d.bulkUndo}
            </Button>
          ) : null}
        </div>
      )}

      {history.length > 0 && (
        <div className="flex flex-col gap-1" data-testid="bulk-history">
          {history.map((job) => (
            <div
              key={job.id}
              className="flex flex-wrap items-center gap-2 text-xs text-gray-600"
            >
              <Badge tone={statusTone(job.status)}>{statusLabel(job.status)}</Badge>
              <span className="font-mono">{job.op}</span>
              <span>
                {formatMessage(d.bulkProgressOf, { done: job.progressDone, total: job.progressTotal })}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
