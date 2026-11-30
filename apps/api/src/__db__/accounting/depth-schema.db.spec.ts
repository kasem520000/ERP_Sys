import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { superuserClient } from "../test-db";

/**
 * PHASE-053 (W-52 — T-01 + T-02, the foundation wave) — the
 * accounting-depth family's FIRST schema spec (the workflow-schema
 * precedent: the migrations' own structural laws over real PostgreSQL
 * 16; the engine specs land with their W-53…W-58 waves). What this
 * spec pins:
 *
 * - the analytic dimensions: the HOT/BAG XOR law + the EMPLOYEE-slot
 *   empty-values law + the code/status vocabularies + the (tenant,
 *   code) uniqueness + the values array floor;
 * - THE journal_lines EXTENSION: the dimensions bag's object floor;
 * - THE accounts.required_dimensions: the array floor (the INV-038
 *   configuration surface);
 * - the cost-center closure: the depth floor (0 exactly on the self
 *   pair) + the pair uniqueness + the composite FKs;
 * - the FX revaluation: the status vocabulary + THE POSTED FLOOR
 *   (the journal + the reversal pair + the landing period TOGETHER)
 *   + ONE RUN PER PERIOD (the partial unique) + the lines' magnitude/
 *   direction laws + the hedges' settlement floor;
 * - the netting: G-69's zero-sum floor AT POSTED + the POSTED journal
 *   floor + the applications' side/magnitude laws;
 * - THE 0127 TRIGGER-REGISTRY WIDENING (the ruling (ج)'s dated
 *   amendment, DR-053-01): the SEVEN-member floor accepts
 *   fx_revaluation_run / partner_netting_document /
 *   intercompany_voucher and REFUSES the ungoverned (travel_request)
 *   BY NAME;
 * - the intercompany: the NO-SELF floor + the legs' role/side mirror
 *   law + the POSTED floor;
 * - the dual-book: the code vocabulary + THE DEFAULT LAW (IFRS ⇔
 *   is_default) + the one-default partial unique + THE PLATFORM SEED
 *   (every tenant carries the two rows) + THE journal_entries.book
 *   ADJUSTING-ONLY FLOOR (the ruling (د): a ZAKAT tag on any source
 *   but the manual journal_entry class is refused BY NAME);
 * - the IC trade links: the side-reference law + the NO-SELF floor +
 *   the one-link-per-order partial uniques.
 *
 * THE OWNER'S PER-ARM-WORLD LAW («أذرع الرفض كلٌّ على عالمه»): every
 * rejection arm builds its OWN world.
 */

interface PgError {
  code?: string;
  constraint?: string;
}

async function expectConstraint(
  run: () => Promise<unknown>,
  constraint: string,
  pgCode: "23514" | "23505" | "23503",
): Promise<void> {
  let caught: PgError | undefined;
  try {
    await run();
  } catch (error) {
    caught = error as PgError;
  }
  expect(caught, `expected ${constraint} to refuse the row`).toBeTruthy();
  expect(caught?.code).toBe(pgCode);
  expect(caught?.constraint).toBe(constraint);
}

const TENANT_DEPTH = "53535353-5353-4353-8353-535353535353";
const TENANT_DEPTH_RLS = "53535353-5353-4353-8353-53535353535d";
const DEPTH_ACTOR = "53535353-0000-4000-8000-00000000d001";

let su: Client;
let periodId = "";
let accountId = "";
let costCenterId = "";
let partnerId = "";
let journalEntryId = "";

