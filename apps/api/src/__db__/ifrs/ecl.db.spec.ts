import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  ACTOR,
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
import { ArQueriesService } from "../../modules/sales/application/ar-queries";
import { EclService } from "../../modules/ifrs/application/ecl-service";
import {
  EclRateConflictError,
  EclRateEvidenceRequiredError,
  EclRateNotFoundError,
  EclRunCodeConflictError,
  EclRunEvidenceMissingError,
  EclRunNoOpError,
  EclRunNotFoundError,
} from "../../modules/ifrs/domain/ifrs-errors";

/**
 * PHASE-066 (W-294 — T-13, CR-42/R-01, IFRS 9/R-01) · `ecl.db.spec` —
 * THE ECL ENGINE's round-trip on real PostgreSQL 16 (the phase doc
 * §2.10's own acceptance: the provision matrix computes the
 * allowance from the evidenced rates × the aging folds; the run posts
 * through the engine as ONE journal; the movement disclosed in the
 * provisions schedule):
 *
 * - L1 **THE BR-113 WALKTHROUGH** (the acceptance's own core, three
 *   tests): **THE REFUSAL** (a bucket carrying aging exposure without
 *   its evidenced rate refuses typed — ZERO journals, ZERO run rows —
 *   the D-05 law at its strongest) → **THE AUTHORING + THE WORKSHEET**
 *   (the missing rate lands with its evidence; the preview surfaces
 *   the five-row matrix + the standing + the delta, zero journals) →
 *   **THE FIRST RUN** (the CHARGE: ONE journal through the standing
 *   engine — DR 5950 ECL_EXPENSE · CR 1196 ECL_ALLOWANCE at the
 *   delta; the COMPLETED row with the matrix snapshot — every rate's
 *   citation riding it, the BR-113 trail).
 * - L2 **THE RELEASE PATH** (the direction law): the revised
 *   effective rates → the second run RELEASES through profit or loss
 *   (DR ECL_ALLOWANCE · CR ECL_EXPENSE) — ONE journal per run, the
 *   charge OR the release, NEVER BOTH; the standing fold follows.
 * - L3 **THE ZERO-DELTA NO-OP**: the unchanged matrix refuses typed —
 *   a zero journal never posts.
 * - L4 **THE D-13 AGING-FOLD MATH + THE SINGLE-SOURCE PARITY**: the
 *   SQL-side fold's per-bucket exposures EXACT vs the expected
 *   arithmetic + the EXISTING ar.aging machinery itself (the
 *   ArQueriesService read) agrees — never a second derivation.
 * - L5 **THE PROVISIONS-FAMILY MOVEMENT SCHEDULE**: the ECL
 *   charge/release lines with the engine's own journal entry nos +
 *   the run ledger's append-only law.
 * - L6 **THE RATE REGISTER CRUD**: the uq conflict + the D-05
 *   evidence refusal + the edit act with the evidence law re-firing
 *   + the not-found (A7).
 * - L7 **THE RUN CODE CONFLICT** — a run row is a fact once written.
 * - L8 **THE RLS ISOLATION PAIR (A2/A7)**: the neighbor tenant reads
 *   ZERO rows on every surface; unknown + foreign ids render
 *   identically.
 */

/** The DEDICATED tenant (the W-288…W-293 precedent — never pollute shared goldens). */
const TENANT_W294 = "29402940-0294-4294-8294-294029402940";

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());
const ecl = new EclService(audit, posting);
const arQueries = new ArQueriesService();

const AS_OF = "2026-06-30";
const RATE_EVIDENCE = "the W-294 fixture: the historical AR loss study 2026/09 (five years of collections)";
const REVISED_EVIDENCE = "the W-294 fixture: the revised loss study 2026/14 (the 90+ write-off history)";

let arControlId = "";
let cashGlId = "";
let eclExpenseAccountId = "";
let eclAllowanceAccountId = "";
let partnerId = "";

/** The five-invoice fixture — one per bucket, all open at 2026-06-30
 * (the due dates place each invoice solidly inside its bucket):
 * not_due 100,000 (due 2026-08-15) · 1_30 50,000 (due 2026-06-20, 10
 * days overdue) · 31_60 20,000 (due 2026-05-15, 46 days) · 61_90
 * 8,000 (due 2026-04-20, 71 days) · 90_plus 2,000 (due 2026-03-01,
 * 121 days). */
