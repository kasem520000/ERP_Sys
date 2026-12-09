import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import { withTenant } from "../../../infra/db/tenant-context";
import {
  AuditFieldsShapeError,
  AuditFindingStatusError,
  AuditKindInvalidError,
  AuditParentInvalidError,
  AuditPeriodInvalidError,
  AuditProgramStatusError,
  AuditRecordNotFoundError,
  AuditSeverityInvalidError,
} from "../domain/audit-errors";
import * as store from "../infrastructure/audit.store";

/**
 * PHASE-058 (W-143 — T-11, CR-28/G-05, dated 2026-12-09): THE INTERNAL
 * AUDIT SERVICE — the register's own lifecycle (D-14, the master plan's
 * settled reading, binding):
 *
 * - THE DEPTH LADDER (the kind ↔ parent shape law — the 0184 CHECK's
 *   service face): a PROGRAM has no parent; an ENGAGEMENT's parent is a
 *   PROGRAM; a FINDING's parent is an ENGAGEMENT. The parent's kind is
 *   resolved through the register's own RLS-scoped read (the A7 detail:
 *   a foreign-tenant parent reads as not-found, never an existence
 *   disclosure).
 *
 * - THE FINDING FIELDS belong to FINDINGs only (severity, finding_status,
 *   capa_ref, target_date, closed_at); the period window belongs to
 *   PROGRAMs only — the kind ↔ fields shape floor.
 *
 * - THE PROGRAM LADDER: PLANNED → ACTIVE → COMPLETED | CANCELLED — the
 *   typed refusals render the readable ladder.
 *
 * - THE FINDING LADDER: OPEN → IN_PROGRESS → CLOSED — CLOSED stamps
 *   closed_at (the honest terminal's own evidence).
 *
 * This service NEVER posts (ledger-free by design — the register records
 * the internal-audit evidence, it never journals; the red line §6.3).
 */

const KINDS = new Set(["PROGRAM", "ENGAGEMENT", "FINDING"]);
const SEVERITIES = new Set(["LOW", "MEDIUM", "HIGH", "CRITICAL"]);

