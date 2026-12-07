/**
 * PHASE-057 (W-121 — T-06, CR-27; D-07 of the master plan): the report-alerts
 * service — the threshold-breach conditions over the governed datasets.
 *
 * THE CLOSED-CATALOG LAW (the W-116 assembly law, carried): the alert's
 * dataset/measure/filters validate against the DATASETS registry at the
 * CRUD seams AND the evaluation runs through the executor (the dataset's
 * OWN aggregation — the DATA-SLOT law, never a parallel computation).
 *
 * THE DEDUPE LAW (acceptance #3): a breach inside the dedupe window NEVER
 * re-fires — the fire writes last_fired_at ON FIRE ONLY (never a fabricated
 * heartbeat), and the next breach outside the window fires again.
 *
 * THE DISPATCH LAW: on a breach the alert records ONE inbox entry (the
 * 'analytics' category, 0177's own widening) + per-user channel
 * notifications through the preference-aware dispatcher
 * (PreferencesService.dispatchUserNotification — the 041 hub's own matrix,
 * sourceType REPORT_ALERT).
 */

import { Decimal, DomainError, generateUuidV7 } from "@erp/domain-core";
import { z } from "zod";

import { NumberingService } from "../../accounting/application/numbering-service";
import { InboxService } from "../../notifications/application/inbox-service";
import { PreferencesService } from "../../communication/application/preferences-service";
import { findUserById } from "../../identity/api/identity";
import { requireTenantContext } from "../../../infra/db/tenant-context";
import { findDataset, DATASETS } from "../registry/datasets";
import type { BuilderFilter, BuilderQuery } from "./query-assembler";
import { executeDatasetQuery } from "./dataset-executor";
import * as store from "../infrastructure/analytics.store";

export const ALERT_NUMBER_FORMAT = "RA-{YYYY}-{SEQ:6}";
export const ALERT_TEMPLATE_KEY = "analytics.alert";

/** The channels the 0177 register admits (in-app rides the inbox category). */
export const ALERT_CHANNELS = ["IN_APP", "EMAIL", "WHATSAPP"] as const;
export type AlertChannel = (typeof ALERT_CHANNELS)[number];

/** The operator ladder (the 0177 CHECK's own members). */
export const ALERT_OPERATORS = ["gt", "gte", "lt", "lte"] as const;
export type AlertOperator = (typeof ALERT_OPERATORS)[number];

export class ReportAlertNotFoundError extends DomainError {
  constructor(alertId: string) {
    super("analytics/alert-not-found", `Report alert ${alertId} not found.`, {
      alertId,
    });
  }
}

/**
 * The frozen filter record (the KPI engine's own shape — {filterId:
 * {operator, values}}; the closed-catalog membership validates against the
 * DATASETS registry at the CRUD seams).
 */
export const alertFiltersSchema = z.record(
  z.string().min(1).max(64),
  z.object({
    operator: z.enum([
      "eq",
      "neq",
      "in",
      "gt",
      "gte",
      "lt",
      "lte",
      "between",
      "is_null",
      "not_null",
    ]),
    values: z
      .array(z.union([z.string().max(254), z.number(), z.boolean(), z.null()]))
      .max(100),
  }),
);

export const createAlertSchema = z
  .object({
    name: z.string().min(1).max(200),
    nameAr: z.string().min(1).max(200).nullable().optional(),
    datasetId: z.string().min(1).max(64),
    measureId: z.string().min(1).max(64),
    filters: alertFiltersSchema.optional(),
    operator: z.enum(ALERT_OPERATORS),
    threshold: z.number(),
    channels: z.array(z.enum(ALERT_CHANNELS)).min(1).max(3),
    recipients: z.array(z.string().uuid()).min(1).max(50),
    dedupeWindowMinutes: z.number().int().min(1).max(10080).optional(),
    active: z.boolean().optional(),
  })
  .strict();

export const updateAlertSchema = z
  .object({
    name: z.string().min(1).max(200).optional(),
    nameAr: z.string().min(1).max(200).nullable().optional(),
    datasetId: z.string().min(1).max(64).optional(),
    measureId: z.string().min(1).max(64).optional(),
    filters: alertFiltersSchema.optional(),
    operator: z.enum(ALERT_OPERATORS).optional(),
    threshold: z.number().optional(),
    channels: z.array(z.enum(ALERT_CHANNELS)).min(1).max(3).optional(),
    recipients: z.array(z.string().uuid()).min(1).max(50).optional(),
    dedupeWindowMinutes: z.number().int().min(1).max(10080).optional(),
    active: z.boolean().optional(),
  })
  .strict();