const INVOICES = [
  { id: "29402940-0000-4294-8294-0000000000e1", entry: "2026-01-10", due: "2026-08-15", amount: "100000.0000" },
  { id: "29402940-0000-4294-8294-0000000000e2", entry: "2026-03-05", due: "2026-06-20", amount: "50000.0000" },
  { id: "29402940-0000-4294-8294-0000000000e3", entry: "2026-03-05", due: "2026-05-15", amount: "20000.0000" },
  { id: "29402940-0000-4294-8294-0000000000e4", entry: "2026-03-05", due: "2026-04-20", amount: "8000.0000" },
  { id: "29402940-0000-4294-8294-0000000000e5", entry: "2026-01-10", due: "2026-03-01", amount: "2000.0000" },
] as const;

interface LineRow {
  account_id: string;
  direction: string;
  amount: string;
  operation: string;
  source_type: string;
  source_id: string;
}

/** The engine's own journals (the su-side read — the W-292/W-293
 * journalLines helper precedent). */
async function eclJournalLines(): Promise<LineRow[]> {
  const client = await su();
  const result = await client.query<LineRow>(
    `SELECT l.account_id, l.direction, l.amount::text AS amount,
            e.operation, e.source_type, e.source_id
     FROM journal_entries e
     JOIN journal_lines l ON l.journal_entry_id = e.id AND l.tenant_id = e.tenant_id
     WHERE e.tenant_id = $1 AND e.source_type = 'ecl_run'
     ORDER BY e.entry_date, e.created_at, l.line_no`,
    [TENANT_W294],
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

function eclRunRowCount(): Promise<number> {
  return countRows(`SELECT COUNT(*)::text AS count FROM ecl_runs WHERE tenant_id = $1`, [
    TENANT_W294,
  ]);
}

function eclJournalCount(): Promise<number> {
  return countRows(
    `SELECT COUNT(*)::text AS count FROM journal_entries WHERE tenant_id = $1 AND source_type = 'ecl_run'`,
    [TENANT_W294],
  );
}

/** The W-294 evidenced-rate authoring helper (the five-bucket matrix
 * over one effective date). */
async function authorMatrix(
  effectiveFrom: string,
  rates: ReadonlyArray<readonly [string, string]>,
  evidence: string,
): Promise<void> {
  for (const [bucket, lossRate] of rates) {
    await ecl.createRate(ACTOR, { bucket, lossRate, sourceEvidence: evidence, effectiveFrom });
  }
}

beforeAll(async () => {
  await setupAccountingFixture();
  await ensureApprover();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W294 (the ECL engine)', 'مستأجر الخسائر الائتمانية المتوقعة', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W294],
  );
  await su0.end();

  await withTenant(TENANT_W294, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics, insertBranch } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    // THE 0259 PURPOSE PAIR maps at provisioning (the G-84 charge/
    // release journals' own legs — every ECL posting resolves through
    // them) + the AR control the aging fold reads.
    const accounting = await import("../../modules/accounting/infrastructure/accounting.store");
    const expense = await accounting.findActivePurpose("ECL_EXPENSE");
    const allowance = await accounting.findActivePurpose("ECL_ALLOWANCE");
    const ar = await accounting.findActivePurpose("AR_CONTROL");
    const cashGl = await accounting.findAccountByCode("1111");
    if (expense === undefined || allowance === undefined || ar === undefined || cashGl === undefined) {
      throw new Error("the W-294 fixture purposes are missing (the 0259 pair + the AR control)");
    }
    eclExpenseAccountId = expense.accountId;
    eclAllowanceAccountId = allowance.accountId;
    arControlId = ar.accountId;
    cashGlId = cashGl.id;

    // The fiscal year covering the whole fixture + the runs.
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(audit);
    await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });

    await insertBranch({
      code: "W294-HQ",
      name: "W294 Headquarters",
      nameAr: "المركز الرئيسي",
      address: null,
    });

    // The AR partner (the aging fold's own counterparty).
    const partnersStore = await import("../../modules/partners/infrastructure/partners.store");
    const partner = await partnersStore.insertPartner({
      kind: "CUSTOMER",
      code: "W294-CUST-01",
      name: "The W-294 aging customer",
      nameAr: "عميل الأعمار",
      taxNumber: null,
      creditLimit: null,
      creditTermsId: null,
      priceListId: null,
    });
    partnerId = partner.id;
  });

  // THE FIVE-BUCKET AR FIXTURE — real posted open items through the
  // standing engine (the partner-bearing DEBIT rows on the AR control
  // account), each anchored on its own posted invoice register row
  // with its due date (the arOpenItemsAsOf machinery's own join —
  // the W-187 forecasting-spec idiom).
  const journalIds = await withTenant(TENANT_W294, async () => {
    const ids: string[] = [];
    for (const invoice of INVOICES) {
      const result = await posting.post({
        source: { docType: "sales_invoice", docId: invoice.id, operation: "post" },
        entryDate: invoice.entry,
        description: { en: `W294 AR item ${invoice.id}`, ar: "بند مدين" },
        currency: "SAR",
        lines: [
          { accountId: arControlId, direction: "DEBIT", amount: invoice.amount, partnerId },
          { accountId: cashGlId, direction: "CREDIT", amount: invoice.amount },
        ],
      });
      ids.push(result.journalEntryId);
    }
    return ids;
  });
  const su1 = await su();
  for (const [index, invoice] of INVOICES.entries()) {
    await su1.query(
      `INSERT INTO sales_invoices (id, tenant_id, branch_id, customer_id, kind,
                                    invoice_no, invoice_date, due_date, currency_code, status,
                                    posting_date, posted_by, posted_at, posted_journal_id,
                                    total_net, total_tax, total_gross)
       VALUES ($1, $2, (SELECT id FROM branches WHERE tenant_id = $2 AND code = 'W294-HQ'),
               $3, 'CREDIT', $4, $5::date, $6::date, 'SAR', 'POSTED',
               $5::date, $7::uuid, now(), $8::uuid, $9::numeric, 0, $9::numeric)
       ON CONFLICT (id, tenant_id) DO NOTHING`,
      [
        invoice.id,
        TENANT_W294,
        partnerId,
        `W294-${invoice.id.slice(-12)}`,
        invoice.entry,
        invoice.due,
        ACTOR,
        journalIds[index],
        invoice.amount,
      ],
    );
  }
  await su1.end();

  // THE EVIDENCED-RATE MATRIX — FOUR of the five buckets first (the
  // 90_plus refusal is L1a's own fixture); the fifth lands at L1b.
  await withTenant(TENANT_W294, async () => {
    await authorMatrix(
      "2026-01-01",
      [
        ["not_due", "0.5"],
        ["1_30", "1"],
        ["31_60", "2.5"],
        ["61_90", "5"],
      ],
      RATE_EVIDENCE,
    );
  });
});

