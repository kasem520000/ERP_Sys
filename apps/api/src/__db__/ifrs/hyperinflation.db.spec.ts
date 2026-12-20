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
import { HyperinflationService } from "../../modules/ifrs/application/hyperinflation-service";
import {
  HyperinflationIndexDesignationEvidenceRequiredError,
  HyperinflationIndexSourceEvidenceRequiredError,
  HyperinflationNotDesignatedError,
  HyperinflationRunCodeConflictError,
  HyperinflationRunEvidenceRequiredError,
  HyperinflationRunNoOpError,
  HyperinflationRunNotBoundedError,
} from "../../modules/ifrs/domain/ifrs-errors";

/**
 * PHASE-067 (W-309 — T-08, CR-43, L2-10/IAS 29) · `hyperinflation.db.spec` —
 * **THE HYPERINFLATION MODE** on real PostgreSQL 16 (the phase doc
 * §2.5/§6.5's own letter — the index series register [the designation
 * surface, D-05/D-08] + **THE VERIFIED-DESIGNATION GATE (D-08/BR-115)** +
 * **THE BOUNDED RESTATEMENT RUN MODE** + **THE NET-MONETARY GAIN/LOSS
 * POSTING (the G-88 shape)**, proven end-to-end over the REAL 0263 pair +
 * the standing PostingService; the db-plans W-307 db-spec precedent
 * verbatim):
 *
 * - L1 **THE INDEX-SERIES REGISTER + THE DESIGNATION GATE'S TEETH** — the
 *   authoring act (the observations map + the cited official designation
 *   [D-08] + the cited official-statistics source [D-05]; lands DRAFT) +
 *   the typed evidence refusals with ZERO rows + **THE GATE BEFORE THE
 *   DESIGNATION** — a restatement run on an entity whose economy carries
 *   NO ACTIVE series is the typed refusal with ZERO residue (zero
 *   journals, zero run rows) + THE DESIGNATION ACT (the
 *   one-active-per-currency supersede ladder) + the RETIRED terminal;
 * - L2 **THE BOUNDED RESTATEMENT RUN** — the historical-cost monetary
 *   items (the engine's OWN journals: the bank inflows DR the
 *   monetary-asset account · the credit purchase CR the
 *   monetary-liability account) restated by the index from each entry's
 *   own date to the reporting date (100.00 / 150.00 → 200.00) → the
 *   historical net 90,000 restated to 146,666.6667 → **THE NET-MONETARY
 *   LOSS 56,666.6667 POSTED THROUGH THE ENGINE (THE G-88 SHAPE — DR the
 *   net-monetary loss / CR the restated net monetary position, Σ DR ==
 *   Σ CR EXACTLY)** + the append-only run row (COMPLETED ⇔ journal, the
 *   frozen series snapshot + the persisted restated figures);
 * - L3 **THE HISTORICAL-COST LAW + THE SINGLE-USE LADDER** — the second
 *   run at the same reporting date folds the SAME historical-cost
 *   figures (a restatement never feeds itself: the G-88 journals are
 *   excluded from the fold) and rides the NEXT rung of the
 *   release_{seq} ladder (INV-013 single-use source keys);
 * - L4 **THE RUN'S HONEST FLOORS** — the bounded-run law (a reporting
 *   date beyond the observed band; a pre-band monetary line), the D-05
 *   evidence law, the code conflict, the no-op — each the typed refusal
 *   with ZERO residue;
 * - L5 **THE RUN-HISTORY BOARD** — the append-only ledger read
 *   chronologically + the single run read;
 * - L6 **THE RLS TEETH (A2/A7)** — the neighbor tenant reads ZERO rows
 *   on every surface; the foreign id is the honest not-found; ZERO
 *   hyperinflation journals on the neighbor.
 */

/** The DEDICATED tenant (the W-307 engine precedent — never pollute shared goldens). */
const TENANT_W309 = "30900606-0906-4609-8609-309090909090";
/** The group member's own tenant row (group_entities.member_tenant_id
 * references tenants — the 034 machinery's own shape). */
const MEMBER_TENANT = "30900606-0906-4609-8609-309090909101";

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());
const hyperinflation = new HyperinflationService(audit, posting);