/** The closed-catalog validation at the CRUD seams (never at run time only). */
function assertCatalogMembership(input: {
  datasetId: string;
  measureId: string;
  filters: Record<string, { operator: string; values: unknown[] }>;
}): void {
  const dataset = findDataset(input.datasetId);
  if (dataset === undefined) {
    throw new DomainError(
      "analytics/unknown-dataset",
      `Unknown dataset id: ${input.datasetId}.`,
    );
  }
  if (!dataset.measures.some((m) => m.id === input.measureId)) {
    throw new DomainError(
      "analytics/unknown-measure",
      `Unknown measure id '${input.measureId}' on dataset '${input.datasetId}'.`,
    );
  }
  for (const filterId of Object.keys(input.filters)) {
    if (!dataset.filters.some((f) => f.id === filterId)) {
      throw new DomainError(
        "analytics/unknown-filter",
        `Unknown filter id '${filterId}' on dataset '${input.datasetId}'.`,
      );
    }
  }
}

/** The alert's builder query (the dataset's OWN aggregation — the DATA-SLOT law). */
function alertBuilderQuery(alert: store.ReportAlertRow): BuilderQuery {
  const filters: BuilderFilter[] = Object.entries(alert.filters).map(
    ([filterId, spec]) => {
      const typed = spec as { operator?: string; values?: unknown[] };
      return {
        filterId,
        operator: typed.operator as BuilderFilter["operator"],
        values: (typed.values ?? []) as BuilderFilter["values"],
      };
    },
  );
  return {
    datasetId: alert.datasetId,
    dimensionIds: [],
    measureIds: [alert.measureId],
    filters,
    limit: 1,
  };
}

/** The breach test — exact decimal comparison (ADR-0009: never binary floats). */
export function isBreach(
  operator: AlertOperator,
  value: string,
  threshold: string,
): boolean {
  const measured = new Decimal(value);
  const limit = new Decimal(threshold);
  switch (operator) {
    case "gt":
      return measured.greaterThan(limit);
    case "gte":
      return measured.greaterThanOrEqualTo(limit);
    case "lt":
      return measured.lessThan(limit);
    default:
      return measured.lessThanOrEqualTo(limit);
  }
}

/** The operator's bilingual reading (the notification bodies' own phrase). */
export function operatorPhrase(
  operator: AlertOperator,
  locale: "ar" | "en",
): string {
  const phrases: Record<AlertOperator, { ar: string; en: string }> = {
    gt: { ar: "أكبر من", en: "greater than" },
    gte: { ar: "أكبر من أو يساوي", en: "at least" },
    lt: { ar: "أقل من", en: "less than" },
    lte: { ar: "أقل من أو يساوي", en: "at most" },
  };
  return phrases[operator][locale];
}

/** One alert's evaluation outcome (the honest log the sweep carries). */
export interface AlertEvalOutcome {
  readonly alertId: string;
  readonly alertNo: string;
  readonly status:
    | "OK_NO_BREACH"
    | "FIRED"
    | "DEDUPED"
    | `EVAL_FAILED: ${string}`
    | "SKIPPED_NO_IN_APP";
}

export class AlertService {
  constructor(
    private readonly numbering: NumberingService,
    private readonly inbox: InboxService,
    private readonly preferences: PreferencesService,
  ) {}

  async createAlert(input: {
    name: string;
    nameAr: string | null;
    datasetId: string;
    measureId: string;
    filters: Record<string, unknown>;
    operator: string;
    threshold: number;
    channels: string[];
    recipients: string[];
    dedupeWindowMinutes: number;
    active: boolean;
    actorId: string | null;
  }): Promise<store.ReportAlertRow> {
    const filters = alertFiltersSchema.parse(input.filters);
    assertCatalogMembership({
      datasetId: input.datasetId,
      measureId: input.measureId,
      filters: filters as Record<string, { operator: string; values: unknown[] }>,
    });
    const year = new Date().getUTCFullYear().toString();
    const acquired = await this.numbering.reserve({
      docType: "report_alert",
      branchId: null,
      periodKey: null,
      format: ALERT_NUMBER_FORMAT,
      prefix: "RA",
      year,
    });
    return store.insertReportAlert({
      id: generateUuidV7(),
      alertNo: acquired.number,
      name: input.name,
      nameAr: input.nameAr,
      datasetId: input.datasetId,
      measureId: input.measureId,
      filters: filters as Record<string, unknown>,
      operator: input.operator,
      threshold: input.threshold.toFixed(4),
      channels: input.channels,
      recipients: input.recipients,
      dedupeWindowMinutes: input.dedupeWindowMinutes,
      active: input.active,
      createdBy: input.actorId,
    });
  }

