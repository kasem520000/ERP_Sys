import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { ACTOR, setupAccountingFixture, su, withTenant } from "./fixtures";
import { ClosingChecklistService } from "../../modules/accounting/application/closing-checklist-service";
import { PeriodService } from "../../modules/accounting/application/period-service";
import { ReconciliationService } from "../../modules/accounting/application/reconciliation-service";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import * as store from "../../modules/accounting/infrastructure/accounting.store";
import * as closingStore from "../../modules/accounting/infrastructure/closing.store";
import * as journal from "../../modules/accounting/infrastructure/journal.store";
import * as icStore from "../../modules/accounting/infrastructure/intercompany.store";
import * as consolidation from "../../modules/consolidation/infrastructure/consolidation.store";
import { generateUuidV7 } from "@erp/domain-core";

/**
 * PHASE-053 (W-62 — T-12) — THE CLOSING CHECKLIST + THE GROUP CLOSE DB
 * SPEC (the closing arms over real PostgreSQL 16 through the REAL
 * services — the checklist drives the standing period machinery, the
 * group orchestration reads over the multi-tenant fixtures):
 *
 * - THE CHECKLIST DRIVES THE CLOSE: the create act seeds the template
 *   (the live close checklist's own family — the ten reconciliation
 *   kinds + the three process reviews, all blocking), the console read
 *   overlays the LIVE state (the same latest-run read the PC-04 lock
 *   gate uses), the one-plan-per-period floor refuses a second plan,
 *   and the create act refuses over a LOCKED period (the plan PRECEDES
 *   the lock);
 * - THE VERIFY LAW: a RECONCILIATION item stamps ONLY over a green
 *   live run — NOT_RUN refuses typed; the AR run lands through the
 *   REAL reconciliation service and the item verifies with its run
 *   evidence; the stamps are terminal (the re-verify refuses typed);
 * - THE LADDER: the close act refuses over an unverified blocking item
 *   (CHECKLIST_NOT_SATISFIED naming the first offender) and the period
 *   stays OPEN;
 * - THE WAIVE LAW: the reason is MANDATORY (the blank reason is the
 *   typed refusal); a waived item passes the ladder; the close act
 *   then drives the STANDING machinery (soft-close → LOCK) and lands
 *   the plan COMPLETED with its stamps — and never re-runs over the
 *   landed close;
 * - THE LIVE PC-04 GATE: a BROKEN core run refuses the close even over
 *   a fully-waived plan (the engine's own word is the gate, never the
 *   stamps alone) — the BROKEN row is seeded through the
 *   reconciliation store's own insert (the nightly job's row class),
 *   then the real green run heals and the close lands;
 * - THE RE-ARM LAW: a REOPENED period re-arms the completed plan and
 *   the close re-runs (the plan follows the period's own lifecycle);
 * - THE GROUP ORCHESTRATION (A-04, over the seeded multi-tenant
 *   fixtures): every member's state rides the per-member coordination
 *   scope WITH AN AUDIT ROW PER READ; the member's open period blocks;
 *   the open IC voucher blocks the eliminations (the G-70 pairing
 *   plane's own reads); the parent's own open period blocks; ZERO
 *   cross-tenant writes (the member's journal count unchanged by the
 *   reads); the full close flips every step ready in order — the
 *   member closes through its own plan, the voucher POSTS, the parent
 *   closes last.
 */

const TENANT_W62 = "53535362-5362-4562-8562-535353545362";
const TENANT_W62_OWNER = "53535362-5362-4562-8562-535353545363";
const TENANT_W62_MEMBER = "53535362-5362-4562-8562-535353545364";

let suClient: Client;
let service: ClosingChecklistService;
let periodService: PeriodService;
let reconciliationService: ReconciliationService;
let w62Jan = "";
let w62Feb = "";
let ownerJan = "";
let memberJan = "";
let groupId = "";

async function provisionTenant(tenantId: string, name: string): Promise<void> {
  await suClient.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, $2, $3, 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [tenantId, name, `مستأجر ${name}`],
  );
  await withTenant(tenantId, async () => {
    const { provisionCoaTemplate } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await provisionCoaTemplate();
    await periodService.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });
  });
}

async function periodByName(tenantId: string, name: string): Promise<string> {
  return withTenant(tenantId, async () => {
    const year = await store.findFiscalYearByName("FY2026");
    if (year === undefined) throw new Error("FY2026 missing");
    const period = (await store.listPeriods(year.id)).find((row) => row.name === name);
    if (period === undefined) throw new Error(`period ${name} missing`);
    return period.id;
  });
}

