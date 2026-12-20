import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  ACTOR,
  manualSpec,
  newDocId,
  posting,
  setupAccountingFixture,
  su,
  withTenant,
} from "../accounting/fixtures";
import { TENANT_B } from "../test-db";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { FilesService } from "../../modules/files/application/files.service";
import { S3FilesStore } from "../../modules/files/infrastructure/s3-files.store";
import { XbrlService } from "../../modules/ifrs/application/xbrl-service";
import {
  XbrlCodeConflictError,
  XbrlExportBlockedError,
  XbrlMappingLineConflictError,
  XbrlMappingNotFoundError,
  XbrlPeriodNotFoundError,
  XbrlRunNotFoundError,
} from "../../modules/ifrs/domain/ifrs-errors";

/**
 * PHASE-067 (W-311 — T-10, CR-43, L2-18) · `xbrl.db.spec` — **THE XBRL
 * LAYER** on real PostgreSQL 16 (the phase doc §2.7/§6.7's own letter —
 * the taxonomy mapping register over the 0264 §1 columns + the
 * tagged-fact generation over the SHIPPED STATEMENT ENGINE + **THE
 * VALIDATION REPORT + THE D-09/BR-116 EXPORT LAW** + the RLS teeth; the
 * nci/hyperinflation db-spec precedents verbatim):
 *
 * - L1 **THE MAPPING REGISTER + THE ONE-CONCEPT-PER-STATEMENT-LINE
 *   LAW** — the authoring act (the 0264 §1 columns, DRAFT) + the code
 *   conflict + the duplicate-line typed refusal with ZERO rows + the
 *   ACTIVE gate + the DRAFT-only correction + the honest not-found;
 * - L2 **THE TAGGED-FACT GENERATION over the shipped statement engine**
 *   — the engine's OWN income-statement run (the January period's own
 *   window, read-only — never a second fold): the partially-mapped
 *   posture lands REFUSED with its unmapped list recorded (the
 *   generation NEVER blocks on the unmapped); the fully-mapped re-run
 *   lands COMPLETED (zero unmapped + zero failing — the 0264 §2 CHECK's
 *   own shape); the append-only ledger carries BOTH runs (re-runs are
 *   NEW rows, never edits);
 * - L3 **THE EXPORT LAW (D-09/BR-116)** — the REFUSED posture blocks
 *   the export typed with the report's own counts, ZERO residue (no
 *   file object, no audit row); the COMPLETED posture exports the XML
 *   instance document through the wizard's own pipeline (the file
 *   object + the sha256 + the audited issuance) with the tagged facts
 *   element-for-element;
 * - L4 **THE RLS TEETH (A2/A7)** — the neighbor tenant reads ZERO of
 *   both registers on every surface; the foreign id is the honest
 *   not-found; ZERO XBRL writes on the neighbor's register.
 */

/** The DEDICATED tenant (the W-310 precedent — never pollute shared goldens). */
const TENANT_W311 = "31100710-0710-4710-8710-311070707070";

const audit = new AuditService(new DrizzleAuditStore());
const files = new FilesService(new S3FilesStore());
const xbrl = new XbrlService(audit, files);

const TAXONOMY = "ifrs-full-2024";

let januaryPeriodId = "";
let salesAccountId = "";
let rentAccountId = "";
let cashAccountId = "";
let mappingRevenueId = "";
let mappingCogsId = "";
let refusedRunId = "";

/** The typed blocked-refusal reader (the DomainError details' own
 * shape re-typed at the spec's seam). */
interface BlockedDetails {
  periodId: string;
  totalUnmapped: number;
  totalFailed: number;
  statements: ReadonlyArray<{
    statementKey: string;
    taxonomy: string;
    runCode: string;
    status: string;
    unmappedCount: number;
    failedCount: number;
  }>;
}
function blockedDetails(error: unknown): BlockedDetails {
  return (error as XbrlExportBlockedError).details as unknown as BlockedDetails;
}

