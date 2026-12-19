/**
 * PHASE-066 (W-290 — T-05, CR-42, L2-13/IAS 36) — THE CGU REGISTER
 * SERVICE: the cash-generating-unit register's own application service
 * (the master plan's W-290 row; the work order's deliverable A):
 *
 * - `createCgu` — THE AUTHORING ACT (ifrs.impairment.manage at the
 *   route): the bilingual name pair + the description; the row lands
 *   DRAFT with created_by = the author (the SoD anchor).
 * - `approveCgu` — **THE D-15 APPROVAL GATE** (ifrs.impairment.approve
 *   at the route): the DRAFT → ACTIVE move REFUSES typed for the row's
 *   OWN AUTHOR (the W-287 related-party SoD pattern verbatim: the
 *   author never approves what they authored; a DIFFERENT actor
 *   holding the approve key activates the definition) — arbitrary CGU
 *   splits distort impairment, the phase doc §7's own mitigation; the
 *   act stamps the 0250 review pair (approved_by + approved_at).
 * - `updateCgu` — the DRAFT-only metadata edit (an ACTIVE row's
 *   definition facts are frozen behind the gate — the definition
 *   change is a new CGU, never an edit of an approved one).
 * - `retireCgu` — the terminal (ACTIVE → RETIRED, a definition change:
 *   the approval authority's own act; an UPDATE never a delete — the
 *   D-03 register law; a retired CGU never re-enters the ladder).
 * - `allocateAsset` / `deallocateAsset` — **THE APPEND-ONLY ALLOCATION
 *   HISTORY** (0256's cgu_asset_allocations ledger; the approve
 *   authority — a CGU's membership IS its definition): every membership
 *   change carries its REQUIRED documented rationale and lands as a
 *   window row (effective_from..effective_to); a reallocation CLOSES
 *   the prior window exactly once (the ledger's single sanctioned
 *   UPDATE) and INSERTs the successor; the identity facts are never
 *   rewritten; the HFS asset never enters a CGU (the IFRS 5 plane owns
 *   its measurement — the held-and-used population is the IAS 36
 *   plane's).
 * - `listCgus` / `getCgu` / `listAllocations` — the register board +
 *   the membership view (the current members with their test carrying
 *   fold: the register's current basis − the accumulated impairment)
 *   + the movement history walk.
 */
import { Inject, Injectable } from "@nestjs/common";

import { Decimal } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import { currentBasis } from "../../fixed_assets/application/current-basis";
import { findAssetExtension } from "../infrastructure/asset-extensions.store";
import * as store from "../infrastructure/cgu.store";
import { assetAccumulatedImpairment } from "../infrastructure/impairment.store";
import {
  AssetExtensionNotFoundError,
  CguAllocationReasonRequiredError,
  CguAllocationStateError,
  CguCodeConflictError,
  CguCodeInvalidError,
  CguNotFoundError,
  CguSodRefusedError,
  CguStatusInvalidError,
} from "../domain/ifrs-errors";

// -- the pure validation floors (exported for the unit battery) ---------------

/** The register code's shape floor (0250's varchar(40) + the uq pair's
 * own tenant-unique reading — the related-party/grants code class). */
export const CGU_CODE_SHAPE = /^[A-Z0-9._-]{2,40}$/;

/** The name/name_ar band (0250's varchar(160)). */
export const CGU_NAME_MAX = 160;

/** The description band (text — the house's own 2,000-character
 * documentation ceiling, the evidence-floor class). */
export const CGU_DESCRIPTION_MAX = 2_000;

/** The allocation rationale band (0256's own CHECK). */
export const CGU_REASON_MAX = 2_000;

export function cguCodeFloor(code: string): string {
  const trimmed = code.trim();
  if (!CGU_CODE_SHAPE.test(trimmed)) {
    throw new CguCodeInvalidError(code);
  }
  return trimmed;
}

export function cguNameFloor(name: string | null | undefined, field: string): string {
  const trimmed = (name ?? "").trim();
  if (trimmed.length === 0 || trimmed.length > CGU_NAME_MAX) {
    throw new CguCodeInvalidError(
      `the ${field} is 1…${CGU_NAME_MAX} characters (a CGU definition carries its bilingual name pair)`,
    );
  }
  return trimmed;
}

/** THE ALLOCATION RATIONALE FLOOR — the D-15 movement-history
 * mitigation's own input law: no membership change without its
 * documented reason (the typed refusal, zero writes). */
export function cguReasonFloor(reason: string | null | undefined, assetCode: string, cguCode: string): string {
  const trimmed = (reason ?? "").trim();
  if (trimmed.length === 0 || trimmed.length > CGU_REASON_MAX) {
    throw new CguAllocationReasonRequiredError(assetCode, cguCode);
  }
  return trimmed;
}

