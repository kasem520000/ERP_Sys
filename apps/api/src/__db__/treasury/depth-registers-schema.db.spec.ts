import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { superuserClient } from "../test-db";

/**
 * PHASE-053 (W-52 — T-01 + T-02, the foundation wave) — the treasury
 * family's depth-registers schema spec (the workflow-schema
 * precedent): the 0137–0140 structural laws + THE 0142 GRANTS
 * CENSUS. What this spec pins:
 *
 * - the bank guarantees: the kind/status vocabularies + the window
 *   law + the release stamp floor + the magnitude laws;
 * - the vault registers + transactions: the status/direction
 *   vocabularies + the IN/OUT magnitude law + the source-side
 *   uniqueness (the INV-019 pattern) + the composite FK;
 * - the custody documents: the CUSTODY/TRAVEL_ADVANCE vocabulary +
 *   THE CEILING LAW (settled never exceeds issued) + the settlement
 *   floor (SETTLED = in full + the journal present);
 * - the cash-flow forecasts + lines: the horizon law + the feed
 *   vocabulary + the INFLOW/OUTFLOW magnitude law;
 * - THE cash_accounts BANKING FAMILY (0139): the IBAN ISO-13616
 *   shape floor + the SWIFT BIC shape floor;
 * - the split-payment allocments: the tender vocabulary + the
 *   (document, tender, account) uniqueness;
 * - the employee spend (0140): the travel requests' window law +
 *   the estimate pair law + the completion stamp floor; the per-diem
 *   and mileage registers' effective-dated axes + THE MANDATORY
 *   DOCUMENTED SOURCE (BR-055's own NOT NULL); the corporate cards'
 *   MASKED-ONLY shape (the PCI floor) + the limit law;
 * - THE 0142 GRANTS CENSUS: the FOURTEEN accounting-slash-treasury
 *   permission keys live (366 → 380) + the owner template holds all fourteen +
 *   the accountant the finance-plane fourteen + the viewer the two
 *   pure-read keys + THE TWELVE FEATURE FLAGS on business +
 *   enterprise with STARTER AT THE DECLARED NEUTRAL ZERO.
 *
 * THE OWNER'S PER-ARM-WORLD LAW («أذرع الرفض كلٌّ على عالمه»).
 */

interface PgError {
  code?: string;
  constraint?: string;
}

async function expectConstraint(
  run: () => Promise<unknown>,
  constraint: string,
  pgCode: "23514" | "23505" | "23503" | "23502",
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

const TENANT_TR = "54545454-5454-4454-8454-545454545454";
const TR_ACTOR = "54545454-0000-4000-8000-000000000071";

let su: Client;
let employeeId = "";
let cashAccountId = "";
let glAccountId = "";

beforeAll(async () => {
  const su0 = await superuserClient();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant T (treasury depth)', 'المستأجر خزينة', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_TR],
  );
  await su0.query(
    `INSERT INTO users (id, email, full_name, password_hash, status) VALUES
       ($1, 'tr-actor@fixture.test', 'Treasury Actor', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TR_ACTOR],
  );
  await su0.end();
  su = await superuserClient();

  const employee = await su.query<{ id: string }>(
    `INSERT INTO employees (id, tenant_id, code, name, hire_date, contract_type, basic_salary, status)
     VALUES (gen_random_uuid(), $1, 'E-001', 'Spend Holder', '2024-01-01', 'FULL_TIME', '10000.0000', 'ACTIVE')
     RETURNING id`,
    [TENANT_TR],
  );
  employeeId = employee.rows[0]!.id;

  const glAccount = await su.query<{ id: string }>(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable, status)
     VALUES (gen_random_uuid(), $1, '1101', 'Bank current', 'البنك', 'ASSET', true, 'ACTIVE')
     RETURNING id`,
    [TENANT_TR],
  );
  glAccountId = glAccount.rows[0]!.id;

  const cashAccount = await su.query<{ id: string }>(
    `INSERT INTO cash_accounts (id, tenant_id, name, type, account_id, currency_code, status, created_by)
     VALUES (gen_random_uuid(), $1, 'Card clearing account', 'BANK', $2, 'SAR', 'ACTIVE', $3)
     RETURNING id`,
    [TENANT_TR, glAccountId, TR_ACTOR],
  );
  cashAccountId = cashAccount.rows[0]!.id;
});

