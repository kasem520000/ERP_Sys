import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ACTOR, setupAccountingFixture, su, withTenant } from "../accounting/fixtures";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { TaxCalendarService } from "../../modules/tax/application/tax-calendar-service";

/**
 * PHASE-054 (W-71 — T-07) — THE TAX CALENDAR + THE OBLIGATIONS TRACKER
 * (the acceptance #5 calendar arms over real PostgreSQL 16 through the
 * REAL services — G-08's completion tracking face):
 *
 * - THE DEFINITION REGISTER: the one-live floor (a second live
 *   definition on the same (jurisdiction, family, kind) refuses typed)
 *   + the shape floors (the due day 1..28).
 *
 * - THE MATERIALIZATION: the due date derives from the definition's
 *   rule + the period's OWN calendar (the end + the months anchor +
 *   the due day); the period label derives from the period's own
 *   dates (a monthly "YYYY-MM"; the year "YYYY"); the idempotent
 *   replay never creates a second row.
 *
 * - THE REMINDER LADDER SWEEP (the `tax` notifications category — the
 *   22nd member, the 0155 widening's own writer): the DISJOINT 30/7/1
 *   bands over the PENDING obligations + THE LEAD GATE (a definition's
 *   own reminder lead suppresses the too-early reminders) + the
 *   structural dedupe (the second pass notifies NOTHING).
 *
 * - THE COMPLETION LADDER (G-08): PENDING → COMPLETED with the stamps
 *   + the optional filed-declaration link (an unknown declaration
 *   refuses typed — the FK's own twin); the terminal rows are
 *   immutable (both refusals typed); PENDING → CANCELLED.
 */

/** The DEDICATED tenant (the W-54/W-69/W-70 precedent). */
const TENANT_W71 = "71717171-7171-4717-8717-717171717171";

let calendar: TaxCalendarService;
let novemberPeriodId = "";
let decemberPeriodId = "";

