import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import {
  ACTOR,
  newDocId,
  posting,
  setupAccountingFixture,
  su,
  TENANT_A,
  withTenant,
} from "./fixtures";
import * as journal from "../../modules/accounting/infrastructure/journal.store";
import * as store from "../../modules/accounting/infrastructure/accounting.store";
import { FxRevaluationService } from "../../modules/accounting/application/fx-revaluation-service";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { PostingBudgetGuard } from "../../modules/budgeting/application/posting-guard";

/**
 * PHASE-053 (W-54 — T-05) — THE FX REVALUATION DB SPEC (the acceptance #4
 * arms over real PostgreSQL 16 through the REAL services — the approval
 * gate WITHOUT a chain: the gateway's compatibility path, the engine
 * unbound in this spec's process):
 *
 * - THE DEFAULT-OFF RED ARM: the create refuses typed with the setting
 *   absent (the G-19 policy preserved — fail-closed, never a seed);
 * - THE SEEDED MULTI-CURRENCY PERIOD: a USD-denominated account carried
 *   at 3.75, revalued at the period-end 3.80 → the per-account line
 *   (50.0000 gain, DEBIT) + THE HEDGE NETTING (LONG 10,000 @3.75 → the
 *   500.0000 offset recorded on the line);
 * - G-68: the posted run's journal balances EXACTLY (Σ DR = Σ CR — the
 *   posting engine's own INV-001 proof at the source key);
 * - THE AUTO-REVERSAL PAIR: the next period's own inverted entry (the
 *   run's reversal_entry_id + reversal_period_id + journal_entry_id
 *   TOGETHER — the POSTED floor);
 * - THE POST GATE: the disabled setting refuses the post typed too.
 */

const USD_ACCOUNT_CODE = "5997";
/** The DEDICATED tenant (the golden family's G-19 reads TENANT_A's own
 * exposures — this spec's USD world must never pollute them). */
const TENANT_W54 = "53535354-5354-4554-8554-535353545354";

let suClient: Client;
let service: FxRevaluationService;
let yearId = "";
let augustPeriodId = "";
let septemberPeriodId = "";
let usdAccountId = "";
let cashAccountId = "";

async function setEnabled(on: boolean): Promise<void> {
  const client = await su();
  if (on) {
    await client.query(
      `INSERT INTO tenant_settings (id, tenant_id, key, value)
       VALUES (gen_random_uuid(), $1, 'accounting.fx_revaluation_enabled', 'true'::jsonb)
       ON CONFLICT (tenant_id, key) DO UPDATE SET value = EXCLUDED.value`,
      [TENANT_W54],
    );
  } else {
    await client.query(
      `DELETE FROM tenant_settings WHERE tenant_id = $1 AND key = 'accounting.fx_revaluation_enabled'`,
      [TENANT_W54],
    );
  }
  await client.end();
}

