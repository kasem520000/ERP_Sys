import { Inject, Injectable } from "@nestjs/common";
import { Decimal } from "@erp/domain-core";

import { findPeriodById } from "../../accounting/infrastructure/accounting.store";
import { acquireNumber, bindNumberAssignment } from "../../accounting/infrastructure/accounting.store";
import { PeriodNotFoundError } from "../../accounting/domain/accounting-errors";
import { AuditService } from "../../audit/api/audit";
import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import * as store from "../infrastructure/fixed-assets.store";
import {
  AssetImpairmentStateError,
  AssetNotFoundError,
  InvalidAssetInputError,
} from "../domain/fixed-assets-errors";

/**
 * PHASE-054 (W-74 — L1-22, the v3.1/CR-46 addition): THE IMPAIRMENT
 * INTERFACE STUB — the write path over the 0151 `asset_impairments`
 * register (the register's own evidence rows: the carrying amount at the
 * test date + the recoverable amount + the derived loss).
 *
 * - THE STUB'S OWN LADDER (the 0151 law): the surface records DRAFT rows
 *   ONLY this phase — the POSTED hop + the impairment TESTING (the
 *   recoverable-amount machinery itself) land at PHASE-066 (L2-13 — the
 *   consumer interface this stub declares; `asset_impairments` is the
 *   landing's write path, delivered here). No posting act exists on this
 *   service by design — the register is evidence data, never a journal
 *   source this phase.
 *
 * - THE TEST'S OWN MEASURES: the loss is exactly the excess —
 *   max(carrying − recoverable, 0) — and a recoverable at or above the
 *   carrying amount is NOT an impairment row (refused typed; the 0151
 *   ck_asset_impairments_requires_loss floor is the backstop; a recovery
 *   is the revaluation surface's own act, never this register's).
 *
 * - THE ONE-LIVE-TEST FLOOR: one live (DRAFT) test per (asset, period) —
 *   typed ahead of the 0151 partial unique; a DISPOSED asset never tests
 *   (it has left the register — its own disposal surface owns the exit).
 *
 * - THE EVIDENCE DISCIPLINE: no DELETE (the 0151 grant); the register is
 *   append-only — a superseded test is a new period's row, never an edit
 *   of history. Every record is audited.
 */
@Injectable()
export class ImpairmentService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  async record(
    actorId: string | null,
    input: {
      assetId: string;
      fiscalPeriodId: string;
      carryingAmount: string;
      recoverableAmount: string;
      description?: string | null;
      descriptionAr?: string | null;
    },
  ): Promise<store.AssetImpairmentRow> {
    const asset = await store.findAssetById(input.assetId);
    if (asset === undefined) {
      throw new AssetNotFoundError(input.assetId);
    }
    if (asset.status === "DISPOSED") {
      throw new AssetImpairmentStateError(
        `asset ${asset.code} is DISPOSED — a disposed asset never tests (the disposal surface owns the exit)`,
        { assetId: asset.id, status: asset.status },
      );
    }
    const period = await findPeriodById(input.fiscalPeriodId);
    if (period === undefined) {
      throw new PeriodNotFoundError(input.fiscalPeriodId);
    }
    // THE TEST'S OWN MEASURES — the loss is exactly the excess.
    const carrying = new Decimal(input.carryingAmount);
    const recoverable = new Decimal(input.recoverableAmount);
    if (carrying.isNegative() || recoverable.isNegative()) {
      throw new InvalidAssetInputError(
        "the impairment test's measures must be non-negative (the 0151 ck_asset_impairments_arithmetic floor)",
        { carryingAmount: input.carryingAmount, recoverableAmount: input.recoverableAmount },
      );
    }
    const loss = carrying.minus(recoverable);
    const impairmentAmount = loss.gt(0) ? loss : new Decimal(0);
    if (!impairmentAmount.gt(0)) {
      throw new InvalidAssetInputError(
        "a recoverable amount at or above the carrying amount is not an impairment row (the loss is exactly the excess — a recovery is the revaluation surface's own act, never this register's; the 0151 ck_asset_impairments_requires_loss floor)",
        { carryingAmount: input.carryingAmount, recoverableAmount: input.recoverableAmount },
      );
    }
    // THE ONE-LIVE-TEST FLOOR — typed ahead of the 0151 partial unique.
    const live = await store.findLiveAssetImpairmentForPeriod(asset.id, period.id);
    if (live !== undefined) {
      throw new AssetImpairmentStateError(
        `a live (DRAFT) test already stands on asset ${asset.code} for period ${period.name} — the register is append-only: a superseded test is a new period's row (the one-live-test floor)`,
        { assetId: asset.id, fiscalPeriodId: period.id, existingImpairmentId: live.id },
      );
    }
    const base = await ownTenantBaseCurrency();
    const year = period.startDate.slice(0, 4);
    const acquired = await acquireNumber({
      docType: "asset_impairment",
      branchId: null,
      periodKey: year,
      format: "AIM-{YYYY}-{SEQ:4}",
      prefix: "AIM",
      year,
    });
    const row = await store.insertAssetImpairment({
      impairmentNo: acquired.number,
      assetId: asset.id,
      fiscalPeriodId: period.id,
      carryingAmount: carrying.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
      recoverableAmount: recoverable.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
      impairmentAmount: impairmentAmount.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
      currencyCode: base,
      description: input.description ?? null,
      descriptionAr: input.descriptionAr ?? null,
      createdBy: actorId,
    });
    await bindNumberAssignment("asset_impairment", acquired.number, row.id);
    await this.audit.record({
      action: "fixed_assets.asset_impairment_recorded",
      entityType: "asset_impairment",
      entityId: row.id,
      actorId: actorId ?? undefined,
      after: {
        impairmentNo: row.impairmentNo,
        assetId: asset.id,
        assetCode: asset.code,
        fiscalPeriodId: period.id,
        carryingAmount: row.carryingAmount,
        recoverableAmount: row.recoverableAmount,
        impairmentAmount: row.impairmentAmount,
        status: row.status, // DRAFT only this phase — the POSTED hop lands at PHASE-066 (L2-13)
      },
    });
    return row;
  }

  async get(id: string): Promise<store.AssetImpairmentRow> {
    const row = await store.findAssetImpairmentById(id);
    if (row === undefined) {
      throw new AssetNotFoundError(id);
    }
    return row;
  }

  async list(filter: { assetId?: string; status?: string }): Promise<store.AssetImpairmentRow[]> {
    return store.listAssetImpairments(filter);
  }
}
