import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  ACTOR,
  APPROVER,
  ensureApprover,
  setupAccountingFixture,
  su,
  withTenant,
} from "../accounting/fixtures";
import { TENANT_B } from "../test-db";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { ProvisionsService } from "../../modules/ifrs/application/provisions-service";
import { InboxService } from "../../modules/notifications/application/inbox-service";
import { WarrantiesService } from "../../modules/sales/application/warranties";
import {
  ContingencyNotFoundError,
  ContingencyOutflowInvalidError,
  ProvisionBalanceInvalidError,
  ProvisionChecklistIncompleteError,
  ProvisionCodeInvalidError,
  ProvisionEvidenceRequiredError,
  ProvisionMovementKindInvalidError,
  ProvisionMovementStateError,
  ProvisionNotFoundError,
  ProvisionReleaseIncompleteError,
  ProvisionScheduleInvalidError,
  ProvisionStatusInvalidError,
  ProvisionTypeInvalidError,
} from "../../modules/ifrs/domain/ifrs-errors";

/**
 * PHASE-066 (W-292 — T-07, CR-42, L2-11/IAS 37) ·
 * `provisions.db.spec` — THE PROVISIONS + CONTINGENCIES ROUND-TRIP on
 * real PostgreSQL 16 (the acceptance criterion §6.6's own letter):
 *
 * - L1 **THE MOVEMENTS BALANCE WALKTHROUGH** — the acceptance's own
 *   core: the BR-110-gated recognition ADDITION → the USE → the
 *   RELEASE → **THE REVERSAL** (the corrected release's negation) →
 *   the D-06 manual schedule step → the top-up ADDITION → the final
 *   USE — every movement posting its balanced journal through the
 *   ENGINE (the D-04 monopoly, the 0258 purpose pair on the engine's
 *   own journals) + the APPEND-ONLY ledger rows + **the balance fold
 *   EXACT at every step** + the over-draw refusal with ZERO writes;
 * - L2 **THE BR-110 PRESENT-OBLIGATION CHECKLIST GATE** — the
 *   incomplete trio's recognition REFUSES typed with ZERO journals
 *   (the row stays DRAFT) + the D-05 evidence law + the taxonomy floor
 *   + the DRAFT-plane trio completion + the not-found (A7);
 * - L3 **THE D-06 SCHEDULE VIEW** — the posted/pending rows with the
 *   engine's own entry nos + the engine-derived released/remaining
 *   totals + the folded balance (the whole truth) + the seq band;
 * - L4 **THE WARRANTY FORMALIZATION (D-14)** — a warranty row seeded
 *   through the 039 MACHINERY ITSELF (WarrantiesService over a real
 *   partner + item), the register's warranty-type provision linked
 *   through the warranty_link, derived + tie-checked: the derived
 *   population (every ACTIVE 039 row exactly once, never re-posted —
 *   the derivation writes nothing) + the link tie (the register's
 *   warranty row's folded balance == its posted movements' fold) +
 *   the voided 039 row leaves the ACTIVE population honestly;
 * - L5 **THE CONTINGENCIES REGISTER — WITHOUT RECOGNITION** — the
 *   disclosure-only law on real PostgreSQL: the whole lifecycle
 *   (create → activate → resolve) posts ZERO journals (the count
 *   proof) + the honest NULL amount estimate + the ladder;
 * - L6 **THE RLS ISOLATION PAIR (A2/A7)** — the neighbor tenant reads
 *   ZERO rows on every surface, the unknown + foreign ids render
 *   identically;
 * - L7 **THE TYPED REFUSALS** — the honest floors (the code shape,
 *   the outflow ladder, the movement state floors, the
 *   RELEASED-with-balance refusal).
 */

/** The DEDICATED tenant (the W-288…W-291 precedent — never pollute shared goldens). */
const TENANT_W292 = "29202920-0292-4292-8292-292029202920";

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());
const provisions = new ProvisionsService(audit, posting);
const warranties = new WarrantiesService(audit, new InboxService());

const COMPLETE_TRIO = {
  presentObligation: true,
  probableOutflow: true,
  reliableEstimate: true,
} as const;

const LITIGATION_EVIDENCE = "the W-292 fixture: the counsel's letter CL-2026/37 (two open claims)";
const WARRANTY_EVIDENCE = "the W-292 fixture: the warranty register's own claim history WH-2026/14";

let provisionExpenseAccountId = "";
let provisionLiabilityAccountId = "";
let provisionId = "";
let reversalTargetId = "";
let warrantyProvisionId = "";

interface LineRow {
  account_id: string;
  direction: string;
  amount: string;
  base_amount: string;
  operation: string;
  entry_date: string;
}

/** The engine's own journals for one provision source (the su-side
 * read — the W-290/W-291 journalLines helper precedent verbatim). */