// -- the input shapes ----------------------------------------------------------

export interface CreateCguInput {
  code: string;
  name: string;
  nameAr?: string | null;
  description?: string | null;
}

export interface UpdateCguInput {
  name?: string;
  nameAr?: string | null;
  description?: string | null;
}

export interface AllocateAssetInput {
  assetId: string;
  reason: string;
}

/** One CGU member row (the membership view — the impairment test's
 * allocation step reads this fold). */
export interface CguMemberRow {
  allocationId: string;
  assetId: string;
  assetCode: string;
  assetName: string;
  /** The register's current-basis NBV (gross − accumulated
   * depreciation — the 026 current-basis contract). */
  registerCarrying: string;
  /** Σ posted losses − Σ posted reversals on the asset (the COMPLETED
   * tests' own allocation rows — the BR-109 fold). */
  accumulatedImpairment: string;
  /** registerCarrying − accumulatedImpairment (the IAS 36 test
   * carrying). */
  carrying: string;
}

/** The membership + carrying fold shared with the impairment service
 * (the W-289 registerCarrying pattern: the register's current basis −
 * the impairment family's own accumulated record). */
export async function cguMembersCarrying(cguId: string): Promise<CguMemberRow[]> {
  const windows = await store.listCurrentAllocations(cguId);
  const rows: CguMemberRow[] = [];
  for (const window of windows) {
    const asset = await findAssetExtension(window.assetId);
    if (asset === undefined) {
      throw new AssetExtensionNotFoundError(window.assetId);
    }
    const basis = await currentBasis(window.assetId);
    const registerCarrying = new Decimal(basis.grossValue)
      .minus(new Decimal(basis.accumulated))
      .toFixed(4);
    const accumulatedImpairment = new Decimal(
      await assetAccumulatedImpairment(window.assetId),
    ).toFixed(4);
    rows.push({
      allocationId: window.id,
      assetId: window.assetId,
      assetCode: asset.code,
      assetName: asset.name,
      registerCarrying,
      accumulatedImpairment,
      carrying: new Decimal(registerCarrying)
        .minus(new Decimal(accumulatedImpairment))
        .toFixed(4),
    });
  }
  return rows;
}