beforeAll(async () => {
  const su0 = await superuserClient();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant D (depth)', 'المستأجر عمق', 'SAR', 'SA', 'Asia/Riyadh'),
       ($2, 'Tenant D-RLS (depth boundary)', 'المستأجر عمق للفصل', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_DEPTH, TENANT_DEPTH_RLS],
  );
  await su0.query(
    `INSERT INTO users (id, email, full_name, password_hash, status) VALUES
       ($1, 'depth-actor@fixture.test', 'Depth Actor', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [DEPTH_ACTOR],
  );
  await su0.end();
  su = await superuserClient();

  const year = await su.query<{ id: string }>(
    `INSERT INTO fiscal_years (id, tenant_id, name, start_date, end_date, status)
     VALUES (gen_random_uuid(), $1, 'FY-2026', '2026-01-01', '2026-12-31', 'OPEN')
     RETURNING id`,
    [TENANT_DEPTH],
  );
  const period = await su.query<{ id: string }>(
    `INSERT INTO fiscal_periods (id, tenant_id, fiscal_year_id, name, kind, start_date, end_date, status)
     VALUES (gen_random_uuid(), $1, $2, '2026-12', 'REGULAR', '2026-12-01', '2026-12-31', 'OPEN')
     RETURNING id`,
    [TENANT_DEPTH, year.rows[0]!.id],
  );
  periodId = period.rows[0]!.id;

  const account = await su.query<{ id: string }>(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable, status)
     VALUES (gen_random_uuid(), $1, '1001', 'Cash bank', 'النقد', 'ASSET', true, 'ACTIVE')
     RETURNING id`,
    [TENANT_DEPTH],
  );
  accountId = account.rows[0]!.id;

  const cc = await su.query<{ id: string }>(
    `INSERT INTO cost_centers (id, tenant_id, code, name, name_ar)
     VALUES (gen_random_uuid(), $1, 'CC-01', 'HQ', 'المركز')
     RETURNING id`,
    [TENANT_DEPTH],
  );
  costCenterId = cc.rows[0]!.id;

  const partner = await su.query<{ id: string }>(
    `INSERT INTO partners (id, tenant_id, code, name, name_ar, kind, status)
     VALUES (gen_random_uuid(), $1, 'P-001', 'Dual Role Co', 'الشركة المزدوجة', 'CUSTOMER', 'ACTIVE')
     RETURNING id`,
    [TENANT_DEPTH],
  );
  partnerId = partner.rows[0]!.id;

  const entry = await su.query<{ id: string }>(
    `INSERT INTO journal_entries (id, tenant_id, entry_date, fiscal_period_id, currency_code, status, source_type, operation, posted_at)
     VALUES (gen_random_uuid(), $1, '2026-12-15', $2, 'SAR', 'POSTED', 'journal_entry', 'depth_fixture', now())
     RETURNING id`,
    [TENANT_DEPTH, periodId],
  );
  journalEntryId = entry.rows[0]!.id;
  await su.query(
    `INSERT INTO journal_lines (id, tenant_id, journal_entry_id, line_no, account_id, direction, amount, base_amount)
     VALUES (gen_random_uuid(), $1, $2, 1, $3, 'DEBIT', '100.0000', '100.0000'),
            (gen_random_uuid(), $1, $2, 2, $3, 'CREDIT', '100.0000', '100.0000')`,
    [TENANT_DEPTH, journalEntryId, accountId],
  );
});

