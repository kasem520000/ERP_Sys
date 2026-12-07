/**
 * PHASE-057 (W-120 — T-05, CR-27; D-06 of the master plan): the scheduled
 * delivery service — THE F-7 CLOSURE. A `report_schedules` row fires on
 * its cron axis: the builder report runs through the executor (the run row
 * linked to its schedule in the SHARED report_runs ledger — D-04/D-05),
 * the artifact renders through the reporting module's OWN renderers
 * (CSV/XLSX/PDF), stores through the files module with a signed URL, and
 * delivers per recipient per channel through the PHASE-041 OutboxService
 * (sourceType REPORT_SCHEDULE — render-then-enqueue: the caller resolves
 * template + locale BEFORE the call; the outbox owns the retry ladder
 * 1→5→25min). The per-recipient dispatch lands in report_runs.delivery —
 * the F-7 closure's own evidence ledger.
 *
 * THE ATTACHMENT HONESTY (the phase doc §7's own mitigation): the 041
 * outbox is text/plain single-part — the delivery body carries the signed
 * artifact URL + the summary; the per-channel capability flags on the
 * schedule record what each channel's body carried, and the fallback is
 * RECORDED in the delivery log.
 *
 * THE CRON AXIS (D-21): cron-parser (the direct dependency, the 056
 * decimal.js precedent) validates the 5-field expression at the CRUD
 * seams (a malformed expression is refused there, never stored) and
 * computes the next occurrence in the schedule's IANA timezone.
 */

import { generateUuidV7, DomainError } from "@erp/domain-core";
import { createHash } from "node:crypto";
import { parseExpression } from "cron-parser";
import { z } from "zod";

import { NumberingService } from "../../accounting/application/numbering-service";
import { TemplateService } from "../../communication/application/template-service";
import { OutboxService } from "../../communication/application/outbox/outbox-service";
import type { OutboundChannel } from "../../communication/domain/channel-port";
import { FilesService } from "../../files/api/files";
import { findUserById } from "../../identity/api/identity";
import { requireTenantContext } from "../../../infra/db/tenant-context";
import { BuilderService } from "./builder-service";
import type { BuilderFilter } from "./query-assembler";
import {
  builderResultToEnvelope,
  renderScheduleArtifact,
  SCHEDULE_ARTIFACT_CONTENT_TYPES,
  type ScheduleArtifactFormat,
} from "./schedule-artifact";
import * as store from "../infrastructure/analytics.store";

export const SCHEDULE_NUMBER_FORMAT = "SC-{YYYY}-{SEQ:6}";
export const SCHEDULE_TEMPLATE_KEY = "analytics.schedule";

/** The channels the 0177 register admits (the 041 hub's delivery pair). */
export const SCHEDULE_CHANNELS = ["EMAIL", "WHATSAPP"] as const;
export type ScheduleChannel = (typeof SCHEDULE_CHANNELS)[number];

export class ScheduleNotFoundError extends DomainError {
  constructor(scheduleId: string) {
    super("analytics/schedule-not-found", `Report schedule ${scheduleId} not found.`, {
      scheduleId,
    });
  }
}

export class ScheduleCronInvalidError extends DomainError {
  constructor(cronExpr: string, reason: string) {
    super(
      "analytics/schedule-cron-invalid",
      `The cron expression '${cronExpr}' is invalid: ${reason}`,
      { cronExpr, reason },
    );
  }
}

export class ScheduleTimezoneInvalidError extends DomainError {
  constructor(timezone: string) {
    super(
      "analytics/schedule-timezone-invalid",
      `The timezone '${timezone}' is not a valid IANA zone.`,
      { timezone },
    );
  }
}

const channelSchema = z.enum(SCHEDULE_CHANNELS);

