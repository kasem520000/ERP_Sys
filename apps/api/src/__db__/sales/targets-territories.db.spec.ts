import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { ensureTestDb, superuserClient } from "../test-db";
import { closeDb } from "../../infra/db/client";
import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PostingBudgetGuard } from "../../modules/budgeting/application/posting-guard";
import { TerritoryService } from "../../modules/sales/application/territory-service";
import { TargetService } from "../../modules/sales/application/target-service";
import {
  SalesTargetInvalidError,
  TerritoryAssignmentError,
  TerritoryAssignmentOverlapError,
  TerritoryInputInvalidError,
} from "../../modules/sales/domain/sales-errors";

/**
 * PHASE-060 (W-178 — T-05, dated 2026-12-12) ·
 * `targets-territories.db.spec` — THE TARGETS + TERRITORIES + THE
 * VS-ACTUAL THROUGH THE 057 DATASET LAW (the acceptance #3's own proof:
 * «targets vs actual per rep/team/territory; the aggregation reads the
 * governed dataset, never raw SQL at the surface» — D-05/D-06's letter),
 * against the REAL embedded PostgreSQL + the REAL dataset executor
 * (the EXPLAIN budget + the whitelist + the bound parameters):
 *
 * - T1 THE TERRITORY TREE: the create floors (the code/name shapes, the
 *   A7 not-found parent), the soft-disable-first delete (a referenced
 *   territory disables, never hard-deletes; an unreferenced one
 *   hard-deletes).
 * - T2 THE ASSIGNMENT WINDOWS: the exactly-one-target law (both-null +
 *   both-set refuse), the window-order law, **THE OVERLAP LAW** (the
 *   clear typed error naming the conflicting window; the disjoint
 *   window lands), the removal, the partner's at-a-date resolution.
 * - S1 THE TARGET REGISTER: the axis floors (REP requires the user, TEAM
 *   the label, TERRITORY the territory), the period floors, the amount
 *   floor, the NULLS-NOT-DISTINCT natural key (the duplicate axis ×
 *   period refuses), the A7 territory.
 * - S2 THE VS-ACTUAL (THE DATASET LAW): the REP lane through the
 *   EMAIL BRIDGE (the resolved user's POSTED invoice counts; the
 *   unresolved user renders REP_LANE_UNRESOLVED — the honest N/A,
 *   never a fabricated attribution); the TEAM axis renders the honest
 *   TEAM_ACTUAL_UNAVAILABLE; the TERRITORY axis counts the assigned
 *   partners' POSTED invoices in the period window only (the
 *   out-of-window + the DRAFT + the unassigned partner excluded); the
 *   achievement percent exact + the division guard.
 */

const TENANT = "66000660-6600-4600-8660-660006607800";
const ACTOR = "66000660-0000-4600-8660-0000000000aa";
const REP_USER = "66000660-0000-4600-8660-0000000000b1";
const NO_REP_USER = "66000660-0000-4600-8660-0000000000b2";
const REP_ID = "66000660-0000-4600-8660-0000000000c1";
const PARTNER_ASSIGNED = "66000660-0000-4600-8660-0000000000d1";
const PARTNER_FOREIGN = "66000660-0000-4600-8660-0000000000d2";

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService(), new PostingBudgetGuard(audit));
const territories = new TerritoryService(audit);
const targets = new TargetService(audit);

let su: Client;
let branchId = "";
let arControlId = "";
let revenueGlId = "";
let territoryId = "";
let childTerritoryId = "";

async function postArItem(docId: string, amount: string, entryDate: string, partnerId: string): Promise<string> {
  const result = await posting.post({
    source: { docType: "sales_invoice", docId, operation: "post" },
    entryDate,
    description: { en: `W178 AR item ${docId}`, ar: "بند مدين" },
    currency: "SAR",
    lines: [
      { accountId: arControlId, direction: "DEBIT", amount, partnerId },
      { accountId: revenueGlId, direction: "CREDIT", amount },
    ],
  });
  return result.journalEntryId;
}