@Injectable()
export class CguService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  private async requireCgu(cguId: string): Promise<store.CguRow> {
    const cgu = await store.findCguById(cguId);
    if (cgu === undefined) {
      throw new CguNotFoundError(cguId);
    }
    return cgu;
  }

  // -- the register (the authoring plane) ------------------------------------

  /** THE AUTHORING ACT — the row lands DRAFT with created_by = the
   * author (the SoD anchor; the approval is the D-15 gate's own act). */
  async createCgu(
    input: CreateCguInput,
    actorId: string | null,
  ): Promise<store.CguRow> {
    const code = cguCodeFloor(input.code);
    const name = cguNameFloor(input.name, "name");
    const nameAr =
      input.nameAr === undefined || input.nameAr === null
        ? null
        : cguNameFloor(input.nameAr, "name_ar");
    const description =
      input.description === undefined || input.description === null
        ? null
        : input.description.trim() === ""
          ? null
          : input.description.trim().slice(0, CGU_DESCRIPTION_MAX);
    const existing = await store.findCguByCode(code);
    if (existing !== undefined) {
      throw new CguCodeConflictError(code);
    }
    const cgu = await store.insertCgu({
      code,
      name,
      nameAr,
      description,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "ifrs.cgu_created",
      entityType: "cgu",
      entityId: cgu.id,
      actorId: actorId ?? undefined,
      after: { code: cgu.code, name: cgu.name, status: cgu.status },
    });
    return cgu;
  }

  /** The DRAFT-only metadata edit (an ACTIVE row's definition facts are
   * frozen behind the D-15 gate — the definition change is a new CGU). */
  async updateCgu(
    cguId: string,
    input: UpdateCguInput,
    actorId: string | null,
  ): Promise<store.CguRow> {
    const cgu = await this.requireCgu(cguId);
    if (cgu.status !== "DRAFT") {
      throw new CguStatusInvalidError(cgu.status, "DRAFT (the metadata edit)");
    }
    const name = input.name === undefined ? undefined : cguNameFloor(input.name, "name");
    const nameAr =
      input.nameAr === undefined
        ? undefined
        : input.nameAr === null
          ? null
          : cguNameFloor(input.nameAr, "name_ar");
    const description =
      input.description === undefined
        ? undefined
        : input.description === null
          ? null
          : input.description.trim() === ""
            ? null
            : input.description.trim().slice(0, CGU_DESCRIPTION_MAX);
    const updated = await store.updateCgu(cguId, { name, nameAr, description });
    if (updated === undefined) {
      throw new CguStatusInvalidError(cgu.status, "DRAFT (the metadata edit)");
    }
    await this.audit.record({
      action: "ifrs.cgu_updated",
      entityType: "cgu",
      entityId: cguId,
      actorId: actorId ?? undefined,
      before: { version: cgu.version },
      after: { version: updated.version },
    });
    return updated;
  }

  /**
   * **THE D-15 APPROVAL GATE** — the DRAFT → ACTIVE move: the author of
   * the CGU row can never be its approver (the W-287 SoD pattern — the
   * typed refusal with ZERO residue, the row stays DRAFT); a DIFFERENT
   * actor holding ifrs.impairment.approve activates the definition, and
   * the act stamps the 0250 review pair (approved_by + approved_at).
   */
  async approveCgu(cguId: string, actorId: string | null): Promise<store.CguRow> {
    const cgu = await this.requireCgu(cguId);
    if (cgu.status !== "DRAFT") {
      throw new CguStatusInvalidError(cgu.status, "ACTIVE");
    }
    // THE SoD FLOOR: the definition's OWN AUTHOR never approves what
    // they authored.
    if (cgu.createdBy !== null && cgu.createdBy === actorId) {
      throw new CguSodRefusedError({
        cguId,
        createdBy: cgu.createdBy,
        actorId: actorId!,
      });
    }
    const approved = await store.approveCgu(cguId, actorId);
    if (approved === undefined) {
      throw new CguStatusInvalidError("DRAFT", "ACTIVE (a racing act won the move)");
    }
    await this.audit.record({
      action: "ifrs.cgu_approved",
      entityType: "cgu",
      entityId: cguId,
      actorId: actorId ?? undefined,
      before: { status: cgu.status, version: cgu.version },
      after: { status: approved.status, approvedBy: approved.approvedBy, approvedAt: approved.approvedAt },
    });
    return approved;
  }

  /** The terminal move (ACTIVE → RETIRED — a definition change: the
   * approval authority's own act; an UPDATE never a delete). */
  async retireCgu(cguId: string, actorId: string | null): Promise<store.CguRow> {
    const cgu = await this.requireCgu(cguId);
    if (cgu.status !== "ACTIVE") {
      throw new CguStatusInvalidError(cgu.status, "RETIRED");
    }
    const retired = await store.retireCgu(cguId);
    if (retired === undefined) {
      throw new CguStatusInvalidError(cgu.status, "RETIRED (a racing act won the move)");
    }
    await this.audit.record({
      action: "ifrs.cgu_retired",
      entityType: "cgu",
      entityId: cguId,
      actorId: actorId ?? undefined,
      before: { status: cgu.status, version: cgu.version },
      after: { status: retired.status, version: retired.version },
    });
    return retired;
  }

  async listCgus(filter: { status?: string }): Promise<store.CguRow[]> {
    if (filter.status !== undefined) {
      if (!["DRAFT", "ACTIVE", "RETIRED"].includes(filter.status)) {
        throw new CguStatusInvalidError(filter.status, "the filter's own vocabulary");
      }
    }
    return store.listCgus({
      ...(filter.status === undefined
        ? {}
        : { status: filter.status as store.CguStatus }),
    });
  }

  /** The CGU detail: the register row + the CURRENT membership with the
   * per-member test carrying fold (the impairment test's allocation
   * step reads this view). */
  async getCgu(cguId: string): Promise<{
    cgu: store.CguRow;
    members: readonly CguMemberRow[];
    membersCarrying: string;
  }> {
    const cgu = await this.requireCgu(cguId);
    const members = await cguMembersCarrying(cguId);
    const membersCarrying = members.reduce(
      (acc, row) => new Decimal(acc).plus(new Decimal(row.carrying)).toFixed(4),
      "0.0000",
    );
    return { cgu, members, membersCarrying };
  }

  /** The movement-history walk (the D-15 audit trail — one CGU's
   * windows newest-first, or the whole ledger when unpinned). */
  async listAllocations(cguId?: string): Promise<store.CguAllocationRow[]> {
    if (cguId !== undefined) {
      await this.requireCgu(cguId);
    }
    return store.listAllocationHistory(cguId);
  }

  // -- THE APPEND-ONLY ALLOCATION LEDGER (the definition-change acts) -------

  /**
   * THE ALLOCATION ACT (the approve authority — a CGU's membership IS
   * its definition): the REQUIRED rationale lands on the window row;
   * a reallocation CLOSES the prior window exactly once (the ledger's
   * single sanctioned UPDATE) and INSERTs the successor; an HFS asset
   * never enters a CGU (the IFRS 5 plane owns its measurement); the
   * no-op (the same CGU) refuses typed.
   */
  async allocateAsset(
    cguId: string,
    input: AllocateAssetInput,
    actorId: string | null,
  ): Promise<store.CguAllocationRow> {
    const cgu = await this.requireCgu(cguId);
    if (cgu.status !== "ACTIVE") {
      throw new CguAllocationStateError(
        `only an ACTIVE (approved) cash-generating unit takes allocations — ${cgu.code} is ${cgu.status} (the D-15 gate: the definition change requires the approval authority)`,
        { cguId, cguStatus: cgu.status },
      );
    }
    const asset = await findAssetExtension(input.assetId);
    if (asset === undefined) {
      throw new CguAllocationStateError(
        `no asset resolves for '${input.assetId}' on the register`,
        { assetId: input.assetId },
      );
    }
    if (asset.status !== "ACTIVE" && asset.status !== "FULLY_DEPRECIATED") {
      throw new CguAllocationStateError(
        `asset ${asset.code} is ${asset.status} — only the live register joins a CGU (INV-023's terminal states have left the population)`,
        { assetId: asset.id, assetStatus: asset.status },
      );
    }
    if (asset.hfsStatus === "HELD_FOR_SALE") {
      throw new CguAllocationStateError(
        `asset ${asset.code} is HELD_FOR_SALE — the IFRS 5 plane owns its measurement (the held-and-used population is the IAS 36 plane's)`,
        { assetId: asset.id, hfsStatus: asset.hfsStatus },
      );
    }
    const reason = cguReasonFloor(input.reason, asset.code, cgu.code);
    const current = await store.findCurrentAllocationForAsset(asset.id);
    if (current !== undefined && current.cguId === cguId) {
      throw new CguAllocationStateError(
        `asset ${asset.code} already carries the open membership of CGU ${cgu.code} (since ${current.effectiveFrom}) — the no-op allocation refuses typed, never a silent re-stamp`,
        { assetId: asset.id, cguId },
      );
    }
    if (current !== undefined) {
      // THE WINDOW CLOSE (the ledger's single sanctioned UPDATE — the
      // movement history keeps the prior membership exactly as it was).
      await store.closeAssetWindow(asset.id);
    }
    const allocation = await store.insertAllocation({
      assetId: asset.id,
      cguId,
      reason,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "ifrs.cgu_asset_allocated",
      entityType: "cgu_asset_allocation",
      entityId: allocation.id,
      actorId: actorId ?? undefined,
      before: current === undefined ? undefined : { priorCguId: current.cguId, priorFrom: current.effectiveFrom },
      after: { assetCode: asset.code, cguCode: cgu.code, reason },
    });
    return allocation;
  }

  /**
   * THE DEALLOCATION ACT (the approve authority): the asset leaves the
   * CGU — the open window CLOSES (the movement history keeps the
   * membership exactly as it was, never a rewrite); no open window in
   * THIS CGU is the typed refusal.
   */
  async deallocateAsset(
    cguId: string,
    input: AllocateAssetInput,
    actorId: string | null,
  ): Promise<store.CguAllocationRow | undefined> {
    const cgu = await this.requireCgu(cguId);
    const asset = await findAssetExtension(input.assetId);
    if (asset === undefined) {
      throw new CguAllocationStateError(
        `no asset resolves for '${input.assetId}' on the register`,
        { assetId: input.assetId },
      );
    }
    const reason = cguReasonFloor(input.reason, asset.code, cgu.code);
    const current = await store.findCurrentAllocationForAsset(asset.id);
    if (current === undefined || current.cguId !== cguId) {
      throw new CguAllocationStateError(
        `asset ${asset.code} carries no open membership of CGU ${cgu.code} (the current membership is ${current === undefined ? "none" : current.cguCode ?? current.cguId}) — there is no window to close`,
        { assetId: asset.id, cguId },
      );
    }
    const closed = await store.closeAssetWindow(asset.id);
    if (closed === undefined) {
      throw new CguAllocationStateError(
        `a racing act closed the membership of asset ${asset.code} first`,
        { assetId: asset.id, cguId },
      );
    }
    await this.audit.record({
      action: "ifrs.cgu_asset_deallocated",
      entityType: "cgu_asset_allocation",
      entityId: closed.id,
      actorId: actorId ?? undefined,
      before: { assetCode: asset.code, cguCode: cgu.code, effectiveFrom: closed.effectiveFrom },
      after: { effectiveTo: closed.effectiveTo, reason },
    });
    return closed;
  }
}