/** The program ladder's legal moves (the readable refusal's own map). */
const PROGRAM_TRANSITIONS: Readonly<Record<string, readonly string[]>> = {
  PLANNED: ["ACTIVE", "CANCELLED"],
  ACTIVE: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

/** The finding ladder's legal moves. */
const FINDING_TRANSITIONS: Readonly<Record<string, readonly string[]>> = {
  OPEN: ["IN_PROGRESS"],
  IN_PROGRESS: ["CLOSED"],
  CLOSED: [],
};

export interface CreateAuditInput {
  readonly kind: string;
  readonly parentId: string | null;
  readonly title: string;
  readonly titleAr: string | null;
  readonly description: string | null;
  readonly periodStart: string | null;
  readonly periodEnd: string | null;
  readonly severity: string | null;
  readonly capaRef: string | null;
  readonly targetDate: string | null;
  readonly ownerId: string | null;
}

export interface UpdateAuditRecordInput {
  readonly title?: string;
  readonly titleAr?: string | null;
  readonly description?: string | null;
  readonly severity?: store.AuditSeverity;
  readonly capaRef?: string | null;
  readonly targetDate?: string | null;
  readonly ownerId?: string | null;
}

@Injectable()
export class AuditProgramService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  async list(
    tenantId: string,
    filter?: { readonly kind?: store.AuditKind; readonly parentId?: string },
  ): Promise<readonly store.AuditRecordRow[]> {
    return withTenant(tenantId, () => store.listRecords(filter));
  }

  async get(tenantId: string, id: string): Promise<store.AuditRecordRow> {
    return withTenant(tenantId, async () => {
      const row = await store.findRecordById(id);
      if (row === undefined) {
        throw new AuditRecordNotFoundError(id);
      }
      return row;
    });
  }

  /** THE CREATE — the depth-ladder seam: the kind discriminates, the
   * parent's own kind validates the ladder, and the kind ↔ fields shape
   * floor refuses the misplaced fields typed. */
  async create(
    actorId: string | null,
    tenantId: string,
    input: CreateAuditInput,
  ): Promise<store.AuditRecordRow> {
    if (!KINDS.has(input.kind)) {
      throw new AuditKindInvalidError(input.kind);
    }
    const kind = input.kind as store.AuditKind;
    // THE KIND ↔ FIELDS SHAPE FLOOR: the finding fields belong to
    // FINDINGs only; the period window belongs to PROGRAMs only.
    if (kind !== "FINDING" && (input.severity !== null || input.capaRef !== null || input.targetDate !== null)) {
      throw new AuditFieldsShapeError(kind, "severity/capaRef/targetDate");
    }
    if (kind === "FINDING" && (input.periodStart !== null || input.periodEnd !== null)) {
      throw new AuditFieldsShapeError(kind, "periodStart/periodEnd");
    }
    if (kind === "PROGRAM" && (input.periodStart === null || input.periodEnd === null)) {
      throw new AuditPeriodInvalidError();
    }
    if (input.periodStart !== null && input.periodEnd !== null && input.periodEnd < input.periodStart) {
      throw new AuditPeriodInvalidError();
    }
    if (input.severity !== null && !SEVERITIES.has(input.severity)) {
      throw new AuditSeverityInvalidError(input.severity);
    }
    return withTenant(tenantId, async (tx) => {
      // THE DEPTH-LADDER VALIDATION: resolve the parent's own kind through
      // the register's RLS-scoped read (a foreign parent reads as absent —
      // the A7 detail).
      let parentKind: store.AuditKind | null = null;
      if (input.parentId !== null) {
        const parent = await store.findRecordById(input.parentId);
        if (parent === undefined) {
          // The absent parent: an ENGAGEMENT/FINDING without its ladder
          // parent refuses with the depth-ladder wording (never a
          // different wording for foreign-vs-unknown parents).
          throw new AuditParentInvalidError(kind, "not found in this tenant");
        }
        parentKind = parent.kind;
      }
      if (
        (kind === "PROGRAM" && input.parentId !== null) ||
        (kind === "ENGAGEMENT" && parentKind !== "PROGRAM") ||
        (kind === "FINDING" && parentKind !== "ENGAGEMENT")
      ) {
        throw new AuditParentInvalidError(kind, parentKind ?? "none");
      }
      const id = await store.insertRecord(tx, {
        kind,
        parentId: input.parentId,
        title: input.title,
        titleAr: input.titleAr,
        description: input.description,
        periodStart: kind === "PROGRAM" ? input.periodStart : null,
        periodEnd: kind === "PROGRAM" ? input.periodEnd : null,
        programStatus: kind === "PROGRAM" ? "PLANNED" : null,
        findingStatus: kind === "FINDING" ? "OPEN" : null,
        severity: kind === "FINDING" ? (input.severity as store.AuditSeverity | null) : null,
        capaRef: input.capaRef,
        targetDate: input.targetDate,
        ownerId: input.ownerId,
        createdBy: actorId,
      });
      const row = await store.findRecordById(id);
      if (row === undefined) {
        throw new AuditRecordNotFoundError(id);
      }
      await this.audit.record({
        action: "governance_audit.created",
        entityType: "internal_audit_program",
        entityId: id,
        actorId: actorId ?? undefined,
        after: {
          recordNo: row.recordNo,
          kind: row.kind,
          parentId: row.parentId,
          severity: row.severity,
        },
      });
      return row;
    });
  }

  /** The mutable fields' own PATCH (the ladder states ride their own
   * endpoint — a status flip is a recorded act, never a PATCH side
   * effect). */
  async update(
    actorId: string,
    tenantId: string,
    id: string,
    patch: UpdateAuditRecordInput,
  ): Promise<store.AuditRecordRow> {
    return withTenant(tenantId, async () => {
      const current = await store.findRecordById(id);
      if (current === undefined) {
        throw new AuditRecordNotFoundError(id);
      }
      if (patch.severity !== undefined && current.kind !== "FINDING") {
        throw new AuditFieldsShapeError(current.kind, "severity");
      }
      await store.updateRecord(id, { ...patch, updatedBy: actorId });
      await this.audit.record({
        action: "governance_audit.updated",
        entityType: "internal_audit_program",
        entityId: id,
        actorId,
        before: { severity: current.severity, capaRef: current.capaRef },
        after: { severity: patch.severity ?? current.severity, capaRef: patch.capaRef ?? current.capaRef },
      });
      const row = await store.findRecordById(id);
      if (row === undefined) {
        throw new AuditRecordNotFoundError(id);
      }
      return row;
    });
  }

  /** THE STATUS SEAM — the program ladder and the finding ladder through
   * one recorded endpoint (the kind discriminates; the typed refusal
   * renders the readable ladder). */
  async transition(
    actorId: string,
    tenantId: string,
    id: string,
    to: string,
  ): Promise<store.AuditRecordRow> {
    return withTenant(tenantId, async () => {
      const current = await store.findRecordById(id);
      if (current === undefined) {
        throw new AuditRecordNotFoundError(id);
      }
      if (current.kind === "PROGRAM") {
        const from = current.programStatus ?? "PLANNED";
        if (!(PROGRAM_TRANSITIONS[from] ?? []).includes(to)) {
          throw new AuditProgramStatusError(from, to);
        }
        await store.updateRecord(id, {
          programStatus: to as store.AuditProgramStatus,
          updatedBy: actorId,
        });
        await this.audit.record({
          action: "governance_audit.program_status",
          entityType: "internal_audit_program",
          entityId: id,
          actorId,
          before: { programStatus: from },
          after: { programStatus: to },
        });
      } else if (current.kind === "FINDING") {
        const from = current.findingStatus ?? "OPEN";
        if (!(FINDING_TRANSITIONS[from] ?? []).includes(to)) {
          throw new AuditFindingStatusError(from, to);
        }
        await store.updateRecord(id, {
          findingStatus: to as store.AuditFindingStatus,
          closedAt: to === "CLOSED" ? new Date().toISOString() : undefined,
          updatedBy: actorId,
        });
        await this.audit.record({
          action: "governance_audit.finding_status",
          entityType: "internal_audit_program",
          entityId: id,
          actorId,
          before: { findingStatus: from },
          after: { findingStatus: to },
        });
      } else {
        // An ENGAGEMENT carries no ladder of its own — the typed refusal
        // renders the honest wording (the register's own depth shape).
        throw new AuditFieldsShapeError(current.kind, "status");
      }
      const row = await store.findRecordById(id);
      if (row === undefined) {
        throw new AuditRecordNotFoundError(id);
      }
      return row;
    });
  }
}