/** The frozen parameter snapshot — the structured picks ONLY (never SQL). */
export const scheduleParamsSchema = z
  .object({
    filters: z
      .array(
        z.object({
          filterId: z.string().min(1).max(64),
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
      )
      .max(24)
      .optional(),
    limit: z.number().int().min(1).max(10_000).optional(),
  })
  .strict();

export const createScheduleSchema = z
  .object({
    name: z.string().min(1).max(200),
    nameAr: z.string().min(1).max(200).nullable().optional(),
    definitionId: z.string().uuid(),
    cronExpr: z.string().min(9).max(120),
    timezone: z.string().min(3).max(64).optional(),
    channels: z.array(channelSchema).min(1).max(2),
    emailBodyUrl: z.boolean().optional(),
    whatsappBodyUrl: z.boolean().optional(),
    recipients: z.array(z.string().uuid()).min(1).max(50),
    paramSnapshot: scheduleParamsSchema.optional(),
    format: z.enum(["csv", "xlsx", "pdf"]).optional(),
    locale: z.enum(["ar", "en"]).optional(),
    active: z.boolean().optional(),
  })
  .strict();

export const updateScheduleSchema = z
  .object({
    name: z.string().min(1).max(200).optional(),
    nameAr: z.string().min(1).max(200).nullable().optional(),
    cronExpr: z.string().min(9).max(120).optional(),
    timezone: z.string().min(3).max(64).optional(),
    channels: z.array(channelSchema).min(1).max(2).optional(),
    emailBodyUrl: z.boolean().optional(),
    whatsappBodyUrl: z.boolean().optional(),
    recipients: z.array(z.string().uuid()).min(1).max(50).optional(),
    paramSnapshot: scheduleParamsSchema.optional(),
    format: z.enum(["csv", "xlsx", "pdf"]).optional(),
    locale: z.enum(["ar", "en"]).optional(),
    active: z.boolean().optional(),
  })
  .strict();

/** The cron validation (the D-21 law — malformed never stored). */
export function assertValidCron(cronExpr: string): void {
  try {
    parseExpression(cronExpr, { tz: "UTC" });
  } catch (error) {
    throw new ScheduleCronInvalidError(
      cronExpr,
      error instanceof Error ? error.message : String(error),
    );
  }
}

/** The IANA timezone validation (Intl's own resolver — never a regex). */
export function assertValidTimezone(timezone: string): void {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone }).format();
  } catch {
    throw new ScheduleTimezoneInvalidError(timezone);
  }
}

/** The next occurrence of the cron axis in its timezone (ISO-8601 UTC). */
export function nextRunOf(cronExpr: string, timezone: string, from: Date): string {
  try {
    const interval = parseExpression(cronExpr, {
      tz: timezone,
      currentDate: from,
    });
    return interval.next().toISOString();
  } catch (error) {
    throw new ScheduleCronInvalidError(
      cronExpr,
      error instanceof Error ? error.message : String(error),
    );
  }
}

/** One per-recipient dispatch entry in the delivery evidence ledger. */
export interface DeliveryRecipientRecord {
  readonly userId: string;
  readonly channel: string;
  readonly outboundId: string | null;
  readonly status: "QUEUED" | "SKIPPED_NO_ADDRESS" | "ENQUEUE_FAILED";
  readonly bodyUrl: boolean;
  readonly sentAt: string | null;
  readonly error: string | null;
}

export interface ScheduleFireResult {
  readonly scheduleId: string;
  readonly runId: string;
  readonly status: "SUCCEEDED" | "FAILED";
  readonly delivery: {
    artifact: { format: string; key: string; sha256: string; bytes: number };
    recipients: readonly DeliveryRecipientRecord[];
  } | null;
}

export class ScheduleService {
  constructor(
    private readonly numbering: NumberingService,
    private readonly builder: BuilderService,
    private readonly templates: TemplateService,
    private readonly outbox: OutboxService,
    private readonly files: FilesService,
  ) {}

