import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import { executeDatasetQuery, type BuilderFilter, type BuilderQuery } from "../../analytics/api/analytics";
import * as territoryStore from "../infrastructure/territory.store";
import * as store from "../infrastructure/target.store";
import type { SalesTargetRow, TargetKind } from "../infrastructure/target.store";
import { SalesTargetInvalidError, SalesTargetNotFoundError } from "../domain/sales-errors";

/**
 * Sales-target service (PHASE-060 T-05; MASTER-PLAN D-05): the
 * REP|TEAM|TERRITORY × period register + THE VS-ACTUAL AGGREGATION
 * THROUGH THE 057 DATASET LAW — every actual reads the governed `sales`
 * dataset through the executor (the whitelist + the bound-parameter law
 * + the OA-06 EXPLAIN budget; NEVER raw SQL at the surface).
 *
 * THE AXIS LAWS:
 * - REP: the invoiced totals per rep — the ORDER's sales_rep_id axis
 *   (the W-178 registry addition) with the POSTED floor + the period
 *   window.
 * - TERRITORY: the invoiced totals of the partners assigned to the
 *   territory (the territory_assignments windows intersecting the
 *   period) through the dataset's `customer in` filter.
 * - TEAM: THE HONEST N/A RECORD (D-05's own letter — the HR plane's
 *   team register does not exist in the base; the team_label free-text
 *   bridge carries the axis, the actual renders null with the reason,
 *   never a fabricated number).
 *
 * THE PERIOD WINDOW: the month target reads its own month; the annual
 * (NULL-month) target reads the whole year. Drill-through links to the
 * contributing invoice rows (/sales/invoices with the axis param).
 */

const STATUSES: readonly TargetKind[] = ["REP", "TEAM", "TERRITORY"];

function monthBounds(year: number, month: number | null): { from: string; to: string } {
  if (month === null) {
    return { from: `${year}-01-01`, to: `${year}-12-31` };
  }
  const pad = (n: number): string => n.toString().padStart(2, "0");
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { from: `${year}-${pad(month)}-01`, to: `${year}-${pad(month)}-${pad(lastDay)}` };
}

/** The vs-actual row — the wire the /sales/targets board renders. */
export interface TargetVsActualRow {
  readonly targetId: string;
  readonly targetKind: TargetKind;
  readonly targetUserId: string | null;
  readonly targetTerritoryId: string | null;
  readonly teamLabel: string | null;
  readonly periodYear: number;
  readonly periodMonth: number | null;
  readonly amount: string;
  readonly currencyCode: string;
  /** The actual invoiced total through the governed dataset; NULL for the
   * TEAM axis (the honest N/A record, never a fabricated number). */
  readonly actualAmount: string | null;
  readonly actualInvoiceCount: number | null;
  /** Achievement ×100 (actual ÷ target); NULL when either side is NULL or
   * the target is 0 (the honest division guard). */
  readonly achievementPercent: string | null;
  /** The honest N/A reason (the TEAM axis) — null on every other axis. */
  readonly naReason: string | null;
  /** D-05's drill-through link: the contributing invoice rows' surface +
   * the axis param (never client SQL). */
  readonly drillRoute: string | null;
}

