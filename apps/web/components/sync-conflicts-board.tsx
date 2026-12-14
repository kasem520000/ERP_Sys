"use client";

/**
 * PHASE-062 (W-223 — T-15, CR-32; TB-34/OA-02): the sync conflicts
 * board — the conflict-resolution surface over the EXISTING
 * conflict machinery (the inbox_commands REJECTED rows). THE LAWS:
 *
 * 1. THE READ: the list composes the existing rejection records
 *    with the resolution state (the LEFT JOIN's own answer — a
 *    resolved row renders its resolution, an unresolved row renders
 *    its typed rejection payload).
 * 2. THE RESOLUTION ACT: KEEP_SERVER | KEEP_CLIENT | MANUAL_MERGE
 *    (the phase doc's own trio) + the note — posted to the
 *    register; every act's audit event writes at the service seam.
 * 3. THE HONEST REFUSAL: the act gates on sync.settings.manage at
 *    the API (the sync-admin family's own key); the board surfaces
 *    the typed refusal with its status.
 */
import { useCallback, useState } from "react";
import type { JSX } from "react";

import { Button, Input } from "@erp/ui";

import { bffFetch } from "../lib/client-api";

export interface ConflictRowView {
  readonly id: string;
  readonly deviceId: string;
  readonly entityType: string;
  readonly intent: string;
  readonly reason: string;
  readonly message: string | null;
  readonly processedAt: string | null;
  readonly resolution: string | null;
}

export interface ResolutionRowView {
  readonly id: string;
  readonly entityType: string;
  readonly conflictKind: string;
  readonly resolution: string;
  readonly resolutionNote: string | null;
  readonly resolvedAt: string;
}

const RESOLUTIONS = ["KEEP_SERVER", "KEEP_CLIENT", "MANUAL_MERGE"] as const;

export function SyncConflictsBoard({
  initial,
  resolutions,
  labels,
}: {
  readonly initial: readonly ConflictRowView[];
  readonly resolutions: readonly ResolutionRowView[];
  readonly labels: {
    readonly title: string;
    readonly subtitle: string;
    readonly empty: string;
    readonly entityLabel: string;
    readonly reasonLabel: string;
    readonly resolvedLabel: string;
    readonly unresolvedLabel: string;
    readonly resolveAction: string;
    readonly keepServer: string;
    readonly keepClient: string;
    readonly manualMerge: string;
    readonly noteLabel: string;
    readonly notePlaceholder: string;
    readonly submit: string;
    readonly noticeResolved: string;
    readonly actionFailed: string;
    readonly registerTitle: string;
    readonly registerEmpty: string;
  };
}): JSX.Element {
  const [conflicts, setConflicts] = useState<readonly ConflictRowView[]>(initial);
  const [register, setRegister] = useState<readonly ResolutionRowView[]>(resolutions);
  const [actingId, setActingId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const resolve = useCallback(
    async (conflict: ConflictRowView, resolution: string) => {
      setActingId(conflict.id);
      setNotice(null);
      setError(null);
      const result = await bffFetch("ux/sync-conflicts/resolutions", {
        method: "POST",
        body: {
          deviceId: conflict.deviceId,
          inboxCommandId: conflict.id,
          entityType: conflict.entityType,
          entityRef: { intent: conflict.intent, reason: conflict.reason },
          conflictKind: "REJECTION",
          resolution,
          resolutionNote: note.trim() === "" ? null : note.trim(),
        },
      });
      if (!result.ok) {
        setError(`${labels.actionFailed} (${result.status})`);
        setActingId(null);
        return;
      }
      const refreshedConflicts = await bffFetch<readonly ConflictRowView[]>("ux/sync-conflicts");
      const refreshedResolutions = await bffFetch<readonly ResolutionRowView[]>(
        "ux/sync-conflicts/resolutions",
      );
      if (refreshedConflicts.ok) {
        setConflicts(refreshedConflicts.data);
      }
      if (refreshedResolutions.ok) {
        setRegister(refreshedResolutions.data);
      }
      setNotice(labels.noticeResolved);
      setNote("");
      setActingId(null);
    },
    [labels.actionFailed, labels.noticeResolved, note],
  );

  const actionLabel = (resolution: string): string =>
    resolution === "KEEP_SERVER"
      ? labels.keepServer
      : resolution === "KEEP_CLIENT"
        ? labels.keepClient
        : labels.manualMerge;

  return (
    <section aria-labelledby="sync-conflicts-title" className="flex flex-col gap-4">
      <div>
        <h2 id="sync-conflicts-title" className="text-lg font-semibold text-gray-900">
          {labels.title}
        </h2>
        <p className="text-sm text-gray-600">{labels.subtitle}</p>
      </div>
      <div className="flex flex-col gap-2">
        {conflicts.length === 0 ? (
          <p data-testid="sync-conflicts-empty" className="text-sm text-gray-500">
            {labels.empty}
          </p>
        ) : (
          <ul className="flex flex-col gap-2" data-testid="sync-conflicts-list">
            {conflicts.map((conflict) => (
              <li
                key={conflict.id}
                data-testid={`sync-conflict-${conflict.id}`}
                className="flex flex-col gap-2 rounded-md border border-default bg-surface-card px-3 py-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono text-sm text-gray-900">
                      {conflict.entityType}:{conflict.intent}
                    </span>
                    <span className="rounded bg-warning-bg px-2 py-0.5 text-xs text-warning-text">
                      {conflict.reason}
                    </span>
                    {conflict.resolution !== null ? (
                      <span className="rounded bg-success-100 px-2 py-0.5 text-xs text-success-800">
                        {labels.resolvedLabel} — {actionLabel(conflict.resolution)}
                      </span>
                    ) : (
                      <span className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                        {labels.unresolvedLabel}
                      </span>
                    )}
                  </div>
                </div>
                {conflict.resolution === null ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      label={labels.noteLabel}
                      value={note}
                      onValueChange={setNote}
                      placeholder={labels.notePlaceholder}
                    />
                    {RESOLUTIONS.map((resolution) => (
                      <Button
                        key={resolution}
                        variant="secondary"
                        size="sm"
                        disabled={actingId === conflict.id}
                        onClick={() => void resolve(conflict, resolution)}
                      >
                        {actionLabel(resolution)}
                      </Button>
                    ))}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {notice !== null ? (
          <p role="status" data-testid="sync-conflicts-notice" className="text-sm text-gray-600">
            {notice}
          </p>
        ) : null}
        {error !== null ? (
          <p role="alert" data-testid="sync-conflicts-error" className="text-sm text-danger-700">
            {error}
          </p>
        ) : null}
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-gray-900">{labels.registerTitle}</h3>
        {register.length === 0 ? (
          <p className="text-sm text-gray-500">{labels.registerEmpty}</p>
        ) : (
          <ul className="flex flex-col gap-1" data-testid="sync-resolutions-register">
            {register.map((row) => (
              <li key={row.id} className="text-xs text-gray-600">
                <span className="font-mono">{row.entityType}</span> — {row.conflictKind} —{" "}
                {actionLabel(row.resolution)}
                {row.resolutionNote !== null ? ` — ${row.resolutionNote}` : ""}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
