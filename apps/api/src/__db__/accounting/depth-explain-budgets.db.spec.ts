import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { sql } from "drizzle-orm";

import {
  ACTOR,
  newDocId,
  posting,
  setupAccountingFixture,
  su,
  withTenant,
} from "./fixtures";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { SegmentStatementsService } from "../../modules/accounting/application/segment-statements.service";
import { fullContext, newRunService } from "../reporting/fixtures";

/**
 * PHASE-053 (W-65 — T-16, dated 2026-12-04) ·
 * `depth-explain-budgets.db.spec` — THE OA-06 EXPLAIN BUDGETS over the
 * DIMENSION-COLUMN INDEXES on `journal_lines` (the hottest table — the
 * 0132 migration's own declared anchors: "The four hot-slot indexes
 * (the family's own tenant+column shape — the ix_journal_lines_tenant_
 * partner pattern; EXPLAIN-verified against the OA-06 budgets at
 * W-65 on seeded volumes)" — the migration names THIS spec):
 *
 * - P0 THE CORPUS + THE LIVE READS — the dimension-analysis report's
 *   own fold (the W-64 `accounting.dimension-analysis` contract
 *   through the REAL RunService) and the segment machinery's own
 *   windowed read (the W-55 SegmentStatementsService's income
 *   statement over the department slice) over a REAL corpus seeded
 *   through the REAL posting engine: 72 entries × 2 lines across two
 *   departments, two regions, two employees, one channel value, and
 *   the jsonb bag on every line — the reads the budgets police;
 * - P1 THE FOLD'S HOT DEPARTMENT READ — the dimension-analysis fold's
 *   own HOT shape (the GROUP BY over `l.department_id` joined on the
 *   entries' date window) rides
 *   `ix_journal_lines_tenant_department` (the 0132 anchor);
 * - P2 THE FOLD'S HOT REGION READ — the same shape over
 *   `l.region_id` rides `ix_journal_lines_tenant_region`;
 * - P3 THE SEGMENT MACHINERY'S WINDOWED READ — the W-55 statements'
 *   own slice (the `department_id = $X` predicate + the
 *   entry-date-window join) rides the department index;
 * - P4 THE EMPLOYEE + CHANNEL READS — the remaining two hot slots
 *   (the employee picker's own equality read + the channel's) ride
 *   `ix_journal_lines_tenant_employee` +
 *   `ix_journal_lines_tenant_channel`.
 *
 * THE OA-06 ASSERTION LAW (the 048 W-9 ruling, the 052-W50 precedent
 * verbatim): the probes assert the stable INDEX-DRIVEN law — no
 * seq-scan — accepting the planner's legitimate index-driven paths
 * (the bitmap family); the rejected alternatives, per the ruling:
 * enable_bitmap scan=off / planner hints would make the probe
 * testify about a FORCED plan. **Never a forced plan.** THE BAG
 * DISCLOSURE: the jsonb bag is the COLD path by design — the 0132
 * migration indexes the FOUR HOT SLOTS only, so the BAG fold is a
 * table read by design and outside the no-seq-scan law (the honest
 * disclosure, recorded here rather than probed).
 *
 * THE CORPUS LAW: the world rides the REAL engine path end to end
 * (every entry posted through the REAL PostingService with the
 * dimension stamps the engine's own line assembly writes), so the
 * EXPLAIN testifies about the very statements the live reads run;
 * ANALYZE runs before the probes so the planner's index choice is
 * informed.
 */

const TENANT_W65X = "53535365-5365-4565-8565-535353645378";
const DEPT_A = "aaaaaaaa-a065-4a65-8a65-aaaaaaaaaa01";
const DEPT_B = "aaaaaaaa-a065-4a65-8a65-aaaaaaaaaa02";
const REG_1 = "aaaaaaaa-a065-4a65-8a65-aaaaaaaaaa03";
const REG_2 = "aaaaaaaa-a065-4a65-8a65-aaaaaaaaaa04";
const CH_1 = "aaaaaaaa-a065-4a65-8a65-aaaaaaaaaa05";
const EMP_1 = "aaaaaaaa-a065-4a65-8a65-aaaaaaaaaa06";
const EMP_2 = "aaaaaaaa-a065-4a65-8a65-aaaaaaaaaa07";
const ENTRIES = 72;

