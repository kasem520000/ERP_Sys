import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import * as store from "../infrastructure/pipeline.store";
import {
  OpportunityClosedError,
  OpportunityInputInvalidError,
  OpportunityNotFoundError,
  OpportunityStageMoveError,
  PipelineStageInputInvalidError,
  PipelineStageLawError,
  PipelineStageNotFoundError,
} from "../domain/crm-errors";

/**
 * Pipeline service (PHASE-060 T-02; MASTER-PLAN D-02/D-03): the
 * configurable stage ladder + the opportunity register + the audited stage
 * transitions. The pipeline is pure CRM — no numbering series, no money
 * documents, no ledger effects ever (the phase doc §2 item 1: "a working
 * CRM: an opportunity pipeline with configurable stages"); the weighted
 * value derivation is INV-043's ONE shared function in the store — every
 * surface reads it, never a second implementation.
 *
 * The ladder laws (D-02): exactly ONE WON stage per tenant; a stage may
 * move only to an ACTIVE stage; a referenced stage is soft-disabled only
 * (the hard delete refuses with the honest count — the register keeps its
 * history); the default ladder seeds lazily on the tenant's FIRST ladder
 * read when the register is empty (the 0060 provisioning plane untouched —
 * the out-of-scope fence honored, the seed is the writer path's own).
 *
 * The closed guard (D-03): a WON/LOST opportunity is frozen — the mirrors
 * (closed_at, lost_reason) set by the transition in the SAME transaction.
 */

const STAGE_KINDS = new Set(["OPEN", "WON", "LOST"]);

export interface CreateStageInput {
  name: string;
  nameAr: string | null;
  position: number;
  kind: string;
  probabilityDefault: number;
  note: string | null;
  noteAr: string | null;
  actorId: string | null;
}

export interface StagePatchInput {
  name?: string;
  nameAr?: string | null;
  position?: number;
  kind?: string;
  probabilityDefault?: number;
  isActive?: boolean;
  note?: string | null;
  noteAr?: string | null;
}

export interface CreateOpportunityInput {
  title: string;
  titleAr: string | null;
  stageId: string;
  partnerId: string | null;
  ownerUserId: string | null;
  sourceLeadId: string | null;
  value: string;
  currencyCode: string;
  probabilityOverride: number | null;
  expectedCloseDate: string | null;
  note: string | null;
  noteAr: string | null;
  actorId: string | null;
}

export interface OpportunityPatchInput {
  title?: string;
  titleAr?: string | null;
  partnerId?: string | null;
  ownerUserId?: string | null;
  value?: string;
  probabilityOverride?: number | null;
  expectedCloseDate?: string | null;
  note?: string | null;
  noteAr?: string | null;
}