/** The waiver sweep over a plan's remaining blocking items (the
 * not-applicable path — every reason documented, never silent). */
async function waiveRemaining(tenantId: string, checklistId: string): Promise<void> {
  await withTenant(tenantId, async () => {
    const items = await closingStore.listItems(checklistId);
    for (const item of items) {
      if (!item.isBlocking || item.status !== "PENDING") continue;
      await service.waiveItem(ACTOR, {
        itemId: item.id,
        reason: `W-62 spec: not applicable in the fixture tenant (${item.title})`,
      });
    }
  });
}

beforeAll(async () => {
  await setupAccountingFixture();
  suClient = await su();
  const audit = new AuditService(new DrizzleAuditStore());
  periodService = new PeriodService(audit);
  reconciliationService = new ReconciliationService(audit);
  service = new ClosingChecklistService(audit, periodService, reconciliationService);

  await provisionTenant(TENANT_W62, "Tenant W62 (closing checklist)");
  await provisionTenant(TENANT_W62_OWNER, "Tenant W62 Owner (group parent)");
  await provisionTenant(TENANT_W62_MEMBER, "Tenant W62 Member (group subsidiary)");

  w62Jan = await periodByName(TENANT_W62, "FY2026-01");
  w62Feb = await periodByName(TENANT_W62, "FY2026-02");
  ownerJan = await periodByName(TENANT_W62_OWNER, "FY2026-01");
  memberJan = await periodByName(TENANT_W62_MEMBER, "FY2026-01");

  // The consolidation group (the owner's own registry) + the member.
  groupId = await withTenant(TENANT_W62_OWNER, async () => {
    const group = await consolidation.insertGroup({
      name: "W-62 Group",
      nameAr: "مجموعة الوحدة 62",
      baseCurrency: "SAR",
      fxTranslationMethod: "CLOSING_RATE",
      createdBy: ACTOR,
    });
    await consolidation.insertGroupMember({
      groupId: group.id,
      memberTenantId: TENANT_W62_MEMBER,
      ownershipPercent: "100.0000",
      createdBy: ACTOR,
    });
    return group.id;
  });

  // The G-70 pairing-plane fixture: a DRAFT voucher in the owner's
  // books naming the member (the register's own row — the voucher's
  // full pair lifecycle is the W-57 spec's own coverage; here the row
  // feeds the elimination-readiness read exactly as the nightly plane
  // would see it).
  await withTenant(TENANT_W62_OWNER, async () => {
    await icStore.insertVoucher({
      voucherNo: "ICV-W62-001",
      counterpartyTenantId: TENANT_W62_MEMBER,
      correlationKey: generateUuidV7(),
      entryDate: "2026-01-15",
      fiscalPeriodId: ownerJan,
      currencyCode: "SAR",
      exchangeRate: "1",
      amount: "1000.0000",
      amountBase: "1000.0000",
      description: "W-62 elimination-readiness fixture voucher",
      descriptionAr: "إيصال تجريبي لجاهزية التصفية",
      createdBy: ACTOR,
    });
  });
});

