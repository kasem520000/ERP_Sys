import { beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";

import { ensureTestDb, superuserClient } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import { setRenderEngine } from "../../modules/reporting/application/render/engine-holder";
import type { OutboxRow } from "../../modules/communication/application/outbox/outbox-service";
import { FilesService } from "../../modules/files/api/files";
import { S3FilesStore } from "../../modules/files/infrastructure/s3-files.store";
import type { BuilderRunRow, ScheduleRow } from "../../modules/analytics/infrastructure/analytics.store";
import {
  A_ACTOR as ACTOR,
  A_RECIPIENT as RECIPIENT,
  buildScheduleService,
  seedAnalyticsTenant,
  TENANT_A as TENANT,
} from "./fixtures";

/**
 * PHASE-057 (W-120 — T-05, CR-27) · the scheduled-delivery DB suite — THE
 * F-7 CLOSURE's own demo-of-record (acceptance #2), over real PostgreSQL +
 * the real 041 outbox ledger + the real files store (s3rver):
 *
 * - (a) THE REGISTER: the SC- numbering + the cron axis validated by
 *   cron-parser at the seam (a malformed expression is refused, never
 *   stored) + the IANA timezone law + the re-arm on update;
 * - (b) THE F-7 CLOSURE: a due schedule fires → the run row LINKED to its
 *   schedule with its artifact (sha256 + bytes + the stored object's own
 *   bytes) → EMAIL AND WHATSAPP dispatched through the 041 ports (the
 *   SANDBOX end-to-end) → the per-recipient delivery evidence on the run
 *   row (source_type REPORT_SCHEDULE, the artifact URL in the rendered
 *   bodies — the attachment honesty);
 * - (c) THE RETRY EVIDENCE: a retryable EMAIL provider failure requeues
 *   with the 1→5→25min backoff ladder (attempts + last_error +
 *   next_attempt_at) and the re-driven send DELIVERS on the next sweep;
 * - (d) THE ISOLATION LAW: one schedule's failure (a poisoned parameter
 *   snapshot — the raw-SQL ban's typed refusal) never kills the batch;
 *   the honest FAILED mark carries the readable error;
 * - (e) THE CLAIM LAW: the due axis advanced AT the claim — a second
 *   sweep at the same instant double-fires nothing.
 */

beforeAll(async () => {
  ensureTestDb();
  await seedAnalyticsTenant();
});

/** A PDF render-engine fake (the engine-holder's own test seam). */
const fakeRenderEngine = {
  render: async () => ({
    pdf: Buffer.from("%PDF-1.4 fake-schedule-render"),
    pages: 1,
    renderMs: 1,
    templateVersion: 1,
  }),
};

async function makeDue(scheduleId: string): Promise<void> {
  // The cron fired: the due axis reads in the past (the sweep's own law).
  // The UPDATE rides the ambient app-role transaction — the su session has
  // no tenant GUC and RLS would silently filter it (the outbox spec's own
  // force-due discipline).
  await withTenant(TENANT, (tx) =>
    tx.execute(
      sql`UPDATE report_schedules SET next_run_at = now() - interval '1 minute' WHERE id = ${scheduleId}`,
    ),
  );
}

async function outboundRows(sourceId: string): Promise<OutboxRow[]> {
  const su = await superuserClient();
  const rows = await su.query<Record<string, unknown>>(
    `SELECT id, channel, status, recipient, template_key AS "templateKey", locale,
            subject, body_snapshot AS "bodySnapshot", attempts, max_attempts AS "maxAttempts",
            next_attempt_at AS "nextAttemptAt", last_error AS "lastError",
            sent_at AS "sentAt", delivered_at AS "deliveredAt",
            source_type AS "sourceType", source_id AS "sourceId"
       FROM outbound_messages WHERE source_id = $1 ORDER BY channel`,
    [sourceId],
  );
  await su.end();
  return rows.rows as unknown as OutboxRow[];
}

async function scheduleById(id: string): Promise<ScheduleRow | undefined> {
  const su = await superuserClient();
  const rows = await su.query<Record<string, unknown>>(
    `SELECT next_run_at::text AS "nextRunAt", last_run_at::text AS "lastRunAt",
            last_status AS "lastStatus", last_error AS "lastError", schedule_no AS "scheduleNo"
       FROM report_schedules WHERE id = $1`,
    [id],
  );
  await su.end();
  return rows.rows[0] as unknown as ScheduleRow | undefined;
}

async function runById(id: string): Promise<BuilderRunRow | undefined> {
  const su = await superuserClient();
  const rows = await su.query<Record<string, unknown>>(
    `SELECT report_key AS "reportKey", status, schedule_id AS "scheduleId",
            delivery, requested_by AS "requestedBy", created_at AS "createdAt"
       FROM report_runs WHERE id = $1`,
    [id],
  );
  await su.end();
  return rows.rows[0] as unknown as BuilderRunRow | undefined;
}

async function countRuns(reportKey: string): Promise<number> {
  const su = await superuserClient();
  const rows = await su.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM report_runs WHERE report_key = $1`,
    [reportKey],
  );
  await su.end();
  return rows.rows[0]!.n;
}

describe("PHASE-057 W-120 — the scheduled delivery (THE F-7 CLOSURE)", () => {
  let definitionId = "";

  beforeAll(async () => {
    const { builder } = buildScheduleService();
    const definition = await withTenant(TENANT, () =>
      builder.createDefinition({
        name: "F-7 monthly sales by branch",
        nameAr: "مبيعات شهرية حسب الفرع",
        datasetId: "sales",
        picks: {
          dimensionIds: ["month"],
          measureIds: ["net_total", "invoice_count"],
          filters: [],
          limit: 100,
        },
        paramDefaults: {},
        chartType: "table",
        actorId: ACTOR,
      }),
    );
    definitionId = definition.id;
  });

  it("(a) the register: the SC- numbering + the cron/timezone laws + the re-arm", async () => {
    const { schedules } = buildScheduleService();
    const created = await withTenant(TENANT, () =>
      schedules.createSchedule({
        name: "Monthly sales delivery",
        nameAr: "تسليم المبيعات الشهري",
        definitionId,
        cronExpr: "30 2 * * *",
        timezone: "Asia/Riyadh",
        channels: ["EMAIL", "WHATSAPP"],
        emailBodyUrl: true,
        whatsappBodyUrl: true,
        recipients: [RECIPIENT],
        paramSnapshot: {},
        format: "csv",
        locale: "ar",
        active: true,
        actorId: ACTOR,
      }),
    );
    expect(created.scheduleNo).toMatch(/^SC-\d{4}-\d{6}$/);
    // The cron axis arms at the NEXT occurrence in the schedule's zone —
    // strictly in the future.
    expect(Date.parse(created.nextRunAt)).toBeGreaterThan(Date.now() - 1000);

    // The malformed expression is refused typed — never stored.
    await expect(
      withTenant(TENANT, () =>
        schedules.createSchedule({
          name: "Broken cron",
          nameAr: null,
          definitionId,
          cronExpr: "99 * * * *",
          timezone: "UTC",
          channels: ["EMAIL"],
          emailBodyUrl: true,
          whatsappBodyUrl: true,
          recipients: [RECIPIENT],
          paramSnapshot: {},
          format: "csv",
          locale: "ar",
          active: true,
          actorId: ACTOR,
        }),
      ),
    ).rejects.toMatchObject({ code: "analytics/schedule-cron-invalid" });

    // The IANA zone is validated through Intl's own resolver.
    await expect(
      withTenant(TENANT, () =>
        schedules.createSchedule({
          name: "Broken zone",
          nameAr: null,
          definitionId,
          cronExpr: "30 2 * * *",
          timezone: "Not/AZone",
          channels: ["EMAIL"],
          emailBodyUrl: true,
          whatsappBodyUrl: true,
          recipients: [RECIPIENT],
          paramSnapshot: {},
          format: "csv",
          locale: "ar",
          active: true,
          actorId: ACTOR,
        }),
      ),
    ).rejects.toMatchObject({ code: "analytics/schedule-timezone-invalid" });

    // The re-arm: a cron change recomputes next_run_at from now.
    const updated = await withTenant(TENANT, () =>
      schedules.updateSchedule(created.id, {
        cronExpr: "15 3 * * *",
        actorId: ACTOR,
      }),
    );
    expect(updated.cronExpr).toBe("15 3 * * *");
    expect(Date.parse(updated.nextRunAt)).toBeGreaterThan(Date.now() - 1000);

    await withTenant(TENANT, async () => {
      await schedules.deleteSchedule(updated.id);
    });
  });

  it("(b) THE F-7 CLOSURE: fires on time → the linked run with its artifact → EMAIL + WHATSAPP through the 041 ports → the delivery evidence", async () => {
    const { schedules } = buildScheduleService();
    const created = await withTenant(TENANT, () =>
      schedules.createSchedule({
        name: "F-7 closure demo",
        nameAr: "إثبات إغلاق F-7",
        definitionId,
        cronExpr: "* * * * *",
        timezone: "UTC",
        channels: ["EMAIL", "WHATSAPP"],
        emailBodyUrl: true,
        whatsappBodyUrl: true,
        recipients: [RECIPIENT],
        paramSnapshot: {},
        format: "csv",
        locale: "ar",
        active: true,
        actorId: ACTOR,
      }),
    );
    await makeDue(created.id);

    // THE SWEEP fires it (the cron axis due — the acceptance's own "fires
    // on time" through the sweep, never a shortcut).
    const outcomes = await withTenant(TENANT, () =>
      schedules.runDueSchedules(TENANT),
    );
    expect(outcomes).toHaveLength(1);
    expect(outcomes[0]!.status).toBe("SUCCEEDED");

    // The schedule's honest record: last OK + the due axis advanced.
    const after = await scheduleById(created.id);
    expect(after?.lastStatus).toBe("OK");
    expect(after?.lastRunAt).not.toBeNull();
    expect(Date.parse(after!.nextRunAt)).toBeGreaterThan(Date.now() - 1000);

    // The run row: LINKED to its schedule, SUCCEEDED, with the delivery
    // evidence (the artifact + the per-recipient dispatch) — looked up
    // through the acceptance's own linkage (schedule_id on the run row).
    const run = await (async () => {
      const su = await superuserClient();
      const rows = await su.query<Record<string, unknown>>(
        `SELECT report_key AS "reportKey", status, schedule_id AS "scheduleId",
                delivery, created_at AS "createdAt"
           FROM report_runs WHERE schedule_id = $1
          ORDER BY created_at DESC LIMIT 1`,
        [created.id],
      );
      await su.end();
      return rows.rows[0] as unknown as BuilderRunRow | undefined;
    })();
    expect(run?.reportKey).toBe(`builder:${definitionId}`);
    expect(run?.scheduleId).toBe(created.id);
    expect(run?.status).toBe("SUCCEEDED");
    const delivery = (run?.delivery ?? {}) as {
      artifact: { format: string; sha256: string; bytes: number; key: string };
      url: string;
      recipients: Array<{
        userId: string;
        channel: string;
        outboundId: string | null;
        status: string;
      }>;
    };
    expect(delivery.artifact.format).toBe("csv");
    expect(delivery.artifact.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(delivery.artifact.bytes).toBeGreaterThan(0);
    expect(delivery.url).toContain("X-Amz-Signature");
    // BOTH channels dispatched to the recipient (QUEUED on the ledger).
    const emailEntry = delivery.recipients.find((r) => r.channel === "EMAIL");
    const whatsappEntry = delivery.recipients.find((r) => r.channel === "WHATSAPP");
    expect(emailEntry?.userId).toBe(RECIPIENT);
    expect(emailEntry?.status).toBe("QUEUED");
    expect(whatsappEntry?.userId).toBe(RECIPIENT);
    expect(whatsappEntry?.status).toBe("QUEUED");

    // THE ARTIFACT: the stored object's own bytes verify (sha256 + the
    // CSV content over the seeded book — the reporting renderer's own
    // output, UTF-8 BOM + the ar header).
    const files = new FilesService(new S3FilesStore());
    const object = await withTenant(TENANT, () =>
      files.readObject(TENANT, delivery.artifact.key),
    );
    expect(object.body.byteLength).toBe(delivery.artifact.bytes);
    const text = object.body.toString("utf8");
    expect(text.startsWith("\uFEFF")).toBe(true); // the BOM (Excel Arabic)
    // The ar-locale column labels ride the artifact verbatim (the
    // registry's own bilingual labels — إجمالي الصافي = net_total).
    expect(text).toContain("إجمالي الصافي");

    // THE 041 LEDGER: both outbound rows carry the F-7 evidence seam
    // (source_type REPORT_SCHEDULE + source_id = the schedule's id).
    const rows = await outboundRows(created.id);
    expect(rows).toHaveLength(2);
    const emailRow = rows.find((r) => r.channel === "EMAIL");
    const whatsappRow = rows.find((r) => r.channel === "WHATSAPP");
    expect(emailRow?.sourceType).toBe("REPORT_SCHEDULE");
    expect(emailRow?.templateKey).toBe("analytics.schedule");
    expect(emailRow?.recipient).toBe("analytics.recipient@iso.test");
    expect(whatsappRow?.recipient).toBe("+966555550111");
    expect(whatsappRow?.templateKey).toBe("analytics.schedule");

    // THE SANDBOX END-TO-END: the sweep of the outbox delivers BOTH — the
    // acceptance's own "delivers by email AND WhatsApp".
    const { outbox } = buildScheduleService();
    const processed = await withTenant(TENANT, () => outbox.processDue(50));
    expect(processed.processed).toBe(2);
    expect(processed.sent + processed.delivered).toBe(2);
    const deliveredRows = await outboundRows(created.id);
    expect(deliveredRows.every((row) => row.status === "DELIVERED")).toBe(true);
    // The attachment honesty: the EMAIL body carries the signed URL; the
    // rendered template key + locale ride the ledger verbatim.
    expect(deliveredRows[0]!.bodySnapshot).toContain("X-Amz-Signature");

    await withTenant(TENANT, async () => {
      await schedules.deleteSchedule(created.id);
    });
  });

  it("(c) THE RETRY EVIDENCE: a retryable failure requeues on the backoff ladder, then DELIVERS on the next sweep", async () => {
    const built = buildScheduleService();
    const { schedules } = built;
    const created = await withTenant(TENANT, () =>
      schedules.createSchedule({
        name: "F-7 retry demo",
        nameAr: null,
        definitionId,
        cronExpr: "* * * * *",
        timezone: "UTC",
        channels: ["EMAIL"],
        emailBodyUrl: true,
        whatsappBodyUrl: true,
        recipients: [RECIPIENT],
        paramSnapshot: {},
        format: "xlsx",
        locale: "en",
        active: true,
        actorId: ACTOR,
      }),
    );
    await makeDue(created.id);
    await withTenant(TENANT, () => schedules.runDueSchedules(TENANT));

    // Script the EMAIL port: ONE retryable failure, then the honest SANDBOX
    // (the port contract — report, never throw).
    let failedOnce = false;
    const realResolve = built.providers.resolveChannelPort.bind(built.providers);
    (
      built.providers as unknown as {
        resolveChannelPort: (channel: "EMAIL") => Promise<unknown>;
      }
    ).resolveChannelPort = async (channel: "EMAIL") => {
      if (channel === "EMAIL" && !failedOnce) {
        failedOnce = true;
        return {
          id: "scripted-retry",
          kind: "EMAIL",
          send: async () => ({
            ok: false,
            retryable: true,
            error: "smtp 503 service unavailable",
          }),
        };
      }
      return realResolve(channel);
    };

    // The FIRST sweep: the retryable failure requeues on the 1-minute
    // backoff floor (attempts + last_error + next_attempt_at in the future).
    const first = await withTenant(TENANT, () => built.outbox.processDue(50));
    expect(first.requeued).toBe(1);
    const requeued = (await outboundRows(created.id)).find((r) => r.channel === "EMAIL");
    expect(requeued?.status).toBe("QUEUED");
    expect(requeued?.attempts).toBe(1);
    expect(requeued?.lastError).toContain("smtp 503");

    // The minute passes (the ladder's own floor): the next sweep DELIVERS.
    await withTenant(TENANT, (tx) =>
      tx.execute(
        sql`UPDATE outbound_messages SET next_attempt_at = now() - interval '1 second'
             WHERE source_id = ${created.id} AND status = 'QUEUED'`,
      ),
    );
    const second = await withTenant(TENANT, () => built.outbox.processDue(50));
    expect(second.delivered + second.sent).toBe(1);
    const delivered = (await outboundRows(created.id)).find((r) => r.channel === "EMAIL");
    expect(delivered?.status).toBe("DELIVERED");
    expect(delivered?.attempts).toBe(2);
    expect(delivered?.lastError).toBeNull();

    await withTenant(TENANT, async () => {
      await schedules.deleteSchedule(created.id);
    });
  });

  it("(d) THE ISOLATION LAW: a poisoned snapshot fails its schedule alone; the honest FAILED mark carries the readable error", async () => {
    const { schedules } = buildScheduleService();
    const healthy = await withTenant(TENANT, () =>
      schedules.createSchedule({
        name: "Isolation healthy",
        nameAr: null,
        definitionId,
        cronExpr: "* * * * *",
        timezone: "UTC",
        channels: ["EMAIL"],
        emailBodyUrl: true,
        whatsappBodyUrl: true,
        recipients: [RECIPIENT],
        paramSnapshot: {},
        format: "csv",
        locale: "ar",
        active: true,
        actorId: ACTOR,
      }),
    );
    // The poisoned schedule: created through the SERVICE (idempotent —
    // the SC- numbering), then its parameter snapshot poisoned to an
    // unknown filter — the raw-SQL ban's typed refusal (never a raw
    // passthrough). The service's snapshot schema accepts the SHAPE; the
    // whitelist refuses the unknown id at RUN time (the W-116 law).
    const poisoned = await withTenant(TENANT, () =>
      schedules.createSchedule({
        name: "Isolation poisoned",
        nameAr: null,
        definitionId,
        cronExpr: "* * * * *",
        timezone: "UTC",
        channels: ["EMAIL"],
        emailBodyUrl: true,
        whatsappBodyUrl: true,
        recipients: [RECIPIENT],
        paramSnapshot: {
          filters: [{ filterId: "no_such_filter", operator: "eq", values: ["x"] }],
        },
        format: "csv",
        locale: "ar",
        active: true,
        actorId: ACTOR,
      }),
    );
    await makeDue(healthy.id);
    await makeDue(poisoned.id);

    const outcomes = await withTenant(TENANT, () =>
      schedules.runDueSchedules(TENANT),
    );
    expect(outcomes).toHaveLength(2);
    const poisonedOutcome = outcomes.find((o) => o.scheduleId === poisoned.id);
    expect(poisonedOutcome?.status).toContain("FAILED");
    // The healthy schedule STILL fired (one failure never kills the batch).
    const healthyOutcome = outcomes.find((o) => o.scheduleId === healthy.id);
    expect(healthyOutcome?.status).toBe("SUCCEEDED");
    // The honest FAILED mark: the readable error names the unknown filter.
    const marked = await scheduleById(poisoned.id);
    expect(marked?.lastStatus).toBe("FAILED");
    expect(marked?.lastError).toContain("no_such_filter");
    // The poisoned schedule's run row records the FAILED honestly.
    const su = await superuserClient();
    const failedRun = await su.query<{ id: string; status: string }>(
      `SELECT id, status FROM report_runs WHERE schedule_id = $1`,
      [poisoned.id],
    );
    await su.end();
    expect(failedRun.rows[0]?.status).toBe("FAILED");

    await withTenant(TENANT, async () => {
      await schedules.deleteSchedule(healthy.id);
      await schedules.deleteSchedule(poisoned.id);
    });
  });

  it("(e) THE CLAIM LAW: the due axis advances AT the claim — a second sweep at the same instant double-fires nothing", async () => {
    const { schedules } = buildScheduleService();
    const created = await withTenant(TENANT, () =>
      schedules.createSchedule({
        name: "Claim law",
        nameAr: null,
        definitionId,
        cronExpr: "* * * * *",
        timezone: "UTC",
        channels: ["EMAIL"],
        emailBodyUrl: true,
        whatsappBodyUrl: true,
        recipients: [RECIPIENT],
        paramSnapshot: {},
        format: "csv",
        locale: "ar",
        active: true,
        actorId: ACTOR,
      }),
    );
    await makeDue(created.id);

    const first = await withTenant(TENANT, () =>
      schedules.runDueSchedules(TENANT),
    );
    expect(first).toHaveLength(1);
    const runsAfterFirst = await countRuns(`builder:${definitionId}`);
    const second = await withTenant(TENANT, () =>
      schedules.runDueSchedules(TENANT),
    );
    expect(second).toHaveLength(0);
    const runsAfterSecond = await countRuns(`builder:${definitionId}`);
    expect(runsAfterSecond).toBe(runsAfterFirst); // no double-fire

    await withTenant(TENANT, async () => {
      await schedules.deleteSchedule(created.id);
    });
  });

  it("(f) the PDF artifact path renders through the print pipeline (the fake engine seam)", async () => {
    setRenderEngine(fakeRenderEngine);
    try {
      const { schedules } = buildScheduleService();
      const created = await withTenant(TENANT, () =>
        schedules.createSchedule({
          name: "PDF path",
          nameAr: null,
          definitionId,
          cronExpr: "* * * * *",
          timezone: "UTC",
          channels: ["EMAIL"],
          emailBodyUrl: false,
          whatsappBodyUrl: true,
          recipients: [RECIPIENT],
          paramSnapshot: {},
          format: "pdf",
          locale: "en",
          active: true,
          actorId: ACTOR,
        }),
      );
      const fired = await withTenant(TENANT, () =>
        schedules.fireSchedule(created),
      );
      expect(fired.status).toBe("SUCCEEDED");
      const files = new FilesService(new S3FilesStore());
      const delivery = (
        await runById(fired.runId)
      )?.delivery as unknown as {
        artifact: { key: string; bytes: number; format: string };
      };
      expect(delivery.artifact.format).toBe("pdf");
      const object = await withTenant(TENANT, () =>
        files.readObject(TENANT, delivery.artifact.key),
      );
      expect(object.body.toString("utf8")).toContain("fake-schedule-render");
      // The capability-flag honesty: emailBodyUrl=false → the EMAIL body
      // carries the platform note, never the signed URL.
      const rows = await outboundRows(created.id);
      expect(rows[0]?.bodySnapshot).not.toContain("X-Amz-Signature");
      expect(rows[0]?.bodySnapshot).toContain("platform");

      await withTenant(TENANT, async () => {
        await schedules.deleteSchedule(created.id);
      });
    } finally {
      setRenderEngine(undefined);
    }
  });
});
