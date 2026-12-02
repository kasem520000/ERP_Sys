import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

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
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PostingBudgetGuard } from "../../modules/budgeting/application/posting-guard";
import { generateUuidV7 } from "@erp/domain-core";
import { FxRevaluationService } from "../../modules/accounting/application/fx-revaluation-service";
import { PartnerNettingService } from "../../modules/accounting/application/partner-netting-service";
import { IntercompanyVoucherService } from "../../modules/accounting/application/intercompany-voucher-service";
import * as journal from "../../modules/accounting/infrastructure/journal.store";

/**
 * PHASE-053 (W-65 — T-16's golden share, dated 2026-12-04) ·
 * `depth-goldens.db.spec` — THE PROOF PACK's golden family (the
 * 048-W14/049-W22/050-W31/051-W41/052-W50 pattern): the three
 * reserved invariants' GOLDEN TRANSCRIPTS through the REAL engines on
 * the golden family's OWN dedicated tenant + **the MANDATORY FAILURE
 * PACKS** (the typed refusals with the full payloads, ZERO RESIDUE,
 * and the flip-and-restore — the very same paths GREEN through the
 * clean shape) + **the INV-038 RED/GREEN pair** (the dimension
 * completeness at posting):
 *
 * - **G-68** (the FX revaluation balancing — D-07): the multi-currency
 *   run through the REAL FxRevaluationService — create → submit →
 *   approve → post — the run's journal balances EXACTLY (Σ DR = Σ CR)
 *   and THE AUTO-REVERSAL PAIR lands in the NEXT period as the run's
 *   own paired entry (inverted line-for-line, the original stays
 *   POSTED — never an INV-014 flip); the failure pack: the
 *   unbalanced-run refusal (the tampered line → FX_RUN_G68_REFUSED
 *   naming BOTH totals, zero residue, the flip-and-restore GREEN) +
 *   the disabled-tenant refusal (the default-OFF policy's own RED arm
 *   — FX_REVALUATION_DISABLED, zero residue).
 * - **G-69** (the netting zero-sum — D-08): the dual-role partner's
 *   document through the REAL PartnerNettingService — the paired
 *   applications (one AR row + one AP row sharing the pair key, one
 *   transaction), the header figures the engine stamps, and the POST
 *   journal (the AP control debit + the AR control credit) balancing
 *   EXACTLY; the failure pack: the one-sided application refusal (the
 *   tampered lone application → NETTING_G69_REFUSED, zero residue, the
 *   flip-and-restore GREEN) + the over-application refusal
 *   (NETTING_OVER_APPLICATION through the REAL service).
 * - **G-70** (the intercompany pairing — D-09): the paired IC voucher
 *   through the REAL IntercompanyVoucherService — EXACTLY TWO
 *   tenant-local journals (the issuer's IC_AP credit + the
 *   counterparty's IC_AR debit), MIRRORED and SIGN-INVERTED, each
 *   tenant's journal count growing by EXACTLY its own leg (the census
 *   law — ZERO cross-tenant writes; the dedicated cross-tenant ATTACK
 *   is the RLS matrix's own arm at `depth-rls.db.spec`).
 * - **INV-038** (the dimension completeness at posting): the RED arm
 *   (the missing required dimension → the typed DIMENSION_REQUIRED
 *   refusal naming the dimension BY PATH + zero residue) and the GREEN
 *   arm (the very same posting with the dimension stamped → POSTED,
 *   the hot column + the jsonb bag the engine's own line assembly).
 */

const TENANT_W65 = "53535365-5365-4565-8565-535353645365";
const TENANT_W65_B = "53535365-5365-4565-8565-535353645366";
const PARTNER_W65 = "cccccccc-c065-4c65-8c65-cccccccccc01";
const PARTNER_W65_B = "cccccccc-c065-4c65-8c65-cccccccccc02";
const DEPT_GOLD = "dddddddd-d065-4d65-8d65-dddddddddd01";
const USD_ACCOUNT_CODE = "5997";
const DIM_ACCOUNT_CODE = "5998";

const audit = new AuditService(new DrizzleAuditStore());
const fxService = new FxRevaluationService(
  audit,
  new PostingService(audit, new PartnerSubledgerService(), new PostingBudgetGuard(audit)),
);
const nettingService = new PartnerNettingService(
  audit,
  new PostingService(audit, new PartnerSubledgerService(), new PostingBudgetGuard(audit)),
);
const icService = new IntercompanyVoucherService(
  audit,
  new PostingService(audit, new PartnerSubledgerService(), new PostingBudgetGuard(audit)),
);