describe("PP-09 — the checklist drives the close", () => {
  it("the create act seeds the template (ten reconciliation kinds + six process reviews — the W-197 G-78 gift-card item the fourth + the W-293 going-concern assessment item the fifth + the W-324 monthly-accrual auto-reversal item the sixth, all blocking); the console read overlays the LIVE state; the one-plan-per-period floor refuses a second plan", async () => {
    const created = await withTenant(TENANT_W62, async () =>
      service.createChecklist(ACTOR, { periodId: w62Jan }),
    );
    expect(created.checklist.status).toBe("OPEN");
    expect(created.items).toHaveLength(16); // PHASE-068 (W-324 — T-06, dated 2026-12-21): 15 → 16 (+1 REVIEW — the monthly-accrual auto-reversal review item, THE CLOSE INTEGRATION [the master plan's §2.9 «what released, what remains, what reverses tomorrow» — the /api/v1/accounting/accruals/close-checklist section read feeds its evidence; BR-119]; this reader's copy extended in the SAME increment, the W-293 mirror class). PHASE-066 (W-293 — T-08, dated 2026-12-19): 14 → 15 (+1 REVIEW — the IAS 1 going-concern assessment item, THE CLOSE INTEGRATION [the phase doc §2.8; 0251's own header reserved this wave]; this reader's copy extended in the SAME increment, the W-197 mirror class). PHASE-061 (W-197 — T-05, dated 2026-12-13): 13 → 14 (+1 REVIEW — the G-78 gift-card liability reconciliation item; JOURNAL_RULES G-78 + note 30).
    const reconItems = created.items.filter((item) => item.itemKind === "RECONCILIATION");
    expect(reconItems).toHaveLength(10);
    expect(reconItems.map((item) => item.reconKind)).toEqual([
      "AR",
      "AP",
      "CASH",
      "BANK_REC",
      "VAT",
      "INVENTORY",
      "GRNI",
      "WIP",
      "FIXED_ASSETS",
      "NOTES",
    ]);
    expect(created.items.every((item) => item.isBlocking)).toBe(true);
    expect(created.items.every((item) => item.status === "PENDING")).toBe(true);
    // The positions are dense and ordered.
    expect(created.items.map((item) => item.position)).toEqual(
      Array.from({ length: 16 }, (_, index) => index + 1),
    ); // PHASE-068 (W-324 — T-06): 15 → 16 (the accrual auto-reversal item the sixth review, position 16). PHASE-066 (W-293 — T-08): 14 → 15 (the going-concern item the fifth review, position 15). PHASE-061 (W-197 — T-05, dated 2026-12-13): 13 → 14 (+1 REVIEW — the G-78 gift-card liability reconciliation item; JOURNAL_RULES G-78 + note 30; this reader's copy extended in the SAME increment, the W-134 mirror class)

    // The console read: the persisted plan + the LIVE overlay (no runs
    // yet — every reconciliation item renders NOT_RUN).
    const console = await withTenant(TENANT_W62, async () => service.getChecklist(w62Jan));
    expect(console.checklist.id).toBe(created.checklist.id);
    const overlay = console.items.filter((item) => item.itemKind === "RECONCILIATION");
    expect(overlay.every((item) => item.liveState === "NOT_RUN")).toBe(true);

    // ONE plan per period — the second create refuses typed.
    await expect(
      withTenant(TENANT_W62, async () =>
        service.createChecklist(ACTOR, { periodId: w62Jan }),
      ),
    ).rejects.toMatchObject({ code: "CLOSING_CHECKLIST_STATE" });
  });

  it("the verify law: NOT_RUN refuses typed; the REAL green AR run verifies the item with its evidence; the stamps are terminal", async () => {
    const plan = await withTenant(TENANT_W62, async () =>
      closingStore.findChecklistByPeriod(w62Jan),
    );
    const items = await withTenant(TENANT_W62, async () =>
      closingStore.listItems(plan!.id),
    );
    const apItem = items.find((item) => item.reconKind === "AP")!;

    // No AP run as-of — the verify refuses typed.
    await expect(
      withTenant(TENANT_W62, async () => service.verifyItem(ACTOR, { itemId: apItem.id })),
    ).rejects.toMatchObject({
      code: "CLOSING_VERIFICATION_REFUSED",
      details: { reconKind: "AP", runState: "NOT_RUN" },
    });

    // The REAL AR check (0 control vs 0 subledger — the green run).
    const arRun = await withTenant(TENANT_W62, async () =>
      reconciliationService.runArCheck({
        asOf: "2026-01-31",
        runMode: "ON_DEMAND",
        checkedBy: ACTOR,
      }),
    );
    expect(arRun.status).toBe("OK");

    const arItem = items.find((item) => item.reconKind === "AR")!;
    const verified = await withTenant(TENANT_W62, async () =>
      service.verifyItem(ACTOR, { itemId: arItem.id }),
    );
    expect(verified.status).toBe("VERIFIED");
    expect(verified.verifiedBy).toBe(ACTOR);
    const evidence = verified.evidence as {
      kind: string;
      runId: string;
      diffCount: number;
    };
    expect(evidence.kind).toBe("reconciliation-run");
    expect(evidence.runId).toBe(arRun.id);
    expect(evidence.diffCount).toBe(0);

    // The stamps are terminal — the re-verify refuses typed.
    await expect(
      withTenant(TENANT_W62, async () =>
        service.verifyItem(ACTOR, { itemId: arItem.id }),
      ),
    ).rejects.toMatchObject({ code: "CLOSING_ITEM_STATE" });
  });

  it("the ladder: the close act refuses over an unverified blocking item (naming the first offender) and the period stays OPEN", async () => {
    const plan = await withTenant(TENANT_W62, async () =>
      closingStore.findChecklistByPeriod(w62Jan),
    );
    const attempt = await withTenant(TENANT_W62, async () =>
      service.closePeriod(ACTOR, { checklistId: plan!.id }).catch((error: { code?: string; message?: string }) => error),
    );
    expect(attempt).toMatchObject({ code: "CHECKLIST_NOT_SATISFIED" });
    expect((attempt as { message?: string }).message).toContain("AP subledger");

    const period = await withTenant(TENANT_W62, async () => store.findPeriodById(w62Jan));
    expect(period!.status).toBe("OPEN");
  });

  it("the waive law: the blank reason refuses typed; a waived item passes the ladder; the close act drives the STANDING machinery (soft-close → LOCK) and lands the plan COMPLETED — and never re-runs over the landed close", async () => {
    const plan = await withTenant(TENANT_W62, async () =>
      closingStore.findChecklistByPeriod(w62Jan),
    );
    const items = await withTenant(TENANT_W62, async () =>
      closingStore.listItems(plan!.id),
    );
    const apItem = items.find((item) => item.reconKind === "AP")!;

    // The blank reason is the typed refusal.
    await expect(
      withTenant(TENANT_W62, async () =>
        service.waiveItem(ACTOR, { itemId: apItem.id, reason: "   " }),
      ),
    ).rejects.toMatchObject({ code: "CLOSING_WAIVE_REASON_REQUIRED" });

    // The documented waiver.
    const waived = await withTenant(TENANT_W62, async () =>
      service.waiveItem(ACTOR, {
        itemId: apItem.id,
        reason: "no AP activity in the fixture period",
      }),
    );
    expect(waived.status).toBe("WAIVED");
    expect(waived.waiveReason).toBe("no AP activity in the fixture period");

    // The remaining blocking items (the not-applicable path).
    await waiveRemaining(TENANT_W62, plan!.id);

    // THE CLOSE ACT: the ladder passes, the live PC-04 gate passes, the
    // standing machinery drives OPEN → SOFT_CLOSED → LOCKED.
    const closed = await withTenant(TENANT_W62, async () =>
      service.closePeriod(ACTOR, { checklistId: plan!.id }),
    );
    expect(closed.period.status).toBe("LOCKED");
    expect(closed.checklist.status).toBe("COMPLETED");
    expect(closed.checklist.completedBy).toBe(ACTOR);
    expect(closed.checklist.completedAt).not.toBeNull();

    // The landed close never re-runs.
    await expect(
      withTenant(TENANT_W62, async () =>
        service.closePeriod(ACTOR, { checklistId: plan!.id }),
      ),
    ).rejects.toMatchObject({ code: "CLOSING_CHECKLIST_STATE" });

    // The create act refuses over a LOCKED period (the plan PRECEDES
    // the lock).
    await expect(
      withTenant(TENANT_W62, async () =>
        service.createChecklist(ACTOR, { periodId: w62Jan }),
      ),
    ).rejects.toMatchObject({ code: "CLOSING_CHECKLIST_STATE" });
  });

  it("the live PC-04 gate: a BROKEN core run refuses the verify AND the close even over a fully-waived plan; the real green run heals and the close lands", async () => {
    // A fresh February plan.
    const created = await withTenant(TENANT_W62, async () =>
      service.createChecklist(ACTOR, { periodId: w62Feb }),
    );

    // The BROKEN core run (the nightly job's own row class, seeded
    // through the reconciliation store's insert — the PC-04 gate's own
    // arm: the engine's word, never the stamps alone).
    await withTenant(TENANT_W62, async () => {
      await journal.insertReconciliationRun({
        kind: "AR",
        asOf: "2026-02-28",
        status: "BROKEN",
        controlBalance: "100.0000",
        subledgerBalance: "60.0000",
        diffCount: 1,
        diff: [{ partnerId: "fixture", delta: "40.0000" }],
        runMode: "NIGHTLY",
        checkedBy: null,
      });
    });

    // The verify act refuses over the BROKEN run (the live read).
    const items = await withTenant(TENANT_W62, async () =>
      closingStore.listItems(created.checklist.id),
    );
    const arItem = items.find((item) => item.reconKind === "AR")!;
    await expect(
      withTenant(TENANT_W62, async () =>
        service.verifyItem(ACTOR, { itemId: arItem.id }),
      ),
    ).rejects.toMatchObject({
      code: "CLOSING_VERIFICATION_REFUSED",
      details: { reconKind: "AR", runState: "BROKEN", diffCount: 1 },
    });

    // The waiver sweep (the AR item included, with its reason).
    await waiveRemaining(TENANT_W62, created.checklist.id);

    // THE LIVE PC-04 GATE: the close refuses even over the fully-waived
    // plan — the engine's own word is the gate, never the stamps alone.
    await expect(
      withTenant(TENANT_W62, async () =>
        service.closePeriod(ACTOR, { checklistId: created.checklist.id }),
      ),
    ).rejects.toMatchObject({
      code: "RECONCILIATION_BROKEN",
      details: { kind: "AR", diffCount: 1 },
    });
    const period = await withTenant(TENANT_W62, async () => store.findPeriodById(w62Feb));
    expect(period!.status).toBe("OPEN");

    // The heal: the REAL green AR run (the same as-of, a later
    // created_at — the latest-run read supersedes the BROKEN row) —
    // the close lands.
    await withTenant(TENANT_W62, async () =>
      reconciliationService.runArCheck({
        asOf: "2026-02-28",
        runMode: "ON_DEMAND",
        checkedBy: ACTOR,
      }),
    );
    const closed = await withTenant(TENANT_W62, async () =>
      service.closePeriod(ACTOR, { checklistId: created.checklist.id }),
    );
    expect(closed.period.status).toBe("LOCKED");
    expect(closed.checklist.status).toBe("COMPLETED");
  });

  it("the re-arm law: a REOPENED period re-arms the completed plan and the close re-runs (the plan follows the period's own lifecycle)", async () => {
    await withTenant(TENANT_W62, async () => {
      await periodService.reopen(ACTOR, w62Jan, "W-62 spec: the re-arm arm");
    });
    const reopened = await withTenant(TENANT_W62, async () => store.findPeriodById(w62Jan));
    expect(reopened!.status).toBe("OPEN");

    const plan = await withTenant(TENANT_W62, async () =>
      closingStore.findChecklistByPeriod(w62Jan),
    );
    expect(plan!.status).toBe("COMPLETED");

    // The close act re-arms the plan and re-runs the ladder + the live
    // gate + the drive — the period lands LOCKED again.
    const closed = await withTenant(TENANT_W62, async () =>
      service.closePeriod(ACTOR, { checklistId: plan!.id }),
    );
    expect(closed.period.status).toBe("LOCKED");
    expect(closed.checklist.status).toBe("COMPLETED");

    // The re-arm audit trail exists.
    const auditRows = await suClient.query(
      `SELECT COUNT(*)::int AS count FROM audit_events
        WHERE tenant_id = $1 AND action = 'accounting.closing_checklist_rearmed'`,
      [TENANT_W62],
    );
    expect(auditRows.rows[0].count).toBeGreaterThanOrEqual(1);
  });
});