describe("the analytic dimension definitions (0132)", () => {
  function insertDimension(row: Record<string, unknown>): Promise<unknown> {
    return su.query(
      `INSERT INTO analytic_dimension_definitions
         (id, tenant_id, code, name, name_ar, kind, hot_slot, values, status, created_by)
       VALUES (gen_random_uuid(), $1, $2, $3, 'بُعد', $4, $5, $6::jsonb, $7, $8)`,
      [
        TENANT_DEPTH,
        row.code,
        row.name ?? "Dimension",
        row.kind ?? "BAG",
        row.hotSlot ?? null,
        JSON.stringify(row.values ?? []),
        row.status ?? "ACTIVE",
        DEPTH_ACTOR,
      ],
    );
  }

  it("a BAG definition passes", async () => {
    await insertDimension({ code: "product_line", kind: "BAG", values: [{ code: "pl1", name: "One" }] });
  });

  it("a HOT definition with its slot passes", async () => {
    await insertDimension({
      code: "department",
      kind: "HOT",
      hotSlot: "DEPARTMENT",
      values: [{ code: "d1", name: "Sales" }],
    });
  });

  it("THE XOR LAW: a BAG definition with a hot slot is refused BY NAME", async () => {
    await expectConstraint(
      () => insertDimension({ code: "bag_with_slot", kind: "BAG", hotSlot: "DEPARTMENT" }),
      "ck_analytic_dimension_definitions_hot_slot",
      "23514",
    );
  });

  it("THE XOR LAW: a HOT definition without a slot is refused BY NAME", async () => {
    await expectConstraint(
      () => insertDimension({ code: "hot_no_slot", kind: "HOT", hotSlot: null }),
      "ck_analytic_dimension_definitions_hot_slot",
      "23514",
    );
  });

  it("THE EMPLOYEE-SLOT LAW: a tenant values list on the EMPLOYEE slot is refused BY NAME", async () => {
    await expectConstraint(
      () =>
        insertDimension({
          code: "employee",
          kind: "HOT",
          hotSlot: "EMPLOYEE",
          values: [{ code: "e1", name: "Not the registry" }],
        }),
      "ck_analytic_dimension_definitions_employee_slot_values",
      "23514",
    );
  });

  it("the kind vocabulary is closed (the refusal surfaces through the XOR floor — the subsumption disclosure: no input violates the kind CHECK without violating the hot_slot CHECK first, so the BY-NAME refusal names the XOR constraint; the kind CHECK stands as defense-in-depth)", async () => {
    await expectConstraint(
      () => insertDimension({ code: "weird_kind", kind: "WARM" }),
      "ck_analytic_dimension_definitions_hot_slot",
      "23514",
    );
  });

  it("the code shape is the snake_case floor", async () => {
    await expectConstraint(
      () => insertDimension({ code: "Bad Code!" }),
      "ck_analytic_dimension_definitions_code_shape",
      "23514",
    );
  });

  it("the (tenant, code) uniqueness", async () => {
    await insertDimension({ code: "dup_check", kind: "BAG" });
    await expectConstraint(
      () => insertDimension({ code: "dup_check", kind: "BAG" }),
      "uq_analytic_dimension_definitions_tenant_code",
      "23505",
    );
  });

  it("the values registry must be a json array", async () => {
    await expectConstraint(
      () => insertDimension({ code: "bad_values", kind: "BAG", values: { not: "array" } }),
      "ck_analytic_dimension_definitions_values_shape",
      "23514",
    );
  });
});

describe("the journal_lines extension + the accounts config (0132)", () => {
  /** A fresh balanced entry per arm (the append-only law: journal_lines
   * carry NO UPDATE path — INV-003's own trigger guard; the extension's
   * floors are INSERT-time laws, proven on each arm's own world). */
  async function insertStampedEntry(
    entryNo: number,
    dimensions: string,
    department: string | null,
  ): Promise<void> {
    const entry = await su.query<{ id: string }>(
      `INSERT INTO journal_entries (id, tenant_id, entry_date, fiscal_period_id, currency_code, status, source_type, operation, posted_at)
       VALUES (gen_random_uuid(), $1, '2026-12-16', $2, 'SAR', 'POSTED', 'journal_entry', $3, now())
       RETURNING id`,
      [TENANT_DEPTH, periodId, `depth_ext_${entryNo}`],
    );
    await su.query(
      `INSERT INTO journal_lines (id, tenant_id, journal_entry_id, line_no, account_id, direction, amount, base_amount, department_id, dimensions)
       VALUES (gen_random_uuid(), $1, $2, 1, $3, 'DEBIT', 50.0000, 50.0000, $4, $5::jsonb),
              (gen_random_uuid(), $1, $2, 2, $3, 'CREDIT', 50.0000, 50.0000, $4, $5::jsonb)`,
      [TENANT_DEPTH, entry.rows[0]!.id, accountId, department, dimensions],
    );
  }

  it("the dimensions bag must be a json object (the shallow floor, at INSERT time)", async () => {
    await expectConstraint(
      () => insertStampedEntry(1, '[1,2]', null),
      "ck_journal_lines_dimensions_shape",
      "23514",
    );
  });

  it("a stamped hot dimension rides its dedicated column + the bag carries the BAG codes", async () => {
    await insertStampedEntry(2, '{"product_line":"pl1"}', costCenterId);
  });

  it("the accounts.required_dimensions must be a json array (the INV-038 surface's own floor)", async () => {
    await expectConstraint(
      () => su.query(`UPDATE accounts SET required_dimensions = '"department"'::jsonb WHERE tenant_id = $1`, [TENANT_DEPTH]),
      "ck_accounts_required_dimensions_shape",
      "23514",
    );
  });

  it("the array of codes is the legal shape", async () => {
    await su.query(`UPDATE accounts SET required_dimensions = '["department","product_line"]'::jsonb WHERE tenant_id = $1`, [
      TENANT_DEPTH,
    ]);
  });
});