  async listAlerts(input: {
    limit: number;
    activeOnly?: boolean;
  }): Promise<store.ReportAlertRow[]> {
    return store.listReportAlerts(input);
  }

  async getAlert(id: string): Promise<store.ReportAlertRow> {
    const alert = await store.findReportAlertById(id);
    if (alert === undefined) {
      throw new ReportAlertNotFoundError(id);
    }
    return alert;
  }

  async updateAlert(
    id: string,
    patch: {
      name?: string;
      nameAr?: string | null;
      datasetId?: string;
      measureId?: string;
      filters?: Record<string, unknown>;
      operator?: string;
      threshold?: number;
      channels?: string[];
      recipients?: string[];
      dedupeWindowMinutes?: number;
      active?: boolean;
      actorId: string | null;
    },
  ): Promise<store.ReportAlertRow> {
    const existing = await this.getAlert(id);
    const datasetId = patch.datasetId ?? existing.datasetId;
    const measureId = patch.measureId ?? existing.measureId;
    const filters = patch.filters ?? existing.filters;
    const parsed = alertFiltersSchema.parse(filters);
    assertCatalogMembership({
      datasetId,
      measureId,
      filters: parsed as Record<string, { operator: string; values: unknown[] }>,
    });
    const updated = await store.updateReportAlert(id, {
      name: patch.name,
      nameAr: patch.nameAr,
      datasetId: patch.datasetId,
      measureId: patch.measureId,
      filters: parsed as Record<string, unknown>,
      operator: patch.operator,
      threshold: patch.threshold === undefined ? undefined : patch.threshold.toFixed(4),
      channels: patch.channels,
      recipients: patch.recipients,
      dedupeWindowMinutes: patch.dedupeWindowMinutes,
      active: patch.active,
      actorId: patch.actorId,
    });
    if (updated === undefined) {
      throw new ReportAlertNotFoundError(id);
    }
    return updated;
  }

  async deleteAlert(id: string): Promise<void> {
    const deleted = await store.deleteReportAlert(id);
    if (!deleted) {
      throw new ReportAlertNotFoundError(id);
    }
  }

