/**
 * PHASE-057 (W-124 — T-09, CR-27; D-16 of the master plan): the
 * self-service dashboards' service — the widget-grid layouts' save/
 * resolve/read plane + the KPI tiles' honest reads + the report widgets'
 * runs.
 *
 * THE LAWS:
 *
 * 1. THE CLOSED-CATALOG LAW (the W-116 assembly law carried): every
 *    widget's ref validates at the SAVE seam — a report widget's
 *    reportId must resolve on report_definitions; a KPI tile's kpiId
 *    must resolve on kpi_definitions. Unknown refs fail typed; a stale
 *    widget definition (deleted between saves) fails the same way.
 * 2. THE RESOLUTION ORDER (the 0176 §4 law): the user's own layout, else
 *    the role template's, else the EMPTY grid — each resolution carries
 *    its own axis (USER | ROLE | EMPTY), never a silent fallback.
 * 3. THE HONEST TILE LAW (acceptance #4's face): the tile renders the
 *    LATEST MATERIALIZED SNAPSHOT — the sweep's own record; a KPI with
 *    no snapshot renders the honest EMPTY status, a FAILED snapshot
 *    renders its readable error detail — NEVER a fabricated zero.
 * 4. THE WIDGET RUN (the DATA-SLOT law): a report widget runs through
 *    the SAME BuilderService.runDefinition the builder board rides (the
 *    run ledger row report_key = builder:{id} + the executor's whitelisted
 *    assembly + the OA-06 budget) — the dashboard never re-implements
 *    execution.
 */

import { generateUuidV7, DomainError } from "@erp/domain-core";
import { z } from "zod";

import * as store from "../infrastructure/analytics.store";
import type { BuilderRunResult, BuilderService } from "./builder-service";
import type { KpiService } from "./kpi-service";

const UUID = z.string().uuid();

/** A report widget — bound to a saved definition, placed on the 12-col grid. */
const reportWidgetSchema = z
  .object({
    type: z.literal("report"),
    reportId: UUID,
    w: z.number().int().min(1).max(12),
    x: z.number().int().min(0).max(11),
    y: z.number().int().min(0),
  })
  .strict();

/** A KPI tile — bound to a KPI definition, placed on the same grid. */
const kpiWidgetSchema = z
  .object({
    type: z.literal("kpi"),
    kpiId: UUID,
    w: z.number().int().min(1).max(12),
    x: z.number().int().min(0).max(11),
    y: z.number().int().min(0),
  })
  .strict();

export const dashboardWidgetSchema = z.union([reportWidgetSchema, kpiWidgetSchema]);

export const saveLayoutSchema = z
  .object({
    name: z.string().min(1).max(120),
    widgets: z.array(dashboardWidgetSchema).max(24),
  })
  .strict();

export const ROLE_KEY_SHAPE = /^[a-z][a-z0-9_]{1,63}$/;

export class UnknownDashboardWidgetError extends DomainError {
  constructor(refKind: "report" | "kpi", refId: string) {
    super(
      "analytics/unknown-dashboard-widget",
      `The dashboard widget's ${refKind} ref '${refId}' does not resolve on the register (the closed-catalog law — the deleted-definition class).`,
      { refKind, refId },
    );
  }
}

export class InvalidRoleKeyError extends DomainError {
  constructor(roleKey: string) {
    super(
      "analytics/invalid-role-key",
      `The role key '${roleKey}' does not match the axis shape (^[a-z][a-z0-9_]{1,63}$ — the 0176 CHECK floor).`,
      { roleKey },
    );
  }
}

/** The resolved layout — the axis carries the resolution's own truth. */
export interface ResolvedDashboardLayout {
  axis: "USER" | "ROLE" | "EMPTY";
  name: string | null;
  widgets: readonly unknown[];
}

export class DashboardService {
  constructor(
    private readonly builder: BuilderService,
    private readonly kpis: KpiService,
  ) {}

  /**
   * THE RESOLUTION ORDER (the 0176 §4 law): the user's own layout, else
   * the role template's, else the empty grid — the axis names the source,
   * never a silent fallback.
   */
  async resolveLayout(
    userId: string,
    roleKey: string | null,
  ): Promise<ResolvedDashboardLayout> {
    const own = await store.findUserDashboardLayout(userId);
    if (own !== undefined) {
      return { axis: "USER", name: own.name, widgets: own.widgets };
    }
    if (roleKey !== null) {
      const role = await store.findRoleDashboardLayout(roleKey);
      if (role !== undefined) {
        return { axis: "ROLE", name: role.name, widgets: role.widgets };
      }
    }
    return { axis: "EMPTY", name: null, widgets: [] };
  }