describe("the bank guarantees (0137)", () => {
  function insertGuarantee(row: Record<string, unknown>): Promise<unknown> {
    return su.query(
      `INSERT INTO bank_guarantees
         (id, tenant_id, guarantee_no, kind, beneficiary, issuer_bank, issue_date, expiry_date,
          currency_code, amount, margin_amount, status, created_by)
       VALUES (gen_random_uuid(), $1, $2, $3, 'Beneficiary', 'Bank', '2026-01-01', $4, 'SAR', $5, $6, $7, $8)`,
      [
        TENANT_TR,
        row.guaranteeNo,
        row.kind ?? "PERFORMANCE",
        row.expiryDate ?? "2027-01-01",
        row.amount ?? "100000.0000",
        row.margin ?? "10000.0000",
        row.status ?? "ACTIVE",
        TR_ACTOR,
      ],
    );
  }

  it("an ACTIVE guarantee passes", async () => {
    await insertGuarantee({ guaranteeNo: "BG-0001" });
  });

  it("the kind vocabulary is closed", async () => {
    await expectConstraint(
      () => insertGuarantee({ guaranteeNo: "BG-0002", kind: "MYSTERY" }),
      "ck_bank_guarantees_kind",
      "23514",
    );
  });

  it("the window law: an expiry before the issue is refused BY NAME", async () => {
    await expectConstraint(
      () => insertGuarantee({ guaranteeNo: "BG-0003", expiryDate: "2025-12-31" }),
      "ck_bank_guarantees_window",
      "23514",
    );
  });

  it("the release stamp law: an ACTIVE guarantee carrying released_at is refused BY NAME", async () => {
    await expectConstraint(
      () =>
        su.query(
          `INSERT INTO bank_guarantees
             (id, tenant_id, guarantee_no, kind, beneficiary, issuer_bank, issue_date, expiry_date,
              currency_code, amount, status, released_at, created_by)
           VALUES (gen_random_uuid(), $1, 'BG-0004', 'BID', 'B', 'Bank', '2026-01-01', '2027-01-01',
                   'SAR', '50000.0000', 'ACTIVE', now(), $2)`,
          [TENANT_TR, TR_ACTOR],
        ),
      "ck_bank_guarantees_released_shape",
      "23514",
    );
  });

  it("the magnitude law: a negative margin is refused BY NAME", async () => {
    await expectConstraint(
      () => insertGuarantee({ guaranteeNo: "BG-0005", margin: "-1.0000" }),
      "ck_bank_guarantees_amounts",
      "23514",
    );
  });
});

describe("the vault registers + transactions (0137)", () => {
  let vaultId = "";

  it("a vault register passes; the status vocabulary is closed", async () => {
    const vault = await su.query<{ id: string }>(
      `INSERT INTO vault_registers (id, tenant_id, code, name, name_ar, custodian_employee_id, created_by)
       VALUES (gen_random_uuid(), $1, 'V-001', 'Main safe', 'الخزينة الرئيسية', $2, $3)
       RETURNING id`,
      [TENANT_TR, employeeId, TR_ACTOR],
    );
    vaultId = vault.rows[0]!.id;
    await expectConstraint(
      () =>
        su.query(
          `INSERT INTO vault_registers (id, tenant_id, code, name, name_ar, status)
           VALUES (gen_random_uuid(), $1, 'V-002', 'x', 'س', 'WELDED')`,
          [TENANT_TR],
        ),
      "ck_vault_registers_status",
      "23514",
    );
  });

  it("the vault transactions' direction/magnitude laws + the source-side uniqueness", async () => {
    const insertTx = (direction: string, amount: string, sourceId: string) =>
      su.query(
        `INSERT INTO vault_transactions
           (id, tenant_id, vault_id, direction, amount, currency_code, base_amount, value_date,
            source_type, source_id, created_by)
         VALUES (gen_random_uuid(), $1, $2, $3, $4, 'SAR', $4, '2026-12-01', 'custody_document', $5, $6)`,
        [TENANT_TR, vaultId, direction, amount, sourceId, TR_ACTOR],
      );
    const sourceId = "12345678-1234-4123-8123-123456789abc".replace(/a/g, "0");
    await insertTx("IN", "5000.0000", sourceId);
    await expectConstraint(() => insertTx("SIDEWAYS", "1.0000", "11111111-1111-4111-8111-111111111111"), "ck_vault_transactions_direction", "23514");
    await expectConstraint(() => insertTx("OUT", "0.0000", "11111111-1111-4111-8111-111111111112"), "ck_vault_transactions_amount", "23514");
    await expectConstraint(() => insertTx("IN", "10.0000", sourceId), "uq_vault_transactions_source_side", "23505");
  });
});