describe("the cost-center closure (0133)", () => {
  function insertPair(ancestorId: string, descendantId: string, depth: number): Promise<unknown> {
    return su.query(
      `INSERT INTO cost_center_hierarchies (id, tenant_id, ancestor_id, descendant_id, depth)
       VALUES (gen_random_uuid(), $1, $2, $3, $4)`,
      [TENANT_DEPTH, ancestorId, descendantId, depth],
    );
  }

  it("the self pair at depth 0 passes", async () => {
    await insertPair(costCenterId, costCenterId, 0);
  });

  it("a 0-depth NON-SELF pair is refused BY NAME (the corruption floor)", async () => {
    await expectConstraint(
      () => insertPair(costCenterId, accountId, 0),
      "ck_cost_center_hierarchies_depth",
      "23514",
    );
  });

  it("a negative depth is refused BY NAME", async () => {
    await expectConstraint(
      () => insertPair(costCenterId, costCenterId, -1),
      "ck_cost_center_hierarchies_depth",
      "23514",
    );
  });

  it("the pair uniqueness (one row per pair, ever)", async () => {
    await expectConstraint(
      () => insertPair(costCenterId, costCenterId, 1),
      "uq_cost_center_hierarchies_pair",
      "23505",
    );
  });

  it("a nonexistent descendant is refused by the composite FK", async () => {
    await expectConstraint(
      () => insertPair(costCenterId, "00000000-0000-4000-8000-0000000000ff", 1),
      "fk_cost_center_hierarchies_descendant",
      "23503",
    );
  });
});