/** The January REGULAR period's own id (the run's own anchor). */
async function januaryPeriod(): Promise<string> {
  const client = await su();
  const result = await client.query<{ id: string }>(
    `SELECT id FROM fiscal_periods
     WHERE tenant_id = $1 AND kind = 'REGULAR' AND start_date = DATE '2026-01-01' LIMIT 1`,
    [TENANT_W311],
  );
  await client.end();
  if (result.rows[0] === undefined) throw new Error("the January REGULAR period is missing");
  return result.rows[0].id;
}

/** The tenant's XBRL audit rows (the zero-residue probe's own axis). */
async function xbrlAuditCount(action: string): Promise<number> {
  const client = await su();
  const result = await client.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM audit_events WHERE tenant_id = $1 AND action = $2`,
    [TENANT_W311, action],
  );
  await client.end();
  return Number.parseInt(result.rows[0]!.count, 10);
}

/** The tenant's exports-prefix object count (the file-face probe). */
async function exportObjectCount(): Promise<number> {
  const store = new S3FilesStore();
  const keys = await store.listPrefix(`${TENANT_W311}/exports/`);
  return keys.length;
}

beforeAll(async () => {
  // The accounting fixture boots the suite db + the ACTOR user row (the
  // audit trail's own FK floor — the W-309/W-310 precedent).
  await setupAccountingFixture();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W311 (the XBRL layer)', 'مستأجر XBRL', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W311],
  );
  await su0.end();

  await withTenant(TENANT_W311, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    const accounting = await import("../../modules/accounting/infrastructure/accounting.store");
    const sales = await accounting.findAccountByCode("4100");
    const rent = await accounting.findAccountByCode("5210");
    const cash = await accounting.findAccountByCode("1111");
    if (sales === undefined || rent === undefined || cash === undefined) {
      throw new Error("the CoA template fixture accounts are missing");
    }
    salesAccountId = sales.id;
    rentAccountId = rent.id;
    cashAccountId = cash.id;

    // THE FISCAL YEAR (the January REGULAR period is the run's own
    // anchor — the engine's window comes from the period's own dates).
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(audit);
    await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });

    // THE HISTORICAL-COST FLOWS (the engine's OWN journals — the
    // statement fold's own source, the W-309 seed pattern):
    //   2026-01-15: DR cash 100,000 / CR sales revenue 100,000
    //   2026-01-20: DR rent expense 10,000 / CR cash 10,000
    // The January income statement presents exactly two lines:
    // revenue:4100 (+100,000) and expenses:5210 (+10,000).
    await posting.post(
      manualSpec({
        docId: newDocId(),
        debitAccountId: cashAccountId,
        creditAccountId: salesAccountId,
        amount: "100000.0000",
        entryDate: "2026-01-15",
      }),
      { postedBy: ACTOR },
    );
    await posting.post(
      manualSpec({
        docId: newDocId(),
        debitAccountId: rentAccountId,
        creditAccountId: cashAccountId,
        amount: "10000.0000",
        entryDate: "2026-01-20",
      }),
      { postedBy: ACTOR },
    );
  });

  // The January anchor is resolved AFTER the tenant UoW commits: the
  // su() probe rides its OWN connection and cannot see the ambient
  // transaction's uncommitted periods (the W-310 nci.db.spec precedent —
  // probe after commit, never inside the unit of work).
  januaryPeriodId = await januaryPeriod();
}, 180_000);

afterAll(async () => {
  const { closeDb } = await import("../../infra/db/client");
  await closeDb();
});

describe("PHASE-067 W-311 L1 — THE TAXONOMY MAPPING REGISTER (the one-concept-per-statement-line law)", () => {
  it("THE AUTHORING ACT lands DRAFT with the 0264 §1 columns; the code conflict + the duplicate-line law refuse typed with ZERO new rows", async () => {
    await withTenant(TENANT_W311, async () => {
      const revenue = await xbrl.createMapping(
        {
          code: "XBRL-IS-4100",
          statementKey: "financial.income-statement",
          lineKey: "revenue:4100",
          taxonomy: TAXONOMY,
          concept: "ifrs-full:RevenueFromContractsWithCustomers",
          label: "Sales revenue",
          labelAr: "إيرادات المبيعات",
        },
        ACTOR,
      );
      mappingRevenueId = revenue.id;
      expect(revenue.status).toBe("DRAFT");
      expect(revenue.statementKey).toBe("financial.income-statement");
      expect(revenue.lineKey).toBe("revenue:4100");

      // The code conflict (the honest uq floor — never a silent
      // overwrite).
      await expect(
        xbrl.createMapping(
          {
            code: "XBRL-IS-4100",
            statementKey: "financial.income-statement",
            lineKey: "expenses:5210",
            taxonomy: TAXONOMY,
            concept: "ifrs-full:RentExpense",
          },
          ACTOR,
        ),
      ).rejects.toBeInstanceOf(XbrlCodeConflictError);

      // **THE ONE-CONCEPT-PER-STATEMENT-LINE LAW** — the duplicate
      // refuses typed, ZERO rows added.
      await expect(
        xbrl.createMapping(
          {
            code: "XBRL-IS-4100-SECOND",
            statementKey: "financial.income-statement",
            lineKey: "revenue:4100",
            taxonomy: TAXONOMY,
            concept: "ifrs-full:Revenue",
          },
          ACTOR,
        ),
      ).rejects.toBeInstanceOf(XbrlMappingLineConflictError);

      const board = await xbrl.mappingBoard("financial.income-statement");
      expect(board).toHaveLength(1);

      // THE ACTIVE GATE — the tagging run consumes only ACTIVE
      // mappings.
      const active = await xbrl.activateMapping(mappingRevenueId, ACTOR);
      expect(active.status).toBe("ACTIVE");
    });
  });

  it("THE DRAFT-ONLY CORRECTION + the honest not-found + THE RETIRED TERMINAL (the ladder's own floors)", async () => {
    await withTenant(TENANT_W311, async () => {
      await expect(xbrl.mappingRow("31100000-0000-4000-8000-00000000dead")).rejects.toBeInstanceOf(
        XbrlMappingNotFoundError,
      );

      // THE DRAFT-ONLY CONTENT CORRECTION (the cash-flow operating
      // line's own row): the DRAFT corrects; the ACTIVE register stays
      // immutable; the RETIRED row never re-enters.
      const draft = await xbrl.createMapping(
        {
          code: "XBRL-CF-NI",
          statementKey: "financial.cash-flow",
          lineKey: "operating:net-income",
          taxonomy: TAXONOMY,
          concept: "ifrs-full:ProfitLossDraft",
        },
        ACTOR,
      );
      const corrected = await xbrl.updateMapping(
        draft.id,
        { taxonomy: TAXONOMY, concept: "ifrs-full:ProfitLoss" },
        ACTOR,
      );
      expect(corrected.concept).toBe("ifrs-full:ProfitLoss");
      await xbrl.activateMapping(draft.id, ACTOR);
      await expect(
        xbrl.updateMapping(draft.id, { taxonomy: TAXONOMY, concept: "ifrs-full:Other" }, ACTOR),
      ).rejects.toMatchObject({ details: { id: draft.id, status: "ACTIVE" } });

      // THE RETIRED TERMINAL — an UPDATE, never a delete.
      const retired = await xbrl.retireMapping(draft.id, ACTOR);
      expect(retired.status).toBe("RETIRED");
      await expect(xbrl.activateMapping(draft.id, ACTOR)).rejects.toMatchObject({
        details: { id: draft.id, status: "RETIRED" },
      });

      // The board carries every standing status (the RETIRED terminal
      // never deleted — the revenue row stays ACTIVE, the cash-flow
      // row reached its terminal).
      const board = await xbrl.mappingBoard();
      expect(board.map((row) => row.status).sort()).toEqual(["ACTIVE", "RETIRED"]);
    });
  });
});

describe("PHASE-067 W-311 L2 — THE TAGGED-FACT GENERATION over the shipped statement engine", () => {
  it("the partially-mapped posture lands REFUSED with the unmapped line RECORDED (the generation NEVER blocks); the engine's own figures ride the facts", async () => {
    await withTenant(TENANT_W311, async () => {
      // The honest floors first: the foreign period id is the typed
      // not-found (A7 parity — a VALID uuid that simply is not this
      // tenant's period; the raw probe must reach the store's own
      // not-found path, never the uuid parser's refusal) + the unknown
      // statement key the typed input refusal.
      await expect(
        xbrl.runTagging(
          "financial.income-statement",
          "31100000-0000-4000-8000-0000000000f1",
          { code: "XBRL-RUN-X", taxonomy: TAXONOMY },
          ACTOR,
        ),
      ).rejects.toBeInstanceOf(XbrlPeriodNotFoundError);
      await expect(
        xbrl.runTagging(
          "financial.some-other-statement",
          januaryPeriodId,
          { code: "XBRL-RUN-X", taxonomy: TAXONOMY },
          ACTOR,
        ),
      ).rejects.toMatchObject({ code: "XBRL_MAPPING_INPUT_INVALID" });

      const run = await xbrl.runTagging(
        "financial.income-statement",
        januaryPeriodId,
        { code: "XBRL-RUN-1", taxonomy: TAXONOMY },
        ACTOR,
      );
      refusedRunId = run.id;
      expect(run.status).toBe("REFUSED");
      expect(run.unmappedCount).toBe(1);
      expect(run.failedCount).toBe(0);
      const report = run.validationReport as Record<string, unknown>;
      expect(report.factCount).toBe(2);
      expect(report.taggedCount).toBe(1);
      expect(report.unmappedCount).toBe(1);
      expect(report.unmapped).toEqual([
        expect.objectContaining({ lineKey: "expenses:5210", accountCode: "5210" }),
      ]);
      // THE ENGINE'S OWN FIGURE rides the tagged fact — never a second
      // fold: the revenue line at the engine's own presented amount.
      const facts = run.facts as { lineKey: string; concept: string; amount: string }[];
      expect(facts).toHaveLength(1);
      expect(facts[0]!.lineKey).toBe("revenue:4100");
      expect(facts[0]!.concept).toBe("ifrs-full:RevenueFromContractsWithCustomers");
      expect(facts[0]!.amount).toBe("100000.0000");
    });
  });

  it("the fully-mapped re-run lands COMPLETED (zero unmapped + zero failing — the 0264 §2 CHECK's own shape) and the append-only ledger carries BOTH runs", async () => {
    await withTenant(TENANT_W311, async () => {
      const rent = await xbrl.createMapping(
        {
          code: "XBRL-IS-5210",
          statementKey: "financial.income-statement",
          lineKey: "expenses:5210",
          taxonomy: TAXONOMY,
          concept: "ifrs-full:RentExpense",
        },
        ACTOR,
      );
      mappingCogsId = rent.id;
      await xbrl.activateMapping(mappingCogsId, ACTOR);

      const run = await xbrl.runTagging(
        "financial.income-statement",
        januaryPeriodId,
        { code: "XBRL-RUN-2", taxonomy: TAXONOMY },
        ACTOR,
      );
      expect(run.id).not.toBe(refusedRunId);
      expect(run.status).toBe("COMPLETED");
      expect(run.unmappedCount).toBe(0);
      expect(run.failedCount).toBe(0);
      const facts = run.facts as { lineKey: string; concept: string; amount: string; contextRef: string }[];
      expect(facts).toHaveLength(2);
      expect(facts.map((fact) => fact.lineKey).sort()).toEqual(["expenses:5210", "revenue:4100"]);
      expect(facts.every((fact) => fact.contextRef === "xbrl-ctx-duration-2026-01-01_2026-01-31")).toBe(true);

      // THE APPEND-ONLY LEDGER — re-runs are NEW rows, never edits.
      const board = await xbrl.runBoard(januaryPeriodId);
      expect(board).toHaveLength(2);
      expect(board.map((row) => row.status).sort()).toEqual(["COMPLETED", "REFUSED"]);
      await expect(xbrl.runRow("31100000-0000-4000-8000-00000000dead")).rejects.toBeInstanceOf(
        XbrlRunNotFoundError,
      );
    });
  });
});

describe("PHASE-067 W-311 L3 — THE EXPORT LAW (D-09/BR-116) + the wizard's own pipeline", () => {
  it("the REFUSED posture + the missing-statement posture block the export typed with the report's own counts — ZERO residue (no file object, no audit row)", async () => {
    const objectsBefore = await exportObjectCount();
    const auditBefore = await xbrlAuditCount("ifrs.xbrl_exported");
    await withTenant(TENANT_W311, async () => {
      // The balance sheet carries many lines the tenant never mapped —
      // its own run lands REFUSED (the honest unmapped record).
      const bsRun = await xbrl.runTagging(
        "financial.balance-sheet",
        januaryPeriodId,
        { code: "XBRL-BS-1", taxonomy: TAXONOMY },
        ACTOR,
      );
      expect(bsRun.status).toBe("REFUSED");
      expect(bsRun.unmappedCount).toBeGreaterThan(0);

      // (a) the in-scope REFUSED latest run blocks the export.
      const refusal = await xbrl
        .exportStatements(januaryPeriodId, ["financial.balance-sheet"], ACTOR)
        .catch((error: unknown) => error);
      expect(refusal).toBeInstanceOf(XbrlExportBlockedError);
      const refusalDetails = blockedDetails(refusal);
      expect(refusalDetails).toMatchObject({
        periodId: januaryPeriodId,
      });
      expect(refusalDetails.statements[0]).toMatchObject({
        statementKey: "financial.balance-sheet",
        status: "REFUSED",
      });
      expect(refusalDetails.totalUnmapped).toBe(bsRun.unmappedCount);

      // (b) the statement with NO run at all is the same typed refusal
      // (the NO_RUN posture — never a silent partial instance).
      const missing = await xbrl
        .exportStatements(januaryPeriodId, ["financial.cash-flow"], ACTOR)
        .catch((error: unknown) => error);
      expect(missing).toBeInstanceOf(XbrlExportBlockedError);
      expect(blockedDetails(missing).statements[0]).toMatchObject({
        statementKey: "financial.cash-flow",
        status: "NO_RUN",
      });

      // (c) the UNSCOPED export refuses too — ANY in-scope unmapped
      // fact blocks (the BS's REFUSED latest run rides the period).
      const unscoped = await xbrl
        .exportStatements(januaryPeriodId, undefined, ACTOR)
        .catch((error: unknown) => error);
      expect(unscoped).toBeInstanceOf(XbrlExportBlockedError);
    });
    expect(await exportObjectCount()).toBe(objectsBefore);
    expect(await xbrlAuditCount("ifrs.xbrl_exported")).toBe(auditBefore);
  });

  it("the COMPLETED posture exports the XML instance document through the wizard's own pipeline (the file object + the sha256 + the audited issuance)", async () => {
    const objectsBefore = await exportObjectCount();
    const auditBefore = await xbrlAuditCount("ifrs.xbrl_exported");
    let result: Awaited<ReturnType<typeof xbrl.exportStatements>> | undefined;
    await withTenant(TENANT_W311, async () => {
      result = await xbrl.exportStatements(
        januaryPeriodId,
        ["financial.income-statement"],
        ACTOR,
      );
    });
    expect(result).toBeDefined();
    const artifact = result!;
    // **THE WIZARD'S OWN PIPELINE** — the file object stored under the
    // tenant prefix (the 054 SAF-T export-service pattern verbatim).
    expect(await exportObjectCount()).toBe(objectsBefore + 1);
    expect(await xbrlAuditCount("ifrs.xbrl_exported")).toBe(auditBefore + 1);
    // The artifact's own law: the sha256 + the bytes + the schema
    // version + the fact count.
    expect(artifact.schemaVersion).toBe(1);
    expect(artifact.statementKeys).toEqual(["financial.income-statement"]);
    expect(artifact.factCount).toBe(2);
    expect(artifact.bytes).toBe(Buffer.byteLength(artifact.xml, "utf8"));
    // **THE INSTANCE DOCUMENT** — the tagged facts element-for-element
    // (the engine's own figures, the XBRL context conventions).
    expect(artifact.xml).toContain(
      `<Context id="xbrl-ctx-duration-2026-01-01_2026-01-31" nature="DURATION" from="2026-01-01" to="2026-01-31"/>`,
    );
    expect(artifact.xml).toContain(
      `<Fact statementKey="financial.income-statement" concept="ifrs-full:RevenueFromContractsWithCustomers" contextRef="xbrl-ctx-duration-2026-01-01_2026-01-31">100000.0000</Fact>`,
    );
    expect(artifact.xml).toContain(
      `<Fact statementKey="financial.income-statement" concept="ifrs-full:RentExpense" contextRef="xbrl-ctx-duration-2026-01-01_2026-01-31">10000.0000</Fact>`,
    );
  });
});

describe("PHASE-067 W-311 L4 — THE RLS TEETH (A2/A7 — the neighbor tenant reads ZERO; the foreign id is the not-found)", () => {
  it("the neighbor tenant reads ZERO mappings + ZERO runs on every surface; the foreign id is the honest not-found", async () => {
    await withTenant(TENANT_B, async () => {
      const mappings = await xbrl.mappingBoard();
      expect(mappings).toHaveLength(0);
      const runs = await xbrl.runBoard();
      expect(runs).toHaveLength(0);
      await expect(xbrl.mappingRow(mappingRevenueId)).rejects.toBeInstanceOf(XbrlMappingNotFoundError);
      await expect(xbrl.runRow(refusedRunId)).rejects.toBeInstanceOf(XbrlRunNotFoundError);
    });
    // The W311 register rows stay scoped under RLS (A2).
    const client = await su();
    const mappingCount = await client.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM xbrl_mappings WHERE tenant_id = $1`,
      [TENANT_W311],
    );
    const runCount = await client.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM xbrl_tagged_facts WHERE tenant_id = $1`,
      [TENANT_W311],
    );
    await client.end();
    expect(Number.parseInt(mappingCount.rows[0]!.count, 10)).toBeGreaterThanOrEqual(2);
    expect(Number.parseInt(runCount.rows[0]!.count, 10)).toBeGreaterThanOrEqual(3);
  });

  it("THE W-314 EXTENSION — THE EXPORT BLOCK UNDER RLS (BR-116's teeth): the neighbor tenant's export attempt on the FOREIGN period is the honest not-found — never an instance document, never a partial leak", async () => {
    const objectsBefore = await exportObjectCount();
    const auditBefore = await xbrlAuditCount("ifrs.xbrl_exported");
    // The foreign period id (the W311 January period) under the
    // neighbor's own UoW: invisible under RLS — the honest not-found,
    // the same typed class the unknown-id arm receives (A7 parity).
    await expect(
      withTenant(TENANT_B, () =>
        xbrl.exportStatements(januaryPeriodId, ["financial.income-statement"], ACTOR),
      ),
    ).rejects.toBeInstanceOf(XbrlPeriodNotFoundError);
    // ZERO residue on either tenant — no file object, no audit row (the
    // export never reached the block let alone the pipeline)
    expect(await exportObjectCount()).toBe(objectsBefore);
    expect(await xbrlAuditCount("ifrs.xbrl_exported")).toBe(auditBefore);
    const neighborStore = new S3FilesStore();
    expect(await neighborStore.listPrefix(`${TENANT_B}/exports/`)).toHaveLength(0);
    // and the neighbor's own registers stay empty (the standing L4
    // board law re-proven beside the export arm)
    await withTenant(TENANT_B, async () => {
      const runs = await xbrl.runBoard();
      expect(runs).toHaveLength(0);
    });
  });
});