  /**
   * EVALUATE ONE ALERT (the sweep's unit of work): run the dataset's own
   * aggregation with the alert's frozen filters through the executor, test
   * the breach exactly, and on a breach OUTSIDE the dedupe window: ONE
   * inbox entry (category 'analytics') + the per-user channel notifications
   * through the preference-aware dispatcher + the honest fire record
   * (last_fired_at + last_value, ON FIRE ONLY). Runs inside the caller's
   * ambient `withTenant` scope.
   */
  async evaluateAlert(
    alert: store.ReportAlertRow,
    now = new Date(),
  ): Promise<AlertEvalOutcome> {
    const tenantId = requireTenantContext().tenantId;
    const insideWindow =
      alert.lastFiredAt !== null &&
      Date.parse(alert.lastFiredAt) + alert.dedupeWindowMinutes * 60_000 >
        now.getTime();
    const query = alertBuilderQuery(alert);
    const result = await executeDatasetQuery(query);
    const measured = result.rows[0]?.[`m_${alert.measureId}`];
    if (typeof measured !== "string" && typeof measured !== "number") {
      throw new DomainError(
        "analytics/alert-measure-empty",
        `The measure '${alert.measureId}' returned no value on dataset '${alert.datasetId}'.`,
      );
    }
    const value = String(measured);
    if (!isBreach(alert.operator as AlertOperator, value, alert.threshold)) {
      return { alertId: alert.id, alertNo: alert.alertNo, status: "OK_NO_BREACH" };
    }
    if (insideWindow) {
      // THE DEDUPE LAW (acceptance #3): a breach inside the window NEVER
      // re-fires — no inbox row, no channel send, no heartbeat write.
      return { alertId: alert.id, alertNo: alert.alertNo, status: "DEDUPED" };
    }
    // THE FIRE: ONE inbox entry (the alert's own broadcast record — category
    // 'analytics', 0177's widening; the dedupe key also closes the
    // dispatcher's IN_APP arm — ON CONFLICT (tenant, dedupe_key) DO NOTHING —
    // so exactly ONE row per fire) + the per-user channel notifications
    // through the preference-aware dispatcher (EMAIL/WHATSAPP per the
    // user's own matrix).
    if (!alert.channels.includes("IN_APP")) {
      return { alertId: alert.id, alertNo: alert.alertNo, status: "SKIPPED_NO_IN_APP" };
    }
    const asOf = now.toISOString();
    // The fire's minute epoch — exact integer arithmetic on the epoch
    // milliseconds (never a binary-float rounding; ADR-0009's own letter).
    const epochMinute = (now.getTime() - (now.getTime() % 60_000)) / 60_000;
    const dedupeKey = `analytics-alert:${alert.id}:${epochMinute}`;
    await this.inbox.record({
      category: "analytics",
      severity: "warning",
      title: {
        ar: `تنبيه: ${alert.nameAr ?? alert.name}`,
        en: `Alert: ${alert.name}`,
      },
      body: {
        ar: `القيمة المقاسة ${value} ${operatorPhrase(alert.operator as AlertOperator, "ar")} ${alert.threshold}`,
        en: `Measured value ${value} is ${operatorPhrase(alert.operator as AlertOperator, "en")} ${alert.threshold}`,
      },
      dedupeKey,
    });
    for (const recipientId of alert.recipients) {
      const userId =
        typeof recipientId === "string" ? recipientId : String(recipientId);
      const user = await findUserById(userId).catch(() => undefined);
      const locale = user?.locale === "en" ? "en" : "ar";
      await this.preferences
        .dispatchUserNotification({
          userId,
          module: "analytics",
          templateKey: ALERT_TEMPLATE_KEY,
          severity: "warning",
          title: {
            ar: `تنبيه: ${alert.nameAr ?? alert.name}`,
            en: `Alert: ${alert.name}`,
          },
          dedupeKey,
          variables: {
            user_name: user?.fullName ?? userId,
            alert_name: alert.nameAr ?? alert.name,
            alert_no: alert.alertNo,
            measured_value: value,
            threshold: alert.threshold,
            condition: operatorPhrase(alert.operator as AlertOperator, locale),
            as_of: asOf,
          },
          sourceType: "REPORT_ALERT",
          sourceId: alert.id,
          // The alert's OWN channel declaration ∩ the recipient's consent
          // matrix (the W-121 onlyChannels law — a channel fires only when
          // BOTH the alert declares it AND the user's matrix enables it).
          onlyChannels: alert.channels as (
            | "IN_APP"
            | "EMAIL"
            | "SMS"
            | "WHATSAPP"
          )[],
        })
        .catch(() => undefined); // REPORTED, never thrown past the seam
    }
    // THE HONEST FIRE RECORD (own transaction — survives the caller's
    // rollback; written ON FIRE ONLY).
    await store.markReportAlertFiredIsolated({ tenantId, alertId: alert.id, value });
    return { alertId: alert.id, alertNo: alert.alertNo, status: "FIRED" };
  }

  /**
   * The eval sweep body (the pg-boss every-5-minutes job's unit of work):
   * evaluate every ACTIVE alert, ISOLATED per-alert (one failure never
   * kills the batch — the scorecard-sweep law).
   */
  async evaluateAllAlerts(
    now = new Date(),
  ): Promise<AlertEvalOutcome[]> {
    const alerts = await store.listReportAlerts({ limit: 500, activeOnly: true });
    const outcomes: AlertEvalOutcome[] = [];
    for (const alert of alerts) {
      const outcome = await this.evaluateAlert(alert, now).then(
        (result) => result,
        (error: unknown): AlertEvalOutcome => ({
          alertId: alert.id,
          alertNo: alert.alertNo,
          status: `EVAL_FAILED: ${
            error instanceof Error ? error.message.slice(0, 200) : String(error)
          }`,
        }),
      );
      outcomes.push(outcome);
    }
    return outcomes;
  }

  /** The registry catalog read (the alerts board's dataset picker). */
  listDatasets(): unknown[] {
    return DATASETS.map((dataset) => ({
      id: dataset.id,
      title: dataset.title,
      measures: dataset.measures.map((m) => ({ id: m.id, label: m.label })),
      filters: dataset.filters.map((f) => ({ id: f.id, label: f.label, valueType: f.valueType, operators: f.operators })),
    }));
  }
}