/** The G-88 purpose set's own fixture mapping (the tenant's own mapping
 * act — every leg its own account so the line-shape assertion reads the
 * engine's own journals by account code: the fold's monetary-asset class
 * on the standing chart's bank leaf · the monetary-liability class on
 * the accrued-expenses leaf [a plain liability — never a partner-control
 * account, the posting engine's own partner law] · the restated net
 * monetary position on the capital leaf [the G-87 equity-reserve
 * precedent] · the P&L loss leg on the other-expenses leaf [the
 * sbp/db-plan expense precedent] · the P&L gain leg on the other-income
 * leaf [the FX-gain precedent]). */
const PURPOSE_ACCOUNTS: ReadonlyArray<readonly [string, string]> = [
  ["HYPERINFLATION_MONETARY_ASSET", "1121"],
  ["HYPERINFLATION_MONETARY_LIABILITY", "2130"],
  ["HYPERINFLATION_MONETARY_POSITION", "3100"],
  ["HYPERINFLATION_NET_MONETARY_LOSS", "5900"],
  ["HYPERINFLATION_NET_MONETARY_GAIN", "4900"],
];

/** The frozen observed band (the designated series' own observations —
 * a general price index walking 100.00 → 150.00 → 200.00). */
const OBSERVATIONS: Record<string, string> = {
  "2026-01-31": "100.00",
  "2026-06-30": "150.00",
  "2026-09-30": "200.00",
};

const AUTHORING = {
  code: "IDX-SAR-01",
  name: "the general price index — the SAR economy",
  nameAr: "المؤشر العام للأسعار",
  currencyCode: "SAR",
  basis: "CPI, general index, 2018=100 (the official statistics office)",
  observations: OBSERVATIONS,
  designationEvidence:
    "the official gazette notice 2026/17 — the economy designated hyperinflationary by the official body",
  sourceEvidence: "the official statistics office — the CPI series 2026-01 … 2026-09",
};

interface JournalLineRow {
  line_no: number;
  account_code: string;
  direction: string;
  amount: string;
  operation: string;
}

/** The engine's own hyperinflation journals (the su-side read — the
 * dbPlanJournalLines helper precedent, re-bound to this wave's source
 * type). */