  /**
   * The closed-catalog validation at the save seam — every widget's ref
   * must resolve on its register (the W-116 assembly law carried).
   */
  async assertWidgetsResolve(widgets: readonly unknown[]): Promise<void> {
    const parsed = widgets.map((widget) => dashboardWidgetSchema.parse(widget));
    for (const widget of parsed) {
      if (widget.type === "report") {
        const definition = await store.findDefinitionById(widget.reportId);
        if (definition === undefined) {
          throw new UnknownDashboardWidgetError("report", widget.reportId);
        }
      } else {
        const kpi = await store.findKpiById(widget.kpiId);
        if (kpi === undefined) {
          throw new UnknownDashboardWidgetError("kpi", widget.kpiId);
        }
      }
    }
  }

  /** Save the user's OWN layout (the idempotent upsert + version bump). */
  async saveUserLayout(input: {
    userId: string;
    name: string;
    widgets: readonly unknown[];
    actorId: string | null;
  }): Promise<store.DashboardLayoutRow> {
    await this.assertWidgetsResolve(input.widgets);
    return store.upsertUserDashboardLayout({
      id: generateUuidV7(),
      userId: input.userId,
      name: input.name,
      widgets: [...input.widgets],
      actorId: input.actorId,
    });
  }

  /** Clear the user's own layout (the resolution falls back to the role). */
  async clearUserLayout(userId: string): Promise<boolean> {
    return store.deleteUserDashboardLayout(userId);
  }

  /** Author the ROLE template (the new users' resolution source). */
  async saveRoleLayout(input: {
    roleKey: string;
    name: string;
    widgets: readonly unknown[];
    actorId: string | null;
  }): Promise<store.DashboardLayoutRow> {
    if (!ROLE_KEY_SHAPE.test(input.roleKey)) {
      throw new InvalidRoleKeyError(input.roleKey);
    }
    await this.assertWidgetsResolve(input.widgets);
    return store.upsertRoleDashboardLayout({
      id: generateUuidV7(),
      roleKey: input.roleKey,
      name: input.name,
      widgets: [...input.widgets],
      actorId: input.actorId,
    });
  }

  async getRoleLayout(
    roleKey: string,
  ): Promise<store.DashboardLayoutRow | undefined> {
    if (!ROLE_KEY_SHAPE.test(roleKey)) {
      throw new InvalidRoleKeyError(roleKey);
    }
    return store.findRoleDashboardLayout(roleKey);
  }

  async clearRoleLayout(roleKey: string): Promise<boolean> {
    if (!ROLE_KEY_SHAPE.test(roleKey)) {
      throw new InvalidRoleKeyError(roleKey);
    }
    return store.deleteRoleDashboardLayout(roleKey);
  }

  /**
   * THE HONEST TILE READ (acceptance #4's face): the LATEST materialized
   * snapshot + the ascending trend — the sweep's own records, never a
   * live recomputation (the tiles are reads over the snapshot register).
   */
  async kpiTile(kpiId: string): Promise<{
    kpi: store.KpiDefinitionRow;
    current: store.KpiSnapshotRow | null;
    trend: readonly store.KpiSnapshotRow[];
  }> {
    const { kpi, snapshots } = await this.kpis.kpiSeries(kpiId, 30);
    const current = snapshots.length > 0 ? snapshots[snapshots.length - 1]! : null;
    return { kpi, current, trend: snapshots };
  }

  /**
   * THE WIDGET RUN (the DATA-SLOT law): the report widget rides the SAME
   * runDefinition the builder board rides (the run ledger row + the
   * whitelisted executor) — the dashboard never re-implements execution.
   */
  async runWidgetReport(
    reportId: string,
    requestedBy: string | null,
  ): Promise<BuilderRunResult> {
    return this.builder.runDefinition(reportId, { requestedBy });
  }

  /**
   * The palette catalog (the dashboards' OWN read — the viewer tier):
   * the saved report definitions (id/name/chartType) + the KPI
   * definitions (id/name/key) the widget picker lists.
   */
  async catalog(): Promise<{
    reports: Array<{
      id: string;
      definitionNo: string;
      name: string;
      nameAr: string | null;
      chartType: string;
    }>;
    kpis: Array<{
      id: string;
      kpiNo: string;
      key: string;
      name: string;
      nameAr: string | null;
    }>;
  }> {
    const [reports, kpis] = await Promise.all([
      store.listDefinitions({ limit: 200 }),
      store.listKpiDefinitions({ limit: 200 }),
    ]);
    return {
      reports: reports.map((row) => ({
        id: row.id,
        definitionNo: row.definitionNo,
        name: row.name,
        nameAr: row.nameAr,
        chartType: row.chartType,
      })),
      kpis: kpis.map((row) => ({
        id: row.id,
        kpiNo: row.kpiNo,
        key: row.key,
        name: row.name,
        nameAr: row.nameAr,
      })),
    };
  }
}