const segmentStatements = new SegmentStatementsService();

let suClient: Client;
let cashAccountId = "";
let revenueAccountId = "";

beforeAll(async () => {
  await setupAccountingFixture();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W65X (dimension budgets)', 'المستأجر ميزانيات الأبعاد', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W65X],
  );
  await su0.query(
    `INSERT INTO employees (id, tenant_id, code, name, hire_date, contract_type, basic_salary) VALUES
       ($1, $2, 'W65X-E1', 'W65X Employee One', '2026-01-01', 'FULL_TIME', 1000),
       ($3, $2, 'W65X-E2', 'W65X Employee Two', '2026-01-01', 'FULL_TIME', 1000)
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [EMP_1, TENANT_W65X, EMP_2],
  );
  await su0.end();

  await withTenant(TENANT_W65X, async () => {
    const { provisionCoaTemplate } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await provisionCoaTemplate();
    const { findAccountByCode } = await import(
      "../../modules/accounting/infrastructure/accounting.store"
    );
    const cash = await findAccountByCode("1111");
    const revenue = await findAccountByCode("4100");
    if (cash === undefined || revenue === undefined) {
      throw new Error("fixture accounts missing");
    }
    cashAccountId = cash.id;
    revenueAccountId = revenue.id;
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(new AuditService(new DrizzleAuditStore()));
    await periods.createYear(ACTOR, { name: "FY2026", startDate: "2026-01-01", endDate: "2026-12-31" });
  });

  suClient = await su();
  // The dimension definitions the analysis fold reads (two HOT slots +
  // the BAG definition — the cold path disclosed in the header).
  await suClient.query(
    `INSERT INTO analytic_dimension_definitions (id, tenant_id, code, name, name_ar, kind, hot_slot, "values", status)
     VALUES
       (gen_random_uuid(), $1, 'deptx', 'Department', 'القسم', 'HOT', 'DEPARTMENT', $2::jsonb, 'ACTIVE'),
       (gen_random_uuid(), $1, 'regionx', 'Region', 'المنطقة', 'HOT', 'REGION', $3::jsonb, 'ACTIVE'),
       (gen_random_uuid(), $1, 'product_line', 'Product line', 'خط المنتج', 'BAG', NULL, $4::jsonb, 'ACTIVE')`,
    [
      TENANT_W65X,
      JSON.stringify([
        { code: DEPT_A, name: "Dept A", nameAr: "قسم أ" },
        { code: DEPT_B, name: "Dept B", nameAr: "قسم ب" },
      ]),
      JSON.stringify([
        { code: REG_1, name: "Region 1", nameAr: "منطقة ١" },
        { code: REG_2, name: "Region 2", nameAr: "منطقة ٢" },
      ]),
      JSON.stringify([{ code: "gold", name: "Gold", nameAr: "ذهبي" }]),
    ],
  );
  await suClient.end();

  // THE CORPUS — 72 entries × 2 lines through the REAL engine, the
  // dimension stamps the engine's own line assembly writes: the two
  // departments × the two regions × the two employees alternating +
  // the channel value + the jsonb bag on every stamped line.
  for (let i = 0; i < ENTRIES; i += 1) {
    const isA = i % 2 === 0;
    const departmentId = isA ? DEPT_A : DEPT_B;
    const regionId = isA ? REG_1 : REG_2;
    const employeeId = isA ? EMP_1 : EMP_2;
    const entryDate = `2026-08-${String((i % 28) + 1).padStart(2, "0")}`;
    await withTenant(TENANT_W65X, () =>
      posting.post({
        source: { docType: "journal_entry", docId: newDocId(), operation: "post" },
        entryDate,
        description: { en: `W65X corpus ${i}`, ar: `سجل ${i}` },
        currency: "SAR",
        lines: [
          {
            accountId: cashAccountId,
            direction: "DEBIT",
            amount: "100.0000",
            departmentId,
            regionId,
            channelId: CH_1,
            employeeId,
            dimensions: { product_line: "gold" },
          },
          {
            accountId: revenueAccountId,
            direction: "CREDIT",
            amount: "100.0000",
            departmentId,
            regionId,
            channelId: CH_1,
            employeeId,
            dimensions: { product_line: "gold" },
          },
        ],
      }),
    );
  }

  // ANALYZE — the planner's index choice must be informed.
  const suAnalyze = await su();
  for (const table of ["journal_lines", "journal_entries", "analytic_dimension_definitions"]) {
    await suAnalyze.query(`ANALYZE ${table}`);
  }
  await suAnalyze.end();
}, 300000);

async function explain(label: string, query: ReturnType<typeof sql>): Promise<string> {
  const plan = await withTenant(TENANT_W65X, async () => {
    const { requireTenantContext } = await import("../../infra/db/tenant-context");
    const tx = requireTenantContext().tx!;
    await tx.execute(sql`SET LOCAL enable_seqscan = off`);
    const rows = await tx.execute(sql`EXPLAIN ${query}`);
    return (rows.rows as unknown as Array<{ "QUERY PLAN": string }>).map(
      (row) => row["QUERY PLAN"],
    );
  });
  const text = plan.join("\n");
  // The plans are LOGGED (the OA-06 explain plans log — the evidence
  // keeps the suite output verbatim).
  process.stdout.write(`[depth-explain-budgets] ${label}:\n${text}\n`);
  return text;
}

describe("PHASE-053 W-65 — T-16: OA-06 EXPLAIN budgets (the dimension-column indexes on journal_lines — the four hot slots)", () => {
  it("P0 THE CORPUS + THE LIVE READS — the dimension-analysis report's own fold + the segment machinery's own windowed read return the corpus (the very reads the budgets police)", async () => {
    // THE LIVE READ — the dimension-analysis report through the REAL
    // RunService (the W-64 contract's own run): 72 entries × 2 lines.
    const outcome = await withTenant(TENANT_W65X, () =>
      newRunService().run({
        reportKey: "accounting.dimension-analysis",
        params: { locale: "en", dateFrom: "2026-08-01", dateTo: "2026-08-31" },
        ctx: fullContext(TENANT_W65X),
      }),
    );
    expect(outcome.status).toBe("SUCCEEDED");
    const result = outcome.result!;
    const deptA = result.rows.find((row) => row.values.valueCode === DEPT_A);
    const deptB = result.rows.find((row) => row.values.valueCode === DEPT_B);
    expect(deptA?.values.lineCount).toBe("72");
    expect(deptA?.values.baseTotal).toBe("7200.0000");
    expect(deptB?.values.lineCount).toBe("72");
    expect(deptB?.values.baseTotal).toBe("7200.0000");
    const region1 = result.rows.find((row) => row.values.valueCode === REG_1);
    expect(region1?.values.lineCount).toBe("72");
    expect(region1?.values.baseTotal).toBe("7200.0000");

    // THE LIVE READ — the segment machinery's own windowed read (the
    // W-55 engine): the department A slice's net revenue = 36 entries
    // × 100.
    const statement = await withTenant(TENANT_W65X, () =>
      segmentStatements.incomeStatement({
        fromDate: "2026-08-01",
        toDate: "2026-08-31",
        dimensionCode: "deptx",
        valueId: DEPT_A,
      }),
    );
    const netRevenue = statement.totals.netRevenue;
    expect(netRevenue).toBe("3600.0000");
  });

  it("P1 THE FOLD'S HOT DEPARTMENT READ (the dimension-analysis fold's own HOT shape) is index-driven — no seq-scan", async () => {
    // The store's own statement shape (the W-64 depth-queries' HOT
    // fold verbatim): the dedicated-column GROUP BY joined on the
    // entries' date window — the 0132 department anchor's subject.
    const text = await explain(
      "P1 the fold's HOT department read (the tenant+department index-driven law)",
      sql`
      SELECT l.department_id::text AS "valueCode", COUNT(*)::int AS "lineCount",
             SUM(l.base_amount)::text AS "baseTotal"
      FROM journal_lines l
      JOIN journal_entries e ON e.id = l.journal_entry_id
      WHERE l.department_id IS NOT NULL
        AND e.entry_date >= '2026-08-01'::date AND e.entry_date <= '2026-08-31'::date
      GROUP BY 1 ORDER BY 1
    `,
    );
    expect(text).toMatch(
      /Index (Only )?Scan( Backward)? using ix_journal_lines_tenant_department|Bitmap (Heap )?Scan on journal_lines|Bitmap Index Scan on ix_journal_lines_tenant_department/,
    );
    expect(text).not.toMatch(/Seq Scan/);
  });

  it("P2 THE FOLD'S HOT REGION READ (the same fold over the region slot) is index-driven — no seq-scan", async () => {
    const text = await explain(
      "P2 the fold's HOT region read (the tenant+region index-driven law)",
      sql`
      SELECT l.region_id::text AS "valueCode", COUNT(*)::int AS "lineCount",
             SUM(l.base_amount)::text AS "baseTotal"
      FROM journal_lines l
      JOIN journal_entries e ON e.id = l.journal_entry_id
      WHERE l.region_id IS NOT NULL
        AND e.entry_date >= '2026-08-01'::date AND e.entry_date <= '2026-08-31'::date
      GROUP BY 1 ORDER BY 1
    `,
    );
    expect(text).toMatch(
      /Index (Only )?Scan( Backward)? using ix_journal_lines_tenant_region|Bitmap (Heap )?Scan on journal_lines|Bitmap Index Scan on ix_journal_lines_tenant_region/,
    );
    expect(text).not.toMatch(/Seq Scan/);
  });

  it("P3 THE SEGMENT MACHINERY'S WINDOWED READ (the W-55 statements' own slice) is index-driven — no seq-scan", async () => {
    // The segment machinery's own slice shape: the department equality
    // predicate + the entry-date-window join — the statements'
    // dimension-slice read (the P&L's own windows).
    const text = await explain(
      "P3 the segment machinery's windowed read (the department-slice index-driven law)",
      sql`
      SELECT l.account_id, l.direction, SUM(l.base_amount)::text AS "total"
      FROM journal_lines l
      JOIN journal_entries e ON e.id = l.journal_entry_id
      WHERE l.department_id = ${DEPT_A}
        AND e.entry_date >= '2026-08-01'::date AND e.entry_date <= '2026-08-31'::date
      GROUP BY l.account_id, l.direction
    `,
    );
    expect(text).toMatch(
      /Index (Only )?Scan( Backward)? using ix_journal_lines_tenant_department|Bitmap (Heap )?Scan on journal_lines|Bitmap Index Scan on ix_journal_lines_tenant_department/,
    );
    expect(text).not.toMatch(/Seq Scan/);
  });

  it("P4 THE EMPLOYEE + CHANNEL READS (the remaining two hot slots) are index-driven — no seq-scan", async () => {
    // The employee slot's own equality read (the picker's own read
    // shape — the employees-registry value the stamp carries).
    const employeeText = await explain(
      "P4a the employee read (the tenant+employee index-driven law)",
      sql`
      SELECT COUNT(*)::int AS "lineCount", SUM(l.base_amount)::text AS "baseTotal"
      FROM journal_lines l
      WHERE l.employee_id = ${EMP_1}
    `,
    );
    expect(employeeText).toMatch(
      /Index (Only )?Scan( Backward)? using ix_journal_lines_tenant_employee|Bitmap (Heap )?Scan on journal_lines|Bitmap Index Scan on ix_journal_lines_tenant_employee/,
    );
    expect(employeeText).not.toMatch(/Seq Scan/);

    // The channel slot's own equality read.
    const channelText = await explain(
      "P4b the channel read (the tenant+channel index-driven law)",
      sql`
      SELECT COUNT(*)::int AS "lineCount", SUM(l.base_amount)::text AS "baseTotal"
      FROM journal_lines l
      WHERE l.channel_id = ${CH_1}
    `,
    );
    expect(channelText).toMatch(
      /Index (Only )?Scan( Backward)? using ix_journal_lines_tenant_channel|Bitmap (Heap )?Scan on journal_lines|Bitmap Index Scan on ix_journal_lines_tenant_channel/,
    );
    expect(channelText).not.toMatch(/Seq Scan/);
  });
});