describe("the custody documents (0137)", () => {
  function insertCustody(row: Record<string, unknown>): Promise<unknown> {
    return su.query(
      `INSERT INTO custody_documents
         (id, tenant_id, doc_no, employee_id, custody_kind, issued_date, currency_code, amount,
          settled_amount, status, journal_entry_id, created_by)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, '2026-12-01', 'SAR', $5, $6, $7, NULL, $8)`,
      [
        TENANT_TR,
        row.docNo,
        employeeId,
        row.kind ?? "CUSTODY",
        row.amount ?? "1000.0000",
        row.settled ?? "0.0000",
        row.status ?? "OPEN",
        TR_ACTOR,
      ],
    );
  }

  it("an OPEN custody document passes", async () => {
    await insertCustody({ docNo: "CUST-0001" });
  });

  it("the CUSTODY/TRAVEL_ADVANCE vocabulary is closed", async () => {
    await expectConstraint(
      () => insertCustody({ docNo: "CUST-0002", kind: "PETTY" }),
      "ck_custody_documents_kind",
      "23514",
    );
  });

  it("THE CEILING LAW: settled above the issued amount is refused BY NAME", async () => {
    await expectConstraint(
      () => insertCustody({ docNo: "CUST-0003", settled: "1000.0001" }),
      "ck_custody_documents_settled_ceiling",
      "23514",
    );
  });

  it("the settlement floor: a SETTLED document without full settlement is refused BY NAME", async () => {
    await expectConstraint(
      () => insertCustody({ docNo: "CUST-0004", status: "SETTLED", settled: "500.0000" }),
      "ck_custody_documents_settled_shape",
      "23514",
    );
  });
});

describe("the cash-flow forecasts (0138)", () => {
  it("the horizon law: an end before the as-of is refused BY NAME", async () => {
    await expectConstraint(
      () =>
        su.query(
          `INSERT INTO cash_flow_forecasts (id, tenant_id, name, as_of, horizon_end, base_currency, created_by)
           VALUES (gen_random_uuid(), $1, 'Inverted', '2026-12-31', '2026-12-01', 'SAR', $2)`,
          [TENANT_TR, TR_ACTOR],
        ),
      "ck_cash_flow_forecasts_horizon",
      "23514",
    );
  });

  it("the feed vocabulary + the magnitude law on the lines", async () => {
    const forecast = await su.query<{ id: string }>(
      `INSERT INTO cash_flow_forecasts (id, tenant_id, name, as_of, horizon_end, base_currency, created_by)
       VALUES (gen_random_uuid(), $1, 'Q1 forecast', '2026-12-01', '2027-03-31', 'SAR', $2)
       RETURNING id`,
      [TENANT_TR, TR_ACTOR],
    );
    const insertLine = (sourceKind: string, direction: string, amount: string) =>
      su.query(
        `INSERT INTO cash_flow_forecast_lines
           (id, tenant_id, forecast_id, bucket_date, source_kind, direction, amount, currency_code, base_amount)
         VALUES (gen_random_uuid(), $1, $2, '2027-01-15', $3, $4, $5, 'SAR', $5)`,
        [TENANT_TR, forecast.rows[0]!.id, sourceKind, direction, amount],
      );
    await insertLine("AR_AGING", "INFLOW", "1000.0000");
    await expectConstraint(() => insertLine("WHAT_IF", "INFLOW", "1.0000"), "ck_cash_flow_forecast_lines_source_kind", "23514");
    await expectConstraint(() => insertLine("BUDGET", "SIDEWAYS", "1.0000"), "ck_cash_flow_forecast_lines_direction", "23514");
    await expectConstraint(() => insertLine("BUDGET", "OUTFLOW", "0.0000"), "ck_cash_flow_forecast_lines_amount", "23514");
  });
});

