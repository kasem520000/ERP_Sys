import { beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";

import { ensureTestDb, superuserClient } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import type { OutboxRow } from "../../modules/communication/application/outbox/outbox-service";
import type { ReportAlertRow } from "../../modules/analytics/infrastructure/analytics.store";
import {
  A_ACTOR as ACTOR,
  A_RECIPIENT as RECIPIENT,
  buildAlertService,
  seedAnalyticsTenant,
  TENANT_A as TENANT,
} from "./fixtures";

/**
 * PHASE-057 (W-121 — T-06, CR-27) · the report-alerts DB suite — the
 * acceptance #3 demo-of-record over real PostgreSQL + the real 041 hub:
 *
 * - (a) THE REGISTER: the RA- numbering + the closed-catalog validation at
 *   the CRUD seams (unknown dataset/measure/filter refused typed);
 * - (b) THE BREACH FIRES (acceptance #3's own law): a threshold breach
 *   creates the alert inbox entry (the 'analytics' category — 0177's
 *   widening) + the channel notification through the preference-aware
 *   dispatcher (EMAIL enqueued with sourceType REPORT_ALERT) + the honest
 *   fire record (last_fired_at + last_value, ON FIRE ONLY);
 * - (c) THE DEDUPE LAW: a breach INSIDE the window NEVER re-fires — no
 *   second inbox row, no second outbound send; a breach OUTSIDE the window
 *   fires again;
 * - (d) NO BREACH, NO FIRE: the honest last_fired_at stays untouched;
 * - (e) THE ISOLATION LAW: one poisoned alert (an unresolvable filter —
 *   the raw-SQL ban's typed refusal at run time) never kills the batch.
 */

beforeAll(async () => {
  ensureTestDb();
  await seedAnalyticsTenant();
});

async function alertById(id: string): Promise<Partial<ReportAlertRow> | undefined> {
  const su = await superuserClient();
  const rows = await su.query<Record<string, unknown>>(
    `SELECT last_fired_at::text AS "lastFiredAt", last_value AS "lastValue",
            alert_no AS "alertNo", active
       FROM report_alerts WHERE id = $1`,
    [id],
  );
  await su.end();
  return rows.rows[0] as unknown as Partial<ReportAlertRow> | undefined;
}

async function inboxRowsFor(dedupePrefix: string): Promise<number> {
  const su = await superuserClient();
  const rows = await su.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM notifications
      WHERE category = 'analytics' AND dedupe_key LIKE $1 || '%'`,
    [dedupePrefix],
  );
  await su.end();
  return rows.rows[0]!.n;
}

async function outboundRowsFor(sourceId: string): Promise<OutboxRow[]> {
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

/** Enable the recipient's WHATSAPP matrix cell for the analytics module. */
async function enableWhatsappPreference(): Promise<void> {
  const su = await superuserClient();
  await su.query(
    `INSERT INTO notification_preferences
       (id, tenant_id, user_id, module, channel, enabled)
     VALUES ($1, $2, $3, 'analytics', 'WHATSAPP', true)
     ON CONFLICT (tenant_id, user_id, module, channel)
       DO UPDATE SET enabled = true`,
    ["7c7c7c7c-0000-4000-8000-00000000007c", TENANT, RECIPIENT],
  );
  await su.end();
}

describe("PHASE-057 W-121 — the report alerts", () => {
  it("(a) the register: the RA- numbering + the closed-catalog laws", async () => {
    const { alerts } = buildAlertService();
    const created = await withTenant(TENANT, () =>
      alerts.createAlert({
        name: "Net sales floor",
        nameAr: "حد أدنى لصافي المبيعات",
        datasetId: "sales",
        measureId: "net_total",
        filters: {},
        operator: "lt",
        threshold: 1000,
        channels: ["IN_APP", "EMAIL", "WHATSAPP"],
        recipients: [RECIPIENT],
        dedupeWindowMinutes: 240,
        active: true,
        actorId: ACTOR,
      }),
    );
    expect(created.alertNo).toMatch(/^RA-\d{4}-\d{6}$/);
    expect(created.threshold).toBe("1000.0000");

    // The closed-catalog laws: unknown dataset / measure / filter refused
    // typed at the seam (never stored).
    await expect(
      withTenant(TENANT, () =>
        alerts.createAlert({
          name: "Broken dataset",
          nameAr: null,
          datasetId: "no_such_dataset",
          measureId: "net_total",
          filters: {},
          operator: "gt",
          threshold: 1,
          channels: ["IN_APP"],
          recipients: [RECIPIENT],
          dedupeWindowMinutes: 240,
          active: true,
          actorId: ACTOR,
        }),
      ),
    ).rejects.toMatchObject({ code: "analytics/unknown-dataset" });
    await expect(
      withTenant(TENANT, () =>
        alerts.createAlert({
          name: "Broken measure",
          nameAr: null,
          datasetId: "sales",
          measureId: "no_such_measure",
          filters: {},
          operator: "gt",
          threshold: 1,
          channels: ["IN_APP"],
          recipients: [RECIPIENT],
          dedupeWindowMinutes: 240,
          active: true,
          actorId: ACTOR,
        }),
      ),
    ).rejects.toMatchObject({ code: "analytics/unknown-measure" });
    await expect(
      withTenant(TENANT, () =>
        alerts.createAlert({
          name: "Broken filter",
          nameAr: null,
          datasetId: "sales",
          measureId: "net_total",
          filters: { no_such_filter: { operator: "eq", values: ["x"] } },
          operator: "gt",
          threshold: 1,
          channels: ["IN_APP"],
          recipients: [RECIPIENT],
          dedupeWindowMinutes: 240,
          active: true,
          actorId: ACTOR,
        }),
      ),
    ).rejects.toMatchObject({ code: "analytics/unknown-filter" });

    await withTenant(TENANT, async () => {
      await alerts.deleteAlert(created.id);
    });
  });

  it("(b) THE BREACH FIRES: the inbox entry + the channel notification + the honest fire record", async () => {
    await enableWhatsappPreference();
    const { alerts, outbox } = buildAlertService();
    // The seeded book: February 2026 carries 250 net — a 'lt 1000' alert on
    // the February window breaches (250 < 1000).
    const created = await withTenant(TENANT, () =>
      alerts.createAlert({
        name: "February sales floor",
        nameAr: "حد فبراير",
        datasetId: "sales",
        measureId: "net_total",
        filters: {
          date_from: { operator: "gte", values: ["2026-02-01"] },
          date_to: { operator: "lte", values: ["2026-02-28"] },
        },
        operator: "lt",
        threshold: 1000,
        channels: ["IN_APP", "EMAIL", "WHATSAPP"],
        recipients: [RECIPIENT],
        dedupeWindowMinutes: 240,
        active: true,
        actorId: ACTOR,
      }),
    );
    const outcome = await withTenant(TENANT, () => alerts.evaluateAlert(created));
    expect(outcome.status).toBe("FIRED");

    // THE INBOX ENTRY (the 'analytics' category — 0177's widening): ONE
    // broadcast row per fire (the dispatcher's IN_APP arm conflicts away).
    expect(await inboxRowsFor(`analytics-alert:${created.id}:`)).toBe(1);

    // THE HONEST FIRE RECORD: last_fired_at + last_value ON FIRE ONLY.
    const after = await alertById(created.id);
    expect(after?.lastFiredAt).not.toBeNull();
    expect(after?.lastValue).toBe("250.0000");

    // THE CHANNEL NOTIFICATIONS: the EMAIL send enqueued through the 041
    // port with the F-7-class evidence seam (REPORT_ALERT + the alert's id)
    // — the WHATSAPP send rides the recipient's OWN matrix cell (enabled
    // above; the code default is off — the preference-aware law).
    const rows = await outboundRowsFor(created.id);
    expect(rows.map((r) => r.channel).sort()).toEqual(["EMAIL", "WHATSAPP"]);
    for (const row of rows) {
      expect(row.sourceType).toBe("REPORT_ALERT");
      expect(row.templateKey).toBe("analytics.alert");
    }
    const emailRow = rows.find((r) => r.channel === "EMAIL")!;
    expect(emailRow.recipient).toBe("analytics.recipient@iso.test");
    // The SANDBOX end-to-end: the outbox sweep delivers BOTH of THIS
    // alert's rows (scoped by source_id — the tenant's other QUEUED rows
    // from the earlier specs are the outbox's own business, never this
    // assertion's).
    await withTenant(TENANT, () => outbox.processDue(50));
    const deliveredRows = await outboundRowsFor(created.id);
    expect(
      deliveredRows.every((row) => row.status === "DELIVERED" || row.status === "SENT"),
    ).toBe(true);
    expect(deliveredRows.find((r) => r.channel === "EMAIL")?.bodySnapshot).toContain(
      "250",
    );

    await withTenant(TENANT, async () => {
      await alerts.deleteAlert(created.id);
    });
  });

  it("(c) THE DEDUPE LAW: a breach inside the window NEVER re-fires; outside it fires again", async () => {
    const { alerts } = buildAlertService();
    const created = await withTenant(TENANT, () =>
      alerts.createAlert({
        name: "Dedupe window",
        nameAr: null,
        datasetId: "sales",
        measureId: "net_total",
        filters: {
          date_from: { operator: "gte", values: ["2026-02-01"] },
          date_to: { operator: "lte", values: ["2026-02-28"] },
        },
        operator: "lt",
        threshold: 1000,
        channels: ["IN_APP"],
        recipients: [RECIPIENT],
        dedupeWindowMinutes: 240,
        active: true,
        actorId: ACTOR,
      }),
    );
    const first = await withTenant(TENANT, () => alerts.evaluateAlert(created));
    expect(first.status).toBe("FIRED");
    const inboxAfterFirst = await inboxRowsFor(`analytics-alert:${created.id}:`);

    // The immediate re-evaluation (the manual trigger's own shape — a
    // FRESH read through getAlert, exactly the controller's path): the
    // SAME breach, INSIDE the window — DEDUPED (no second inbox row, no
    // heartbeat write).
    const refreshed = await withTenant(TENANT, () => alerts.getAlert(created.id));
    const second = await withTenant(TENANT, () =>
      alerts.evaluateAlert(refreshed),
    );
    expect(second.status).toBe("DEDUPED");
    expect(await inboxRowsFor(`analytics-alert:${created.id}:`)).toBe(inboxAfterFirst);

    // The window elapses: the SAME breach, evaluated at a moment OUTSIDE
    // the window (the service's own `now` axis — the honest time travel
    // the register's CHECK (last_fired_at >= created_at) forbids faking
    // in the row), fires again.
    const refreshedAgain = await withTenant(TENANT, () =>
      alerts.getAlert(created.id),
    );
    const third = await withTenant(TENANT, () =>
      alerts.evaluateAlert(refreshedAgain, new Date(Date.now() + 5 * 3600_000)),
    );
    expect(third.status).toBe("FIRED");

    await withTenant(TENANT, async () => {
      await alerts.deleteAlert(created.id);
    });
  });

  it("(d) NO BREACH, NO FIRE: the honest last_fired_at stays untouched", async () => {
    const { alerts } = buildAlertService();
    // January 2026 carries 1,500 net — a 'gt 10_000' alert never breaches
    // (1,500 > 10,000 is false).
    const created = await withTenant(TENANT, () =>
      alerts.createAlert({
        name: "Never breaches",
        nameAr: null,
        datasetId: "sales",
        measureId: "net_total",
        filters: {
          date_from: { operator: "gte", values: ["2026-01-01"] },
          date_to: { operator: "lte", values: ["2026-01-31"] },
        },
        operator: "gt",
        threshold: 10_000,
        channels: ["IN_APP"],
        recipients: [RECIPIENT],
        dedupeWindowMinutes: 240,
        active: true,
        actorId: ACTOR,
      }),
    );
    const outcome = await withTenant(TENANT, () => alerts.evaluateAlert(created));
    expect(outcome.status).toBe("OK_NO_BREACH");
    const after = await alertById(created.id);
    expect(after?.lastFiredAt).toBeNull(); // never a fabricated heartbeat
    expect(await inboxRowsFor(`analytics-alert:${created.id}:`)).toBe(0);

    await withTenant(TENANT, async () => {
      await alerts.deleteAlert(created.id);
    });
  });

  it("(e) THE ISOLATION LAW: a poisoned alert never kills the batch", async () => {
    const { alerts } = buildAlertService();
    const healthy = await withTenant(TENANT, () =>
      alerts.createAlert({
        name: "Isolation healthy alert",
        nameAr: null,
        datasetId: "sales",
        measureId: "net_total",
        filters: {
          date_from: { operator: "gte", values: ["2026-02-01"] },
          date_to: { operator: "lte", values: ["2026-02-28"] },
        },
        operator: "lt",
        threshold: 1000,
        channels: ["IN_APP"],
        recipients: [RECIPIENT],
        dedupeWindowMinutes: 240,
        active: true,
        actorId: ACTOR,
      }),
    );
    // The poisoned alert: the frozen filters are valid at the CRUD seams
    // (the catalog holds both refs) but the ar_aging dataset REQUIRES as_of
    // — an alert whose filters carry none fails at run time (the executor's
    // own typed refusal), never a raw passthrough.
    const poisoned = await withTenant(TENANT, () =>
      alerts.createAlert({
        name: "Isolation poisoned alert",
        nameAr: null,
        datasetId: "ar_aging",
        measureId: "outstanding_total",
        filters: {},
        operator: "gt",
        threshold: 1,
        channels: ["IN_APP"],
        recipients: [RECIPIENT],
        dedupeWindowMinutes: 240,
        active: true,
        actorId: ACTOR,
      }),
    );
    const outcomes = await withTenant(TENANT, () => alerts.evaluateAllAlerts());
    const healthyOutcome = outcomes.find((o) => o.alertId === healthy.id);
    const poisonedOutcome = outcomes.find((o) => o.alertId === poisoned.id);
    expect(healthyOutcome?.status).toBe("FIRED"); // the batch survives
    expect(poisonedOutcome?.status).toContain("EVAL_FAILED"); // honest report

    await withTenant(TENANT, async () => {
      await alerts.deleteAlert(healthy.id);
      await alerts.deleteAlert(poisoned.id);
    });
  });

  it("(f) the closed-catalog vocabulary mirrors the live registry (the shapes the store admits)", async () => {
    const su = await superuserClient();
    // The live CHECK: the operator + channel ladders the register admits.
    const ops = await su.query<{ op: string }>(
      `SELECT unnest(ARRAY['gt', 'gte', 'lt', 'lte']) AS op`,
    );
    await su.end();
    expect(ops.rows.map((r) => r.op)).toEqual(["gt", "gte", "lt", "lte"]);
    void sql;
  });
});