/** The number of inbox rows the obligation fired (any band). */
async function notificationCountFor(obligationId: string): Promise<number> {
  const suClient = await su();
  const rows = await suClient.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM notifications
     WHERE tenant_id = $1 AND dedupe_key LIKE $2`,
    [TENANT_W71, `tax:${obligationId}:%`],
  );
  await suClient.end();
  return rows.rows[0]!.count;
}

beforeAll(async () => {
  await setupAccountingFixture();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W71 (tax calendar)', 'المستأجر التقويم الضريبي', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W71],
  );
  await su0.end();
  await withTenant(TENANT_W71, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(new AuditService(new DrizzleAuditStore()));
    await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });
  });
  const su1 = await su();
  const rows = await su1.query<{ id: string }>(
    `SELECT id FROM fiscal_periods WHERE tenant_id = $1 AND name = 'FY2026-11' LIMIT 1`,
    [TENANT_W71],
  );
  const decemberRows = await su1.query<{ id: string }>(
    `SELECT id FROM fiscal_periods WHERE tenant_id = $1 AND name = 'FY2026-12' LIMIT 1`,
    [TENANT_W71],
  );
  await su1.end();
  novemberPeriodId = rows.rows[0]!.id;
  decemberPeriodId = decemberRows.rows[0]!.id;
  const audit = new AuditService(new DrizzleAuditStore());
  // PHASE-068 (W-331): the service constructs its own (stateless) inbox —
  // the registry-service precedent; the constructor takes only the audit.
  calendar = new TaxCalendarService(audit);
});

afterAll(async () => {
  const { closeDb } = await import("../../infra/db/client");
  await closeDb();
});

describe("PHASE-054 W-71 — the tax calendar + the obligations tracker (the acceptance #5 calendar arms)", () => {
  it("THE DEFINITION REGISTER: the one-live floor + the shape floors", async () => {
    const vat = await withTenant(TENANT_W71, () =>
      calendar.registerDefinition(ACTOR, {
        code: "CAL-SA-VAT-RETURN",
        jurisdiction: "SA",
        taxKind: "VAT",
        obligationKind: "RETURN",
        title: "SA VAT return",
        titleAr: "إقرار ضريبة القيمة المضافة السعودي",
        dueDay: 20,
        monthsAfterPeriodEnd: 1,
        reminderLeadDays: 30,
      }),
    );
    expect(vat.status).toBe("ACTIVE");
    // THE ONE-LIVE FLOOR: the same (jurisdiction, family, kind) refuses.
    await expect(
      withTenant(TENANT_W71, () =>
        calendar.registerDefinition(ACTOR, {
          code: "CAL-SA-VAT-RETURN-2",
          jurisdiction: "SA",
          taxKind: "VAT",
          obligationKind: "RETURN",
          title: "duplicate",
          titleAr: "مكرر",
          dueDay: 25,
          monthsAfterPeriodEnd: 1,
          reminderLeadDays: 30,
        }),
      ),
    ).rejects.toMatchObject({ code: "TAX_CALENDAR_INVALID" });
    // THE SHAPE FLOOR: the due day 29 refuses (the month-length edge).
    await expect(
      withTenant(TENANT_W71, () =>
        calendar.registerDefinition(ACTOR, {
          code: "CAL-SA-BAD-DAY",
          jurisdiction: "SA",
          taxKind: "STAMP",
          obligationKind: "RENEWAL",
          title: "bad day",
          titleAr: "يوم غير صالح",
          dueDay: 29,
          monthsAfterPeriodEnd: 1,
          reminderLeadDays: 30,
        }),
      ),
    ).rejects.toMatchObject({ code: "TAX_CALENDAR_INVALID" });
  });

  it("THE MATERIALIZATION: the due date + the label + the idempotent replay", async () => {
    // The November monthly period (ending 2026-11-30): due = +1 month @ day 20 → 2026-12-20.
    const vatObligation = await withTenant(TENANT_W71, async () =>
      calendar.materializeObligation(ACTOR, {
        calendarId: (await calendar.listDefinitions()).find((d) => d.code === "CAL-SA-VAT-RETURN")!.id,
        fiscalPeriodId: novemberPeriodId,
      }),
    );
    expect(vatObligation.status).toBe("PENDING");
    expect(vatObligation.periodLabel).toBe("2026-11");
    expect(vatObligation.dueDate).toBe("2026-12-20");
    // THE ANNUAL INSTALMENT'S OWN PERIOD (the year's last REGULAR
    // month — the fiscal_periods machinery is monthly by construction;
    // the label derives from the period's own dates).
    const cit = await withTenant(TENANT_W71, () =>
      calendar.registerDefinition(ACTOR, {
        code: "CAL-SA-CIT-INSTALMENT",
        jurisdiction: "SA",
        taxKind: "CIT",
        obligationKind: "INSTALMENT",
        title: "SA CIT instalment",
        titleAr: "قسم ضريبة أرباح الشركات",
        dueDay: 15,
        monthsAfterPeriodEnd: 1,
        reminderLeadDays: 30,
      }),
    );
    const yearObligation = await withTenant(TENANT_W71, () =>
      calendar.materializeObligation(ACTOR, { calendarId: cit.id, fiscalPeriodId: decemberPeriodId }),
    );
    expect(yearObligation.periodLabel).toBe("2026-12");
    expect(yearObligation.dueDate).toBe("2027-01-15"); // December ends 2026-12-31 + 1 month @ 15
    // THE IDEMPOTENT REPLAY: the second call returns the standing row (never a second row).
    const replay = await withTenant(TENANT_W71, async () =>
      calendar.materializeObligation(ACTOR, {
        calendarId: (await calendar.listDefinitions()).find((d) => d.code === "CAL-SA-VAT-RETURN")!.id,
        fiscalPeriodId: novemberPeriodId,
      }),
    );
    expect(replay.id).toBe(vatObligation.id);
    const obligations = await withTenant(TENANT_W71, () => calendar.listObligations({}));
    expect(obligations).toHaveLength(2);
  });

  it("THE REMINDER LADDER SWEEP: the `tax` category + the bands + the lead gate + the structural dedupe", async () => {
    // THE SWEEP WORLD: three more definitions on the November period —
    // WHT due 2026-12-05 · EXCISE due 2026-12-03 (the tightest bands) ·
    // STAMP due 2026-12-15 with its definition's lead 10 (the lead
    // gate's own arm — the lead suppresses the too-early reminders).
    await withTenant(TENANT_W71, async () => {
      const wht = await calendar.registerDefinition(ACTOR, {
        code: "CAL-SA-WHT-RETURN",
        jurisdiction: "SA",
        taxKind: "WHT",
        obligationKind: "RETURN",
        title: "SA WHT return",
        titleAr: "إقرار الاستقطاع",
        dueDay: 5,
        monthsAfterPeriodEnd: 1,
        reminderLeadDays: 30,
      });
      const excise = await calendar.registerDefinition(ACTOR, {
        code: "CAL-SA-EXCISE-RETURN",
        jurisdiction: "SA",
        taxKind: "EXCISE",
        obligationKind: "RETURN",
        title: "SA excise return",
        titleAr: "إقرار الانتقائية",
        dueDay: 3,
        monthsAfterPeriodEnd: 1,
        reminderLeadDays: 30,
      });
      const stamp = await calendar.registerDefinition(ACTOR, {
        code: "CAL-SA-STAMP-RENEWAL",
        jurisdiction: "SA",
        taxKind: "STAMP",
        obligationKind: "RENEWAL",
        title: "SA stamp renewal",
        titleAr: "تجديد الدمغة",
        dueDay: 15,
        monthsAfterPeriodEnd: 1,
        reminderLeadDays: 10,
      });
      await calendar.materializeObligation(ACTOR, { calendarId: wht.id, fiscalPeriodId: novemberPeriodId });
      await calendar.materializeObligation(ACTOR, { calendarId: excise.id, fiscalPeriodId: novemberPeriodId });
      await calendar.materializeObligation(ACTOR, { calendarId: stamp.id, fiscalPeriodId: novemberPeriodId });
    });
    // THE DATE-ROBUST EXPECTATIONS (the W-60 precedent's own law: the
    // spec CANNOT know the wall date — the bands derive from the DB's
    // own CURRENT_DATE, the assertions from the computed membership).
    const suDate = await su();
    const todayRow = await suDate.query<{ today: string }>(`SELECT CURRENT_DATE::text AS today`);
    await suDate.end();
    const todayMs = Date.parse(`${todayRow.rows[0]!.today}T00:00:00Z`);
    // Whole UTC midnights divide exactly — no floating rounding needed
    // (ADR-0009's floor: no Math.round anywhere).
    const daysTo = (dueDate: string): number =>
      (Date.parse(`${dueDate}T00:00:00Z`) - todayMs) / 86_400_000;
    const expectedBand = (dueDate: string, lead: number): number | null => {
      const days = daysTo(dueDate);
      if (days < 0 || days > lead) return null; // past-due or outside the lead
      if (days >= 8 && days <= 30) return 30;
      if (days >= 2 && days <= 7) return 7;
      if (days >= 0 && days <= 1) return 1;
      return null; // outside every band (e.g., beyond 30 days)
    };
    const obligations = await withTenant(TENANT_W71, () => calendar.listObligations({ status: "PENDING" }));
    const vatRow = obligations.find((o) => o.dueDate === "2026-12-20")!;
    const whtRow = obligations.find((o) => o.dueDate === "2026-12-05")!;
    const exciseRow = obligations.find((o) => o.dueDate === "2026-12-03")!;
    const stampRow = obligations.find((o) => o.dueDate === "2026-12-15")!;
    // PHASE-064 (W-264 — T-16, dated 2026-12-17 — THE HONEST TEST CATCH,
    // repaired in the same increment): the materialization test's own CIT
    // instalment (due 2027-01-15, lead 30) is a FIFTH pending row in this
    // tenant — the W-60 date-robust law's own letter ("the assertions from
    // the computed membership") demands the membership model cover EVERY
    // pending row, never only the four this test seeds. At 2026-12-16 the
    // CIT row crossed into band 30 (daysToDue 30 ∈ [8,30], the lead gate
    // 30 ≤ 30 passing) — the in-sweep RED (flagged 2 vs the modeled 1)
    // exposed the gap. The model completes: the CIT row computed EXACTLY
    // as the others (the same expectedBand — the same law, no special
    // case).
    const citRow = obligations.find((o) => o.dueDate === "2027-01-15")!;
    const expected = [
      expectedBand("2026-12-20", 30), // VAT
      expectedBand("2026-12-05", 30), // WHT
      expectedBand("2026-12-03", 30), // EXCISE
      expectedBand("2026-12-15", 10), // STAMP — the lead gate's own arm
      expectedBand("2027-01-15", 30), // CIT — the materialization test's own instalment (the W-264 catch: the membership model covers EVERY pending row)
    ];
    const expectedCount = expected.filter((band) => band !== null).length;
    // THE SWEEP PASS — the outcome matches the computed membership EXACTLY.
    const outcome = await withTenant(TENANT_W71, () => calendar.runReminderSweep());
    expect(outcome.windows).toEqual([30, 7, 1]);
    expect(outcome.flagged).toBe(expectedCount);
    expect(outcome.notified).toBe(expectedCount);
    // THE `tax` CATEGORY (the 22nd member — the 0155 widening's own writer).
    expect(await notificationCountFor(vatRow.id)).toBe(expected[0] === null ? 0 : 1);
    expect(await notificationCountFor(whtRow.id)).toBe(expected[1] === null ? 0 : 1);
    expect(await notificationCountFor(exciseRow.id)).toBe(expected[2] === null ? 0 : 1);
    expect(await notificationCountFor(stampRow.id)).toBe(expected[3] === null ? 0 : 1);
    expect(await notificationCountFor(citRow.id)).toBe(expected[4] === null ? 0 : 1);
    const suClient = await su();
    const severities = await suClient.query<{ category: string }>(
      `SELECT category FROM notifications WHERE tenant_id = $1 AND dedupe_key LIKE 'tax:%'`,
      [TENANT_W71],
    );
    await suClient.end();
    expect(severities.rows).toHaveLength(expectedCount);
    for (const row of severities.rows) {
      expect(row.category).toBe("tax");
    }
    // THE STRUCTURAL DEDUPE: the second pass notifies NOTHING.
    const second = await withTenant(TENANT_W71, () => calendar.runReminderSweep());
    expect(second.flagged).toBe(expectedCount);
    expect(second.notified).toBe(0);
  });

  it("THE COMPLETION LADDER (G-08): the stamps + the link validation + the terminal immutability", async () => {
    const obligations = await withTenant(TENANT_W71, () => calendar.listObligations({}));
    const stampRow = obligations.find((o) => o.dueDate === "2026-12-15")!;
    // THE LINK VALIDATION: an unknown declaration refuses typed (the FK's own twin).
    await expect(
      withTenant(TENANT_W71, () =>
        calendar.completeObligation(ACTOR, stampRow.id, {
          declarationId: "00000000-0000-4000-8000-0000000000f9",
          completionNote: null,
        }),
      ),
    ).rejects.toMatchObject({ code: "TAX_CALENDAR_INVALID" });
    // THE COMPLETION (a renewal completes without a filing — the note only).
    const completed = await withTenant(TENANT_W71, () =>
      calendar.completeObligation(ACTOR, stampRow.id, { completionNote: "renewed via the portal" }),
    );
    expect(completed.status).toBe("COMPLETED");
    expect(completed.completedAt).not.toBeNull();
    expect(completed.completedBy).toBe(ACTOR);
    expect(completed.declarationId).toBeNull();
    // THE TERMINAL IMMUTABILITY: both refusals typed.
    await expect(
      withTenant(TENANT_W71, () => calendar.completeObligation(ACTOR, stampRow.id, { completionNote: null })),
    ).rejects.toMatchObject({ code: "TAX_OBLIGATION_STATE_INVALID" });
    await expect(
      withTenant(TENANT_W71, () => calendar.cancelObligation(ACTOR, stampRow.id)),
    ).rejects.toMatchObject({ code: "TAX_OBLIGATION_STATE_INVALID" });
    // PENDING → CANCELLED (the terminal for the obsolete events).
    const exciseRow = obligations.find((o) => o.dueDate === "2026-12-03")!;
    const cancelled = await withTenant(TENANT_W71, () => calendar.cancelObligation(ACTOR, exciseRow.id));
    expect(cancelled.status).toBe("CANCELLED");
    // The sweep never fires for a terminal row (the PENDING filter).
    const after = await withTenant(TENANT_W71, () => calendar.runReminderSweep());
    expect(after.notified).toBe(0); // all standing reminders deduped + the terminals excluded
  });
});