beforeAll(async () => {
  await setupAccountingFixture();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W54 (fx revaluation)', 'المستأجر تقييم', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W54],
  );
  await su0.end();
  await withTenant(TENANT_W54, async () => {
    const { provisionCoaTemplate } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await provisionCoaTemplate();
    const { findAccountByCode } = await import(
      "../../modules/accounting/infrastructure/accounting.store"
    );
    for (const purposeKey of ["FX_GAIN", "FX_LOSS"]) {
      const existing = await (await import("../../modules/accounting/infrastructure/accounting.store")).findActivePurpose(purposeKey);
      if (existing !== undefined) continue;
      const account = await findAccountByCode(purposeKey === "FX_GAIN" ? "4900" : "5900");
      if (account === undefined) throw new Error(`fixture account for ${purposeKey} missing`);
      const { insertAccountPurpose } = await import(
        "../../modules/tenancy/infrastructure/tenancy.store"
      );
      await insertAccountPurpose({
        purposeKey,
        accountId: account.id,
        activeFrom: "2026-01-01",
      });
    }
  });
  await withTenant(TENANT_W54, async () => {
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const { AuditService } = await import("../../modules/audit/api/audit");
    const { DrizzleAuditStore } = await import("../../modules/audit/infrastructure/drizzle-audit.store");
    const periods = new PeriodService(new AuditService(new DrizzleAuditStore()));
    const created = await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });
    yearId = created.id;
  });
  suClient = await su();
  const audit = new AuditService(new DrizzleAuditStore());
  service = new FxRevaluationService(
    audit,
    new PostingService(audit, new PartnerSubledgerService(), new PostingBudgetGuard(audit)),
  );

  for (const name of ["FY2026-08", "FY2026-09"]) {
    const period = await suClient.query<{ id: string }>(
      `SELECT id FROM fiscal_periods WHERE tenant_id = $1 AND fiscal_year_id = $2 AND name = $3 LIMIT 1`,
      [TENANT_W54, yearId, name],
    );
    if (name === "FY2026-08") augustPeriodId = period.rows[0]!.id;
    else septemberPeriodId = period.rows[0]!.id;
  }

  const usdAccount = await suClient.query<{ id: string }>(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable, status)
     VALUES (gen_random_uuid(), $1, $2, 'W54 USD exposure', 'مركز دولاري', 'ASSET', true, 'ACTIVE')
     RETURNING id`,
    [TENANT_W54, USD_ACCOUNT_CODE],
  );
  usdAccountId = usdAccount.rows[0]!.id;
  const cash = await withTenant(TENANT_W54, async () => {
    const row = await store.findAccountByCode("1111");
    return row!.id;
  });
  void TENANT_A;
  cashAccountId = cash;

  // The period-end rate rows (the delivered FX core's own table).
  await suClient.query(
    `INSERT INTO exchange_rates (id, tenant_id, currency_code, rate_date, rate, source)
     VALUES (gen_random_uuid(), $1, 'USD', '2026-08-31', 3.80000000, 'MANUAL')`,
    [TENANT_W54],
  );

  // THE SEEDED POSITION: 1,000 USD carried at 3.75 (DR the USD account,
  // CR cash 3,750 base) — posted through the REAL engine.
  const docId = newDocId();
  await withTenant(TENANT_W54, () =>
    posting.post({
      source: { docType: "journal_entry", docId, operation: "post" },
      entryDate: "2026-08-10",
      fiscalPeriodId: augustPeriodId,
      description: { en: "W54 USD position", ar: "مركز دولاري" },
      currency: "USD",
      exchangeRate: "3.75000000",
      lines: [
        { accountId: usdAccountId, direction: "DEBIT", amount: "1000.0000" },
        { accountId: cashAccountId, direction: "CREDIT", amount: "1000.0000" },
      ],
    }),
  );
});

afterAll(async () => {
  await setEnabled(false);
});

describe("PHASE-053 W-54 — the FX revaluation run (acceptance #4)", () => {
  it("THE DEFAULT-OFF RED ARM: the create refuses typed with the setting absent (the G-19 policy preserved)", async () => {
    await setEnabled(false);
    await expect(
      withTenant(TENANT_W54, () => service.create(ACTOR, { fiscalPeriodId: augustPeriodId })),
    ).rejects.toMatchObject({ code: "FX_REVALUATION_DISABLED" });
  });

  it("THE HEDGE + THE RUN: enabled — the hedge registers, the run computes the per-account line + the hedge offset", async () => {
    await setEnabled(true);
    await withTenant(TENANT_W54, () =>
      service.createHedge(ACTOR, {
        contractNo: "W54-HEDGE-1",
        currencyCode: "USD",
        notionalAmount: "10000.0000",
        notionalBase: "37500.0000",
        rate: "3.75000000",
        direction: "LONG",
        startDate: "2026-08-01",
        maturityDate: "2026-12-31",
        counterparty: "W54 Bank",
      }),
    );
    const { run, lines } = await withTenant(TENANT_W54, () =>
      service.create(ACTOR, { fiscalPeriodId: augustPeriodId }),
    );
    expect(run.status).toBe("DRAFT");
    // THE G-19 EXPOSURE MODEL: BOTH legs of the USD entry carry the
    // exposure — the debit asset (+1,000 USD) AND the credit cash
    // (−1,000 USD) — two lines, the net zero (the balanced exchange).
    expect(lines).toHaveLength(2);
    const exposure = lines.find((line) => line.accountId === usdAccountId)!;
    expect(exposure.currencyCode).toBe("USD");
    expect(exposure.balanceBase).toBe("3750.0000");
    expect(exposure.rate).toBe("3.80000000");
    expect(exposure.revaluedBase).toBe("3800.0000");
    expect(exposure.unrealizedBase).toBe("50.0000");
    expect(exposure.unrealizedDirection).toBe("DEBIT");
    const cashLine = lines.find((line) => line.accountId === cashAccountId)!;
    expect(cashLine.unrealizedBase).toBe("50.0000");
    expect(cashLine.unrealizedDirection).toBe("CREDIT");
    // THE HEDGE NETTING: LONG 10,000 @3.75 at 3.80 → 10,000 × 0.05 = 500
    // — recorded on the currency's lines.
    expect(exposure.hedgeOffsetBase).toBe("500.0000");
    expect(cashLine.hedgeOffsetBase).toBe("500.0000");
  });

  it("THE ONE-RUN-PER-PERIOD FLOOR: a second live run on the period refuses typed", async () => {
    await expect(
      withTenant(TENANT_W54, () => service.create(ACTOR, { fiscalPeriodId: augustPeriodId })),
    ).rejects.toMatchObject({ code: "FX_RUN_STATE_INVALID" });
  });

  it("THE LIFECYCLE + G-68 + THE AUTO-REVERSAL: submit → approve (the compatibility path) → post — the journal balances, the reversal lands in the NEXT period", async () => {
    const runs: { id: string; fiscalPeriodId: string; status: string }[] = await withTenant(TENANT_W54, () => service.list());
    const run = runs.find((candidate) => candidate.fiscalPeriodId === augustPeriodId)!;

    const submitted = await withTenant(TENANT_W54, () => service.submit(ACTOR, run.id));
    expect(submitted.status).toBe("PENDING_APPROVAL");

    const approved = await withTenant(TENANT_W54, () => service.approve(ACTOR, run.id, "ok"));
    expect(approved.status).toBe("APPROVED");

    const posted = await withTenant(TENANT_W54, () => service.post(ACTOR, run.id));
    expect(posted.status).toBe("POSTED");
    expect(posted.journalEntryId).not.toBeNull();
    expect(posted.reversalEntryId).not.toBeNull();
    expect(posted.reversalPeriodId).toBe(septemberPeriodId);

    // G-68: the run's journal balances EXACTLY (the engine's own proof).
    // The two legs (+50 exposure · −50 cash) + the gain/loss counterparts
    // (50 + 50) → Σ DR = Σ CR = 100.
    const runLines: journal.JournalLineRow[] = await withTenant(TENANT_W54, () =>
      journal.listLines(posted.journalEntryId!),
    );
    const debit = runLines
      .filter((line: journal.JournalLineRow) => line.direction === "DEBIT")
      .reduce((sum: number, line: journal.JournalLineRow) => sum + Number(line.amount), 0);
    const credit = runLines
      .filter((line: journal.JournalLineRow) => line.direction === "CREDIT")
      .reduce((sum: number, line: journal.JournalLineRow) => sum + Number(line.amount), 0);
    expect(debit).toBe(credit);
    expect(debit).toBe(100);

    // THE AUTO-REVERSAL: the next period's own inverted entry.
    const reversal = await withTenant(TENANT_W54, () => journal.findEntryById(posted.reversalEntryId!));
    expect(reversal!.fiscalPeriodId).toBe(septemberPeriodId);
    const reversalLines: journal.JournalLineRow[] = await withTenant(TENANT_W54, () =>
      journal.listLines(posted.reversalEntryId!),
    );
    expect(reversalLines).toHaveLength(runLines.length);
    for (const line of reversalLines) {
      const source = runLines.find((candidate) => candidate.accountId === line.accountId)!;
      expect(line.direction).not.toBe(source.direction);
      expect(line.amount).toBe(source.amount);
    }
    // The original stays POSTED (the pair is the run's own record, never
    // an INV-014 flip).
    const original = await withTenant(TENANT_W54, () => journal.findEntryById(posted.journalEntryId!));
    expect(original!.status).toBe("POSTED");
  });

  it("THE POST GATE: disabling the setting refuses a further post typed (zero residue on the source key)", async () => {
    // A second run on September: the position still carried (the August
    // run's journal revalued it — the September position revalues again).
    const { run } = await withTenant(TENANT_W54, () =>
      service.create(ACTOR, { fiscalPeriodId: septemberPeriodId }),
    );
    await withTenant(TENANT_W54, () => service.submit(ACTOR, run.id));
    await withTenant(TENANT_W54, () => service.approve(ACTOR, run.id));
    await setEnabled(false);
    await expect(withTenant(TENANT_W54, () => service.post(ACTOR, run.id))).rejects.toMatchObject({
      code: "FX_REVALUATION_DISABLED",
    });
        await setEnabled(true);
    // The state machine: the refused post left the run APPROVED (zero
    // residue — nothing was written).
    const current = await withTenant(TENANT_W54, () => service.get(run.id));
    expect(current.run.status).toBe("APPROVED");
    await withTenant(TENANT_W54, () => service.cancel(ACTOR, run.id));
  });
});