async function seedInvoice(
  invoiceId: string,
  partnerId: string,
  entryDate: string,
  status: "POSTED" | "DRAFT",
  journalId: string | null,
  totalNet: string,
  repId: string | null,
): Promise<void> {
  await su.query(
    `INSERT INTO sales_invoices (id, tenant_id, branch_id, customer_id, sales_rep_id, kind,
                                  invoice_no, invoice_date, due_date, currency_code, status,
                                  posting_date, posted_by, posted_at, posted_journal_id,
                                  total_net, total_tax, total_gross)
     VALUES ($1, $2, $3, $4, $5::uuid, 'CREDIT', $6, $7::date, $7::date, 'SAR', $8,
             CASE WHEN $8 = 'POSTED' THEN $7::date ELSE NULL END,
             CASE WHEN $8 = 'POSTED' THEN $9::uuid ELSE NULL END,
             CASE WHEN $8 = 'POSTED' THEN now() ELSE NULL END,
             $10::uuid,
             $11::numeric, 0, $11::numeric)
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [
      invoiceId,
      TENANT,
      branchId,
      partnerId,
      repId,
      `W178-${invoiceId.slice(-12)}`,
      entryDate,
      status,
      ACTOR,
      journalId,
      totalNet,
    ],
  );
}

beforeAll(async () => {
  ensureTestDb();
  su = await superuserClient();

  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W178 (targets)', 'مستأجر الأهداف', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT],
  );
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status) VALUES
       ($1, 'w178-actor@fixture.test', 'W178 Actor', 'x', 'ACTIVE'),
       ($2, 'w178-rep@fixture.test', 'W178 Rep User', 'x', 'ACTIVE'),
       ($3, 'w178-norep@fixture.test', 'W178 NoRep User', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [ACTOR, REP_USER, NO_REP_USER],
  );

  await withTenant(TENANT, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    const { findActivePurpose, findAccountByCode } = await import(
      "../../modules/accounting/infrastructure/accounting.store"
    );
    const ar = await findActivePurpose("AR_CONTROL");
    const revenue = await findAccountByCode("4100");
    if (ar === undefined || revenue === undefined) {
      throw new Error("W178 fixture accounts missing");
    }
    arControlId = ar.accountId;
    revenueGlId = revenue.id;

    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(audit);
    await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });

    const { insertBranch } = await import("../../modules/tenancy/infrastructure/tenancy.store");
    const branchRow = await insertBranch({
      code: "W178-HQ",
      name: "W178 Headquarters",
      nameAr: "المركز الرئيسي",
      address: null,
    });
    branchId = branchRow.id;

    // THE EMAIL BRIDGE'S OWN HALF: the rep register row sharing the
    // resolved user's email (the registers' one shared identity field —
    // the D-05 reconciliation this wave discloses).
    await su.query(
      `INSERT INTO sales_reps (id, tenant_id, code, name, email, status)
       VALUES ($1, $2, 'W178-REP', 'W178 Rep', 'w178-rep@fixture.test', 'ACTIVE')
       ON CONFLICT (id, tenant_id) DO NOTHING`,
      [REP_ID, TENANT],
    );
  });

  await su.query(
    `INSERT INTO partners (id, tenant_id, kind, code, name, name_ar, status) VALUES
       ($1, $2, 'CUSTOMER', 'W178-ASG', 'W178 Assigned Customer', 'عميل مُسند', 'ACTIVE'),
       ($3, $2, 'CUSTOMER', 'W178-FRN', 'W178 Foreign Customer', 'عميل خارجي', 'ACTIVE')
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [PARTNER_ASSIGNED, TENANT, PARTNER_FOREIGN],
  );

  // THE REAL POSTING ENGINE — four AR journals (the POSTED invoices'
  // anchors): the rep lane's invoice · the territory partner's invoice ·
  // the out-of-window territory invoice · the unassigned partner's
  // invoice (excluded by the LANE, never by a shape violation — the
  // ck_sales_invoices_posted_shape floor honored).
  const journalIds = await withTenant(TENANT, async () => [
    await postArItem("66000660-0000-4600-8660-0000000000e1", "800.0000", "2026-06-10", PARTNER_ASSIGNED),
    await postArItem("66000660-0000-4600-8660-0000000000e2", "500.0000", "2026-06-20", PARTNER_ASSIGNED),
    await postArItem("66000660-0000-4600-8660-0000000000e3", "700.0000", "2026-10-01", PARTNER_ASSIGNED),
    await postArItem("66000660-0000-4600-8660-0000000000e5", "999.0000", "2026-06-15", PARTNER_FOREIGN),
  ]);

  await seedInvoice("66000660-0000-4600-8660-0000000000f1", PARTNER_ASSIGNED, "2026-06-10", "POSTED", journalIds[0]!, "800", REP_ID);
  await seedInvoice("66000660-0000-4600-8660-0000000000f2", PARTNER_ASSIGNED, "2026-06-20", "POSTED", journalIds[1]!, "500", null);
  await seedInvoice("66000660-0000-4600-8660-0000000000f3", PARTNER_ASSIGNED, "2026-10-01", "POSTED", journalIds[2]!, "700", null);
  await seedInvoice("66000660-0000-4600-8660-0000000000f4", PARTNER_ASSIGNED, "2026-06-15", "DRAFT", null, "111", null);
  await seedInvoice("66000660-0000-4600-8660-0000000000f5", PARTNER_FOREIGN, "2026-06-15", "POSTED", journalIds[3]!, "999", null);
}, 180_000);