afterAll(async () => {
  const { closeDb } = await import("../../infra/db/client");
  await closeDb();
});

describe("PHASE-066 W-294 — the ECL engine on real PostgreSQL 16", () => {
  it("L1a THE BR-113 REFUSAL — the exposed bucket without its evidenced rate refuses typed with ZERO journals and ZERO run rows", async () => {
    await withTenant(TENANT_W294, async () => {
      await expect(
        ecl.runEcl(ACTOR, { code: "ECL-Q2-2026", asOf: AS_OF }),
      ).rejects.toThrow(EclRunEvidenceMissingError);
      await expect(ecl.runEcl(ACTOR, { code: "ECL-Q2-2026", asOf: AS_OF })).rejects.toThrow(
        /90_plus/,
      );
    });
    expect(await eclRunRowCount()).toBe(0);
    expect(await eclJournalCount()).toBe(0);
  });

  it("L1b THE AUTHORING + THE WORKSHEET — the missing rate lands with its evidence; the preview surfaces the matrix with zero journals", async () => {
    await withTenant(TENANT_W294, async () => {
      await authorMatrix("2026-01-01", [["90_plus", "20"]], RATE_EVIDENCE);
      const preview = await ecl.previewMatrix(AS_OF);
      expect(preview.rows).toHaveLength(5);
      expect(preview.missingEvidence).toEqual([]);
      // 100000×0.5% + 50000×1% + 20000×2.5% + 8000×5% + 2000×20%
      // = 500 + 500 + 500 + 400 + 400 = 2300.
      expect(preview.totalAllowance).toBe("2300.0000");
      expect(preview.standingAllowance).toBe("0.0000");
      expect(preview.projectedDelta).toBe("2300.0000");
      expect(preview.rows.map((row) => `${row.bucket}=${row.allowance}`).join(" ")).toBe(
        "not_due=500.0000 1_30=500.0000 31_60=500.0000 61_90=400.0000 90_plus=400.0000",
      );
      // the citation rides every row (the BR-113 trail).
      for (const row of preview.rows) {
        expect(row.rateEvidence).toBe(RATE_EVIDENCE);
      }
    });
    expect(await eclJournalCount()).toBe(0);
    expect(await eclRunRowCount()).toBe(0);
  });

  it("L1c THE FIRST RUN — ONE journal through the standing engine (DR ECL_EXPENSE · CR ECL_ALLOWANCE) + the COMPLETED row with the matrix snapshot", async () => {
    let runId = "";
    let journalEntryId = "";
    await withTenant(TENANT_W294, async () => {
      const result = await ecl.runEcl(ACTOR, { code: "ECL-Q2-2026", asOf: AS_OF });
      runId = result.run.id;
      journalEntryId = result.journalEntryId;
      expect(result.direction).toBe("ECL_CHARGE");
      expect(result.entryNo).not.toBeNull();
      // THE RUN ROW: COMPLETED + the charge direction only (never both).
      expect(result.run.status).toBe("COMPLETED");
      expect(result.run.chargeAmount).toBe("2300.0000");
      expect(result.run.releaseAmount).toBe("0.0000");
      expect(result.run.journalId).toBe(journalEntryId);
      // THE MATRIX SNAPSHOT read-back — the evidenced rate matrix as
      // consumed at run time, every citation riding it.
      const row = await ecl.getRun(runId);
      expect(row.matrixSnapshot.buckets).toHaveLength(5);
      expect(row.matrixSnapshot.buckets!.map((bucket) => bucket.bucket).join(",")).toBe(
        "not_due,1_30,31_60,61_90,90_plus",
      );
      expect(row.matrixSnapshot.buckets!.every((bucket) => bucket.rateEvidence === RATE_EVIDENCE)).toBe(
        true,
      );
      expect(row.matrixSnapshot.standingAllowance).toBe("0.0000");
    });
    // THE G-84 JOURNAL SHAPE — the su-side read (the engine's own
    // legs on the 0259 purpose pair).
    const lines = await eclJournalLines();
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({
      account_id: eclExpenseAccountId,
      direction: "DEBIT",
      amount: "2300.0000",
      operation: "execute",
      source_type: "ecl_run",
      source_id: runId,
    });
    expect(lines[1]).toMatchObject({
      account_id: eclAllowanceAccountId,
      direction: "CREDIT",
      amount: "2300.0000",
    });
    expect(await eclRunRowCount()).toBe(1);
    expect(await eclJournalCount()).toBe(1);
  });

  it("L2 THE RELEASE PATH — the revised effective rates → the second run releases through profit or loss (ONE journal, never both)", async () => {
    // The revised matrix effective 2026-06-15 (the effective-window
    // versioning: a revised rate is a NEW effective date, never an
    // overwrite) — the 90_plus rate halves to 10%.
    await withTenant(TENANT_W294, async () => {
      await authorMatrix(
        "2026-06-15",
        [
          ["not_due", "0.5"],
          ["1_30", "1"],
          ["31_60", "2.5"],
          ["61_90", "5"],
          ["90_plus", "10"],
        ],
        REVISED_EVIDENCE,
      );
      // the preview honest about the projected release.
      const preview = await ecl.previewMatrix(AS_OF);
      expect(preview.totalAllowance).toBe("2100.0000");
      expect(preview.standingAllowance).toBe("2300.0000");
      expect(preview.projectedDelta).toBe("-200.0000");
      const result = await ecl.runEcl(ACTOR, { code: "ECL-Q2-2026-R2", asOf: AS_OF });
      expect(result.direction).toBe("ECL_RELEASE");
      expect(result.run.chargeAmount).toBe("0.0000");
      expect(result.run.releaseAmount).toBe("200.0000");
      // the standing allowance follows the append-only fold.
      const runs = await ecl.listRuns("COMPLETED");
      expect(runs).toHaveLength(2);
      const movements = await ecl.movementSchedule();
      expect(movements).toHaveLength(2);
    });
    // THE RELEASE JOURNAL SHAPE — DR ECL_ALLOWANCE · CR ECL_EXPENSE.
    const lines = await eclJournalLines();
    expect(lines).toHaveLength(4);
    expect(lines[2]).toMatchObject({
      account_id: eclAllowanceAccountId,
      direction: "DEBIT",
      amount: "200.0000",
      operation: "execute",
    });
    expect(lines[3]).toMatchObject({
      account_id: eclExpenseAccountId,
      direction: "CREDIT",
      amount: "200.0000",
    });
    expect(await eclJournalCount()).toBe(2);
  });

  it("L3 THE ZERO-DELTA NO-OP — the unchanged matrix refuses typed; a zero journal never posts", async () => {
    await withTenant(TENANT_W294, async () => {
      await expect(ecl.runEcl(ACTOR, { code: "ECL-Q2-2026-R3", asOf: AS_OF })).rejects.toThrow(
        EclRunNoOpError,
      );
    });
    expect(await eclRunRowCount()).toBe(2);
    expect(await eclJournalCount()).toBe(2);
  });

  it("L4 THE D-13 AGING-FOLD MATH + THE SINGLE-SOURCE PARITY — the fold agrees with the EXISTING ar.aging machinery itself", async () => {
    // The machinery's own read (the W-294 dedicated tenant's fold):
    // one customer, one currency, the five buckets' base totals.
    const machinery = await withTenant(TENANT_W294, () => arQueries.aging({ asOf: AS_OF }));
    expect(machinery).toHaveLength(1);
    const row = machinery[0]!;
    expect(row.notDue).toBe("100000.0000");
    expect(row.b1_30).toBe("50000.0000");
    expect(row.b31_60).toBe("20000.0000");
    expect(row.b61_90).toBe("8000.0000");
    expect(row.b90Plus).toBe("2000.0000");
    expect(row.baseTotal).toBe("180000.0000");
    // THE ENGINE'S OWN SNAPSHOT carries the same exposures (the
    // matrix snapshot's per-bucket exposure column) — the parity by
    // construction: the ECL CONSUMES the machinery's fold, never a
    // second derivation.
    await withTenant(TENANT_W294, async () => {
      const runs = await ecl.listRuns("COMPLETED");
      const first = runs.find((run) => run.code === "ECL-Q2-2026")!;
      const exposureByBucket = new Map(
        first.matrixSnapshot.buckets!.map((bucket) => [bucket.bucket, bucket.exposure]),
      );
      expect(exposureByBucket.get("not_due")).toBe("100000.0000");
      expect(exposureByBucket.get("1_30")).toBe("50000.0000");
      expect(exposureByBucket.get("31_60")).toBe("20000.0000");
      expect(exposureByBucket.get("61_90")).toBe("8000.0000");
      expect(exposureByBucket.get("90_plus")).toBe("2000.0000");
    });
  });

  it("L5 THE PROVISIONS-FAMILY MOVEMENT SCHEDULE — the ECL charge/release lines with the engine's own entry nos", async () => {
    await withTenant(TENANT_W294, async () => {
      const movements = await ecl.movementSchedule();
      expect(movements).toHaveLength(2);
      expect(movements[0]).toMatchObject({
        runCode: "ECL-Q2-2026",
        kind: "ECL_CHARGE",
        amount: "2300.0000",
        totalAllowance: "2300.0000",
      });
      expect(movements[0]!.journalEntryNo).not.toBeNull();
      expect(movements[1]).toMatchObject({
        runCode: "ECL-Q2-2026-R2",
        kind: "ECL_RELEASE",
        amount: "200.0000",
        totalAllowance: "2100.0000",
      });
      // the standing allowance fold: 2300 − 200 = 2100.
      const runs = await ecl.listRuns();
      expect(runs).toHaveLength(2);
      expect(runs.every((run) => run.status === "COMPLETED")).toBe(true);
    });
  });

  it("L6 THE RATE REGISTER CRUD — the uq conflict + the D-05 refusal + the edit act + the not-found (A7)", async () => {
    await withTenant(TENANT_W294, async () => {
      // the uq (tenant, bucket, effective_from) conflict.
      await expect(
        ecl.createRate(ACTOR, {
          bucket: "1_30",
          lossRate: "2",
          sourceEvidence: RATE_EVIDENCE,
          effectiveFrom: "2026-01-01",
        }),
      ).rejects.toThrow(EclRateConflictError);
      // THE D-05 EVIDENCE REFUSAL at the authoring act.
      await expect(
        ecl.createRate(ACTOR, {
          bucket: "1_30",
          lossRate: "2",
          sourceEvidence: "   ",
          effectiveFrom: "2026-07-01",
        }),
      ).rejects.toThrow(EclRateEvidenceRequiredError);
      // the edit act re-fires the evidence law.
      const rates = await ecl.listRates("61_90");
      const original = rates.find((row) => row.effectiveFrom === "2026-01-01")!;
      await expect(ecl.updateRate(ACTOR, original.id, { sourceEvidence: "  " })).rejects.toThrow(
        EclRateEvidenceRequiredError,
      );
      const edited = await ecl.updateRate(ACTOR, original.id, { lossRate: "6" });
      expect(edited.lossRate).toBe("6.000000");
      expect(edited.version).toBeGreaterThan(original.version);
      // the not-found (A7 parity).
      await expect(ecl.getRate("29402940-0000-4294-8294-0000000000ff")).rejects.toThrow(
        EclRateNotFoundError,
      );
      await expect(ecl.getRun("29402940-0000-4294-8294-0000000000ff")).rejects.toThrow(
        EclRunNotFoundError,
      );
    });
  });

  it("L7 THE RUN CODE CONFLICT — a run row is a fact once written, its code its own forever", async () => {
    await withTenant(TENANT_W294, async () => {
      await expect(ecl.runEcl(ACTOR, { code: "ECL-Q2-2026", asOf: AS_OF })).rejects.toThrow(
        EclRunCodeConflictError,
      );
    });
    expect(await eclRunRowCount()).toBe(2);
  });

  it("L8 THE RLS ISOLATION PAIR (A2/A7) — the neighbor tenant reads ZERO rows on every surface; unknown + foreign render identically", async () => {
    const client = await su();
    const counts = await client.query<{ rates: string; runs: string; movements: string }>(
      `SELECT
         (SELECT COUNT(*)::text FROM ecl_rates WHERE tenant_id = $1) AS rates,
         (SELECT COUNT(*)::text FROM ecl_runs WHERE tenant_id = $1) AS runs,
         (SELECT COUNT(*)::text FROM ecl_runs WHERE tenant_id = $1 AND status = 'COMPLETED') AS movements`,
      [TENANT_B],
    );
    // the foreign run id (the committed register's own row — the A7
    // parity's own probe target).
    const foreign = await client.query<{ id: string }>(
      `SELECT id FROM ecl_runs WHERE tenant_id = $1 AND code = 'ECL-Q2-2026' LIMIT 1`,
      [TENANT_W294],
    );
    await client.end();
    expect(counts.rows[0]).toEqual({ rates: "0", runs: "0", movements: "0" });
    const foreignId = foreign.rows[0]!.id;
    // the A7 parity: an unknown id and the W-294 tenant's own foreign
    // id render identically (RLS makes them indistinguishable).
    await withTenant(TENANT_B, async () => {
      await expect(
        ecl.getRun("29402940-0000-4294-8294-0000000000ff"),
      ).rejects.toThrow(EclRunNotFoundError);
      await expect(ecl.getRun(foreignId)).rejects.toThrow(EclRunNotFoundError);
      await expect(ecl.movementSchedule()).resolves.toEqual([]);
      await expect(ecl.listRuns("COMPLETED")).resolves.toEqual([]);
    });
  });
});