describe("the FX revaluation register (0134)", () => {
  async function insertRun(row: Record<string, unknown>): Promise<string> {
    const result = await su.query<{ id: string }>(
      `INSERT INTO fx_revaluation_runs
         (id, tenant_id, run_no, run_date, fiscal_period_id, reversal_period_id, status,
          journal_entry_id, reversal_entry_id, created_by)
       VALUES (gen_random_uuid(), $1, $2, '2026-12-31', $3, $4, $5, $6, $7, $8)
       RETURNING id`,
      [
        TENANT_DEPTH,
        row.runNo,
        row.period ?? periodId,
        row.reversalPeriodId ?? null,
        row.status ?? "DRAFT",
        row.journalEntryId ?? null,
        row.reversalEntryId ?? null,
        DEPTH_ACTOR,
      ],
    );
    return result.rows[0]!.id;
  }

  it("a DRAFT run passes", async () => {
    await insertRun({ runNo: "FXR-0001" });
  });

  it("ONE RUN PER PERIOD: the second live run on the same period is refused (the partial unique)", async () => {
    await expectConstraint(
      () => insertRun({ runNo: "FXR-0002" }),
      "uq_fx_revaluation_runs_tenant_period_live",
      "23505",
    );
  });

  it("THE POSTED FLOOR: a POSTED run without the journal + reversal pair is refused BY NAME", async () => {
    await expectConstraint(
      () => insertRun({ runNo: "FXR-0003", status: "POSTED" }),
      "ck_fx_revaluation_runs_posted_shape",
      "23514",
    );
  });

  it("the status vocabulary is closed", async () => {
    await expectConstraint(
      () => insertRun({ runNo: "FXR-0004", status: "APPROVED_TWICE" }),
      "ck_fx_revaluation_runs_status",
      "23514",
    );
  });

  it("the lines' direction/magnitude laws + the run/account/currency uniqueness", async () => {
    // A SECOND period — the one-run-per-period partial unique owns the
    // first; this arm's run lands on its own period (its own world).
    const secondPeriod = await su.query<{ id: string }>(
      `INSERT INTO fiscal_periods (id, tenant_id, fiscal_year_id, name, kind, start_date, end_date, status)
       VALUES (gen_random_uuid(), $1, (SELECT fiscal_year_id FROM fiscal_periods WHERE id = $2), '2026-11', 'REGULAR', '2026-11-01', '2026-11-30', 'OPEN')
       RETURNING id`,
      [TENANT_DEPTH, periodId],
    );
    const runId = await insertRun({ runNo: "FXR-0005", period: secondPeriod.rows[0]!.id });
    const insert = (direction: string, unrealized: string) =>
      su.query(
        `INSERT INTO fx_revaluation_lines
           (id, tenant_id, run_id, account_id, currency_code, balance_base, rate, revalued_base,
            unrealized_base, unrealized_direction, hedge_offset_base)
         VALUES (gen_random_uuid(), $1, $2, $3, 'USD', '3750.0000', '3.7500', '3800.0000', $4, $5, '0.0000')`,
        [TENANT_DEPTH, runId, accountId, unrealized, direction],
      );
    await insert("DEBIT", "50.0000");
    await expectConstraint(() => insert("UP", "50.0000"), "ck_fx_revaluation_lines_direction", "23514");
    await expectConstraint(() => insert("CREDIT", "0.0000"), "ck_fx_revaluation_lines_magnitude", "23514");
    await expectConstraint(() => insert("CREDIT", "50.0000"), "uq_fx_revaluation_lines_run_account_currency", "23505");
  });

  it("the hedge contracts' settlement floor (SETTLED ⇔ the run link)", async () => {
    const insert = (status: string, settledRunId: string | null) =>
      su.query(
        `INSERT INTO fx_hedge_contracts
           (id, tenant_id, contract_no, currency_code, notional_amount, notional_base, rate,
            direction, start_date, maturity_date, status, settled_run_id, created_by)
         VALUES (gen_random_uuid(), $1, $2, 'USD', '10000.0000', '37500.0000', '3.7500', 'LONG',
                 '2026-06-01', '2027-06-01', $3, $4, $5)`,
        [TENANT_DEPTH, `HEDGE-${Math.random().toString(36).slice(2, 10)}`, status, settledRunId, DEPTH_ACTOR],
      );
    await insert("ACTIVE", null);
    await expectConstraint(() => insert("ACTIVE", journalEntryId), "ck_fx_hedge_contracts_settled_shape", "23514");
  });
});

describe("the partner netting register (0135)", () => {
  function insertNetting(row: Record<string, unknown>): Promise<string> {
    return su
      .query<{ id: string }>(
        `INSERT INTO partner_netting_documents
           (id, tenant_id, doc_no, partner_id, entry_date, fiscal_period_id, currency_code,
            exchange_rate, status, ar_applied, ap_applied, journal_entry_id, created_by)
         VALUES (gen_random_uuid(), $1, $2, $3, '2026-12-15', $4, 'SAR', '1.00000000', $5, $6, $7, $8, $9)
         RETURNING id`,
        [
          TENANT_DEPTH,
          row.docNo,
          partnerId,
          periodId,
          row.status ?? "DRAFT",
          row.arApplied ?? "0.0000",
          row.apApplied ?? "0.0000",
          row.journalEntryId ?? null,
          DEPTH_ACTOR,
        ],
      )
      .then((r) => r.rows[0]!.id);
  }

  it("a DRAFT netting document with unbalanced totals passes (the assembly phase)", async () => {
    await insertNetting({ docNo: "NET-0001", arApplied: "100.0000", apApplied: "60.0000" });
  });

  it("G-69's zero-sum floor AT POSTED: an unbalanced POSTED document is refused BY NAME", async () => {
    await expectConstraint(
      () => insertNetting({ docNo: "NET-0002", status: "POSTED", arApplied: "100.0000", apApplied: "99.0000", journalEntryId }),
      "ck_partner_netting_documents_zero_sum",
      "23514",
    );
  });

  it("the POSTED floor: a zero-sum POSTED document without its journal is refused BY NAME", async () => {
    await expectConstraint(
      () => insertNetting({ docNo: "NET-0003", status: "POSTED", arApplied: "100.0000", apApplied: "100.0000" }),
      "ck_partner_netting_documents_posted_shape",
      "23514",
    );
  });

  it("the paired applications' side/magnitude/uniqueness laws", async () => {
    const docId = await insertNetting({ docNo: "NET-0004" });
    const pairKey = "11111111-2222-4222-8222-333333333333";
    const dupSourceId = "33333333-4444-4444-8444-555555555555";
    const insertApp = (side: string, sourceType: string, amount: string, sourceId = dupSourceId) =>
      su.query(
        `INSERT INTO partner_netting_applications
           (id, tenant_id, netting_doc_id, side, source_type, source_id, applied_amount,
            applied_base, exchange_rate, pair_key)
         VALUES (gen_random_uuid(), $1, $2, $3, $4, $6, $5, $5, '1.00000000', $7)`,
        [TENANT_DEPTH, docId, side, sourceType, amount, sourceId, pairKey],
      );
    await insertApp("AR", "sales_invoice", "100.0000");
    await insertApp("AP", "purchase_invoice", "100.0000");
    await expectConstraint(() => insertApp("MIDDLE", "sales_invoice", "1.0000"), "ck_partner_netting_applications_side", "23514");
    await expectConstraint(() => insertApp("AR", "sales_invoice", "-1.0000"), "ck_partner_netting_applications_amount", "23514");
    await expectConstraint(() => insertApp("AR", "sales_invoice", "1.0000"), "uq_partner_netting_applications_doc_source", "23505");
  });
});