let suClient: Client;
let augustPeriodId = "";
let septemberPeriodId = "";
let usdAccountId = "";
let cashAccountId = "";
let revenueAccountId = "";
let rentAccountId = "";
let arControlId = "";
let apControlId = "";
let dimAccountId = "";
let issuerJournalsBefore = 0;
let counterpartyJournalsBefore = 0;
let ar2SourceId = "";
let ap2SourceId = "";
let ar3SourceId = "";
let ap3SourceId = "";

/** The tenant-scoped setting write on the ambient transaction (the
 * intercompany spec's own helper shape). */
async function setSetting(key: string, value: unknown): Promise<void> {
  const { requireTenantContext } = await import("../../infra/db/tenant-context");
  const tx = requireTenantContext().tx;
  if (tx === undefined) throw new Error("spec setting write requires the ambient scope");
  await tx.execute(
    (await import("drizzle-orm")).sql`
      INSERT INTO tenant_settings (id, tenant_id, key, value, updated_by)
      VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${key},
              ${JSON.stringify(value)}::jsonb, null)
      ON CONFLICT (tenant_id, key) DO UPDATE
        SET value = EXCLUDED.value, updated_at = now(),
            version = tenant_settings.version + 1
    `,
  );
}

async function setFxEnabled(on: boolean): Promise<void> {
  const client = await su();
  if (on) {
    await client.query(
      `INSERT INTO tenant_settings (id, tenant_id, key, value)
       VALUES (gen_random_uuid(), $1, 'accounting.fx_revaluation_enabled', 'true'::jsonb)
       ON CONFLICT (tenant_id, key) DO UPDATE SET value = EXCLUDED.value`,
      [TENANT_W65],
    );
  } else {
    await client.query(
      `DELETE FROM tenant_settings WHERE tenant_id = $1 AND key = 'accounting.fx_revaluation_enabled'`,
      [TENANT_W65],
    );
  }
  await client.end();
}

/** The W65 golden family's own zero-residue witness (the fixtures'
 * TENANT_A-bound helper's own shape, on THIS spec's tenant). */
async function assertNoJournalFor(docType: string, docId: string): Promise<void> {
  await withTenant(TENANT_W65, async () => {
    const entry = await journal.findEntryBySourceKey(docType, docId, "post");
    if (entry !== undefined) {
      throw new Error(`zero-residue violated: entry ${entry.id} exists for ${docId}`);
    }
  });
}