describe("THE cash_accounts banking family (0139)", () => {
  it("the IBAN ISO-13616 shape floor", async () => {
    await expectConstraint(
      () => su.query(`UPDATE cash_accounts SET iban = '123' WHERE tenant_id = $1`, [TENANT_TR]),
      "ck_cash_accounts_iban_shape",
      "23514",
    );
    await su.query(`UPDATE cash_accounts SET iban = 'SA0380000000608010167519' WHERE tenant_id = $1`, [TENANT_TR]);
  });

  it("the SWIFT BIC shape floor", async () => {
    await expectConstraint(
      () => su.query(`UPDATE cash_accounts SET swift = 'NCB' WHERE tenant_id = $1`, [TENANT_TR]),
      "ck_cash_accounts_swift_shape",
      "23514",
    );
    await su.query(`UPDATE cash_accounts SET swift = 'NCBKSAES' WHERE tenant_id = $1`, [TENANT_TR]);
  });
});

describe("the split-payment allocments (0139)", () => {
  function insertAllocment(tender: string, sourceId: string): Promise<unknown> {
    return su.query(
      `INSERT INTO split_payment_allocments
         (id, tenant_id, source_type, source_id, tender, cash_account_id, amount, currency_code,
          base_amount, reference, created_by)
       VALUES (gen_random_uuid(), $1, 'receipt', $2, $3, $4, '100.0000', 'SAR', '100.0000', 'batch-1', $5)`,
      [TENANT_TR, sourceId, tender, cashAccountId, TR_ACTOR],
    );
  }

  it("a CARD allocment passes", async () => {
    await insertAllocment("CARD", "22222222-2222-4222-8222-222222222221");
  });

  it("the tender vocabulary is closed", async () => {
    await expectConstraint(
      () => insertAllocment("CRYPTO", "22222222-2222-4222-8222-222222222222"),
      "ck_split_payment_allocments_tender",
      "23514",
    );
  });

  it("the (document, tender, account) uniqueness — the SAME tender on the SAME document", async () => {
    await expectConstraint(
      () => insertAllocment("CARD", "22222222-2222-4222-8222-222222222221"),
      "uq_split_payment_allocments_doc_tender_account",
      "23505",
    );
  });
});

