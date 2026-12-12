import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import * as store from "../infrastructure/territory.store";
import {
  TerritoryAssignmentError,
  TerritoryAssignmentOverlapError,
  TerritoryInputInvalidError,
  TerritoryNotFoundError,
} from "../domain/sales-errors";

/**
 * Territory service (PHASE-060 T-05; MASTER-PLAN D-06): the geographic/
 * rule tree (the self parent FK; the soft-disable-first delete — the
 * pipeline stages' own law) + the partner/rep assignment windows with
 * THE OVERLAP LAW in the service layer (the clear typed error naming
 * the conflicting window). The partner's territory resolves at read
 * time by the newest active window (D-06's own letter).
 */

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function validDate(value: string): boolean {
  return DATE.test(value);
}

@Injectable()
export class TerritoryService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  async create(input: {
    code: string;
    name: string;
    nameAr: string | null;
    parentId: string | null;
    ruleNote: string | null;
    ruleNoteAr: string | null;
    note: string | null;
    noteAr: string | null;
    actorId: string | null;
  }): Promise<store.TerritoryRow> {
    const code = input.code.trim();
    if (code.length < 1 || code.length > 64) {
      throw new TerritoryInputInvalidError("the territory code is required (1..64 characters)");
    }
    const name = input.name.trim();
    if (name.length < 1 || name.length > 200) {
      throw new TerritoryInputInvalidError("the territory name is required (1..200 characters)");
    }
    if (input.parentId !== null) {
      // The parent must exist in THIS tenant (A7-shaped: the FK floor plus
      // the honest not-found) + the parent must not be the row itself.
      const parent = await store.findTerritoryById(input.parentId);
      if (parent === undefined) throw new TerritoryNotFoundError(input.parentId);
      if (!parent.isActive) {
        throw new TerritoryInputInvalidError("the parent territory is inactive");
      }
    }
    const row = await store.insertTerritory({ ...input, code, name });
    await this.audit.record({
      action: "sales.territory.created",
      entityType: "territory",
      entityId: row.id,
      actorId: input.actorId ?? undefined,
      after: { code, name, parentId: row.parentId },
    });
    return row;
  }

  async find(id: string): Promise<store.TerritoryRow> {
    const row = await store.findTerritoryById(id);
    if (row === undefined) throw new TerritoryNotFoundError(id);
    return row;
  }

  async list(activeOnly: boolean, limit: number): Promise<store.TerritoryRow[]> {
    return store.listTerritories({ activeOnly, limit });
  }

  async update(
    id: string,
    patch: {
      name?: string;
      nameAr?: string | null;
      parentId?: string | null;
      ruleNote?: string | null;
      ruleNoteAr?: string | null;
      isActive?: boolean;
      note?: string | null;
      noteAr?: string | null;
    },
    actorId: string | null,
  ): Promise<store.TerritoryRow> {
    const before = await this.find(id);
    if (patch.parentId !== undefined && patch.parentId !== null) {
      if (patch.parentId === id) {
        throw new TerritoryInputInvalidError("a territory cannot be its own parent");
      }
      const parent = await store.findTerritoryById(patch.parentId);
      if (parent === undefined) throw new TerritoryNotFoundError(patch.parentId);
    }
    await store.patchTerritory(id, patch);
    const after = await this.find(id);
    await this.audit.record({
      action: "sales.territory.updated",
      entityType: "territory",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { name: before.name, isActive: before.isActive, parentId: before.parentId },
      after: { name: after.name, isActive: after.isActive, parentId: after.parentId },
    });
    return after;
  }

  /** The soft-disable-first delete (the pipeline stages' own law): a
   * territory with assignment windows soft-disables (is_active = false,
   * never a hard delete — the historical windows stay honest); an
   * unreferenced territory hard-deletes. */
  async remove(id: string, actorId: string | null): Promise<{ deleted: boolean; disabled: boolean }> {
    const before = await this.find(id);
    const references = await store.territoryAssignmentCount(id);
    if (references > 0) {
      await store.patchTerritory(id, { isActive: false });
      await this.audit.record({
        action: "sales.territory.disabled",
        entityType: "territory",
        entityId: id,
        actorId: actorId ?? undefined,
        before: { name: before.name },
        after: { isActive: false, assignments: references },
      });
      return { deleted: false, disabled: true };
    }
    await store.deleteTerritory(id);
    await this.audit.record({
      action: "sales.territory.deleted",
      entityType: "territory",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { name: before.name },
    });
    return { deleted: true, disabled: false };
  }

  // -- the assignment windows (D-06 — the overlap law is a service law) ----

  async addAssignment(
    territoryId: string,
    input: {
      partnerId: string | null;
      userId: string | null;
      validFrom: string;
      validTo: string | null;
      note: string | null;
      noteAr: string | null;
    },
    actorId: string | null,
  ): Promise<store.TerritoryAssignmentRow> {
    await this.find(territoryId);
    // The exactly-one-target law (the 0202 CHECK's service mirror with the
    // clear 422, never the raw constraint text).
    if ((input.partnerId === null) === (input.userId === null)) {
      throw new TerritoryAssignmentError(
        "an assignment carries exactly one target — a partner id XOR a rep user id",
      );
    }
    if (!validDate(input.validFrom)) {
      throw new TerritoryInputInvalidError("valid_from must be YYYY-MM-DD");
    }
    if (input.validTo !== null && !validDate(input.validTo)) {
      throw new TerritoryInputInvalidError("valid_to must be YYYY-MM-DD or null");
    }
    if (input.validTo !== null && input.validTo < input.validFrom) {
      throw new TerritoryInputInvalidError("the assignment window must be ordered (valid_from ≤ valid_to)");
    }
    // THE OVERLAP LAW (D-06): the target's lane on THIS territory must be
    // free for the window — the probe names the conflict.
    const conflict = await store.findOverlappingAssignment({
      territoryId,
      partnerId: input.partnerId,
      userId: input.userId,
      validFrom: input.validFrom,
      validTo: input.validTo,
    });
    if (conflict !== undefined) {
      throw new TerritoryAssignmentOverlapError({
        targetType: input.partnerId !== null ? "PARTNER" : "REP",
        territoryId,
        validFrom: conflict.validFrom,
        validTo: conflict.validTo,
      });
    }
    const row = await store.insertTerritoryAssignment({ territoryId, ...input });
    await this.audit.record({
      action: "sales.territory.assignment_added",
      entityType: "territory",
      entityId: territoryId,
      actorId: actorId ?? undefined,
      after: { partnerId: row.partnerId, userId: row.userId, validFrom: row.validFrom, validTo: row.validTo },
    });
    return row;
  }

  async listAssignments(territoryId: string): Promise<store.TerritoryAssignmentRow[]> {
    await this.find(territoryId);
    return store.listTerritoryAssignments(territoryId);
  }

  async removeAssignment(
    territoryId: string,
    assignmentId: string,
    actorId: string | null,
  ): Promise<void> {
    await this.find(territoryId);
    const assignments = await store.listTerritoryAssignments(territoryId);
    const target = assignments.find((row) => row.id === assignmentId);
    if (target === undefined) {
      throw new TerritoryAssignmentError(`assignment ${assignmentId} is not on this territory`);
    }
    await store.deleteTerritoryAssignment(assignmentId);
    await this.audit.record({
      action: "sales.territory.assignment_removed",
      entityType: "territory",
      entityId: territoryId,
      actorId: actorId ?? undefined,
      before: { partnerId: target.partnerId, userId: target.userId, validFrom: target.validFrom },
    });
  }

  /** The partner's territory at a date (D-06: the newest active window). */
  async partnerTerritory(partnerId: string, onDate: string): Promise<store.TerritoryAssignmentRow | null> {
    if (!validDate(onDate)) {
      throw new TerritoryInputInvalidError("the resolution date must be YYYY-MM-DD");
    }
    return (await store.partnerTerritoryAt(partnerId, onDate)) ?? null;
  }
}
