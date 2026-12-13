/**
 * @erp/contracts — bulk operations registry (PHASE-062 W-212 — T-04, D-05;
 * FD-01 the L1-21 batch-operations home since v3.1/CR-46; FD-10 the
 * reversal-only undo; PP-32 the live progress).
 *
 * The registry is BINDING data in the NAV_ITEMS shape: the per-surface
 * operation vocabulary both planes consume — the WEB's client
 * intersection menu (row selection exposes ONLY the operations the user
 * is permitted on EVERY selected row) and the API's executor (the
 * per-row permission re-check at execution — NEVER the client's menu
 * trusted, the phase doc's own law).
 *
 * The UNDO vocabulary is the reversal-only pattern's own letter: an
 * undoable op names its REVERSAL op (a sibling key in this registry) —
 * the undo composes a NEW bulk_operations row targeting the source
 * job's SUCCEEDED rows through that reversal op, never a mutation of
 * posted rows. Irreversible ops carry undoOp: null and the UI renders
 * no undo affordance (the honest UX, never a fake one).
 *
 * The appliesTo block is the CLIENT menu's applicability vocabulary —
 * the intersection's own inputs (a row qualifies iff its status is in
 * statuses AND it is not soft-deleted). The server re-derives the same
 * predicate from the row's OWN state at execution (the guard in the
 * API's domain registry) — the client value is display-only, never
 * authority.
 */

export interface BulkOperationSummary {
  /** The operation key (e.g. "partners.activate") — the registry's id. */
  readonly op: string;
  /** The dotted list surface the op belongs to (e.g. "partners.list"). */
  readonly surfaceKey: string;
  /**
   * The EXISTING permission key the op rides (the least-privilege floor:
   * the batch plane adds NO permission key of its own for the acts —
   * ux.bulk-operations.execute gates the RUNNER's family, the act itself
   * rides the surface's own key).
   */
  readonly permission: string;
  /** The reversal op's key, or null when the op is irreversible. */
  readonly undoOp: string | null;
  /** The per-job target ceiling (the runner's own budget). */
  readonly maxTargets: number;
  /** The client menu's applicability vocabulary (display-only). */
  readonly appliesTo: {
    /** Row statuses the op applies to (empty = every status). */
    readonly statuses: readonly string[];
    /** Whether the op applies to soft-deleted (archived) rows. */
    readonly archived: boolean;
  };
  /** The i18n label key the menu renders (the web dictionary's own shape). */
  readonly labelKey: string;
}

/** The op → summary map (the executor's and the menu's shared index). */
export const BULK_OPERATIONS: readonly BulkOperationSummary[] = [
  // PHASE-062 (W-212 — T-04, D-05): THE PARTNERS SURFACE — the flagship
  // master-data list's honest first trio. The status flips ride
  // partners.update (the same key the partner PATCH's own status axis
  // rides — the per-row seam PartnerService.update carries); the archive
  // rides partners.archive (the /archive route's own key). The status
  // flips are MUTUALLY REVERSING (undoOp names the sibling) — the
  // master-data reversal pattern; the archive is the honest TERMINAL
  // (the delivered service has no unarchive seam — undoOp: null, never
  // a fabricated reversal).
  {
    op: "partners.activate",
    surfaceKey: "partners.list",
    permission: "partners.update",
    undoOp: "partners.deactivate",
    maxTargets: 200,
    appliesTo: { statuses: ["INACTIVE"], archived: false },
    labelKey: "bulkOpPartnersActivate",
  },
  {
    op: "partners.deactivate",
    surfaceKey: "partners.list",
    permission: "partners.update",
    undoOp: "partners.activate",
    maxTargets: 200,
    appliesTo: { statuses: ["ACTIVE"], archived: false },
    labelKey: "bulkOpPartnersDeactivate",
  },
  {
    op: "partners.archive",
    surfaceKey: "partners.list",
    permission: "partners.archive",
    undoOp: null,
    maxTargets: 200,
    appliesTo: { statuses: [], archived: false },
    labelKey: "bulkOpPartnersArchive",
  },
];

/** The registry lookup (undefined = unknown op — the typed refusal). */
export function findBulkOperation(op: string): BulkOperationSummary | undefined {
  return BULK_OPERATIONS.find((entry) => entry.op === op);
}

/** The per-surface vocabulary (the menu's own read). */
export function bulkOperationsBySurface(surfaceKey: string): readonly BulkOperationSummary[] {
  return BULK_OPERATIONS.filter((entry) => entry.surfaceKey === surfaceKey);
}

/** The client intersection: the ops the caller is permitted on EVERY
 * selected row (the permission key held + each row inside appliesTo).
 * Display-only — the server re-checks at execution (D-05's law). */
export function intersectionBulkOperations(
  surfaceKey: string,
  permissions: ReadonlySet<string>,
  rows: ReadonlyArray<{ status: string; deletedAt: string | null }>,
): readonly BulkOperationSummary[] {
  return bulkOperationsBySurface(surfaceKey).filter(
    (entry) =>
      permissions.has(entry.permission) &&
      rows.every((row) => {
        // The archived axis: appliesTo.archived=false means live rows only.
        if (entry.appliesTo.archived === false && row.deletedAt !== null) {
          return false;
        }
        if (entry.appliesTo.archived === true && row.deletedAt === null) {
          return false;
        }
        return (
          entry.appliesTo.statuses.length === 0 || entry.appliesTo.statuses.includes(row.status)
        );
      }),
  );
}