describe("the employee spend (0140)", () => {
  function insertTravel(row: Record<string, unknown>): Promise<unknown> {
    return su.query(
      `INSERT INTO travel_requests
         (id, tenant_id, request_no, employee_id, destination, purpose, departure_date, return_date,
          estimated_amount, estimated_currency, status, created_by)
       VALUES (gen_random_uuid(), $1, $2, $3, 'Riyadh', 'Client visit', '2027-01-10', $4, $5, $6, 'DRAFT', $7)`,
      [
        TENANT_TR,
        row.requestNo,
        employeeId,
        row.returnDate ?? "2027-01-15",
        row.estimated ?? null,
        row.estimatedCurrency ?? null,
        TR_ACTOR,
      ],
    );
  }

  it("a travel request passes", async () => {
    await insertTravel({ requestNo: "TR-0001", estimated: "5000.0000", estimatedCurrency: "SAR" });
  });

  it("the window law: a return before the departure is refused BY NAME", async () => {
    await expectConstraint(
      () => insertTravel({ requestNo: "TR-0002", returnDate: "2027-01-05" }),
      "ck_travel_requests_window",
      "23514",
    );
  });

  it("the estimate pair law: one without the other is refused BY NAME", async () => {
    await expectConstraint(
      () => insertTravel({ requestNo: "TR-0003", estimated: "1000.0000" }),
      "ck_travel_requests_estimate_shape",
      "23514",
    );
  });

  it("the per-diem register: the effective-dated axis + THE MANDATORY DOCUMENTED SOURCE", async () => {
    await su.query(
      `INSERT INTO per_diem_policies
         (id, tenant_id, destination_country, grade, daily_rate, currency_code, effective_from,
          source_document, created_by)
       VALUES (gen_random_uuid(), $1, 'AE', 'MANAGER', '500.0000', 'AED', '2026-01-01', 'HR Policy v3.2 §4.1', $2)`,
      [TENANT_TR, TR_ACTOR],
    );
    await expectConstraint(
      () =>
        su.query(
          `INSERT INTO per_diem_policies
             (id, tenant_id, destination_country, grade, daily_rate, currency_code, effective_from,
              source_document, created_by)
           VALUES (gen_random_uuid(), $1, 'AE', 'MANAGER', '600.0000', 'AED', '2026-01-01', 'Dup', $2)`,
          [TENANT_TR, TR_ACTOR],
        ),
      "uq_per_diem_policies_tenant_axis",
      "23505",
    );
    await expectConstraint(
      () =>
        su.query(
          `INSERT INTO per_diem_policies
             (id, tenant_id, destination_country, grade, daily_rate, currency_code, effective_from,
              source_document, created_by)
           VALUES (gen_random_uuid(), $1, 'BH', 'STAFF', '0.0000', 'BHD', '2026-01-01', 'No', $2)`,
          [TENANT_TR, TR_ACTOR],
        ),
      "ck_per_diem_policies_rate",
      "23514",
    );
  });

  it("the mileage register: the effective-dated axis + the rate law", async () => {
    await su.query(
      `INSERT INTO mileage_rates (id, tenant_id, rate_per_km, currency_code, effective_from, source_document, created_by)
       VALUES (gen_random_uuid(), $1, '1.7500', 'SAR', '2026-01-01', 'Fleet Policy §2', $2)`,
      [TENANT_TR, TR_ACTOR],
    );
    // THE DEFAULT-CLASS PARTIAL: a second NULL-kind row on the same
    // date is refused (the axis pair's own structural face).
    await expectConstraint(
      () =>
        su.query(
          `INSERT INTO mileage_rates (id, tenant_id, rate_per_km, currency_code, effective_from, source_document, created_by)
           VALUES (gen_random_uuid(), $1, '2.0000', 'SAR', '2026-01-01', 'Dup', $2)`,
          [TENANT_TR, TR_ACTOR],
        ),
      "uq_mileage_rates_tenant_date_default",
      "23505",
    );
  });

  it("the corporate cards: THE MASKED-ONLY PCI FLOOR + the limit law", async () => {
    await su.query(
      `INSERT INTO corporate_cards
         (id, tenant_id, card_no_masked, holder_employee_id, issuer_bank, limit_amount,
          currency_code, cash_account_id, created_by)
       VALUES (gen_random_uuid(), $1, '****1234', $2, 'Bank', '50000.0000', 'SAR', $3, $4)`,
      [TENANT_TR, employeeId, cashAccountId, TR_ACTOR],
    );
    await expectConstraint(
      () =>
        su.query(
          `INSERT INTO corporate_cards
             (id, tenant_id, card_no_masked, holder_employee_id, issuer_bank, limit_amount,
              currency_code, cash_account_id, created_by)
           VALUES (gen_random_uuid(), $1, '4111111111111111', $2, 'Bank', '50000.0000', 'SAR', $3, $4)`,
          [TENANT_TR, employeeId, cashAccountId, TR_ACTOR],
        ),
      "ck_corporate_cards_masked_shape",
      "23514",
    );
    await expectConstraint(
      () =>
        su.query(
          `INSERT INTO corporate_cards
             (id, tenant_id, card_no_masked, holder_employee_id, issuer_bank, limit_amount,
              currency_code, cash_account_id, created_by)
           VALUES (gen_random_uuid(), $1, '****5678', $2, 'Bank', '0.0000', 'SAR', $3, $4)`,
          [TENANT_TR, employeeId, cashAccountId, TR_ACTOR],
        ),
      "ck_corporate_cards_limit",
      "23514",
    );
  });
});