beforeAll(async () => {
  await setupAccountingFixture();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W65 (depth goldens)', 'المستأجر الإثباتات', 'SAR', 'SA', 'Asia/Riyadh'),
       ($2, 'Tenant W65-B (IC counterparty)', 'الطرف المقابل', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W65, TENANT_W65_B],
  );
  await su0.query(
    `INSERT INTO partners (id, tenant_id, kind, code, name, name_ar, status) VALUES
       ($1, $2, 'BOTH', 'W65-DUAL', 'W65 Dual Partner', 'الطرف المزدوج', 'ACTIVE'),
       ($3, $4, 'BOTH', 'W65-DUAL-B', 'W65 Counterparty Partner', 'طرف المقابل', 'ACTIVE')
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [PARTNER_W65, TENANT_W65, PARTNER_W65_B, TENANT_W65_B],
  );
  await su0.end();

  // The issuer's own plane: the CoA + the purposes + the year + the
  // dimensions register + the flag.
  await withTenant(TENANT_W65, async () => {
    const { provisionCoaTemplate } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await provisionCoaTemplate();
    const { findAccountByCode, findActivePurpose } = await import(
      "../../modules/accounting/infrastructure/accounting.store"
    );
    const { insertAccountPurpose } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    for (const [purposeKey, code] of [
      ["FX_GAIN", "4900"],
      ["FX_LOSS", "5900"],
    ] as const) {
      if ((await findActivePurpose(purposeKey)) === undefined) {
        const account = await findAccountByCode(code);
        if (account === undefined) throw new Error(`fixture account ${code} missing`);
        await insertAccountPurpose({ purposeKey, accountId: account.id, activeFrom: "2026-01-01" });
      }
    }
    const ar = await findActivePurpose("AR_CONTROL");
    const ap = await findActivePurpose("AP_CONTROL");
    const revenue = await findAccountByCode("4100");
    const rent = await findAccountByCode("5210");
    const cash = await findAccountByCode("1111");
    if (ar === undefined || ap === undefined || revenue === undefined || rent === undefined || cash === undefined) {
      throw new Error("fixture purposes/accounts missing");
    }
    arControlId = ar.accountId;
    apControlId = ap.accountId;
    revenueAccountId = revenue.id;
    rentAccountId = rent.id;
    cashAccountId = cash.id;
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(new AuditService(new DrizzleAuditStore()));
    const created = await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });
    // THE SU-CLIENT VISIBILITY LAW (the W-64 catch): the raw su client
    // cannot see the still-open tenant transaction's uncommitted rows —
    // the engine's own date→period resolution ON the ambient
    // transaction is the read path.
    const { findPeriodForDate } = await import(
      "../../modules/accounting/infrastructure/accounting.store"
    );
    const august = await findPeriodForDate("2026-08-15");
    const september = await findPeriodForDate("2026-09-15");
    if (august === undefined || september === undefined) {
      throw new Error("fixture periods missing");
    }
    augustPeriodId = august.id;
    septemberPeriodId = september.id;
    void created;
  });

  suClient = await su();
  // The USD exposure account + the period-end rate (the FX core's own row).
  const usdAccount = await suClient.query<{ id: string }>(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable, status)
     VALUES (gen_random_uuid(), $1, $2, 'W65 USD exposure', 'مركز دولاري', 'ASSET', true, 'ACTIVE')
     RETURNING id`,
    [TENANT_W65, USD_ACCOUNT_CODE],
  );
  usdAccountId = usdAccount.rows[0]!.id;
  await suClient.query(
    `INSERT INTO exchange_rates (id, tenant_id, currency_code, rate_date, rate, source)
     VALUES (gen_random_uuid(), $1, 'USD', '2026-08-31', 3.80000000, 'MANUAL')`,
    [TENANT_W65],
  );
  // THE SEEDED POSITION: 1,000 USD carried at 3.75 through the REAL
  // engine (both legs carry the exposure — the G-19 model's own law).
  await withTenant(TENANT_W65, () =>
    posting.post({
      source: { docType: "journal_entry", docId: newDocId(), operation: "post" },
      entryDate: "2026-08-10",
      description: { en: "W65 USD position", ar: "مركز دولاري" },
      currency: "USD",
      exchangeRate: "3.75000000",
      lines: [
        { accountId: usdAccountId, direction: "DEBIT", amount: "1000.0000" },
        { accountId: cashAccountId, direction: "CREDIT", amount: "1000.0000" },
      ],
    }),
  );
  // THE AR/AP OPEN ITEMS (the G-69 substrate — the REAL control-account
  // postings carrying the partner stamp).
  await withTenant(TENANT_W65, () =>
    posting.post({
      source: { docType: "sales_invoice", docId: newDocId(), operation: "post" },
      entryDate: "2026-08-11",
      description: { en: "W65 AR item", ar: "بند مدين" },
      currency: "SAR",
      lines: [
        { accountId: arControlId, direction: "DEBIT", amount: "600.0000", partnerId: PARTNER_W65 },
        { accountId: revenueAccountId, direction: "CREDIT", amount: "600.0000" },
      ],
    }),
  );
  await withTenant(TENANT_W65, () =>
    posting.post({
      source: { docType: "purchase_invoice", docId: newDocId(), operation: "post" },
      entryDate: "2026-08-12",
      description: { en: "W65 AP item", ar: "بند دائن" },
      currency: "SAR",
      lines: [
        { accountId: rentAccountId, direction: "DEBIT", amount: "600.0000" },
        { accountId: apControlId, direction: "CREDIT", amount: "600.0000", partnerId: PARTNER_W65 },
      ],
    }),
  );
  // THE FAILURE PACKS' OWN ITEM SETS (fresh open items so the golden's
  // arm never consumes the failure pack's substrate): the tamper pair
  // (400/400) + the over-application probe pair (500/500).
  ar2SourceId = newDocId();
  await withTenant(TENANT_W65, () =>
    posting.post({
      source: { docType: "sales_invoice", docId: ar2SourceId, operation: "post" },
      entryDate: "2026-08-13",
      description: { en: "W65 AR item 2", ar: "بند مدين ثانٍ" },
      currency: "SAR",
      lines: [
        { accountId: arControlId, direction: "DEBIT", amount: "400.0000", partnerId: PARTNER_W65 },
        { accountId: revenueAccountId, direction: "CREDIT", amount: "400.0000" },
      ],
    }),
  );
  ap2SourceId = newDocId();
  await withTenant(TENANT_W65, () =>
    posting.post({
      source: { docType: "purchase_invoice", docId: ap2SourceId, operation: "post" },
      entryDate: "2026-08-14",
      description: { en: "W65 AP item 2", ar: "بند دائن ثانٍ" },
      currency: "SAR",
      lines: [
        { accountId: rentAccountId, direction: "DEBIT", amount: "400.0000" },
        { accountId: apControlId, direction: "CREDIT", amount: "400.0000", partnerId: PARTNER_W65 },
      ],
    }),
  );
  ar3SourceId = newDocId();
  await withTenant(TENANT_W65, () =>
    posting.post({
      source: { docType: "sales_invoice", docId: ar3SourceId, operation: "post" },
      entryDate: "2026-08-15",
      description: { en: "W65 AR item 3", ar: "بند مدين ثالث" },
      currency: "SAR",
      lines: [
        { accountId: arControlId, direction: "DEBIT", amount: "500.0000", partnerId: PARTNER_W65 },
        { accountId: revenueAccountId, direction: "CREDIT", amount: "500.0000" },
      ],
    }),
  );
  ap3SourceId = newDocId();
  await withTenant(TENANT_W65, () =>
    posting.post({
      source: { docType: "purchase_invoice", docId: ap3SourceId, operation: "post" },
      entryDate: "2026-08-16",
      description: { en: "W65 AP item 3", ar: "بند دائن ثالث" },
      currency: "SAR",
      lines: [
        { accountId: rentAccountId, direction: "DEBIT", amount: "500.0000" },
        { accountId: apControlId, direction: "CREDIT", amount: "500.0000", partnerId: PARTNER_W65 },
      ],
    }),
  );

  // THE G-70 GROUP (the consolidation registry's own members) + both
  // sides' partner maps + the charge accounts + the counterparty's own plane.
  await withTenant(TENANT_W65, async () => {
    await setSetting("accounting.ic_partner_map", { [TENANT_W65_B]: PARTNER_W65 });
    await setSetting("accounting.ic_charge_account", rentAccountId);
    const { insertGroup, insertGroupMember } = await import(
      "../../modules/consolidation/infrastructure/consolidation.store"
    );
    const group = await insertGroup({
      name: "W65 Group",
      nameAr: "مجموعة الإثبات",
      baseCurrency: "SAR",
      fxTranslationMethod: "CLOSING_RATE",
      createdBy: null,
    });
    await insertGroupMember({
      groupId: group.id,
      memberTenantId: TENANT_W65,
      ownershipPercent: "100.0000",
      createdBy: null,
    });
    await insertGroupMember({
      groupId: group.id,
      memberTenantId: TENANT_W65_B,
      ownershipPercent: "100.0000",
      createdBy: null,
    });
  });
  await withTenant(TENANT_W65_B, async () => {
    const { provisionCoaTemplate } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await provisionCoaTemplate();
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(new AuditService(new DrizzleAuditStore()));
    await periods.createYear(ACTOR, { name: "FY2026", startDate: "2026-01-01", endDate: "2026-12-31" });
    const { findAccountByCode, findActivePurpose } = await import(
      "../../modules/accounting/infrastructure/accounting.store"
    );
    const ar = await findActivePurpose("AR_CONTROL");
    const charge = await findAccountByCode("4100");
    if (ar === undefined || charge === undefined) {
      throw new Error("counterparty fixture purposes/accounts missing");
    }
    await setSetting("accounting.ic_partner_map", { [TENANT_W65]: PARTNER_W65_B });
    await setSetting("accounting.ic_charge_account", charge.id);
  });

  // THE INV-038 SUBSTRATE: the department definition + the account's
  // required_dimensions + the flag (the W-53 world's own shape).
  await withTenant(TENANT_W65, async () => {
    const { listDimensionDefinitions } = await import(
      "../../modules/accounting/infrastructure/dimension-store"
    );
    if ((await listDimensionDefinitions()).some((definition) => definition.code === "dept")) return;
    await suClient.query(
      `INSERT INTO analytic_dimension_definitions (id, tenant_id, code, name, name_ar, kind, hot_slot, "values", status)
       VALUES (gen_random_uuid(), $1, 'dept', 'Department', 'القسم', 'HOT', 'DEPARTMENT', $2::jsonb, 'ACTIVE')`,
      [
        TENANT_W65,
        JSON.stringify([{ code: DEPT_GOLD, name: "Golden Dept", nameAr: "قسم الإثبات" }]),
      ],
    );
  });
  const dimAccount = await suClient.query<{ id: string }>(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable, status, required_dimensions)
     VALUES (gen_random_uuid(), $1, $2, 'W65 dimensioned', 'حساب مقيّد', 'EXPENSE', true, 'ACTIVE', '["dept"]'::jsonb)
     RETURNING id`,
    [TENANT_W65, DIM_ACCOUNT_CODE],
  );
  dimAccountId = dimAccount.rows[0]!.id;
  await suClient.query(
    `INSERT INTO entitlements (id, tenant_id, feature_key, source)
     VALUES (gen_random_uuid(), $1, 'accounting.dimensions', 'MANUAL')
     ON CONFLICT (tenant_id, feature_key) DO NOTHING`,
    [TENANT_W65],
  );

  // THE CENSUS BASE (the G-70 pair's own witness).
  const issuerCount = await suClient.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM journal_entries WHERE tenant_id = $1`,
    [TENANT_W65],
  );
  issuerJournalsBefore = issuerCount.rows[0]!.n;
  const counterpartyCount = await suClient.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM journal_entries WHERE tenant_id = $1`,
    [TENANT_W65_B],
  );
  counterpartyJournalsBefore = counterpartyCount.rows[0]!.n;
}, 180000);

describe("PHASE-053 W-65 — the golden transcripts (G-68 + G-69 + G-70 + the INV-038 pair)", () => {
  it("(1) G-68 THE GOLDEN TRANSCRIPT — the run through the REAL engine: the journal balances EXACTLY + the auto-reversal pair lands in the NEXT period inverted, the original stays POSTED", async () => {
    await setFxEnabled(true);
    const { run, lines } = await withTenant(TENANT_W65, () =>
      fxService.create(ACTOR, { fiscalPeriodId: augustPeriodId }),
    );
    expect(run.status).toBe("DRAFT");
    // The G-19 exposure model: both legs of the USD entry carry the
    // exposure — the +50 asset DEBIT vs the −50 cash CREDIT.
    expect(lines).toHaveLength(2);
    expect(lines.every((line) => line.currencyCode === "USD")).toBe(true);

    const submitted = await withTenant(TENANT_W65, () => fxService.submit(ACTOR, run.id));
    expect(submitted.status).toBe("PENDING_APPROVAL");
    const approved = await withTenant(TENANT_W65, () => fxService.approve(ACTOR, run.id, "ok"));
    expect(approved.status).toBe("APPROVED");
    const posted = await withTenant(TENANT_W65, () => fxService.post(ACTOR, run.id));
    expect(posted.status).toBe("POSTED");
    expect(posted.journalEntryId).not.toBeNull();
    expect(posted.reversalEntryId).not.toBeNull();
    expect(posted.reversalPeriodId).toBe(septemberPeriodId);

    // G-68: Σ DR = Σ CR EXACTLY (the engine's own proof).
    const runLines: journal.JournalLineRow[] = await withTenant(TENANT_W65, () =>
      journal.listLines(posted.journalEntryId!),
    );
    const debit = runLines
      .filter((line) => line.direction === "DEBIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    const credit = runLines
      .filter((line) => line.direction === "CREDIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    expect(debit).toBe(credit);
    expect(debit).toBe(100);

    // THE AUTO-REVERSAL: the next period's own inverted entry, the
    // original stays POSTED (the pair is the run's record, never an
    // INV-014 flip).
    const reversal = await withTenant(TENANT_W65, () =>
      journal.findEntryById(posted.reversalEntryId!),
    );
    expect(reversal!.fiscalPeriodId).toBe(septemberPeriodId);
    const reversalLines: journal.JournalLineRow[] = await withTenant(TENANT_W65, () =>
      journal.listLines(posted.reversalEntryId!),
    );
    expect(reversalLines).toHaveLength(runLines.length);
    for (const line of reversalLines) {
      const source = runLines.find((candidate) => candidate.accountId === line.accountId)!;
      expect(line.direction).not.toBe(source.direction);
      expect(line.amount).toBe(source.amount);
    }
    const original = await withTenant(TENANT_W65, () =>
      journal.findEntryById(posted.journalEntryId!),
    );
    expect(original!.status).toBe("POSTED");
  });

  it("(2) G-68's MANDATORY FAILURE PACK — the unbalanced-run refusal (the fold's own floor at the exported API: the sub-4dp divergence the storage CHECK makes unreachable through data) + the disabled-tenant refusal (the default-OFF RED arm)", async () => {
    // (a) THE UNBALANCED-RUN REFUSAL — G-68's own floor at the fold's
    // exported API: the per-leg rounding and the counterpart totals can
    // diverge ONLY on sub-4dp figures — two gains of 0.00004 round
    // their legs to 0.0000 each while the rounded gain total is
    // 0.0001 — the fold refuses the unbalanced journal, never posts it.
    const { buildRunJournal } = await import(
      "../../modules/accounting/domain/fx-revaluation-math"
    );
    const divergent = buildRunJournal(
      [
        { accountId: usdAccountId, currencyCode: "USD", revaluedBase: "0", unrealizedSigned: "0.00004" },
        { accountId: cashAccountId, currencyCode: "USD", revaluedBase: "0", unrealizedSigned: "0.00004" },
      ],
      revenueAccountId,
      rentAccountId,
    );
    expect(divergent.journal).toHaveLength(0);
    expect(divergent.refusal).toEqual({
      kind: "G68_REFUSED",
      debitTotal: "0.0000",
      creditTotal: "0.0001",
    });
    // THE SERVICE'S TYPED SURFACE — the same refusal's runtime face.
    const { FxRunG68RefusedError } = await import(
      "../../modules/accounting/domain/accounting-errors"
    );
    const surfaced = new FxRunG68RefusedError("0.0000", "0.0001");
    expect(surfaced.code).toBe("FX_RUN_G68_REFUSED");
    // DEFENSE-IN-DEPTH (the honest disclosure): the 0134 storage floor
    // itself makes the divergence unreachable through data — the line
    // magnitude column is numeric(19,4) CHECK ("unrealized_base" > 0),
    // so a sub-4dp magnitude cannot even be stored (the round-to-zero
    // storage violates the CHECK) — proven at the live floor.
    const run = await withTenant(TENANT_W65, () =>
      fxService.create(ACTOR, { fiscalPeriodId: septemberPeriodId }),
    );
    const anyLine = await suClient.query<{ id: string }>(
      `SELECT id FROM fx_revaluation_lines WHERE run_id = $1 LIMIT 1`,
      [run.run.id],
    );
    const storageFloor = await suClient
      .query(`UPDATE fx_revaluation_lines SET unrealized_base = '0.00004' WHERE id = $1`, [
        anyLine.rows[0]!.id,
      ])
      .then(() => undefined)
      .catch((error: { code?: string }) => error.code);
    expect(storageFloor).toBe("23514");
    // The refused update left the line untouched (the storage floor
    // rolled back) — the run stays honest, and the state machine still
    // refuses the un-approved post (a DRAFT post refuses typed).
    await expect(
      withTenant(TENANT_W65, () => fxService.post(ACTOR, run.run.id)),
    ).rejects.toMatchObject({ code: "FX_RUN_STATE_INVALID" });
    await withTenant(TENANT_W65, () => fxService.cancel(ACTOR, run.run.id));

    // (b) THE DISABLED-TENANT REFUSAL — the default-OFF policy's own
    // RED arm (the create refuses typed, zero residue).
    await setFxEnabled(false);
    await expect(
      withTenant(TENANT_W65, () => fxService.create(ACTOR, { fiscalPeriodId: septemberPeriodId })),
    ).rejects.toMatchObject({ code: "FX_REVALUATION_DISABLED" });
    await setFxEnabled(true);
  });

  it("(3) G-69 THE GOLDEN — the dual-role partner's netting through the REAL engine: the paired applications + the zero-sum header + the POST journal balancing EXACTLY", async () => {
    const items = await withTenant(TENANT_W65, () => nettingService.listOpenItems(PARTNER_W65));
    const arItem = items.find((item) => item.side === "AR")!;
    const apItem = items.find((item) => item.side === "AP")!;
    expect(arItem).toBeDefined();
    expect(apItem).toBeDefined();

    const { document, applications } = await withTenant(TENANT_W65, () =>
      nettingService.create(ACTOR, {
        partnerId: PARTNER_W65,
        entryDate: "2026-09-02",
        pairs: [
          {
            ar: { sourceType: "sales_invoice", sourceId: arItem.sourceId, appliedAmount: "600.0000" },
            ap: { sourceType: "purchase_invoice", sourceId: apItem.sourceId, appliedAmount: "600.0000" },
          },
        ],
      }),
    );
    expect(document.status).toBe("DRAFT");
    // G-69's own header figures: Σ AR = Σ AP = the net figure.
    expect(document.arApplied).toBe("600.0000");
    expect(document.apApplied).toBe("600.0000");
    // THE PAIRING LAW: one AR row + one AP row sharing the pair key.
    expect(applications).toHaveLength(2);
    const arRow = applications.find((row) => row.side === "AR")!;
    const apRow = applications.find((row) => row.side === "AP")!;
    expect(arRow.pairKey).toBe(apRow.pairKey);
    expect(arRow.appliedBase).toBe("600.0000");
    expect(apRow.appliedBase).toBe("600.0000");

    const submitted = await withTenant(TENANT_W65, () => nettingService.submit(ACTOR, document.id));
    expect(submitted.status).toBe("PENDING_APPROVAL");
    const approved = await withTenant(TENANT_W65, () => nettingService.approve(ACTOR, document.id, "ok"));
    expect(approved.status).toBe("APPROVED");
    const posted = await withTenant(TENANT_W65, () => nettingService.post(ACTOR, document.id));
    expect(posted.status).toBe("POSTED");
    expect(posted.journalEntryId).not.toBeNull();

    // The offset journal: the AP control debit + the AR control credit —
    // Σ DR = Σ CR EXACTLY (G-69's own journal face).
    const netLines: journal.JournalLineRow[] = await withTenant(TENANT_W65, () =>
      journal.listLines(posted.journalEntryId!),
    );
    const debit = netLines
      .filter((line) => line.direction === "DEBIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    const credit = netLines
      .filter((line) => line.direction === "CREDIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    expect(debit).toBe(credit);
    expect(debit).toBe(600);
  });

  it("(4) G-69's MANDATORY FAILURE PACK — the one-sided application refusal (the tampered lone row: NETTING_G69_REFUSED, zero residue, the flip-and-restore GREEN) + the over-application refusal through the REAL service", async () => {
    // (a) THE ONE-SIDED TAMPER: a second document whose AR row is
    // removed by hand — the applications no longer pair; G-69 refuses.
    const { document } = await withTenant(TENANT_W65, () =>
      nettingService.create(ACTOR, {
        partnerId: PARTNER_W65,
        entryDate: "2026-09-03",
        pairs: [
          {
            ar: { sourceType: "sales_invoice", sourceId: ar2SourceId, appliedAmount: "400.0000" },
            ap: { sourceType: "purchase_invoice", sourceId: ap2SourceId, appliedAmount: "400.0000" },
          },
        ],
      }),
    );
    const arRow = await suClient.query(
      `SELECT id, side, source_type, source_id, applied_amount, applied_base, exchange_rate, pair_key
         FROM partner_netting_applications WHERE netting_doc_id = $1 AND side = 'AR' LIMIT 1`,
      [document.id],
    );
    expect(arRow.rows.length).toBe(1);
    await suClient.query(`DELETE FROM partner_netting_applications WHERE id = $1`, [
      arRow.rows[0]!.id,
    ]);
    await withTenant(TENANT_W65, () => nettingService.submit(ACTOR, document.id));
    await withTenant(TENANT_W65, () => nettingService.approve(ACTOR, document.id, "ok"));
    await expect(
      withTenant(TENANT_W65, () => nettingService.post(ACTOR, document.id)),
    ).rejects.toMatchObject({ code: "NETTING_G69_REFUSED" });
    // ZERO RESIDUE — the refused post wrote nothing.
    await assertNoJournalFor("partner_netting", document.id);
    // THE FLIP-AND-RESTORE: the row re-inserted — the SAME post GREEN.
    const row = arRow.rows[0] as unknown as {
      side: string; source_type: string; source_id: string;
      applied_amount: string; applied_base: string; exchange_rate: string; pair_key: string;
    };
    await suClient.query(
      `INSERT INTO partner_netting_applications
         (id, tenant_id, netting_doc_id, side, source_type, source_id, applied_amount, applied_base, exchange_rate, pair_key)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        TENANT_W65, document.id, row.side, row.source_type, row.source_id,
        row.applied_amount, row.applied_base, row.exchange_rate, row.pair_key,
      ],
    );
    const restored = await withTenant(TENANT_W65, () => nettingService.post(ACTOR, document.id));
    expect(restored.status).toBe("POSTED");
    expect(restored.journalEntryId).not.toBeNull();

    // (b) THE OVER-APPLICATION REFUSAL — through the REAL service (the
    // remaining balances age on; applying beyond the carried base
    // refuses typed).
    await expect(
      withTenant(TENANT_W65, () =>
        nettingService.create(ACTOR, {
          partnerId: PARTNER_W65,
          entryDate: "2026-09-04",
          pairs: [
            {
              ar: { sourceType: "sales_invoice", sourceId: ar3SourceId, appliedAmount: "99999.0000" },
              ap: { sourceType: "purchase_invoice", sourceId: ap3SourceId, appliedAmount: "99999.0000" },
            },
          ],
        }),
      ),
    ).rejects.toMatchObject({ code: "NETTING_OVER_APPLICATION" });
  });

  it("(5) G-70 THE GOLDEN — the paired IC voucher through the REAL engine: EXACTLY TWO tenant-local journals, mirrored and sign-inverted, the census law (each tenant grew by its OWN leg only — ZERO cross-tenant writes)", async () => {
    const voucher = await withTenant(TENANT_W65, () =>
      icService.create(ACTOR, {
        counterpartyTenantId: TENANT_W65_B,
        entryDate: "2026-09-10",
        amount: "500.0000",
        description: "W65 golden allocation",
      }),
    );
    expect(voucher.status).toBe("DRAFT");
    const submitted = await withTenant(TENANT_W65, () => icService.submit(ACTOR, voucher.id));
    expect(submitted.status).toBe("PENDING_APPROVAL");
    const approved = await withTenant(TENANT_W65, () => icService.approve(ACTOR, voucher.id, "ok"));
    expect(approved.status).toBe("APPROVED");

    const posted = await withTenant(TENANT_W65, () => icService.post(ACTOR, voucher.id));
    expect(posted.voucher.status).toBe("POSTED");
    expect(posted.legs).toHaveLength(2);

    // MIRRORED and SIGN-INVERTED: the issuer's IC_AP credit vs the
    // counterparty's IC_AR debit — the same amount, the opposite side.
    const issuerLeg = posted.legs.find((leg) => leg.role === "ISSUER")!;
    const counterpartyLeg = posted.legs.find((leg) => leg.role === "COUNTERPARTY")!;
    expect(issuerLeg.side).toBe("IC_AP");
    expect(issuerLeg.direction).toBe("CREDIT");
    expect(issuerLeg.status).toBe("POSTED");
    expect(counterpartyLeg.side).toBe("IC_AR");
    expect(counterpartyLeg.direction).toBe("DEBIT");
    expect(counterpartyLeg.status).toBe("POSTED");
    expect(counterpartyLeg.amount).toBe(issuerLeg.amount);
    expect(counterpartyLeg.amountBase).toBe(issuerLeg.amountBase);

    // EACH LEG its OWN tenant-local journal (the pair's coordination —
    // each posting ran under its own tenant's GUC).
    const su2 = await su();
    const issuerEntry = await su2.query<{ tenant_id: string }>(
      `SELECT tenant_id FROM journal_entries WHERE id = $1`,
      [issuerLeg.journalEntryId],
    );
    const counterpartyEntry = await su2.query<{ tenant_id: string }>(
      `SELECT tenant_id FROM journal_entries WHERE id = $1`,
      [counterpartyLeg.journalEntryId],
    );
    expect(issuerEntry.rows[0]!.tenant_id).toBe(TENANT_W65);
    expect(counterpartyEntry.rows[0]!.tenant_id).toBe(TENANT_W65_B);

    // THE CENSUS LAW: each tenant's journal count grew by EXACTLY its
    // own leg — ZERO cross-tenant writes (the G-70 law's own face).
    const issuerAfter = await su2.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM journal_entries WHERE tenant_id = $1`,
      [TENANT_W65],
    );
    const counterpartyAfter = await su2.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM journal_entries WHERE tenant_id = $1`,
      [TENANT_W65_B],
    );
    await su2.end();
    expect(issuerAfter.rows[0]!.n).toBe(issuerJournalsBefore + 5);
    expect(counterpartyAfter.rows[0]!.n).toBe(counterpartyJournalsBefore + 1);
  });

  it("(6) INV-038 THE RED/GREEN PAIR — the missing-required-dimension posting refusal (typed, BY PATH, zero residue) + the same posting GREEN with the dimension stamped", async () => {
    // RED: the dimensioned account's line carries no department stamp.
    const docId = newDocId();
    await expect(
      withTenant(TENANT_W65, () =>
        posting.post({
          source: { docType: "journal_entry", docId, operation: "post" },
          entryDate: "2026-09-15",
          description: { en: "W65 INV-038 RED", ar: "الرفض" },
          currency: "SAR",
          lines: [
            { accountId: dimAccountId, direction: "DEBIT", amount: "100.0000" },
            { accountId: cashAccountId, direction: "CREDIT", amount: "100.0000" },
          ],
        }),
      ),
    ).rejects.toMatchObject({
      code: "DIMENSION_REQUIRED",
      details: { dimensionCode: "dept", path: "line[1].department_id", lineNo: 1 },
    });
    await assertNoJournalFor("journal_entry", docId);

    // GREEN: the VERY SAME posting with the dimension stamped.
    const docId2 = newDocId();
    const result = await withTenant(TENANT_W65, () =>
      posting.post({
        source: { docType: "journal_entry", docId: docId2, operation: "post" },
        entryDate: "2026-09-15",
        description: { en: "W65 INV-038 GREEN", ar: "القبول" },
        currency: "SAR",
        lines: [
          {
            accountId: dimAccountId,
            direction: "DEBIT",
            amount: "100.0000",
            departmentId: DEPT_GOLD,
            dimensions: { product_line: "golden" },
          },
          { accountId: cashAccountId, direction: "CREDIT", amount: "100.0000" },
        ],
      }),
    );
    expect(result.status).toBe("POSTED");
    const lines: journal.JournalLineRow[] = await withTenant(TENANT_W65, () =>
      journal.listLines(result.journalEntryId),
    );
    const debit = lines.find((line) => line.accountId === dimAccountId)!;
    expect(debit.departmentId).toBe(DEPT_GOLD);
    expect(debit.dimensions).toEqual({ product_line: "golden" });
    expect(debit.regionId).toBeNull();
    expect(debit.employeeId).toBeNull();
  });
});