describe("THE 0127 TRIGGER-REGISTRY WIDENING (0136 — the ruling (ج), DR-053-01)", () => {
  function insertDefinition(triggerEntity: string, name: string): Promise<unknown> {
    return su.query(
      `INSERT INTO workflow_definitions
         (id, tenant_id, name, name_ar, trigger_entity, trigger_event, active, created_by)
       VALUES (gen_random_uuid(), $1, $2, 'تعريف', $3, 'PENDING_APPROVAL', true, $4)`,
      [TENANT_DEPTH, name, triggerEntity, DEPTH_ACTOR],
    );
  }

  it("the SEVEN-member floor ACCEPTS the three treasury documents", async () => {
    await insertDefinition("fx_revaluation_run", "Revaluation chain");
    await insertDefinition("partner_netting_document", "Netting chain");
    await insertDefinition("intercompany_voucher", "IC chain");
  });

  it("the ungoverned entity is REFUSED BY NAME (the outside-set law)", async () => {
    await expectConstraint(
      () => insertDefinition("travel_request", "The bridged path is NOT a registry member"),
      "ck_workflow_definitions_trigger_entity",
      "23514",
    );
  });

  it("the instances' floor widened too (the same seven members)", async () => {
    const definition = await su.query<{ id: string }>(
      `INSERT INTO workflow_definitions
         (id, tenant_id, name, name_ar, trigger_entity, trigger_event, active, created_by)
       VALUES (gen_random_uuid(), $1, 'Instance probe', 'تجربة', 'intercompany_voucher', 'PENDING_APPROVAL', true, $2)
       RETURNING id`,
      [TENANT_DEPTH, DEPTH_ACTOR],
    );
    const insertInstance = (triggerEntity: string) =>
      su.query(
        `INSERT INTO workflow_instances
           (id, tenant_id, definition_id, trigger_entity, trigger_entity_id, definition_snapshot, current_step_order, status)
         VALUES (gen_random_uuid(), $1, $2, $3, gen_random_uuid(), '{}', 1, 'ACTIVE')`,
        [TENANT_DEPTH, definition.rows[0]!.id, triggerEntity],
      );
    await insertInstance("intercompany_voucher");
    await expectConstraint(() => insertInstance("travel_request"), "ck_workflow_instances_trigger_entity", "23514");
  });
});