describe("THE 0142 GRANTS CENSUS (the ruling (ب) — 366 → 380)", () => {
  const FOURTEEN = [
    "accounting.dimensions.manage",
    "accounting.revaluation.run",
    "accounting.netting.manage",
    "accounting.intercompany.manage",
    "accounting.segments.view",
    "accounting.periods.compare",
    "treasury.forecasts.manage",
    "treasury.position.view",
    "treasury.guarantees.manage",
    "treasury.vaults.manage",
    "treasury.transfers.clearing",
    "treasury.card_reconciliation.manage",
    "treasury.custody.manage",
    "treasury.employee_spend.manage",
  ];

  it("the FOURTEEN keys are seeded (the drift's own census)", async () => {
    const rows = await su.query<{ key: string }>(
      `SELECT key FROM permissions WHERE key = ANY($1::text[])`,
      [FOURTEEN],
    );
    expect(rows.rows.map((r) => r.key).sort()).toEqual([...FOURTEEN].sort());
  });

  it("the owner template holds all fourteen", async () => {
    const rows = await su.query<{ c: string }>(
      `SELECT count(*)::text AS c FROM role_permissions rp
       JOIN roles r ON r.id = rp.role_id
       JOIN permissions p ON p.key = rp.permission_id
       WHERE r.key = 'owner' AND r.tenant_id IS NULL AND p.key = ANY($1::text[])`,
      [FOURTEEN],
    );
    expect(rows.rows[0]?.c).toBe("14");
  });

  it("the accountant template holds the finance-plane fourteen", async () => {
    const rows = await su.query<{ c: string }>(
      `SELECT count(*)::text AS c FROM role_permissions rp
       JOIN roles r ON r.id = rp.role_id
       JOIN permissions p ON p.key = rp.permission_id
       WHERE r.key = 'accountant' AND r.tenant_id IS NULL AND p.key = ANY($1::text[])`,
      [FOURTEEN],
    );
    expect(rows.rows[0]?.c).toBe("14");
  });

  it("the viewer template holds the two pure-read keys", async () => {
    const rows = await su.query<{ c: string }>(
      `SELECT count(*)::text AS c FROM role_permissions rp
       JOIN roles r ON r.id = rp.role_id
       JOIN permissions p ON p.key = rp.permission_id
       WHERE r.key = 'viewer' AND r.tenant_id IS NULL AND p.key = ANY($1::text[])`,
      [FOURTEEN],
    );
    expect(rows.rows[0]?.c).toBe("2");
  });

  it("THE TWELVE FEATURE FLAGS on business + enterprise; STARTER at the declared neutral zero", async () => {
    const flags = [
      "accounting.dimensions",
      "accounting.revaluation",
      "accounting.netting",
      "accounting.intercompany",
      "treasury.forecasts",
      "treasury.position",
      "treasury.guarantees",
      "treasury.vaults",
      "treasury.travel",
      "treasury.cards",
      "accounting.dualbook",
      "accounting.ic_trade",
    ];
    for (const plan of ["business", "enterprise"]) {
      const rows = await su.query<{ c: string }>(
        `SELECT count(*)::text AS c FROM plans WHERE key = $1 AND feature_keys @> $2::text[]`,
        [plan, flags],
      );
      expect(rows.rows[0]?.c, `${plan} carries all twelve`).toBe("1");
    }
    const starter = await su.query<{ c: string }>(
      `SELECT count(*)::text AS c FROM plans WHERE key = 'starter' AND feature_keys && $1::text[]`,
      [flags],
    );
    expect(starter.rows[0]?.c, "STARTER carries NONE").toBe("0");
  });
});