async function provisionJournalLines(sourceId: string): Promise<LineRow[]> {
  const client = await su();
  const result = await client.query<LineRow>(
    `SELECT l.account_id, l.direction, l.amount::text AS amount,
            l.base_amount::text AS base_amount, e.operation, e.entry_date::text AS entry_date
     FROM journal_entries e
     JOIN journal_lines l ON l.journal_entry_id = e.id AND l.tenant_id = e.tenant_id
     WHERE e.tenant_id = $1 AND e.source_type = 'provision' AND e.source_id = $2
     ORDER BY e.entry_date, e.created_at, l.line_no`,
    [TENANT_W292, sourceId],
  );
  await client.end();
  return result.rows;
}

/** A su-side COUNT probe (the zero-writes plane). */
async function countRows(query: string, params: unknown[]): Promise<number> {
  const client = await su();
  const result = await client.query<{ count: string }>(query, params);
  await client.end();
  return Number.parseInt(result.rows[0]!.count, 10);
}

/** The tenant's own provision journal count (the zero-journal proofs). */
function provisionJournalCount(): Promise<number> {
  return countRows(
    `SELECT COUNT(*)::text AS "count" FROM journal_entries WHERE tenant_id = $1`,
    [TENANT_W292],
  );
}

beforeAll(async () => {
  await setupAccountingFixture();
  await ensureApprover();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W292 (provisions + contingencies)', 'مستأجر المخصصات والأحداث الطارئة', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W292],
  );
  await su0.end();

  await withTenant(TENANT_W292, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    // THE 0258 PURPOSE PAIR maps at provisioning (the IAS 37 journals'
    // own legs — every movement posting resolves through them).
    const accounting = await import("../../modules/accounting/infrastructure/accounting.store");
    const expense = await accounting.findActivePurpose("PROVISION_EXPENSE");
    const liability = await accounting.findActivePurpose("PROVISION_LIABILITY");
    if (expense === undefined || liability === undefined) {
      throw new Error("the W-292 fixture purposes are missing (the 0258 pair)");
    }
    provisionExpenseAccountId = expense.accountId;
    provisionLiabilityAccountId = liability.accountId;

    // THE FISCAL YEARS (the walkthrough's acts post across FY2026's
    // REGULAR months; the D-06 row's own due dates reach into FY2027).
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(audit);
    await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });
    await periods.createYear(ACTOR, {
      name: "FY2027",
      startDate: "2027-01-01",
      endDate: "2027-12-31",
    });

    // THE 039 FIXTURE (L4's own seed): a real partner + a real item,
    // then the warranty row THROUGH THE 039 MACHINERY ITSELF
    // (WarrantiesService.create — the derivation's own source
    // register, never a su-plane fabricate).
    const partnersStore = await import("../../modules/partners/infrastructure/partners.store");
    const partner = await partnersStore.insertPartner({
      kind: "CUSTOMER",
      code: "W292-CUST-01",
      name: "The W-292 warranty customer",
      nameAr: "عميل الضمان",
      taxNumber: null,
      creditLimit: null,
      creditTermsId: null,
      priceListId: null,
    });
    const itemsStore = await import("../../modules/items/infrastructure/items.store");
    const uom = (await itemsStore.listUoms())[0]!;
    const item = await itemsStore.insertItem({
      sku: "W292-ITEM-01",
      name: "The W-292 warrantied pump",
      nameAr: "مضخة الضمان",
      kind: "STOCK",
      uomId: uom.id,
      categoryId: null,
      taxCodeId: null,
      costingMethod: "WAC",
      trackBatch: false,
      trackSerial: false,
      trackImei: false,
      hasExpiry: false,
      reorderLevel: null,
      reorderQty: null,
      basePrice: "1500.000000",
    });
    await warranties.create(
      {
        partnerId: partner.id,
        itemId: item.id,
        serialNo: "SN-W292-4417",
        invoiceId: null,
        jobCardId: null,
        startDate: "2026-06-01",
        terms: { durationMonths: 12, coverage: "REPAIR", basis: "INVOICE_DATE" },
        note: "the W-292 fixture warranty",
        noteAr: null,
        actorId: ACTOR,
      },
    );
    // a SECOND 039 row — the void fixture (the ACTIVE-population
    // proof: a voided warranty leaves the derived population
    // honestly).
    const second = await warranties.create(
      {
        partnerId: partner.id,
        itemId: item.id,
        serialNo: "SN-W292-4418",
        invoiceId: null,
        jobCardId: null,
        startDate: "2026-06-01",
        terms: { durationMonths: 6, coverage: "REPLACE", basis: "INVOICE_DATE" },
        note: null,
        noteAr: null,
        actorId: ACTOR,
      },
    );
    await warranties.void(second.id, ACTOR);
  });
}, 180_000);