  async createSchedule(input: {
    name: string;
    nameAr: string | null;
    definitionId: string;
    cronExpr: string;
    timezone: string;
    channels: string[];
    emailBodyUrl: boolean;
    whatsappBodyUrl: boolean;
    recipients: string[];
    paramSnapshot: Record<string, unknown>;
    format: string;
    locale: string;
    active: boolean;
    actorId: string | null;
  }): Promise<store.ScheduleRow> {
    // The definition must exist (the schedule's frozen report).
    await this.builder.getDefinition(input.definitionId);
    assertValidCron(input.cronExpr);
    assertValidTimezone(input.timezone);
    scheduleParamsSchema.parse(input.paramSnapshot);
    const nextRunAt = nextRunOf(input.cronExpr, input.timezone, new Date());
    const year = new Date().getUTCFullYear().toString();
    const acquired = await this.numbering.reserve({
      docType: "report_schedule",
      branchId: null,
      periodKey: null,
      format: SCHEDULE_NUMBER_FORMAT,
      prefix: "SC",
      year,
    });
    return store.insertSchedule({
      id: generateUuidV7(),
      scheduleNo: acquired.number,
      name: input.name,
      nameAr: input.nameAr,
      definitionId: input.definitionId,
      cronExpr: input.cronExpr,
      timezone: input.timezone,
      channels: input.channels,
      emailBodyUrl: input.emailBodyUrl,
      whatsappBodyUrl: input.whatsappBodyUrl,
      recipients: input.recipients,
      paramSnapshot: input.paramSnapshot,
      format: input.format,
      locale: input.locale,
      active: input.active,
      nextRunAt,
      createdBy: input.actorId,
    });
  }

  async listSchedules(input: {
    definitionId?: string;
    limit: number;
  }): Promise<store.ScheduleRow[]> {
    return store.listSchedules(input);
  }

  async getSchedule(id: string): Promise<store.ScheduleRow> {
    const schedule = await store.findScheduleById(id);
    if (schedule === undefined) {
      throw new ScheduleNotFoundError(id);
    }
    return schedule;
  }

  async updateSchedule(
    id: string,
    patch: {
      name?: string;
      nameAr?: string | null;
      cronExpr?: string;
      timezone?: string;
      channels?: string[];
      emailBodyUrl?: boolean;
      whatsappBodyUrl?: boolean;
      recipients?: string[];
      paramSnapshot?: Record<string, unknown>;
      format?: string;
      locale?: string;
      active?: boolean;
      actorId: string | null;
    },
  ): Promise<store.ScheduleRow> {
    const existing = await this.getSchedule(id);
    if (patch.cronExpr !== undefined) {
      assertValidCron(patch.cronExpr);
    }
    const timezone = patch.timezone ?? existing.timezone;
    if (patch.timezone !== undefined) {
      assertValidTimezone(timezone);
    }
    if (patch.paramSnapshot !== undefined) {
      scheduleParamsSchema.parse(patch.paramSnapshot);
    }
    // The cron axis re-arms from NOW whenever the expression or the zone
    // changes (the honest re-arm: the next occurrence is recomputed at the
    // update seam, never carried stale).
    const cronExpr = patch.cronExpr ?? existing.cronExpr;
    const rearm =
      patch.cronExpr !== undefined || patch.timezone !== undefined;
    const updated = await store.updateSchedule(id, {
      name: patch.name,
      nameAr: patch.nameAr,
      cronExpr: patch.cronExpr,
      timezone: patch.timezone,
      channels: patch.channels,
      emailBodyUrl: patch.emailBodyUrl,
      whatsappBodyUrl: patch.whatsappBodyUrl,
      recipients: patch.recipients,
      paramSnapshot: patch.paramSnapshot,
      format: patch.format,
      locale: patch.locale,
      active: patch.active,
      nextRunAt: rearm ? nextRunOf(cronExpr, timezone, new Date()) : undefined,
      actorId: patch.actorId,
    });
    if (updated === undefined) {
      throw new ScheduleNotFoundError(id);
    }
    return updated;
  }

  async deleteSchedule(id: string): Promise<void> {
    const deleted = await store.deleteSchedule(id);
    if (!deleted) {
      throw new ScheduleNotFoundError(id);
    }
  }