async function hyperinflationJournalLines(entityId?: string): Promise<JournalLineRow[]> {
  const client = await su();
  const result = await client.query<JournalLineRow>(
    `SELECT l.line_no, a.code AS account_code, l.direction, l.amount::text AS amount,
            e.operation
     FROM journal_entries e
     JOIN journal_lines l ON l.journal_entry_id = e.id AND l.tenant_id = e.tenant_id
     JOIN accounts a ON a.id = l.account_id AND a.tenant_id = e.tenant_id
     WHERE e.tenant_id = $1 AND e.source_type = 'hyperinflation'
       AND ($2::uuid IS NULL OR e.source_id = $2::uuid)
     ORDER BY e.entry_date, e.created_at, e.id, l.line_no`,
    [TENANT_W309, entityId ?? null],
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

function hyperinflationJournalCount(tenant: string = TENANT_W309): Promise<number> {
  return countRows(
    `SELECT COUNT(*)::text AS count FROM journal_entries WHERE tenant_id = $1 AND source_type = 'hyperinflation'`,
    [tenant],
  );
}

function runRowCount(tenant: string = TENANT_W309): Promise<number> {
  return countRows(`SELECT COUNT(*)::text AS count FROM hyperinflation_runs WHERE tenant_id = $1`, [
    tenant,
  ]);
}

let entityId = "";
let indexId = "";

beforeAll(async () => {
  // The accounting fixture boots the suite db + the ACTOR/APPROVER user
  // rows (the audit trail's own FK floor — the W-307 precedent).
  await setupAccountingFixture();
  await ensureApprover();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W309 (the hyperinflation mode)', 'مستأجر التضخم المفرط', 'SAR', 'SA', 'Asia/Riyadh'),
       ($2, 'W309 group member', 'عضو المجموعة', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W309, MEMBER_TENANT],
  );
  await su0.end();

  await withTenant(TENANT_W309, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    // THE G-88 PURPOSE SET maps at the tenant's own act (the tenant's
    // own mapping surface — fail-closed PURPOSE_NOT_MAPPED until
    // mapped, the CHART_OF_ACCOUNTS §2 law).
    const accounting = await import("../../modules/accounting/infrastructure/accounting.store");
    for (const [purposeKey, accountCode] of PURPOSE_ACCOUNTS) {
      if ((await accounting.findActivePurpose(purposeKey)) !== undefined) continue;
      const account = await accounting.findAccountByCode(accountCode);
      if (account === undefined) throw new Error(`fixture account ${accountCode} missing`);
      await accounting.mapPurpose({
        purposeKey,
        accountId: account.id,
        activeFrom: "2026-01-01",
      });
    }
    // The fiscal year covering the whole fixture (every entry date sits
    // in OPEN REGULAR periods).
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(audit);
    await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });
    // THE DESIGNATED GROUP ENTITY — the 034 machinery's OWN member (the
    // run register's composite FK party, never a fabricated member).
    const { insertGroup, insertGroupMember } = await import(
      "../../modules/consolidation/infrastructure/consolidation.store"
    );
    const group = await insertGroup({
      name: "W309 Group",
      nameAr: "مجموعة W309",
      baseCurrency: "SAR",
      fxTranslationMethod: "CLOSING_RATE",
      createdBy: null,
    });
    const entity = await insertGroupMember({
      groupId: group.id,
      memberTenantId: MEMBER_TENANT,
      ownershipPercent: "100.0000",
      createdBy: null,
    });
    entityId = entity.id;
    // THE HISTORICAL-COST MONETARY FLOWS (the engine's OWN journals —
    // the fold's own source; the W-289 seed pattern: the bank inflows
    // DR the monetary-asset account at their own transaction dates, the
    // credit purchase CRs the monetary-liability account):
    //   2026-02-15: DR bank 100,000 / CR sales 100,000
    //   2026-07-10: DR bank 50,000 / CR sales 50,000
    //   2026-03-20: DR COGS 60,000 / CR payables 60,000
    await posting.post(
      {
        source: { docType: "journal_entry", docId: null, operation: "seed_cash_in_1" },
        entryDate: "2026-02-15",
        description: {
          en: "the W-309 historical-cost seed — the bank inflow 1",
          ar: "بذرة التكلفة التاريخية — إيداع بنكي ١",
        },
        currency: "SAR",
        lines: [
          { purpose: "HYPERINFLATION_MONETARY_ASSET", direction: "DEBIT", amount: "100000.0000" },
          { purpose: "SALES_REVENUE", direction: "CREDIT", amount: "100000.0000" },
        ],
      },
      { postedBy: ACTOR },
    );
    await posting.post(
      {
        source: { docType: "journal_entry", docId: null, operation: "seed_cash_in_2" },
        entryDate: "2026-07-10",
        description: {
          en: "the W-309 historical-cost seed — the bank inflow 2",
          ar: "بذرة التكلفة التاريخية — إيداع بنكي ٢",
        },
        currency: "SAR",
        lines: [
          { purpose: "HYPERINFLATION_MONETARY_ASSET", direction: "DEBIT", amount: "50000.0000" },
          { purpose: "SALES_REVENUE", direction: "CREDIT", amount: "50000.0000" },
        ],
      },
      { postedBy: ACTOR },
    );
    await posting.post(
      {
        source: { docType: "journal_entry", docId: null, operation: "seed_credit_purchase" },
        entryDate: "2026-03-20",
        description: {
          en: "the W-309 historical-cost seed — the credit purchase",
          ar: "بذرة التكلفة التاريخية — شراء بالأجل",
        },
        currency: "SAR",
        lines: [
          { purpose: "COGS", direction: "DEBIT", amount: "60000.0000" },
          { purpose: "HYPERINFLATION_MONETARY_LIABILITY", direction: "CREDIT", amount: "60000.0000" },
        ],
      },
      { postedBy: ACTOR },
    );
  });
}, 180_000);

afterAll(async () => {
  const { closeDb } = await import("../../infra/db/client");
  await closeDb();
});