afterAll(async () => {
  await su.end();
  await closeDb();
});

describe("PHASE-060 W-178 the territories + the targets (T-05)", () => {
  it("T1: the territory tree — the floors, the soft-disable-first delete, the A7", async () => {
    const parent = await withTenant(TENANT, async () =>
      territories.create({
        code: "KSA",
        name: "Kingdom",
        nameAr: "المملكة",
        parentId: null,
        ruleNote: null,
        ruleNoteAr: null,
        note: null,
        noteAr: null,
        actorId: ACTOR,
      }),
    );
    territoryId = parent.id;
    const child = await withTenant(TENANT, async () =>
      territories.create({
        code: "KSA-W",
        name: "Western Region",
        nameAr: "المنطقة الغربية",
        parentId: parent.id,
        ruleNote: null,
        ruleNoteAr: null,
        note: null,
        noteAr: null,
        actorId: ACTOR,
      }),
    );
    childTerritoryId = child.id;
    expect(child.parentId).toBe(parent.id);
    // The name floor + the self-parent floor + the A7 parent, each its own
    // world (the per-arm-world law).
    await withTenant(TENANT, async () =>
      expect(
        territories.create({
          code: "X",
          name: "",
          nameAr: null,
          parentId: null,
          ruleNote: null,
          ruleNoteAr: null,
          note: null,
          noteAr: null,
          actorId: ACTOR,
        }),
      ).rejects.toBeInstanceOf(TerritoryInputInvalidError),
    );
    await withTenant(TENANT, async () =>
      expect(
        territories.update(parent.id, { parentId: parent.id }, ACTOR),
      ).rejects.toBeInstanceOf(TerritoryInputInvalidError),
    );
    await withTenant(TENANT, async () =>
      expect(
        territories.create({
          code: "Y",
          name: "Bad Parent",
          nameAr: null,
          parentId: "00000000-0000-4000-8000-000000000099",
          ruleNote: null,
          ruleNoteAr: null,
          note: null,
          noteAr: null,
          actorId: ACTOR,
        }),
      ).rejects.toMatchObject({ code: "TERRITORY_NOT_FOUND" }),
    );
    // The unreferenced child hard-deletes.
    const removed = await withTenant(TENANT, async () => territories.remove(childTerritoryId, ACTOR));
    expect(removed).toEqual({ deleted: true, disabled: false });
    // The referenced parent (after T2 assigns a window) soft-disables —
    // proven after T2.
  });

  it("T2: the assignment windows — the target laws, THE OVERLAP LAW, the resolution", async () => {
    // The exactly-one-target law: both-null refuses, both-set refuses.
    await withTenant(TENANT, async () =>
      expect(
        territories.addAssignment(
          territoryId,
          { partnerId: null, userId: null, validFrom: "2026-01-01", validTo: null, note: null, noteAr: null },
          ACTOR,
        ),
      ).rejects.toBeInstanceOf(TerritoryAssignmentError),
    );
    await withTenant(TENANT, async () =>
      expect(
        territories.addAssignment(
          territoryId,
          { partnerId: PARTNER_ASSIGNED, userId: ACTOR, validFrom: "2026-01-01", validTo: null, note: null, noteAr: null },
          ACTOR,
        ),
      ).rejects.toBeInstanceOf(TerritoryAssignmentError),
    );
    // The window-order law.
    await withTenant(TENANT, async () =>
      expect(
        territories.addAssignment(
          territoryId,
          { partnerId: PARTNER_ASSIGNED, userId: null, validFrom: "2026-06-01", validTo: "2026-01-01", note: null, noteAr: null },
          ACTOR,
        ),
      ).rejects.toBeInstanceOf(TerritoryInputInvalidError),
    );
    // The assigned partner's window lands (covers June).
    const assignment = await withTenant(TENANT, async () =>
      territories.addAssignment(
        territoryId,
        { partnerId: PARTNER_ASSIGNED, userId: null, validFrom: "2026-01-01", validTo: "2026-12-31", note: null, noteAr: null },
        ACTOR,
      ),
    );
    expect(assignment.validFrom).toBe("2026-01-01");
    // THE OVERLAP LAW: the same partner's overlapping window refuses
    // with the clear typed error naming the conflict.
    await withTenant(TENANT, async () =>
      expect(
        territories.addAssignment(
          territoryId,
          { partnerId: PARTNER_ASSIGNED, userId: null, validFrom: "2026-06-01", validTo: "2026-08-01", note: null, noteAr: null },
          ACTOR,
        ),
      ).rejects.toBeInstanceOf(TerritoryAssignmentOverlapError),
    );
    // A DISJOINT window on the same lane lands (the law forbids overlap,
    // never adjacency).
    const disjoint = await withTenant(TENANT, async () =>
      territories.addAssignment(
        territoryId,
        { partnerId: PARTNER_ASSIGNED, userId: null, validFrom: "2027-01-01", validTo: null, note: null, noteAr: null },
        ACTOR,
      ),
    );
    expect(disjoint.validFrom).toBe("2027-01-01");
    // The rep lane is a DIFFERENT lane (no cross-lane overlap).
    const repAssignment = await withTenant(TENANT, async () =>
      territories.addAssignment(
        territoryId,
        { partnerId: null, userId: REP_USER, validFrom: "2026-06-01", validTo: null, note: null, noteAr: null },
        ACTOR,
      ),
    );
    expect(repAssignment.userId).toBe(REP_USER);
    // The partner's at-a-date resolution: the newest active window.
    const resolved = await withTenant(TENANT, async () =>
      territories.partnerTerritory(PARTNER_ASSIGNED, "2026-06-15"),
    );
    expect(resolved?.territoryId).toBe(territoryId);
    // The removal.
    await withTenant(TENANT, async () => territories.removeAssignment(territoryId, disjoint.id, ACTOR));
    // The referenced territory now soft-disables (never a hard delete).
    const removed = await withTenant(TENANT, async () => territories.remove(territoryId, ACTOR));
    expect(removed).toEqual({ deleted: false, disabled: true });
    const after = await withTenant(TENANT, async () => territories.find(territoryId));
    expect(after.isActive).toBe(false);
  });

  it("S1: the target register — the axis/period/amount floors, the natural key", async () => {
    // The axis floors.
    await withTenant(TENANT, async () =>
      expect(
        targets.create({
          targetKind: "REP",
          targetUserId: null,
          targetTerritoryId: null,
          teamLabel: null,
          periodYear: 2026,
          periodMonth: 6,
          amount: "1000",
          currencyCode: "SAR",
          note: null,
          noteAr: null,
          actorId: ACTOR,
        }),
      ).rejects.toBeInstanceOf(SalesTargetInvalidError),
    );
    await withTenant(TENANT, async () =>
      expect(
        targets.create({
          targetKind: "TEAM",
          targetUserId: null,
          targetTerritoryId: null,
          teamLabel: null,
          periodYear: 2026,
          periodMonth: 6,
          amount: "1000",
          currencyCode: "SAR",
          note: null,
          noteAr: null,
          actorId: ACTOR,
        }),
      ).rejects.toBeInstanceOf(SalesTargetInvalidError),
    );
    await withTenant(TENANT, async () =>
      expect(
        targets.create({
          targetKind: "TERRITORY",
          targetUserId: null,
          targetTerritoryId: null,
          teamLabel: null,
          periodYear: 2026,
          periodMonth: 6,
          amount: "1000",
          currencyCode: "SAR",
          note: null,
          noteAr: null,
          actorId: ACTOR,
        }),
      ).rejects.toBeInstanceOf(SalesTargetInvalidError),
    );
    // The period + amount floors.
    await withTenant(TENANT, async () =>
      expect(
        targets.create({
          targetKind: "TEAM",
          targetUserId: null,
          targetTerritoryId: null,
          teamLabel: "Field",
          periodYear: 1999,
          periodMonth: 6,
          amount: "1000",
          currencyCode: "SAR",
          note: null,
          noteAr: null,
          actorId: ACTOR,
        }),
      ).rejects.toBeInstanceOf(SalesTargetInvalidError),
    );
    await withTenant(TENANT, async () =>
      expect(
        targets.create({
          targetKind: "TEAM",
          targetUserId: null,
          targetTerritoryId: null,
          teamLabel: "Field",
          periodYear: 2026,
          periodMonth: 13,
          amount: "1000",
          currencyCode: "SAR",
          note: null,
          noteAr: null,
          actorId: ACTOR,
        }),
      ).rejects.toBeInstanceOf(SalesTargetInvalidError),
    );
    await withTenant(TENANT, async () =>
      expect(
        targets.create({
          targetKind: "TEAM",
          targetUserId: null,
          targetTerritoryId: null,
          teamLabel: "Field",
          periodYear: 2026,
          periodMonth: 6,
          amount: "-1",
          currencyCode: "SAR",
          note: null,
          noteAr: null,
          actorId: ACTOR,
        }),
      ).rejects.toBeInstanceOf(SalesTargetInvalidError),
    );
    // The happy rows (the four lanes the S2 read pairs).
    const repTarget = await withTenant(TENANT, async () =>
      targets.create({
        targetKind: "REP",
        targetUserId: REP_USER,
        targetTerritoryId: null,
        teamLabel: null,
        periodYear: 2026,
        periodMonth: 6,
        amount: "1000",
        currencyCode: "SAR",
        note: null,
        noteAr: null,
        actorId: ACTOR,
      }),
    );
    expect(repTarget.targetKind).toBe("REP");
    await withTenant(TENANT, async () =>
      targets.create({
        targetKind: "REP",
        targetUserId: NO_REP_USER,
        targetTerritoryId: null,
        teamLabel: null,
        periodYear: 2026,
        periodMonth: 6,
        amount: "500",
        currencyCode: "SAR",
        note: null,
        noteAr: null,
        actorId: ACTOR,
      }),
    );
    await withTenant(TENANT, async () =>
      targets.create({
        targetKind: "TEAM",
        targetUserId: null,
        targetTerritoryId: null,
        teamLabel: "Field Team",
        periodYear: 2026,
        periodMonth: 6,
        amount: "5000",
        currencyCode: "SAR",
        note: null,
        noteAr: null,
        actorId: ACTOR,
      }),
    );
    await withTenant(TENANT, async () =>
      targets.create({
        targetKind: "TERRITORY",
        targetUserId: null,
        targetTerritoryId: territoryId,
        teamLabel: null,
        periodYear: 2026,
        periodMonth: 6,
        amount: "1200",
        currencyCode: "SAR",
        note: null,
        noteAr: null,
        actorId: ACTOR,
      }),
    );
    // The NULLS-NOT-DISTINCT natural key: the same axis × period refuses.
    await withTenant(TENANT, async () =>
      expect(
        targets.create({
          targetKind: "REP",
          targetUserId: REP_USER,
          targetTerritoryId: null,
          teamLabel: null,
          periodYear: 2026,
          periodMonth: 6,
          amount: "999",
          currencyCode: "SAR",
          note: null,
          noteAr: null,
          actorId: ACTOR,
        }),
      ).rejects.toMatchObject({ cause: { code: "23505" } }),
    );
  });

  it("S2: THE VS-ACTUAL — the dataset law: the rep bridge, the honest N/As, the territory window", async () => {
    const rows = await withTenant(TENANT, async () => targets.vsActual({ year: 2026, month: 6, limit: 50 }));
    expect(rows).toHaveLength(4);
    const byKind = new Map(rows.map((row) => [`${row.targetKind}:${row.teamLabel ?? row.targetUserId ?? row.targetTerritoryId ?? ""}`, row]));
    // THE REP LANE (resolved through the email bridge): the rep's POSTED
    // invoice inside June = 800 (the 700 October invoice excluded; the
    // DRAFT excluded; achievement = 800/1000 = 80%).
    const rep = byKind.get(`REP:${REP_USER}`)!;
    expect(Number(rep.actualAmount)).toBe(800);
    expect(rep.actualInvoiceCount).toBe(1);
    expect(rep.achievementPercent).toBe("80.00");
    expect(rep.naReason).toBeNull();
    expect(rep.drillRoute).toBe(`/sales/invoices?rep=${REP_ID}`);
    // THE UNRESOLVED REP LANE: the honest N/A (never a fabricated zero).
    const noRep = byKind.get(`REP:${NO_REP_USER}`)!;
    expect(noRep.actualAmount).toBeNull();
    expect(noRep.naReason).toBe("REP_LANE_UNRESOLVED");
    expect(noRep.achievementPercent).toBeNull();
    // THE TEAM AXIS: the honest N/A record (D-05's own letter).
    const team = byKind.get("TEAM:Field Team")!;
    expect(team.actualAmount).toBeNull();
    expect(team.naReason).toBe("TEAM_ACTUAL_UNAVAILABLE");
    // THE TERRITORY AXIS: the assigned partner's POSTED invoices inside
    // June = 800 + 500 = 1300 (the October 700 out-of-window, the DRAFT
    // 111, the unassigned partner's 999 all excluded; achievement =
    // 1300/1200 = 108.33%).
    const territory = byKind.get(`TERRITORY:${territoryId}`)!;
    expect(Number(territory.actualAmount)).toBe(1300);
    expect(territory.actualInvoiceCount).toBe(2);
    expect(territory.achievementPercent).toBe("108.33");
  });
});