describe("A-04 — the group period-close orchestration", () => {
  it("the reads: every member's state with an audit row per read; the open member period blocks; the open IC voucher blocks the eliminations; the parent's own open period blocks; ZERO cross-tenant writes", async () => {
    // The member's journal + audit counts BEFORE (the zero-write law).
    const memberJournalsBefore = await suClient.query(
      `SELECT COUNT(*)::int AS count FROM journal_entries WHERE tenant_id = $1`,
      [TENANT_W62_MEMBER],
    );
    const memberAuditBefore = await suClient.query(
      `SELECT COUNT(*)::int AS count FROM audit_events
        WHERE tenant_id = $1 AND action = 'accounting.closing_group_member_read'`,
      [TENANT_W62_MEMBER],
    );

    const status = await withTenant(TENANT_W62_OWNER, async () =>
      service.groupCloseStatus(ACTOR, {
        groupId,
        windowStart: "2026-01-01",
        windowEnd: "2026-01-31",
      }),
    );

    // The member step: not ready (its January is OPEN).
    expect(status.members).toHaveLength(1);
    const member = status.members[0]!;
    expect(member.memberTenantId).toBe(TENANT_W62_MEMBER);
    expect(member.ready).toBe(false);
    expect(member.periods.some((period) => period.name === "FY2026-01")).toBe(true);
    expect(member.blockers.join(" ")).toContain("OPEN");

    // The elimination step: not ready (the member open + the voucher).
    expect(status.eliminations.ready).toBe(false);
    expect(status.eliminations.openVouchers).toHaveLength(1);
    expect(status.eliminations.openVouchers[0]!.voucherNo).toBe("ICV-W62-001");
    expect(status.eliminations.openVouchers[0]!.holderTenantId).toBe(TENANT_W62_OWNER);

    // The parent step: not ready.
    expect(status.parent.ready).toBe(false);

    // The orchestration order: MEMBER_CLOSE first, the eliminations,
    // then the parent's own close.
    expect(status.orchestration.map((step) => step.step)).toEqual([
      "MEMBER_CLOSE",
      "PARENT_ELIMINATIONS",
      "PARENT_CLOSE",
    ]);
    expect(status.orchestration.every((step) => !step.ready)).toBe(true);

    // THE READ-AUDIT DISCIPLINE: the member's audit trail gained the
    // closing_group_member_read rows.
    const memberAuditAfter = await suClient.query(
      `SELECT COUNT(*)::int AS count FROM audit_events
        WHERE tenant_id = $1 AND action = 'accounting.closing_group_member_read'`,
      [TENANT_W62_MEMBER],
    );
    expect(memberAuditAfter.rows[0].count).toBeGreaterThan(memberAuditBefore.rows[0].count);

    // ZERO CROSS-TENANT WRITES: the member's journal count unchanged.
    const memberJournalsAfter = await suClient.query(
      `SELECT COUNT(*)::int AS count FROM journal_entries WHERE tenant_id = $1`,
      [TENANT_W62_MEMBER],
    );
    expect(memberJournalsAfter.rows[0].count).toBe(memberJournalsBefore.rows[0].count);
  });

  it("the full close in order: the member closes through its own plan; the voucher POSTS; the parent closes last — every step flips ready", async () => {
    // The member's own close plan (its own tenant, its own ladder).
    const memberPlan = await withTenant(TENANT_W62_MEMBER, async () =>
      service.createChecklist(ACTOR, { periodId: memberJan }),
    );
    await waiveRemaining(TENANT_W62_MEMBER, memberPlan.checklist.id);
    const memberClosed = await withTenant(TENANT_W62_MEMBER, async () =>
      service.closePeriod(ACTOR, { checklistId: memberPlan.checklist.id }),
    );
    expect(memberClosed.period.status).toBe("LOCKED");

    // The voucher POSTS (the G-70 pair's terminal state).
    await withTenant(TENANT_W62_OWNER, async () => {
      const voucher = (await icStore.listVouchers()).find(
        (row) => row.voucherNo === "ICV-W62-001",
      );
      await icStore.updateVoucherStatus(voucher!.id, "POSTED");
    });

    // The intermediate read: the member ready, the eliminations ready,
    // the parent still not (its own January is OPEN).
    const intermediate = await withTenant(TENANT_W62_OWNER, async () =>
      service.groupCloseStatus(ACTOR, {
        groupId,
        windowStart: "2026-01-01",
        windowEnd: "2026-01-31",
      }),
    );
    expect(intermediate.members[0]!.ready).toBe(true);
    expect(intermediate.eliminations.ready).toBe(true);
    expect(intermediate.eliminations.openVouchers).toHaveLength(0);
    expect(intermediate.parent.ready).toBe(false);

    // The parent closes last.
    const ownerPlan = await withTenant(TENANT_W62_OWNER, async () =>
      service.createChecklist(ACTOR, { periodId: ownerJan }),
    );
    await waiveRemaining(TENANT_W62_OWNER, ownerPlan.checklist.id);
    const ownerClosed = await withTenant(TENANT_W62_OWNER, async () =>
      service.closePeriod(ACTOR, { checklistId: ownerPlan.checklist.id }),
    );
    expect(ownerClosed.period.status).toBe("LOCKED");

    // THE FINAL READ: every step ready, in order.
    const final = await withTenant(TENANT_W62_OWNER, async () =>
      service.groupCloseStatus(ACTOR, {
        groupId,
        windowStart: "2026-01-01",
        windowEnd: "2026-01-31",
      }),
    );
    expect(final.orchestration.every((step) => step.ready)).toBe(true);
    expect(final.parent.ready).toBe(true);
    expect(final.parent.checklists.find((row) => row.periodName === "FY2026-01")?.status).toBe(
      "COMPLETED",
    );
  });

  it("the 404 parity: an unknown group refuses typed", async () => {
    await expect(
      withTenant(TENANT_W62_OWNER, async () =>
        service.groupCloseStatus(ACTOR, {
          groupId: generateUuidV7(),
          windowStart: "2026-01-01",
          windowEnd: "2026-01-31",
        }),
      ),
    ).rejects.toMatchObject({ code: "CLOSING_GROUP_NOT_FOUND" });
  });
});