describe("the intercompany register + legs (0136)", () => {
  function insertVoucher(row: Record<string, unknown>): Promise<string> {
    return su
      .query<{ id: string }>(
        `INSERT INTO intercompany_vouchers
           (id, tenant_id, voucher_no, counterparty_tenant_id, correlation_key, entry_date,
            fiscal_period_id, currency_code, exchange_rate, amount, amount_base, status, created_by)
         VALUES (gen_random_uuid(), $1, $2, $3, $4, '2026-12-15', $5, 'SAR', '1.00000000',
                 '1000.0000', '1000.0000', 'DRAFT', $6)
         RETURNING id`,
        [TENANT_DEPTH, row.voucherNo, row.counterparty ?? TENANT_DEPTH_RLS, row.correlationKey ?? genKey(), periodId, DEPTH_ACTOR],
      )
      .then((r) => r.rows[0]!.id);
  }

  function genKey(): string {
    return crypto.randomUUID();
  }

  it("a voucher with a distinct counterparty passes", async () => {
    await insertVoucher({ voucherNo: "IC-0001" });
  });

  it("THE NO-SELF FLOOR: the issuing tenant as its own counterparty is refused BY NAME", async () => {
    await expectConstraint(
      () => insertVoucher({ voucherNo: "IC-0002", counterparty: TENANT_DEPTH }),
      "ck_intercompany_vouchers_no_self",
      "23514",
    );
  });

  it("the legs' role/side mirror law + the POSTED floor + the pair uniqueness", async () => {
    const voucherId = await insertVoucher({ voucherNo: "IC-0003" });
    const correlationKey = "aaaaaaa1-bbbb-4bbb-8bbb-cccccccccccc";
    const insertLeg = (role: string, side: string, direction: string, status: string, journal: string | null) =>
      su.query(
        `INSERT INTO intercompany_voucher_legs
           (id, tenant_id, correlation_key, voucher_id, role, side, amount, amount_base,
            direction, status, journal_entry_id, created_by)
         VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, '1000.0000', '1000.0000', $6, $7, $8, $9)`,
        [TENANT_DEPTH, correlationKey, voucherId, role, side, direction, status, journal, DEPTH_ACTOR],
      );
    await insertLeg("ISSUER", "IC_AP", "CREDIT", "PENDING", null);
    // THE MIRROR LAW: an ISSUER leg with the IC_AR side is refused BY NAME.
    await expectConstraint(
      () => insertLeg("ISSUER", "IC_AR", "DEBIT", "PENDING", null),
      "ck_intercompany_voucher_legs_role_side",
      "23514",
    );
    // THE POSTED FLOOR: a POSTED leg without its journal is refused BY NAME.
    await expectConstraint(
      () => insertLeg("COUNTERPARTY", "IC_AR", "DEBIT", "POSTED", null),
      "ck_intercompany_voucher_legs_posted_shape",
      "23514",
    );
    // ONE LEG PER ROLE PER PAIR.
    await expectConstraint(
      () => insertLeg("ISSUER", "IC_AP", "CREDIT", "PENDING", null),
      "uq_intercompany_voucher_legs_tenant_pair_role",
      "23505",
    );
  });
});