  /**
   * FIRE ONE SCHEDULE (the sweep's unit of work; the manual trigger rides
   * the same path — the demo-of-record's own seam): run → render → store
   * → signed URL → per-recipient channel dispatch through the 041 ports →
   * the delivery evidence on the run row → the honest last-status mark.
   * Runs inside the caller's ambient `withTenant` scope.
   */
  async fireSchedule(
    schedule: store.ScheduleRow,
    now = new Date(),
  ): Promise<ScheduleFireResult> {
    const tenantId = requireTenantContext().tenantId;
    const params = scheduleParamsSchema.parse(schedule.paramSnapshot);
    // 1. THE RUN (the shared ledger row, linked to its schedule — D-04/D-05;
    //    the own-transaction discipline inside runDefinition keeps the
    //    honest failure record alive).
    const run = await this.builder.runDefinition(schedule.definitionId, {
      filters: params.filters as BuilderFilter[] | undefined,
      limit: params.limit,
      requestedBy: null,
      scheduleId: schedule.id,
    });

    // 2. THE ARTIFACT (the reporting module's own renderers — the plan's
    //    letter; the envelope is a pure projection of the builder result).
    const computedAt = now.toISOString();
    const format = schedule.format as ScheduleArtifactFormat;
    const envelope = builderResultToEnvelope({
      result: run.result,
      reportKey: `builder:${schedule.definitionId}`,
      runId: run.runId,
      locale: schedule.locale === "en" ? "en" : "ar",
      computedAt,
    });
    const buffer = await renderScheduleArtifact(envelope, format);
    const sha256 = createHash("sha256").update(buffer).digest("hex");
    const filename = `schedule-${schedule.scheduleNo}-${run.runId}.${format}`;
    const { key } = await this.files.writeObject(
      tenantId,
      filename,
      buffer,
      SCHEDULE_ARTIFACT_CONTENT_TYPES[format],
    );
    const url = await this.files.issueDownloadUrl(tenantId, key);

    // 3. THE DISPATCH (render-then-enqueue per recipient × channel — the
    //    041 port's law; the outbox owns the retries; failures REPORTED,
    //    never thrown past the seam).
    const records: DeliveryRecipientRecord[] = [];
    for (const channel of schedule.channels as OutboundChannel[]) {
      const bodyUrlFlag =
        channel === "EMAIL" ? schedule.emailBodyUrl : schedule.whatsappBodyUrl;
      for (const recipientId of schedule.recipients) {
        const userId =
          typeof recipientId === "string" ? recipientId : String(recipientId);
        const user = await findUserById(userId).catch(() => undefined);
        if (user === undefined) {
          records.push({
            userId,
            channel,
            outboundId: null,
            status: "SKIPPED_NO_ADDRESS",
            bodyUrl: bodyUrlFlag,
            sentAt: null,
            error: "the recipient user no longer resolves",
          });
          continue;
        }
        const address =
          channel === "EMAIL" ? user.email : user.phone === null ? null : user.phone;
        if (address === null || address.length === 0) {
          records.push({
            userId,
            channel,
            outboundId: null,
            status: "SKIPPED_NO_ADDRESS",
            bodyUrl: bodyUrlFlag,
            sentAt: null,
            error:
              channel === "EMAIL"
                ? "the recipient user carries no email address"
                : "the recipient user carries no phone number",
          });
          continue;
        }
        try {
          const rendered = await this.templates.render(
            SCHEDULE_TEMPLATE_KEY,
            channel,
            schedule.locale === "en" ? "en" : "ar",
            {
              recipient_name: user.fullName,
              report_name:
                schedule.locale === "en" || schedule.nameAr === null
                  ? schedule.name
                  : schedule.nameAr,
              schedule_no: schedule.scheduleNo,
              artifact_url: bodyUrlFlag
                ? url
                : schedule.locale === "en"
                  ? "(available on the ERP platform)"
                  : "(متاح عبر منصة ERP)",
              row_count: String(run.result.rowCount),
              computed_at: computedAt,
            },
          );
          const { id: outboundId } = await this.outbox.enqueue({
            channel,
            recipient: address,
            locale: schedule.locale === "en" ? "en" : "ar",
            templateKey: SCHEDULE_TEMPLATE_KEY,
            module: "analytics",
            subject: rendered.subject ?? null,
            body: rendered.body,
            recipientUserId: userId,
            sourceType: "REPORT_SCHEDULE",
            sourceId: schedule.id,
            whatsappTemplateName: channel === "WHATSAPP" ? SCHEDULE_TEMPLATE_KEY : null,
            whatsappTemplateParams: rendered.whatsappParams ?? null,
          });
          records.push({
            userId,
            channel,
            outboundId,
            status: "QUEUED",
            bodyUrl: bodyUrlFlag,
            sentAt: null,
            error: null,
          });
        } catch (error) {
          // REPORTED, never thrown past the seam: the dispatch failure is
          // the delivery record's own row — the other recipients still go.
          records.push({
            userId,
            channel,
            outboundId: null,
            status: "ENQUEUE_FAILED",
            bodyUrl: bodyUrlFlag,
            sentAt: null,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
    }

    // 4. THE EVIDENCE (the F-7 closure's own ledger — committed in its own
    //    transaction, surviving any caller's rollback).
    const delivery = {
      artifact: {
        format,
        key,
        sha256,
        bytes: buffer.byteLength,
      },
      url,
      recipients: records,
      firedAt: computedAt,
    };
    await store.storeRunDeliveryIsolated({ tenantId, runId: run.runId, delivery });
    await store.markScheduleRunIsolated({
      tenantId,
      scheduleId: schedule.id,
      status: "OK",
      error: null,
    });
    return {
      scheduleId: schedule.id,
      runId: run.runId,
      status: "SUCCEEDED",
      delivery: {
        artifact: delivery.artifact,
        recipients: records,
      },
    };
  }

  /**
   * The sweep body (the pg-boss minute job's unit of work — per ACTIVE
   * tenant, entitlement-gated, claimed under FOR UPDATE SKIP LOCKED):
   * fire every due schedule, ISOLATED per-schedule (one failure never
   * kills the batch — the honest FAILED mark carries the readable error).
   */
  async runDueSchedules(
    tenantId: string,
    now = new Date(),
    limit = 25,
  ): Promise<
    Array<{ scheduleId: string; scheduleNo: string; status: string }>
  > {
    // THE QUARANTINE LAW (defense-in-depth on the cron axis): a stored
    // expression that no longer parses (registry drift, never reachable
    // through the CRUD seams) is quarantined +24h at the claim so a
    // poisoned row can never hot-loop the sweep — and marked FAILED with
    // the readable error (the honest record, never a silent skip).
    const quarantined: Array<{ id: string; error: string }> = [];
    const claimed = await store.claimDueSchedules({
      tenantId,
      limit,
      now,
      nextRunOf: (row) => {
        try {
          return nextRunOf(row.cronExpr, row.timezone, now);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          quarantined.push({ id: row.id, error: message });
          return new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
        }
      },
    });
    const outcomes: Array<{ scheduleId: string; scheduleNo: string; status: string }> = [];
    for (const quarantine of quarantined) {
      await store.markScheduleRunIsolated({
        tenantId,
        scheduleId: quarantine.id,
        status: "FAILED",
        error: `the cron expression no longer parses: ${quarantine.error}`,
      });
    }
    for (const schedule of claimed) {
      const outcome = await this.fireSchedule(schedule, now).then(
        (result): { scheduleId: string; scheduleNo: string; status: string } => ({
          scheduleId: schedule.id,
          scheduleNo: schedule.scheduleNo,
          status: result.status,
        }),
        async (error: unknown): Promise<{
          scheduleId: string;
          scheduleNo: string;
          status: string;
        }> => {
          const message = error instanceof Error ? error.message : String(error);
          await store.markScheduleRunIsolated({
            tenantId,
            scheduleId: schedule.id,
            status: "FAILED",
            error: message.slice(0, 1000),
          });
          return {
            scheduleId: schedule.id,
            scheduleNo: schedule.scheduleNo,
            status: `FAILED: ${message.slice(0, 200)}`,
          };
        },
      );
      outcomes.push(outcome);
    }
    return outcomes;
  }
}