@Injectable()
export class TargetService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  async create(input: {
    targetKind: TargetKind;
    targetUserId: string | null;
    targetTerritoryId: string | null;
    teamLabel: string | null;
    periodYear: number;
    periodMonth: number | null;
    amount: string;
    currencyCode: string;
    note: string | null;
    noteAr: string | null;
    actorId: string | null;
  }): Promise<store.SalesTargetRow> {
    if (!STATUSES.includes(input.targetKind)) {
      throw new SalesTargetInvalidError(
        `target_kind must be REP | TEAM | TERRITORY (got ${input.targetKind})`,
      );
    }
    // The axis-shape floors (the 0202 CHECKs' service mirrors with the
    // clear 422s, never the raw constraint text).
    if (input.targetKind === "REP" && input.targetUserId === null) {
      throw new SalesTargetInvalidError("a REP target requires the target user id");
    }
    if (input.targetKind === "TEAM") {
      const label = input.teamLabel?.trim() ?? "";
      if (label.length < 1 || label.length > 200) {
        throw new SalesTargetInvalidError("a TEAM target requires the team label (1..200 characters)");
      }
    }
    if (input.targetKind === "TERRITORY" && input.targetTerritoryId === null) {
      throw new SalesTargetInvalidError("a TERRITORY target requires the territory id");
    }
    if (!Number.isInteger(input.periodYear) || input.periodYear < 2000 || input.periodYear > 2100) {
      throw new SalesTargetInvalidError("period_year must be an integer in 2000..2100");
    }
    if (
      input.periodMonth !== null &&
      (!Number.isInteger(input.periodMonth) || input.periodMonth < 1 || input.periodMonth > 12)
    ) {
      throw new SalesTargetInvalidError("period_month must be null or an integer in 1..12");
    }
    const amount = Number(input.amount);
    if (!Number.isFinite(amount) || amount < 0) {
      throw new SalesTargetInvalidError("the target amount must be a non-negative number");
    }
    if (input.targetKind === "TERRITORY" && input.targetTerritoryId !== null) {
      // The territory must exist in THIS tenant (A7-shaped).
      const territory = await territoryStore.findTerritoryById(input.targetTerritoryId);
      if (territory === undefined) {
        throw new SalesTargetInvalidError(`territory ${input.targetTerritoryId} does not exist in this tenant`);
      }
    }
    const row = await store.insertTarget(input);
    await this.audit.record({
      action: "sales.target.created",
      entityType: "sales_target",
      entityId: row.id,
      actorId: input.actorId ?? undefined,
      after: {
        targetKind: row.targetKind,
        periodYear: row.periodYear,
        periodMonth: row.periodMonth,
        amount: row.amount,
      },
    });
    return row;
  }

  async find(id: string): Promise<store.SalesTargetRow> {
    const row = await store.findTargetById(id);
    if (row === undefined) throw new SalesTargetNotFoundError(id);
    return row;
  }

  async list(filter: { year?: number; month?: number; limit: number }): Promise<store.SalesTargetRow[]> {
    return store.listTargets(filter);
  }

  async update(
    id: string,
    patch: { amount?: string; note?: string | null; noteAr?: string | null },
    actorId: string | null,
  ): Promise<store.SalesTargetRow> {
    const before = await this.find(id);
    if (patch.amount !== undefined) {
      const amount = Number(patch.amount);
      if (!Number.isFinite(amount) || amount < 0) {
        throw new SalesTargetInvalidError("the target amount must be a non-negative number");
      }
    }
    await store.patchTarget(id, patch);
    const after = await this.find(id);
    await this.audit.record({
      action: "sales.target.updated",
      entityType: "sales_target",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { amount: before.amount },
      after: { amount: after.amount },
    });
    return after;
  }

  async remove(id: string, actorId: string | null): Promise<void> {
    const before = await this.find(id);
    await store.deleteTarget(id);
    await this.audit.record({
      action: "sales.target.deleted",
      entityType: "sales_target",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { amount: before.amount, targetKind: before.targetKind },
    });
  }

  // -- THE VS-ACTUAL (the 057 dataset law — the executor is the ONLY path) --

  private async actualThroughDataset(
    filters: readonly BuilderFilter[],
  ): Promise<{ total: string; count: number }> {
    const query: BuilderQuery = {
      datasetId: "sales",
      dimensionIds: [],
      measureIds: ["net_total", "invoice_count"],
      filters: [
        // The POSTED floor: the invoiced totals read the posted invoices
        // only (the vs-actual law; drafts never count).
        { filterId: "status", operator: "eq", values: ["POSTED"] },
        ...filters,
      ],
      limit: 1,
    };
    const result = await executeDatasetQuery(query);
    const row = result.rows[0];
    const total = row?.m_net_total;
    const count = row?.m_invoice_count;
    return {
      total: typeof total === "string" ? total : "0",
      count: typeof count === "number" ? count : Number(count ?? 0),
    };
  }

  private vsActualRow(
    target: SalesTargetRow,
    actual: { total: string; count: number } | null,
    naReason: string | null,
    drillRoute: string | null,
  ): TargetVsActualRow {
    const targetAmount = Number(target.amount);
    let achievementPercent: string | null = null;
    if (actual !== null && targetAmount > 0) {
      const ratio = (Number(actual.total) / targetAmount) * 100;
      achievementPercent = `${ratio.toFixed(2)}`;
    }
    return {
      targetId: target.id,
      targetKind: target.targetKind,
      targetUserId: target.targetUserId,
      targetTerritoryId: target.targetTerritoryId,
      teamLabel: target.teamLabel,
      periodYear: target.periodYear,
      periodMonth: target.periodMonth,
      amount: target.amount,
      currencyCode: target.currencyCode,
      actualAmount: actual === null ? null : actual.total,
      actualInvoiceCount: actual === null ? null : actual.count,
      achievementPercent,
      naReason,
      drillRoute,
    };
  }

  /**
   * The vs-actual read for the period's targets: each row pairs the
   * registered target with its actual through the governed dataset (the
   * POSTED invoices inside the period window on the target's axis).
   */
  async vsActual(filter: { year: number; month?: number; limit: number }): Promise<TargetVsActualRow[]> {
    const targets = await store.listTargets({
      year: filter.year,
      month: filter.month,
      limit: filter.limit,
    });
    const rows: TargetVsActualRow[] = [];
    for (const target of targets) {
      const month = filter.month === undefined ? target.periodMonth : filter.month;
      const bounds = monthBounds(target.periodYear, month);
      if (target.targetKind === "REP" && target.targetUserId !== null) {
        // THE REP-LANE BRIDGE (the D-05 reconciliation — the registers'
        // one shared identity field, the EMAIL; the store's own
        // disclosure): an unresolved user renders the honest N/A row,
        // never a fabricated attribution.
        const email = await store.findUserEmailById(target.targetUserId);
        const repId = email === null ? null : await store.findActiveRepIdByEmail(email);
        if (repId === null) {
          rows.push(
            this.vsActualRow(target, null, "REP_LANE_UNRESOLVED", null),
          );
          continue;
        }
        const actual = await this.actualThroughDataset([
          { filterId: "rep", operator: "eq", values: [repId] },
          { filterId: "date_from", operator: "gte", values: [bounds.from] },
          { filterId: "date_to", operator: "lte", values: [bounds.to] },
        ]);
        rows.push(
          this.vsActualRow(
            target,
            actual,
            null,
            `/sales/invoices?rep=${repId}`,
          ),
        );
        continue;
      }
      if (target.targetKind === "TERRITORY" && target.targetTerritoryId !== null) {
        const partnerIds = await territoryStore.territoryPartnerIds(
          target.targetTerritoryId,
          bounds.from,
          bounds.to,
        );
        if (partnerIds.length === 0) {
          // The honest zero (no assigned partners in the window — the
          // register's own state, not a dataset miss).
          rows.push(this.vsActualRow(target, { total: "0", count: 0 }, null, `/sales/territories`));
          continue;
        }
        const actual = await this.actualThroughDataset([
          { filterId: "customer", operator: "in", values: partnerIds },
          { filterId: "date_from", operator: "gte", values: [bounds.from] },
          { filterId: "date_to", operator: "lte", values: [bounds.to] },
        ]);
        rows.push(
          this.vsActualRow(
            target,
            actual,
            null,
            `/sales/territories?territory=${target.targetTerritoryId}`,
          ),
        );
        continue;
      }
      // THE TEAM AXIS — the honest N/A record (D-05's own letter).
      rows.push(
        this.vsActualRow(target, null, "TEAM_ACTUAL_UNAVAILABLE", null),
      );
    }
    return rows;
  }
}