describe("PHASE-067 W-309 L1 — THE INDEX-SERIES REGISTER + THE DESIGNATION GATE'S TEETH", () => {
  it("THE AUTHORING ACT lands DRAFT (the observations map + the cited official designation + the cited source); the D-08/D-05 evidence refusals are typed with ZERO rows", async () => {
    const series = await withTenant(TENANT_W309, () =>
      hyperinflation.createIndexSeries(AUTHORING, ACTOR),
    );
    expect(series).toMatchObject({
      code: "IDX-SAR-01",
      currencyCode: "SAR",
      status: "DRAFT",
      observations: OBSERVATIONS,
    });
    indexId = series.id;
    // **THE D-08 DESIGNATION LAW** — no series without its cited official
    // designation of the hyperinflationary economy (IAS 29's own
    // precondition; never a guesswork flag)
    await expect(
      withTenant(TENANT_W309, () =>
        hyperinflation.createIndexSeries(
          { ...AUTHORING, code: "IDX-NO-DESIG", designationEvidence: "  " },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(HyperinflationIndexDesignationEvidenceRequiredError);
    // **THE D-05 SOURCE LAW** — no observations without their cited
    // official-statistics source
    await expect(
      withTenant(TENANT_W309, () =>
        hyperinflation.createIndexSeries(
          { ...AUTHORING, code: "IDX-NO-SOURCE", sourceEvidence: "  " },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(HyperinflationIndexSourceEvidenceRequiredError);
    const board = await withTenant(TENANT_W309, () => hyperinflation.indexBoard());
    expect(board).toHaveLength(1);
  });

  it("**THE VERIFIED-DESIGNATION GATE (D-08/BR-115)** — a restatement run BEFORE the designation act is the typed refusal with ZERO residue (zero journals, zero run rows)", async () => {
    await expect(
      withTenant(TENANT_W309, () =>
        hyperinflation.runRestatement(
          entityId,
          {
            code: "HYPER-RUN-GATE",
            asOf: "2026-09-30",
            evidence: "the 2026-09 restatement analysis (the monetary-position classification memo)",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(HyperinflationNotDesignatedError);
    expect(await hyperinflationJournalCount()).toBe(0);
    expect(await runRowCount()).toBe(0);
  });

  it("THE DESIGNATION ACT activates the series (the one-active-per-currency ladder) + a superseding series retires it as an UPDATE (never a delete)", async () => {
    const designated = await withTenant(TENANT_W309, () =>
      hyperinflation.activateIndexSeries(indexId, ACTOR),
    );
    expect(designated.status).toBe("ACTIVE");
    // a superseding series — the one-active ladder: the prior ACTIVE
    // RETIRES as an UPDATE, never a delete
    const v2 = await withTenant(TENANT_W309, () =>
      hyperinflation.createIndexSeries(
        {
          ...AUTHORING,
          code: "IDX-SAR-02",
          observations: { ...OBSERVATIONS, "2026-12-31": "260.00" },
          sourceEvidence: "the official statistics office — the CPI series 2026-01 … 2026-12",
        },
        ACTOR,
      ),
    );
    const superseded = await withTenant(TENANT_W309, () =>
      hyperinflation.activateIndexSeries(v2.id, ACTOR),
    );
    expect(superseded.status).toBe("ACTIVE");
    const board = await withTenant(TENANT_W309, () => hyperinflation.indexBoard());
    // the superseded series stays visible with its RETIRED terminal
    expect(board.find((row) => row.code === "IDX-SAR-01")).toMatchObject({
      status: "RETIRED",
    });
    expect(board.find((row) => row.code === "IDX-SAR-02")).toMatchObject({
      status: "ACTIVE",
    });
    // the walk restores the working designation to the first series for
    // the run fixtures below: retire v2, re-designate v1 (the honest
    // ladder — v1 is the series the run math asserts against)
    await withTenant(TENANT_W309, () => hyperinflation.retireIndexSeries(v2.id, ACTOR));
    const v1again = await withTenant(TENANT_W309, () =>
      hyperinflation.createIndexSeries(
        { ...AUTHORING, code: "IDX-SAR-01B", observations: OBSERVATIONS },
        ACTOR,
      ),
    );
    const restored = await withTenant(TENANT_W309, () =>
      hyperinflation.activateIndexSeries(v1again.id, ACTOR),
    );
    expect(restored.status).toBe("ACTIVE");
    expect(restored.observations).toEqual(OBSERVATIONS);
  });
});

describe("PHASE-067 W-309 L2 — THE BOUNDED RESTATEMENT RUN (the G-88 posting)", () => {
  it("the historical-cost monetary items restated by the index → THE NET-MONETARY LOSS posted through the engine (the G-88 line shape, Σ DR == Σ CR EXACTLY)", async () => {
    const run = await withTenant(TENANT_W309, () =>
      hyperinflation.runRestatement(
        entityId,
        {
          code: "HYPER-RUN-01",
          asOf: "2026-09-30",
          evidence: "the 2026-09 restatement analysis (the monetary-position classification memo)",
        },
        ACTOR,
      ),
    );
    // THE PURE FOLD — the historical net 100,000 + 50,000 − 60,000 =
    // 90,000; the restated 200,000 + 66,666.6667 − 120,000 = 146,666.6667
    // (the index 100.00/150.00 → 200.00 at each line's own transaction
    // date — the exact IAS 29 math, Decimal-exact at 4dp HALF_UP)
    expect(run.computation).toMatchObject({
      historicalNetMonetaryPosition: "90000.0000",
      restatedNetMonetaryPosition: "146666.6667",
      netMonetaryGainLoss: "-56666.6667",
      direction: "LOSS",
      indexAtReportingDate: "200.00",
      lineCount: 3,
    });
    expect(run.journalEntryId).not.toBeNull();
    // **THE APPEND-ONLY RUN ROW** — COMPLETED ⇔ the engine journal + the
    // frozen series snapshot + the persisted restated figures
    expect(run.run).toMatchObject({
      code: "HYPER-RUN-01",
      status: "COMPLETED",
      entityId,
      currencyCode: "SAR",
      netMonetaryExposure: "90000.0000",
      netMonetaryGainLoss: "-56666.6667",
    });
    expect(run.run.journalId).toBe(run.journalEntryId);
    expect(run.run.restatementSnapshot).toMatchObject({
      indexCode: "IDX-SAR-01B",
      currencyCode: "SAR",
      designationEvidence: AUTHORING.designationEvidence,
      sourceEvidence: AUTHORING.sourceEvidence,
      observations: OBSERVATIONS,
      asOf: "2026-09-30",
    });
    expect(run.run.results).toMatchObject({
      direction: "LOSS",
      netMonetaryGainLoss: "-56666.6667",
      historicalNetMonetaryPosition: "90000.0000",
      restatedNetMonetaryPosition: "146666.6667",
      lineCount: 3,
    });
    // **THE G-88 JOURNAL — asserted on the ENGINE'S OWN journals (by
    // account code): DR the net-monetary loss / CR the restated net
    // monetary position, both legs the SAME amount, Σ DR == Σ CR EXACTLY**
    expect(await hyperinflationJournalCount()).toBe(1);
    const lines = await hyperinflationJournalLines(entityId);
    expect(
      lines.map((line) => `${line.direction} ${line.account_code} ${line.amount}`),
    ).toEqual(["DEBIT 5900 56666.6667", "CREDIT 3100 56666.6667"]);
    const debits = lines
      .filter((line) => line.direction === "DEBIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    const credits = lines
      .filter((line) => line.direction === "CREDIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    expect(debits).toBeCloseTo(56_666.6667, 4);
    expect(credits).toBeCloseTo(56_666.6667, 4);
  });
});

describe("PHASE-067 W-309 L3 — THE HISTORICAL-COST LAW + THE SINGLE-USE LADDER", () => {
  it("the second run folds the SAME historical-cost figures (a restatement never feeds itself) and rides the NEXT rung of the release_{seq} ladder", async () => {
    const run2 = await withTenant(TENANT_W309, () =>
      hyperinflation.runRestatement(
        entityId,
        {
          code: "HYPER-RUN-02",
          asOf: "2026-09-30",
          evidence: "the 2026-09 restatement analysis (the second run)",
        },
        ACTOR,
      ),
    );
    // THE HISTORICAL-COST LAW — the G-88 journals NEVER enter the fold:
    // the second run's historical net + restated figures are IDENTICAL
    // to the first run's (the restatement's own postings excluded — a
    // restatement never feeds itself)
    expect(run2.computation.historicalNetMonetaryPosition).toBe("90000.0000");
    expect(run2.computation.restatedNetMonetaryPosition).toBe("146666.6667");
    expect(run2.computation.netMonetaryGainLoss).toBe("-56666.6667");
    // THE SINGLE-USE LADDER — one journal per run, the release_{seq}
    // rungs distinct (the INV-013 single-use source keys; two lines per
    // journal — the G-88 two-leg shape)
    const lines = await hyperinflationJournalLines(entityId);
    expect(lines).toHaveLength(4);
    expect([...new Set(lines.map((line) => line.operation))].sort()).toEqual([
      "release_1",
      "release_2",
    ]);
    expect(await hyperinflationJournalCount()).toBe(2);
    // Σ DR == Σ CR EXACTLY across the entity's own G-88 journals
    const debits = lines
      .filter((line) => line.direction === "DEBIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    const credits = lines
      .filter((line) => line.direction === "CREDIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    expect(debits).toBeCloseTo(2 * 56_666.6667, 4);
    expect(credits).toBeCloseTo(2 * 56_666.6667, 4);
    // the append-only ledger carries BOTH rows (re-runs are NEW rows)
    expect(await runRowCount()).toBe(2);
  });
});

describe("PHASE-067 W-309 L4 — THE RUN'S HONEST FLOORS (each the typed refusal with ZERO residue)", () => {
  it("the bounded-run law + the D-05 evidence law + the code conflict + the no-op", async () => {
    const journalsBefore = await hyperinflationJournalCount();
    const rowsBefore = await runRowCount();
    // **THE BOUNDED-RUN LAW** — a reporting date beyond the observed band
    // (the series walks to 2026-09-30 only; the 2026-12-31 reporting
    // date is an extrapolation, never a guess)
    await expect(
      withTenant(TENANT_W309, () =>
        hyperinflation.runRestatement(
          entityId,
          {
            code: "HYPER-RUN-UNBOUNDED",
            asOf: "2026-12-31",
            evidence: "the beyond-the-band run",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(HyperinflationRunNotBoundedError);
    // **THE D-05 EVIDENCE LAW**
    await expect(
      withTenant(TENANT_W309, () =>
        hyperinflation.runRestatement(
          entityId,
          { code: "HYPER-RUN-NOEVID", asOf: "2026-09-30", evidence: "  " },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(HyperinflationRunEvidenceRequiredError);
    // **THE CODE CONFLICT** — the append-only ledger's own uq floor
    await expect(
      withTenant(TENANT_W309, () =>
        hyperinflation.runRestatement(
          entityId,
          {
            code: "HYPER-RUN-01",
            asOf: "2026-09-30",
            evidence: "the conflicting-code run",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(HyperinflationRunCodeConflictError);
    // **THE NO-OP** — the reporting date at the series' opening
    // observation (2026-01-31): the fold is EMPTY (every seeded monetary
    // flow postdates it) — a zero-gain/loss run never posts
    await expect(
      withTenant(TENANT_W309, () =>
        hyperinflation.runRestatement(
          entityId,
          {
            code: "HYPER-RUN-NOOP",
            asOf: "2026-01-31",
            evidence: "the zero-fold run",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(HyperinflationRunNoOpError);
    expect(await hyperinflationJournalCount()).toBe(journalsBefore);
    expect(await runRowCount()).toBe(rowsBefore);
  });
});

describe("PHASE-067 W-309 L5 — THE RUN-HISTORY BOARD (the append-only read plane)", () => {
  it("the board reads chronologically with the frozen snapshots; the single run read resolves", async () => {
    const board = await withTenant(TENANT_W309, () => hyperinflation.runBoard(entityId));
    expect(board.map((row) => row.code)).toEqual(["HYPER-RUN-01", "HYPER-RUN-02"]);
    for (const row of board) {
      expect(row.status).toBe("COMPLETED");
      expect(row.journalId).not.toBeNull();
      expect(row.restatementSnapshot).toMatchObject({ indexCode: "IDX-SAR-01B" });
    }
    const single = await withTenant(TENANT_W309, () => hyperinflation.run(board[0]!.id));
    expect(single.code).toBe("HYPER-RUN-01");
    expect(single.results).toMatchObject({ direction: "LOSS", lineCount: 3 });
  });
});

describe("PHASE-067 W-309 L6 — THE RLS TEETH (A2/A7)", () => {
  it("the neighbor tenant reads ZERO rows on every surface; the foreign id is the honest not-found; ZERO hyperinflation journals on the neighbor", async () => {
    // the boards
    const indices = await withTenant(TENANT_B, () => hyperinflation.indexBoard());
    expect(indices).toHaveLength(0);
    const runs = await withTenant(TENANT_B, () => hyperinflation.runBoard());
    expect(runs).toHaveLength(0);
    // the foreign id — the honest not-found on every act surface (A7:
    // unknown and foreign render identically under RLS)
    await expect(
      withTenant(TENANT_B, () => hyperinflation.indexSeries(indexId)),
    ).rejects.toMatchObject({ code: "HYPERINFLATION_INDEX_NOT_FOUND" });
    await expect(
      withTenant(TENANT_B, () => hyperinflation.runRestatement(entityId, {
        code: "HYPER-RUN-NEIGHBOR",
        asOf: "2026-09-30",
        evidence: "the neighbor's attempt",
      }, ACTOR)),
    ).rejects.toMatchObject({ code: "HYPERINFLATION_ENTITY_NOT_FOUND" });
    // ZERO hyperinflation journals on the neighbor
    expect(await hyperinflationJournalCount(TENANT_B)).toBe(0);
    expect(await runRowCount(TENANT_B)).toBe(0);
  });

  it("THE W-314 EXTENSION — THE DESIGNATION GATE UNDER A DIFFERENT TENANT (BR-115's RLS teeth): the neighbor's OWN entity, no ACTIVE series of its own, is refused the same typed gate — the foreign tenant's ACTIVE series never designates another tenant's economy", async () => {
    // THE NEIGHBOR'S OWN GROUP ENTITY — planted on TENANT_B's own plane
    // (the 034 machinery's member shape; WITHOUT any series of its own:
    // TENANT_B's base currency is YER, the W309 ACTIVE series is SAR and
    // invisible under RLS in any case).
    const neighborEntityId = await withTenant(TENANT_B, async () => {
      const { insertGroup, insertGroupMember } = await import(
        "../../modules/consolidation/infrastructure/consolidation.store"
      );
      const group = await insertGroup({
        name: "Tenant B Group (the gate fixture)",
        nameAr: "مجموعة المستأجر ب",
        baseCurrency: "YER",
        fxTranslationMethod: "CLOSING_RATE",
        createdBy: null,
      });
      const entity = await insertGroupMember({
        groupId: group.id,
        memberTenantId: TENANT_B,
        ownershipPercent: "100.0000",
        createdBy: null,
      });
      return entity.id;
    });
    const journalsBefore = await hyperinflationJournalCount(TENANT_B);
    const runsBefore = await runRowCount(TENANT_B);
    // THE CROSS-TENANT ATTEMPT — the neighbor's OWN entity, the W309
    // series ACTIVE on the other tenant: the D-08 gate refuses typed
    // (never a leak, never a guesswork flag).
    await expect(
      withTenant(TENANT_B, () =>
        hyperinflation.runRestatement(
          neighborEntityId,
          {
            code: "HYPER-RUN-NEIGHBOR-GATE",
            asOf: "2026-09-30",
            evidence: "the neighbor's own restatement attempt (the gate fixture)",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(HyperinflationNotDesignatedError);
    // ZERO residue on the neighbor — no journal, no run row
    expect(await hyperinflationJournalCount(TENANT_B)).toBe(journalsBefore);
    expect(await runRowCount(TENANT_B)).toBe(runsBefore);
  });
});
