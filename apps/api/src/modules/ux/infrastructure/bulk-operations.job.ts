import type PgBoss from "pg-boss";

import { findBulkOperation } from "@erp/contracts";

import { withTenant } from "../../../infra/db/tenant-context";
import { effectivePermissions } from "../../identity/infrastructure/identity.store";
import * as partnerStore from "../../partners/infrastructure/partners.store";
import type { PartnerService } from "../../partners/application/partner-service";
import { guardBulkTarget } from "../domain/bulk-ops-registry";
import * as store from "./bulk-operations.store";

/**
 * PHASE-062 (W-212 — T-04, D-05): THE BULK OPERATIONS RUNNER — the
 * pg-boss job (ADR-0008 — the reservations-sweep shape, request-driven
 * like the payroll run-calculation): the per-row permission/state
 * RE-CHECK at execution, the deterministic-order processing, and the
 * live progress counters the panel polls (the realtime channel pushes
 * the same counters at W-220).
 *
 * THE INTERSECTION LAW'S EXECUTION HALF (the phase doc's own letter —
 * never trust the client's menu):
 * 1. the ACTOR's permission is re-resolved at execution
 *    (effectivePermissions — a revoked key between the menu render and
 *    the run refuses every row honestly, never a silent run);
 * 2. EVERY target's OWN state is re-loaded and re-guarded (the domain
 *    registry's guard — a row that changed state between selection and
 *    execution surfaces its typed per-row error, never a dropped row);
 * 3. the per-row act rides the EXISTING service seam (PartnerService
 *    update/archive — the same act the single-row surface performs,
 *    with its audit event and its CDC emission, never a second write
 *    path).
 *
 * THE PROGRESS LAW: each row runs in its OWN tenant UoW (a failing row
 * never rolls back its siblings); the success result's bump rides the
 * row's own UoW (atomic with the act), the failure result's bump rides
 * its own — every poll reads a consistent (done, total, results)
 * triple. The idempotent jobId (the bulk_operations row id) +
 * rowcount-guarded claim make pg-boss re-deliveries safe: a re-driven
 * job sees the running/completed row and exits without acting.
 *
 * THE UNDO LAW (FD-10): the undo is a NEW job through the registry's
 * REVERSAL op (the service composes it over the source's SUCCEEDED
 * rows) — the runner never distinguishes it; the reversal act is the
 * sibling op's own act, the house REVERSAL-ONLY pattern, never a
 * mutation of posted rows.
 */
export const BULK_OPERATIONS_QUEUE = "ux.bulk-operations";

export interface BulkOperationJobPayload {
  tenantId: string;
  operationId: string;
}

/** The op → EXISTING service seam mapping (the registry's own executor
 * note: the per-row act is the single-row surface's own act). */
async function applyBulkOp(
  op: string,
  partnerService: PartnerService,
  actorId: string,
  rowId: string,
): Promise<void> {
  if (op === "partners.activate") {
    await partnerService.update(actorId, rowId, { status: "ACTIVE" });
    return;
  }
  if (op === "partners.deactivate") {
    await partnerService.update(actorId, rowId, { status: "INACTIVE" });
    return;
  }
  if (op === "partners.archive") {
    await partnerService.archive(actorId, rowId);
    return;
  }
  throw new Error(`BULK_OP_UNKNOWN_SEAM:${op}`);
}

export async function runBulkOperation(
  tenantId: string,
  operationId: string,
  partnerService: PartnerService,
): Promise<void> {
  // 1. THE CLAIM — pending → running, rowcount-guarded (a cancelled or
  // re-driven job exits here, never double-runs).
  const operation = await withTenant(tenantId, () => store.claimPendingBulkOperation(operationId));
  if (operation === undefined) {
    return;
  }
  const definition = findBulkOperation(operation.op);
  if (definition === undefined) {
    await withTenant(tenantId, () =>
      store.finishBulkOperation(operationId, "completed_with_errors", `unknown op ${operation.op}`),
    );
    return;
  }

  // 2. THE ACTOR'S PERMISSION RE-RESOLUTION (a revocation between menu
  // and run refuses every row honestly — the typed per-row outcome).
  const actorPermissions = await withTenant(tenantId, () =>
    effectivePermissions(operation.createdBy, tenantId),
  );
  if (!actorPermissions.has(definition.permission)) {
    for (const targetId of operation.targetIds) {
      await withTenant(tenantId, () =>
        store.bumpBulkProgress(operationId, {
          id: targetId,
          ok: false,
          error: `actor no longer holds ${definition.permission}`,
        }),
      );
    }
    await withTenant(tenantId, () =>
      store.finishBulkOperation(
        operationId,
        "completed_with_errors",
        `actor permission ${definition.permission} revoked before execution`,
      ),
    );
    return;
  }

  // 3. THE ROWS — deterministic order, each in its OWN UoW, the per-row
  // guard re-derived from the row's OWN live state.
  let failures = 0;
  for (const targetId of operation.targetIds) {
    try {
      const result = await withTenant(tenantId, async () => {
        const row = await partnerStore.findPartnerById(targetId);
        if (row === undefined) {
          return { id: targetId, ok: false, error: "row not found" };
        }
        const guardError = guardBulkTarget(operation.op, {
          id: row.id,
          status: row.status,
          deletedAt: row.deletedAt,
        });
        if (guardError !== null) {
          return { id: targetId, ok: false, error: guardError };
        }
        await applyBulkOp(operation.op, partnerService, operation.createdBy, targetId);
        // The success bump rides the row's own UoW (atomic with the act).
        await store.bumpBulkProgress(operationId, { id: targetId, ok: true });
        return null;
      });
      if (result !== null) {
        failures += 1;
        await withTenant(tenantId, () => store.bumpBulkProgress(operationId, result));
      }
    } catch (error) {
      // The row's own UoW rolled back (the act refused — the race class:
      // a state change between the guard and the act): the typed
      // per-row error, never a sibling rollback.
      failures += 1;
      const message = error instanceof Error ? error.message : String(error);
      await withTenant(tenantId, () =>
        store.bumpBulkProgress(operationId, { id: targetId, ok: false, error: message }),
      );
    }
  }

  // 4. THE TERMINAL STAMP — the honest ladder (zero errors = completed).
  await withTenant(tenantId, () =>
    store.finishBulkOperation(
      operationId,
      failures === 0 ? "completed" : "completed_with_errors",
      failures === 0 ? null : `${failures} of ${operation.targetIds.length} rows failed`,
    ),
  );
}

/** The worker registration (the hr-expiry-sweep shape: degraded-boot —
 * a registration failure never blocks module init; the DB specs boot
 * boss-less). */
export async function registerBulkOperationsJob(
  boss: PgBoss,
  partnerService: PartnerService,
): Promise<void> {
  try {
    await boss.createQueue(BULK_OPERATIONS_QUEUE);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/exist/i.test(message)) throw error;
  }
  // pg-boss v10 delivers a BATCH (Job[]) per invocation — every job in the
  // batch runs through the same idempotent runner.
  await boss.work(BULK_OPERATIONS_QUEUE, async (jobs) => {
    for (const job of jobs) {
      const payload = (job.data ?? {}) as Partial<BulkOperationJobPayload>;
      if (
        typeof payload.tenantId !== "string" ||
        typeof payload.operationId !== "string" ||
        payload.tenantId === "" ||
        payload.operationId === ""
      ) {
        continue;
      }
      await runBulkOperation(payload.tenantId, payload.operationId, partnerService).catch(
        () => undefined,
      );
    }
  });
}