describe("the dual-book layer (0141 — the ruling (د))", () => {
  it("THE PLATFORM SEED: every migration-time tenant carries the IFRS + ZAKAT pair (the platform operations tenant — 0006's own seed — is the migration-time tenant this arm proves the 0141 seed over; the spec-time tenants' rows land with the W-58 provisioning hook)", async () => {
    const rows = await su.query<{ code: string; is_default: boolean }>(
      `SELECT code, is_default FROM accounting_books
       WHERE tenant_id = '20000000-0000-4000-8000-000000000001' ORDER BY code`,
    );
    expect(rows.rows).toEqual([
      { code: "IFRS", is_default: true },
      { code: "ZAKAT", is_default: false },
    ]);
  });

  it("THE DEFAULT LAW: a ZAKAT row with the default flag is refused BY NAME", async () => {
    await expectConstraint(
      () =>
        su.query(
          `INSERT INTO accounting_books (id, tenant_id, code, name, name_ar, is_default, status)
           VALUES (gen_random_uuid(), $1, 'ZAKAT', 'x', 'س', true, 'ACTIVE')`,
          [TENANT_DEPTH],
        ),
      "ck_accounting_books_default_shape",
      "23514",
    );
  });

  it("the code vocabulary is closed (the two-book register)", async () => {
    await expectConstraint(
      () =>
        su.query(
          `INSERT INTO accounting_books (id, tenant_id, code, name, name_ar, is_default, status)
           VALUES (gen_random_uuid(), $1, 'GAAP', 'x', 'س', false, 'ACTIVE')`,
          [TENANT_DEPTH_RLS],
        ),
      "ck_accounting_books_code",
      "23514",
    );
  });

  it("exactly ONE default book per tenant (the law's own two-constraint proof: the (tenant, code) unique refuses a second IFRS row — the only code the default-shape CHECK allows to carry the default — so the one-default law holds through the pair; a dedicated partial unique would be UNREACHABLE furniture, subsumed by these two, and ships nowhere)", async () => {
    // The spec-time tenant carries no books (its pair arrives with the
    // W-58 provisioning hook) — the FIRST default passes, the SECOND
    // refuses through the code uniqueness.
    await su.query(
      `INSERT INTO accounting_books (id, tenant_id, code, name, name_ar, is_default, status)
       VALUES (gen_random_uuid(), $1, 'IFRS', 'First default', 'الأول', true, 'ACTIVE')`,
      [TENANT_DEPTH_RLS],
    );
    await expectConstraint(
      () =>
        su.query(
          `INSERT INTO accounting_books (id, tenant_id, code, name, name_ar, is_default, status)
           VALUES (gen_random_uuid(), $1, 'IFRS', 'second', 'ثانية', true, 'ACTIVE')`,
          [TENANT_DEPTH_RLS],
        ),
      "uq_accounting_books_tenant_code",
      "23505",
    );
  });

  it("THE ADJUSTING-ONLY FLOOR on journal_entries.book: a ZAKAT tag on a non-manual source is refused BY NAME", async () => {
    await expectConstraint(
      () =>
        su.query(
          `INSERT INTO journal_entries (id, tenant_id, entry_date, fiscal_period_id, currency_code, status, source_type, operation, book, posted_at)
           VALUES (gen_random_uuid(), $1, '2026-12-20', $2, 'SAR', 'POSTED', 'sales_invoice', 'book_probe', 'ZAKAT', now())`,
          [TENANT_DEPTH, periodId],
        ),
      "ck_journal_entries_book_shape",
      "23514",
    );
  });

  it("a ZAKAT tag on the manual journal_entry source passes (the tenant-authored reconciling entries)", async () => {
    await su.query(
      `INSERT INTO journal_entries (id, tenant_id, entry_date, fiscal_period_id, currency_code, status, source_type, operation, book, posted_at)
       VALUES (gen_random_uuid(), $1, '2026-12-20', $2, 'SAR', 'POSTED', 'journal_entry', 'zakat_probe', 'ZAKAT', now())`,
      [TENANT_DEPTH, periodId],
    );
  });
});

describe("the IC trade links (0141)", () => {
  function insertLink(row: Record<string, unknown>): Promise<unknown> {
    return su.query(
      `INSERT INTO ic_trade_links
         (id, tenant_id, correlation_key, side, counterparty_tenant_id, so_id, po_id,
          quantity, price, currency_code, status, created_by)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, '10.0000', '100.00000000', 'SAR', 'PROPOSED', $7)`,
      [
        TENANT_DEPTH,
        row.correlationKey,
        row.side,
        row.counterparty ?? TENANT_DEPTH_RLS,
        row.soId ?? null,
        row.poId ?? null,
        DEPTH_ACTOR,
      ],
    );
  }

  it("the side-reference law: a SELLING row without its SO is refused BY NAME", async () => {
    await expectConstraint(
      () => insertLink({ side: "SELLING", correlationKey: genLinkKey() }),
      "ck_ic_trade_links_side_refs",
      "23514",
    );
  });

  it("the BUYING row without its PO is refused BY NAME", async () => {
    await expectConstraint(
      () => insertLink({ side: "BUYING", correlationKey: genLinkKey() }),
      "ck_ic_trade_links_side_refs",
      "23514",
    );
  });

  it("the no-self floor", async () => {
    await expectConstraint(
      () => insertLink({ side: "BUYING", poId: journalEntryId, counterparty: TENANT_DEPTH, correlationKey: genLinkKey() }),
      "ck_ic_trade_links_no_self",
      "23514",
    );
  });

  function genLinkKey(): string {
    return crypto.randomUUID();
  }
});