afterAll(async () => {
  const { closeDb } = await import("../../infra/db/client");
  await closeDb();
});

describe("PHASE-066 W-292 L1 — THE MOVEMENTS BALANCE WALKTHROUGH (the acceptance's own core)", () => {
  it("THE AUTHORING ACT: the row lands DRAFT with ZERO journals behind it", async () => {
    const journalsBefore = await provisionJournalCount();
    const row = await withTenant(TENANT_W292, () =>
      provisions.createProvision(
        {
          code: "PRV-W292-LIT",
          type: "LITIGATION",
          description: "the product-liability claim (the W-292 walkthrough fixture)",
          measurementBasis: "the counsel's expected-value assessment over the two open claims",
          amount: "12000.0000",
          currencyCode: "SAR",
          recognitionChecklist: COMPLETE_TRIO,
          evidence: LITIGATION_EVIDENCE,
        },
        ACTOR,
      ),
    );
    provisionId = row.id;
    expect(row.status).toBe("DRAFT");
    expect(row.recognitionChecklist).toEqual(COMPLETE_TRIO);
    expect(await provisionJournalCount()).toBe(journalsBefore);
    // the movement ledger is empty — the honest zero.
    const walk = await withTenant(TENANT_W292, () => provisions.provisionMovements(provisionId));
    expect(walk.movements).toEqual([]);
    expect(walk.balance).toBe("0.0000");
  });

  it("THE BR-110-GATED RECOGNITION: the balanced ADDITION journal on the ENGINE'S OWN journals + the first fact + the fold EXACT", async () => {
    const result = await withTenant(TENANT_W292, () =>
      provisions.recognizeProvision(provisionId, { recognitionDate: "2026-12-19" }, ACTOR),
    );
    expect(result.provision.status).toBe("ACTIVE");
    expect(result.balance).toBe("12000.0000");
    expect(result.movement.kind).toBe("ADDITION");
    expect(result.movement.journalEntryNo).not.toBeNull();
    // THE ENGINE'S OWN JOURNALS (the balanced pair on the 0258
    // purposes — DR PROVISION_EXPENSE · CR PROVISION_LIABILITY).
    const lines = await provisionJournalLines(provisionId);
    expect(lines).toHaveLength(2);
    const debit = lines.find((line) => line.direction === "DEBIT")!;
    const credit = lines.find((line) => line.direction === "CREDIT")!;
    expect(debit.account_id).toBe(provisionExpenseAccountId);
    expect(credit.account_id).toBe(provisionLiabilityAccountId);
    expect(debit.amount).toBe("12000.0000");
    expect(credit.amount).toBe("12000.0000");
    expect(debit.operation).toBe("recognize");
  });

  it("THE USE → THE RELEASE → THE FOLD EXACT at every step (the balanced journals each)", async () => {
    // THE USE: the obligation settled — DR LIABILITY · CR EXPENSE.
    const use = await withTenant(TENANT_W292, () =>
      provisions.postProvisionMovement(
        provisionId,
        { kind: "USE", amount: "-4000.0000", movedAt: "2026-12-20" },
        ACTOR,
      ),
    );
    expect(use.balance).toBe("8000.0000");
    expect(use.movement.kind).toBe("USE");
    // THE RELEASE: no longer required — the same journal shape.
    const release = await withTenant(TENANT_W292, () =>
      provisions.postProvisionMovement(
        provisionId,
        { kind: "RELEASE", amount: "-3500.0000", movedAt: "2026-12-20" },
        ACTOR,
      ),
    );
    reversalTargetId = release.movement.id;
    expect(release.balance).toBe("4500.0000");
    // the balanced USE + RELEASE journals on the engine's own rows.
    const lines = await provisionJournalLines(provisionId);
    // recognize + use + release = three journals, six lines.
    expect(lines).toHaveLength(6);
    const useLines = lines.filter((line) => line.operation.startsWith("move_"));
    expect(useLines).toHaveLength(4);
    const useDebit = useLines.find((line) => line.direction === "DEBIT")!;
    expect(useDebit.account_id).toBe(provisionLiabilityAccountId);
    expect(useLines.filter((line) => line.direction === "CREDIT")[0]!.account_id).toBe(
      provisionExpenseAccountId,
    );
  });

  it("THE REVERSAL: the corrected release's negation (the D-03 corrections law — the reversed row's facts stand forever)", async () => {
    const reversal = await withTenant(TENANT_W292, () =>
      provisions.postProvisionMovement(
        provisionId,
        { kind: "REVERSAL", reversesMovementId: reversalTargetId, movedAt: "2026-12-21" },
        ACTOR,
      ),
    );
    // the negation is COMPUTED from the reversed row: −(−3500) = +3500.
    expect(reversal.movement.amount).toBe("3500.0000");
    expect(reversal.movement.kind).toBe("REVERSAL");
    expect(reversal.balance).toBe("8000.0000");
    // the reversed row's facts STAND — the ledger never edits.
    const walk = await withTenant(TENANT_W292, () => provisions.provisionMovements(provisionId));
    const reversed = walk.movements.find((row) => row.id === reversalTargetId)!;
    expect(reversed.kind).toBe("RELEASE");
    expect(reversed.amount).toBe("-3500.0000");
    expect(walk.movements).toHaveLength(4);
    expect(walk.balance).toBe("8000.0000");
  });

  it("THE D-06 MANUAL SCHEDULE STEP + THE TOP-UP ADDITION + THE FINAL USE — the fold EXACTLY zero + THE RELEASED TERMINAL", async () => {
    // the schedule step: 12000 over 3 months → row 1 = 4000.
    const scheduleRow = await withTenant(TENANT_W292, () =>
      provisions.releaseProvisionScheduleRow(
        provisionId,
        { releaseMonths: 3, releaseDate: "2026-12-22" },
        ACTOR,
      ),
    );
    expect(scheduleRow.row).toMatchObject({ seq: 1, amount: "4000.0000" });
    expect(scheduleRow.movement.amount).toBe("-4000.0000");
    expect(scheduleRow.balance).toBe("4000.0000");
    // the schedule row's journal rides the INV-013 release key.
    const scheduleLines = await provisionJournalLines(provisionId);
    expect(scheduleLines.filter((line) => line.operation === "release_1")).toHaveLength(2);
    // the top-up ADDITION (a remeasurement) + the final USE.
    const topUp = await withTenant(TENANT_W292, () =>
      provisions.postProvisionMovement(
        provisionId,
        { kind: "ADDITION", amount: "500.0000", movedAt: "2026-12-22" },
        ACTOR,
      ),
    );
    expect(topUp.balance).toBe("4500.0000");
    const finalUse = await withTenant(TENANT_W292, () =>
      provisions.postProvisionMovement(
        provisionId,
        { kind: "USE", amount: "-4500.0000", movedAt: "2026-12-23" },
        ACTOR,
      ),
    );
    expect(finalUse.balance).toBe("0.0000");
    // THE COMPLETE LEDGER: seven facts, the balance fold EXACTLY zero.
    const walk = await withTenant(TENANT_W292, () => provisions.provisionMovements(provisionId));
    expect(walk.movements.map((row) => [row.kind, row.amount])).toEqual([
      ["ADDITION", "12000.0000"],
      ["USE", "-4000.0000"],
      ["RELEASE", "-3500.0000"],
      ["REVERSAL", "3500.0000"],
      ["RELEASE", "-4000.0000"],
      ["ADDITION", "500.0000"],
      ["USE", "-4500.0000"],
    ]);
    expect(walk.balance).toBe("0.0000");
    // THE RELEASED TERMINAL (the honest completion — the balance
    // EXACTLY zero; the terminal posts NOTHING itself).
    const journalsBefore = await provisionJournalCount();
    const released = await withTenant(TENANT_W292, () =>
      provisions.completeProvision(provisionId, ACTOR),
    );
    expect(released.status).toBe("RELEASED");
    expect(await provisionJournalCount()).toBe(journalsBefore);
    // a terminal row never re-enters the movement plane.
    await expect(
      withTenant(TENANT_W292, () =>
        provisions.postProvisionMovement(
          provisionId,
          { kind: "USE", amount: "-100.0000" },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(ProvisionMovementStateError);
  });

  it("THE OVER-DRAW REFUSAL: a movement below zero refuses typed with ZERO writes (never a negative provision)", async () => {
    const row = await withTenant(TENANT_W292, () =>
      provisions.createProvision(
        {
          code: "PRV-W292-OC",
          type: "ONEROUS_CONTRACT",
          description: "the onerous lease contract (the W-292 over-draw fixture)",
          measurementBasis: "the least-cost exit assessment over the remaining term",
          amount: "1000.0000",
          currencyCode: "SAR",
          recognitionChecklist: COMPLETE_TRIO,
          evidence: "the W-292 fixture: the lease study LS-2026/12",
        },
        ACTOR,
      ),
    );
    await withTenant(TENANT_W292, () =>
      provisions.recognizeProvision(row.id, { recognitionDate: "2026-12-19" }, ACTOR),
    );
    const journalsBefore = await provisionJournalCount();
    const factsBefore = await countRows(
      `SELECT COUNT(*)::text AS "count" FROM provision_movements WHERE tenant_id = $1`,
      [TENANT_W292],
    );
    await expect(
      withTenant(TENANT_W292, () =>
        provisions.postProvisionMovement(
          row.id,
          { kind: "USE", amount: "-1000.0001", movedAt: "2026-12-24" },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(ProvisionBalanceInvalidError);
    expect(await provisionJournalCount()).toBe(journalsBefore);
    expect(
      await countRows(
        `SELECT COUNT(*)::text AS "count" FROM provision_movements WHERE tenant_id = $1`,
        [TENANT_W292],
      ),
    ).toBe(factsBefore);
    // the balanced kind↔sign floor refuses a positive USE outright.
    await expect(
      withTenant(TENANT_W292, () =>
        provisions.postProvisionMovement(row.id, { kind: "USE", amount: "100.0000" }, ACTOR),
      ),
    ).rejects.toBeInstanceOf(ProvisionMovementKindInvalidError);
  });
});

describe("PHASE-066 W-292 L2 — THE BR-110 PRESENT-OBLIGATION CHECKLIST GATE", () => {
  it("THE INCOMPLETE TRIO's recognition REFUSES typed with ZERO journals — the row stays DRAFT", async () => {
    const row = await withTenant(TENANT_W292, () =>
      provisions.createProvision(
        {
          code: "PRV-W292-RES",
          type: "RESTRUCTURING",
          description: "the plant-closure restructuring plan",
          measurementBasis: "the plan's own cost schedule over the termination benefits",
          amount: "9000.0000",
          currencyCode: "SAR",
          recognitionChecklist: {
            presentObligation: true,
            probableOutflow: false,
            reliableEstimate: true,
          },
          evidence: "the W-292 fixture: the board's restructuring resolution BR-2026/08",
        },
        ACTOR,
      ),
    );
    const journalsBefore = await provisionJournalCount();
    await expect(
      withTenant(TENANT_W292, () =>
        provisions.recognizeProvision(row.id, { recognitionDate: "2026-12-19" }, ACTOR),
      ),
    ).rejects.toBeInstanceOf(ProvisionChecklistIncompleteError);
    expect(await provisionJournalCount()).toBe(journalsBefore);
    const after = await withTenant(TENANT_W292, () => provisions.getProvision(row.id));
    expect(after.status).toBe("DRAFT");
    // THE DRAFT-PLANE COMPLETION: the trio completed on the DRAFT
    // row, the gate opens, the recognition lands green.
    await withTenant(TENANT_W292, () =>
      provisions.updateProvision(
        row.id,
        { recognitionChecklist: COMPLETE_TRIO },
        ACTOR,
      ),
    );
    const green = await withTenant(TENANT_W292, () =>
      provisions.recognizeProvision(row.id, { recognitionDate: "2026-12-19" }, ACTOR),
    );
    expect(green.provision.status).toBe("ACTIVE");
    expect(green.balance).toBe("9000.0000");
  });

  it("THE D-05 EVIDENCE LAW + the taxonomy floor refuse typed with ZERO writes", async () => {
    const rowsBefore = await countRows(
      `SELECT COUNT(*)::text AS "count" FROM provisions WHERE tenant_id = $1`,
      [TENANT_W292],
    );
    await expect(
      withTenant(TENANT_W292, () =>
        provisions.createProvision(
          {
            code: "PRV-W292-NOEV",
            type: "LITIGATION",
            description: "the evidence probe",
            measurementBasis: "the basis probe",
            amount: "100.0000",
            currencyCode: "SAR",
            recognitionChecklist: COMPLETE_TRIO,
            evidence: null,
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(ProvisionEvidenceRequiredError);
    await expect(
      withTenant(TENANT_W292, () =>
        provisions.createProvision(
          {
            code: "PRV-W292-BADTYPE",
            type: "PROVISION",
            description: "the taxonomy probe",
            measurementBasis: "the basis probe",
            amount: "100.0000",
            currencyCode: "SAR",
            recognitionChecklist: COMPLETE_TRIO,
            evidence: "the probe letter",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(ProvisionTypeInvalidError);
    expect(
      await countRows(
        `SELECT COUNT(*)::text AS "count" FROM provisions WHERE tenant_id = $1`,
        [TENANT_W292],
      ),
    ).toBe(rowsBefore);
    // the honest not-found (A7 parity).
    const unknown = "00000000-0000-4000-8000-0000000000f3";
    await expect(
      withTenant(TENANT_W292, () => provisions.getProvision(unknown)),
    ).rejects.toBeInstanceOf(ProvisionNotFoundError);
  });
});

describe("PHASE-066 W-292 L3 — THE D-06 SCHEDULE VIEW (the disclosures plane)", () => {
  it("the posted/pending rows with the engine's own entry nos + the engine-derived totals + the folded balance (the whole truth)", async () => {
    // A DEDICATED ACTIVE fixture (the schedule view + the release
    // ladder ride the RECOGNIZED register — the grants wave's own
    // ACTIVE-only floor; the first draft read the RELEASED walkthrough
    // row here and the status floor refused honestly, caught live at
    // this wave's DB run, re-sequenced in the same increment):
    // recognize 12000 → post schedule row 1 (−4000) → two direct USE
    // movements (−8000) — the folded balance reaches ZERO with 2/3 of
    // the schedule still pending (the whole-truth pin: the folded
    // balance ≠ the schedule's remainingTotal).
    const row = await withTenant(TENANT_W292, () =>
      provisions.createProvision(
        {
          code: "PRV-W292-SCH",
          type: "OTHER",
          description: "the schedule-view fixture (the W-292 L3 probe)",
          measurementBasis: "the straight-line release probe basis",
          amount: "12000.0000",
          currencyCode: "SAR",
          recognitionChecklist: COMPLETE_TRIO,
          evidence: "the W-292 fixture: the schedule probe letter SP-2026/03",
        },
        ACTOR,
      ),
    );
    await withTenant(TENANT_W292, () =>
      provisions.recognizeProvision(row.id, { recognitionDate: "2026-12-19" }, ACTOR),
    );
    await withTenant(TENANT_W292, () =>
      provisions.releaseProvisionScheduleRow(
        row.id,
        { releaseMonths: 3, releaseDate: "2026-12-22" },
        ACTOR,
      ),
    );
    await withTenant(TENANT_W292, () =>
      provisions.postProvisionMovement(
        row.id,
        { kind: "USE", amount: "-4000.0000", movedAt: "2026-12-23" },
        ACTOR,
      ),
    );
    await withTenant(TENANT_W292, () =>
      provisions.postProvisionMovement(
        row.id,
        { kind: "USE", amount: "-4000.0000", movedAt: "2026-12-23" },
        ACTOR,
      ),
    );
    const view = await withTenant(TENANT_W292, () => provisions.provisionSchedule(row.id, 3));
    expect(view.provisionCode).toBe("PRV-W292-SCH");
    expect(view.recognitionDate).toBe("2026-12-19");
    expect(view.releasedTotal).toBe("4000.0000");
    expect(view.remainingTotal).toBe("8000.0000");
    // THE WHOLE TRUTH: the folded ledger balance (the direct movements
    // moved it too, not just the schedule rows — the balance reached
    // zero with the schedule 1/3 posted).
    expect(view.balance).toBe("0.0000");
    expect(view.complete).toBe(false);
    expect(view.rows.map((r) => [r.seq, r.posted, r.entryNo === null])).toEqual([
      [1, true, false],
      [2, false, true],
      [3, false, true],
    ]);
    // the seq band floor (the typed schedule refusal).
    await expect(
      withTenant(TENANT_W292, () =>
        provisions.releaseProvisionScheduleRow(row.id, { releaseMonths: 3, seq: 4 }, ACTOR),
      ),
    ).rejects.toBeInstanceOf(ProvisionScheduleInvalidError);
  });
});

describe("PHASE-066 W-292 L4 — THE WARRANTY FORMALIZATION (D-14 — the 039 liability on seeded fixtures)", () => {
  it("the warranty-type provision formalizes the seeded 039 row: derived, tie-checked, never re-posted", async () => {
    // the register's warranty-type provision linked to the seeded 039
    // row (the D-14 tie by construction — the link resolves at
    // authoring).
    const salesReturnsStore = await import("../../modules/sales/infrastructure/returns.store");
    const activeWarranties = await withTenant(TENANT_W292, () =>
      salesReturnsStore.listWarranties({ status: "ACTIVE", limit: 10 }),
    );
    expect(activeWarranties).toHaveLength(1);
    const warrantyId = activeWarranties[0]!.id;

    const row = await withTenant(TENANT_W292, () =>
      provisions.createProvision(
        {
          code: "PRV-W292-WTY",
          type: "WARRANTY",
          description: "the FY2027 warranty provision over the seeded registration",
          measurementBasis: "the claims-history expected value over the 12-month coverage",
          amount: "5000.0000",
          currencyCode: "SAR",
          recognitionChecklist: COMPLETE_TRIO,
          evidence: WARRANTY_EVIDENCE,
          warrantyLink: warrantyId,
        },
        ACTOR,
      ),
    );
    warrantyProvisionId = row.id;
    expect(row.warrantyLink).toBe(warrantyId);
    // the recognition (BR-110 green + the ADDITION through the
    // engine) — the measured liability is the tenant's own evidenced
    // figure, posted through the movement plane.
    const recognized = await withTenant(TENANT_W292, () =>
      provisions.recognizeProvision(row.id, { recognitionDate: "2026-12-19" }, ACTOR),
    );
    expect(recognized.balance).toBe("5000.0000");

    // THE NO-RE-POST PROOF: the derivation changes NOTHING on the
    // registers (the 039 population + the journal count stand).
    const journalsBefore = await provisionJournalCount();
    const warrantiesBefore = await countRows(
      `SELECT COUNT(*)::text AS "count" FROM warranty_registrations WHERE tenant_id = $1`,
      [TENANT_W292],
    );
    const view = await withTenant(TENANT_W292, () => provisions.warrantyView());
    expect(await provisionJournalCount()).toBe(journalsBefore);
    expect(
      await countRows(
        `SELECT COUNT(*)::text AS "count" FROM warranty_registrations WHERE tenant_id = $1`,
        [TENANT_W292],
      ),
    ).toBe(warrantiesBefore);

    // THE DERIVED POPULATION: every ACTIVE 039 row exactly once — the
    // voided fixture row leaves the population honestly (the seeded
    // pair: one ACTIVE + one VOID).
    expect(view.activeWarrantyCount).toBe(1);
    expect(view.rows).toHaveLength(1);
    expect(view.rows[0]).toMatchObject({
      warrantyId,
      serialNo: "SN-W292-4417",
      status: "ACTIVE",
      linkedProvisionCodes: ["PRV-W292-WTY"],
    });

    // THE READ-ONLY TIE CHECK: the register's warranty row ties to the
    // 039 row it formalizes — its folded balance == its posted
    // movements' fold (the engine's own journals are every input).
    expect(view.allTied).toBe(true);
    const tie = view.provisions.find((p) => p.code === "PRV-W292-WTY")!;
    expect(tie.tied).toBe(true);
    expect(tie.warrantyLink).toBe(warrantyId);
    expect(tie.balance).toBe("5000.0000");
    const lines = await provisionJournalLines(warrantyProvisionId);
    expect(lines).toHaveLength(2);
    expect(lines.every((line) => line.operation === "recognize")).toBe(true);
  });

  it("the 039 machinery's own void act moves a row out of the ACTIVE population — the derivation follows honestly", async () => {
    // void the ACTIVE fixture row through the 039 machinery itself.
    const salesReturnsStore = await import("../../modules/sales/infrastructure/returns.store");
    const active = await withTenant(TENANT_W292, () =>
      salesReturnsStore.listWarranties({ status: "ACTIVE", limit: 10 }),
    );
    await withTenant(TENANT_W292, () => warranties.void(active[0]!.id, ACTOR));
    const view = await withTenant(TENANT_W292, () => provisions.warrantyView());
    // the derived population is now EMPTY (the honest absence — never
    // a fabricated warranty line); the register's warranty provision
    // still ties (the link RESOLVES on the 039 register even though
    // the row is VOID — the tie is the link's own resolution).
    expect(view.activeWarrantyCount).toBe(0);
    expect(view.rows).toEqual([]);
    expect(view.provisions.find((p) => p.code === "PRV-W292-WTY")!.tied).toBe(true);
    expect(view.allTied).toBe(true);
  });
});

describe("PHASE-066 W-292 L5 — THE CONTINGENCIES REGISTER — WITHOUT RECOGNITION (zero journals)", () => {
  it("the whole disclosure lifecycle posts ZERO journals + the honest NULL estimate + the ladder", async () => {
    const journalsBefore = await provisionJournalCount();
    const row = await withTenant(TENANT_W292, () =>
      provisions.createContingency(
        {
          code: "CTG-W292-01",
          nature: "the patent-infringement claim",
          description: "the competitor's claim letter — a possible obligation, remote outflow",
          possibleOutflow: "REMOTE",
          amountEstimate: null,
          currencyCode: "SAR",
          evidence: "the W-292 fixture: the claim letter CL-2026/31",
        },
        ACTOR,
      ),
    );
    expect(row.status).toBe("DRAFT");
    // THE HONEST NULL estimate (a possible obligation may not be
    // reliably estimable — never a fabricated figure).
    expect(row.amountEstimate).toBeNull();
    // the DRAFT-only metadata edit (a re-assessed estimate lands on
    // the DRAFT row).
    const edited = await withTenant(TENANT_W292, () =>
      provisions.updateContingency(
        row.id,
        { amountEstimate: "25000.0000", possibleOutflow: "POSSIBLE" },
        ACTOR,
      ),
    );
    expect(edited.amountEstimate).toBe("25000.0000");
    expect(edited.possibleOutflow).toBe("POSSIBLE");
    // the disclosure activation + the RESOLVED terminal — NO journal
    // ever rides this register.
    const activated = await withTenant(TENANT_W292, () =>
      provisions.activateContingency(row.id, ACTOR),
    );
    expect(activated.status).toBe("ACTIVE");
    const resolved = await withTenant(TENANT_W292, () =>
      provisions.resolveContingency(row.id, ACTOR),
    );
    expect(resolved.status).toBe("RESOLVED");
    // **THE ZERO-JOURNAL PROOF** — the whole lifecycle posted NOTHING.
    expect(await provisionJournalCount()).toBe(journalsBefore);
    // the disclosure board reads the register (the disclosure pack's
    // own axes).
    const board = await withTenant(TENANT_W292, () =>
      provisions.listContingencies({ possibleOutflow: "POSSIBLE" }),
    );
    expect(board.map((c) => c.code)).toEqual(["CTG-W292-01"]);
    // the possible-outflow ladder floor.
    await expect(
      withTenant(TENANT_W292, () =>
        provisions.createContingency(
          {
            code: "CTG-W292-02",
            nature: "the ladder probe",
            description: "the probe",
            possibleOutflow: "CERTAIN",
            currencyCode: "SAR",
            evidence: "the probe letter",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(ContingencyOutflowInvalidError);
  });
});

describe("PHASE-066 W-292 L6 — THE RLS ISOLATION PAIR (A2/A7)", () => {
  it("the neighbor tenant reads ZERO rows on every surface; unknown and foreign ids render identically", async () => {
    // A2: the neighbor reads ZERO on every surface.
    const provisionsBoard = await withTenant(TENANT_B, () => provisions.listProvisions({}));
    expect(provisionsBoard).toHaveLength(0);
    const contingenciesBoard = await withTenant(TENANT_B, () =>
      provisions.listContingencies({}),
    );
    expect(contingenciesBoard).toHaveLength(0);
    const neighborWarrantyView = await withTenant(TENANT_B, () => provisions.warrantyView());
    expect(neighborWarrantyView.activeWarrantyCount).toBe(0);
    expect(neighborWarrantyView.rows).toEqual([]);
    expect(neighborWarrantyView.provisions).toEqual([]);
    expect(neighborWarrantyView.allTied).toBe(true);
    // A7 parity: an unknown uuid and the W-292 tenant's own ids render
    // the IDENTICAL honest not-found under the neighbor's RLS.
    const unknown = "00000000-0000-4000-8000-0000000000f4";
    await expect(withTenant(TENANT_B, () => provisions.getProvision(unknown))).rejects.toBeInstanceOf(
      ProvisionNotFoundError,
    );
    await expect(
      withTenant(TENANT_B, () => provisions.getProvision(provisionId)),
    ).rejects.toBeInstanceOf(ProvisionNotFoundError);
    await expect(
      withTenant(TENANT_B, () => provisions.getContingency(unknown)),
    ).rejects.toBeInstanceOf(ContingencyNotFoundError);
    await expect(
      withTenant(TENANT_B, () =>
        provisions.postProvisionMovement(
          provisionId,
          { kind: "USE", amount: "-100.0000" },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(ProvisionNotFoundError);
    await expect(
      withTenant(TENANT_B, () =>
        provisions.recognizeProvision(provisionId, {}, ACTOR),
      ),
    ).rejects.toBeInstanceOf(ProvisionNotFoundError);
  });
});

describe("PHASE-066 W-292 L7 — THE TYPED REFUSALS (the honest floors)", () => {
  it("the register floors + the DRAFT-only retire + the RELEASED-with-balance refusal", async () => {
    // the code shape floor.
    await expect(
      withTenant(TENANT_W292, () =>
        provisions.createProvision(
          {
            code: "prv",
            type: "OTHER",
            description: "the shape probe",
            measurementBasis: "the basis probe",
            amount: "100.0000",
            currencyCode: "SAR",
            recognitionChecklist: COMPLETE_TRIO,
            evidence: "the probe letter",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(ProvisionCodeInvalidError);
    // the DRAFT-only retire: an ACTIVE row never silently retires.
    const activeRows = await withTenant(TENANT_W292, () =>
      provisions.listProvisions({ status: "ACTIVE" }),
    );
    const retireTarget = activeRows[0]!;
    await expect(
      withTenant(TENANT_W292, () => provisions.retireProvision(retireTarget.id, APPROVER)),
    ).rejects.toBeInstanceOf(ProvisionStatusInvalidError);
    // a never-recognized DRAFT row retires cleanly (ZERO journals
    // behind it).
    const draftRow = await withTenant(TENANT_W292, () =>
      provisions.createProvision(
        {
          code: "PRV-W292-RETIRED",
          type: "OTHER",
          description: "the retire fixture",
          measurementBasis: "the basis probe",
          amount: "100.0000",
          currencyCode: "SAR",
          recognitionChecklist: COMPLETE_TRIO,
          evidence: "the probe letter",
        },
        ACTOR,
      ),
    );
    const retired = await withTenant(TENANT_W292, () =>
      provisions.retireProvision(draftRow.id, APPROVER),
    );
    expect(retired.status).toBe("RETIRED");
    // THE HONEST COMPLETION LAW: an outstanding balance refuses the
    // RELEASED terminal — never a silent truncation.
    await expect(
      withTenant(TENANT_W292, () => provisions.completeProvision(retireTarget.id, ACTOR)),
    ).rejects.toBeInstanceOf(ProvisionReleaseIncompleteError);
  });
});