@Injectable()
export class PipelineService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  // -- the stage ladder (D-02) ----------------------------------------------

  /** The board's ladder read — the tenant's FIRST read seeds the default
   * ladder (the lazy-seed law; idempotent: the seed runs only when the
   * register is EMPTY). */
  async listStages(includeInactive: boolean): Promise<store.StageRow[]> {
    const existing = await store.listStages(includeInactive);
    if (existing.length > 0 || includeInactive) {
      return existing;
    }
    const count = await store.countStages();
    if (count > 0) {
      return existing;
    }
    return store.seedDefaultLadder(null);
  }

  async createStage(input: CreateStageInput): Promise<store.StageRow> {
    const name = input.name.trim();
    if (name.length < 1 || name.length > 200) {
      throw new PipelineStageInputInvalidError("stage name is required (1..200 characters)");
    }
    if (!STAGE_KINDS.has(input.kind)) {
      throw new PipelineStageInputInvalidError(
        `stage kind must be OPEN | WON | LOST (got ${input.kind})`,
      );
    }
    if (!Number.isInteger(input.position) || input.position < 0) {
      throw new PipelineStageInputInvalidError("stage position must be a non-negative integer");
    }
    if (
      !Number.isInteger(input.probabilityDefault) ||
      input.probabilityDefault < 0 ||
      input.probabilityDefault > 100
    ) {
      throw new PipelineStageInputInvalidError("stage probability default must be 0..100");
    }
    if (input.kind === "WON") {
      const ladder = await store.listStages(true);
      if (ladder.some((stage) => stage.kind === "WON")) {
        throw new PipelineStageLawError("the ladder carries exactly ONE WON stage (D-02)");
      }
    }
    const stage = await store.insertStage({
      name,
      nameAr: input.nameAr,
      position: input.position,
      kind: input.kind as "OPEN" | "WON" | "LOST",
      probabilityDefault: input.probabilityDefault,
      note: input.note,
      noteAr: input.noteAr,
      actorId: input.actorId,
    });
    await this.audit.record({
      action: "crm.stage.created",
      entityType: "sales_pipeline_stage",
      entityId: stage.id,
      actorId: input.actorId ?? undefined,
      after: { name: stage.name, position: stage.position, kind: stage.kind },
    });
    return stage;
  }

  async patchStage(id: string, patch: StagePatchInput, actorId: string | null): Promise<store.StageRow> {
    const before = await store.findStageById(id);
    if (before === undefined) throw new PipelineStageNotFoundError(id);
    if (patch.kind !== undefined && !STAGE_KINDS.has(patch.kind)) {
      throw new PipelineStageInputInvalidError(
        `stage kind must be OPEN | WON | LOST (got ${patch.kind})`,
      );
    }
    if (patch.probabilityDefault !== undefined) {
      if (
        !Number.isInteger(patch.probabilityDefault) ||
        patch.probabilityDefault < 0 ||
        patch.probabilityDefault > 100
      ) {
        throw new PipelineStageInputInvalidError("stage probability default must be 0..100");
      }
    }
    // The ONE-WON law: flipping another stage to WON refuses when a WON
    // stage already exists elsewhere in the ladder.
    if (patch.kind === "WON" && before.kind !== "WON") {
      const ladder = await store.listStages(true);
      if (ladder.some((stage) => stage.kind === "WON" && stage.id !== id)) {
        throw new PipelineStageLawError("the ladder carries exactly ONE WON stage (D-02)");
      }
    }
    await store.patchStage(id, {
      name: patch.name?.trim() === undefined ? undefined : patch.name?.trim(),
      nameAr: patch.nameAr,
      position: patch.position,
      kind: patch.kind as "OPEN" | "WON" | "LOST" | undefined,
      probabilityDefault: patch.probabilityDefault,
      isActive: patch.isActive,
      note: patch.note,
      noteAr: patch.noteAr,
    });
    const after = await store.findStageById(id);
    await this.audit.record({
      action: "crm.stage.updated",
      entityType: "sales_pipeline_stage",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { name: before.name, position: before.position, kind: before.kind },
      after: { name: after?.name, position: after?.position, kind: after?.kind },
    });
    return after!;
  }

  async deleteStage(id: string, actorId: string | null): Promise<void> {
    const before = await store.findStageById(id);
    if (before === undefined) throw new PipelineStageNotFoundError(id);
    const referenced = await store.countOpportunitiesOnStage(id);
    if (referenced > 0) {
      // D-02: a referenced stage is soft-disabled only — the register keeps
      // its history; the hard delete refuses with the honest count.
      if (before.isActive) {
        await store.patchStage(id, { isActive: false });
        await this.audit.record({
          action: "crm.stage.deactivated",
          entityType: "sales_pipeline_stage",
          entityId: id,
          actorId: actorId ?? undefined,
          after: { referencedOpportunities: referenced },
        });
        return;
      }
      throw new PipelineStageLawError(
        `stage ${id} carries ${referenced} opportunities — a referenced stage is never hard-deleted (D-02)`,
      );
    }
    await store.deleteStage(id);
    await this.audit.record({
      action: "crm.stage.deleted",
      entityType: "sales_pipeline_stage",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { name: before.name, position: before.position, kind: before.kind },
    });
  }

  // -- the opportunity register (D-03) ---------------------------------------

  async createOpportunity(input: CreateOpportunityInput): Promise<store.OpportunityRow> {
    const title = input.title.trim();
    if (title.length < 1 || title.length > 200) {
      throw new OpportunityInputInvalidError("opportunity title is required (1..200 characters)");
    }
    const stage = await store.findStageById(input.stageId);
    if (stage === undefined || !stage.isActive) {
      throw new PipelineStageNotFoundError(input.stageId);
    }
    const value = Number(input.value);
    if (!Number.isFinite(value) || value < 0) {
      throw new OpportunityInputInvalidError("opportunity value must be a non-negative number");
    }
    if (
      input.probabilityOverride !== null &&
      (!Number.isInteger(input.probabilityOverride) ||
        input.probabilityOverride < 0 ||
        input.probabilityOverride > 100)
    ) {
      throw new OpportunityInputInvalidError("probability override must be 0..100 or null");
    }
    const opportunity = await store.insertOpportunity({
      title,
      titleAr: input.titleAr,
      stageId: input.stageId,
      partnerId: input.partnerId,
      ownerUserId: input.ownerUserId,
      sourceLeadId: input.sourceLeadId,
      value: input.value,
      currencyCode: input.currencyCode,
      probabilityOverride: input.probabilityOverride,
      expectedCloseDate: input.expectedCloseDate,
      note: input.note,
      noteAr: input.noteAr,
      actorId: input.actorId,
    });
    await this.audit.record({
      action: "crm.opportunity.created",
      entityType: "opportunity",
      entityId: opportunity.id,
      actorId: input.actorId ?? undefined,
      after: { title, stageId: input.stageId, value: input.value, currencyCode: input.currencyCode },
    });
    return opportunity;
  }

  async listOpportunities(
    filter: { stageId?: string; partnerId?: string; ownerUserId?: string; openOnly?: boolean; limit: number },
  ): Promise<store.OpportunityRow[]> {
    return store.listOpportunities(filter);
  }

  async findOpportunity(id: string): Promise<store.OpportunityRow> {
    const opportunity = await store.findOpportunityById(id);
    if (opportunity === undefined) throw new OpportunityNotFoundError(id);
    return opportunity;
  }

  async updateOpportunity(
    id: string,
    patch: OpportunityPatchInput,
    actorId: string | null,
  ): Promise<store.OpportunityRow> {
    const before = await this.findOpportunity(id);
    if (before.stageKind !== "OPEN") {
      throw new OpportunityClosedError(
        `opportunity ${id} is ${before.stageKind === "WON" ? "won" : "lost"} and frozen (D-03)`,
      );
    }
    if (patch.title !== undefined) {
      const title = patch.title.trim();
      if (title.length < 1 || title.length > 200) {
        throw new OpportunityInputInvalidError("opportunity title is required (1..200 characters)");
      }
    }
    if (patch.value !== undefined) {
      const value = Number(patch.value);
      if (!Number.isFinite(value) || value < 0) {
        throw new OpportunityInputInvalidError("opportunity value must be a non-negative number");
      }
    }
    if (
      patch.probabilityOverride !== undefined &&
      patch.probabilityOverride !== null &&
      (!Number.isInteger(patch.probabilityOverride) ||
        patch.probabilityOverride < 0 ||
        patch.probabilityOverride > 100)
    ) {
      throw new OpportunityInputInvalidError("probability override must be 0..100 or null");
    }
    await store.patchOpportunity(id, {
      title: patch.title?.trim(),
      titleAr: patch.titleAr,
      partnerId: patch.partnerId,
      ownerUserId: patch.ownerUserId,
      value: patch.value,
      probabilityOverride: patch.probabilityOverride,
      expectedCloseDate: patch.expectedCloseDate,
      note: patch.note,
      noteAr: patch.noteAr,
    });
    const after = await this.findOpportunity(id);
    await this.audit.record({
      action: "crm.opportunity.updated",
      entityType: "opportunity",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { title: before.title, value: before.value, probabilityOverride: before.probabilityOverride },
      after: { title: after.title, value: after.value, probabilityOverride: after.probabilityOverride },
    });
    return after;
  }

  /** The audited stage move (D-02/D-03): only to an ACTIVE stage; a LOST
   * target requires a reason; a WON target refuses one; the WON/LOST move
   * freezes the opportunity (the closed_at mirror in the same write) and
   * moving OUT of WON/LOST is refused (the frozen guard). */
  async moveOpportunityStage(
    id: string,
    targetStageId: string,
    input: { reason?: string; actorId: string | null },
  ): Promise<store.OpportunityRow> {
    const before = await this.findOpportunity(id);
    if (before.stageKind !== "OPEN") {
      throw new OpportunityClosedError(
        `opportunity ${id} is ${before.stageKind === "WON" ? "won" : "lost"} and frozen (D-03)`,
      );
    }
    const target = await store.findStageById(targetStageId);
    if (target === undefined) throw new PipelineStageNotFoundError(targetStageId);
    if (!target.isActive) {
      throw new PipelineStageLawError(`stage ${targetStageId} is inactive — never a move target (D-02)`);
    }
    if (target.id === before.stageId) {
      return before;
    }
    let lostReason: string | null = null;
    if (target.kind === "LOST") {
      const reason = input.reason?.trim();
      if (reason === undefined || reason.length < 1 || reason.length > 200) {
        throw new OpportunityStageMoveError("moving to a LOST stage requires a reason (1..200)");
      }
      lostReason = reason;
    }
    if (target.kind === "WON" && input.reason !== undefined) {
      throw new OpportunityStageMoveError("a WON move carries no reason");
    }
    const closedAt = target.kind === "OPEN" ? null : new Date().toISOString();
    await store.moveOpportunityStage({ id, stageId: target.id, closedAt, lostReason });
    const after = await this.findOpportunity(id);
    await this.audit.record({
      action: "crm.opportunity.stage_moved",
      entityType: "opportunity",
      entityId: id,
      actorId: input.actorId ?? undefined,
      before: { stageId: before.stageId, stageName: before.stageName, stageKind: before.stageKind },
      after: { stageId: after.stageId, stageName: after.stageName, stageKind: after.stageKind, lostReason },
    });
    return after;
  }

  // -- the weighted pipeline (INV-043's shared derivation) ------------------

  async weightedPipelineByStage(): Promise<store.WeightedPipelineRow[]> {
    // The lazy-seed law rides the board read too: a fresh tenant's board
    // renders the default ladder, not an empty register.
    await this.listStages(false);
    return store.weightedPipelineByStage();
  }

  /**
   * The flat weighted total (PHASE-060 W-185 — T-12, D-13): the forecast
   * snapshot's + the current-forecast read's shared derivation —
   * weightedPipelineByStage's own fold in the SAME store (never a second
   * SQL; INV-043's "the one shared derivation function" letter). The
   * lazy-seed law rides this read exactly like the board read; the
   * history baseline is NOT here — it derives in the forecast service
   * through the governed `sales` dataset (the 057 dataset law).
   */
  async weightedPipelineTotal(): Promise<{ weighted: string; count: number }> {
    await this.listStages(false);
    return store.weightedPipelineTotal();
  }
}
