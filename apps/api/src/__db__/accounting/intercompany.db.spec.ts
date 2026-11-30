import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import {
  ACTOR,
  setupAccountingFixture,
  su,
  withTenant,
} from "./fixtures";
import { IntercompanyVoucherService } from "../../modules/accounting/application/intercompany-voucher-service";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { PostingBudgetGuard } from "../../modules/budgeting/application/posting-guard";
import * as icStore from "../../modules/accounting/infrastructure/intercompany.store";
import { generateUuidV7 } from "@erp/domain-core";

/**
 * PHASE-053 (W-57 — T-08) — THE INTERCOMPANY VOUCHER DB SPEC (the
 * acceptance #7 arms over real PostgreSQL 16 through the REAL
 * PostingService and the REAL intercompany service — the pair posts
 * through the per-operation tenant scoping on ONE platform UoW):
 *
 * - THE SIMPLE CASE (G-70): a voucher between two group tenants
 *   creates EXACTLY TWO journals — the IC AP journal in the issuing
 *   tenant (DR its charge account / CR AP_CONTROL partner-stamped,
 *   INV-009) and the IC AR journal in the counterparty tenant (DR
 *   AR_CONTROL partner-stamped / CR its charge account) — MIRRORED
 *   (the same face) and SIGN-INVERTED (the control lines opposite),
 *   both legs POSTED with their journal references;
 * - THE CROSS-TENANT ATTACK (the dedicated arm — acceptance #1's own
 *   proof at the wave level): the issuer's tenant session attempts to
 *   WRITE the counterparty's leg row and READ the counterparty's legs
 *   — the write is REFUSED by RLS (the policy's own WITH CHECK) and
 *   the read returns ZERO rows: ZERO cross-tenant session writes, the
 *   RLS invariant preserved;
 * - THE PAIR ATOMICITY: a counterparty-side failure (its partner map
 *   missing) refuses the WHOLE pair typed — the issuer's voucher stays
 *   APPROVED and NO journal landed in either tenant (one leg never
 *   orphans; zero residue);
 * - THE REFUSALS: the ungrouped counterparty typed (D-09: the group
 *   registry is the substrate) · the unmapped partner typed · the
 *   unmapped charge account typed · the state machine's floors (post
 *   before approve; the re-post after POSTED).
 */

const TENANT_W57_A = "53535357-5357-4557-8557-535353545357";
const TENANT_W57_B = "53535357-5357-4557-8557-535353545358";
const TENANT_W57_C = "53535357-5357-4557-8557-535353545359";
const PARTNER_A_FOR_B = "bbbbbbbb-b057-4b57-8b57-bbbbbbbbbb01";
const PARTNER_B_FOR_A = "bbbbbbbb-b057-4b57-8b57-bbbbbbbbbb02";

let suClient: Client;
let service: IntercompanyVoucherService;
let chargeAccountA = "";
let chargeAccountB = "";
let apControlA = "";
let arControlB = "";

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

async function provisionTenant(tenantId: string, name: string): Promise<void> {
  await suClient.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, $2, $3, 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [tenantId, name, `مستأجر ${name}`],
  );
  await withTenant(tenantId, async () => {
    const { provisionCoaTemplate } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await provisionCoaTemplate();
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(new AuditService(new DrizzleAuditStore()));
    await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });
  });
}

beforeAll(async () => {
  await setupAccountingFixture();
  suClient = await su();
  await provisionTenant(TENANT_W57_A, "Tenant W57 A (issuer)");
  await provisionTenant(TENANT_W57_B, "Tenant W57 B (counterparty)");
  await provisionTenant(TENANT_W57_C, "Tenant W57 C (ungrouped)");

  // The partners each side stamps the other with (INV-009).
  await suClient.query(
    `INSERT INTO partners (id, tenant_id, kind, code, name, name_ar, status) VALUES
       ($1, $2, 'BOTH', 'W57-B-REP', 'W57 Entity B (in A''s books)', 'الكيان ب لدى أ', 'ACTIVE'),
       ($3, $4, 'BOTH', 'W57-A-REP', 'W57 Entity A (in B''s books)', 'الكيان أ لدى ب', 'ACTIVE')
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [PARTNER_A_FOR_B, TENANT_W57_A, PARTNER_B_FOR_A, TENANT_W57_B],
  );

  // Tenant A: the charge account (an expense leaf) + the partner map +
  // the group registry (A owns the group; B is an ACTIVE member — the
  // D-09 substrate).
  await withTenant(TENANT_W57_A, async () => {
    const { findAccountByCode, findActivePurpose } = await import(
      "../../modules/accounting/infrastructure/accounting.store"
    );
    const charge = await findAccountByCode("5210");
    const ap = await findActivePurpose("AP_CONTROL");
    if (charge === undefined || ap === undefined) throw new Error("W57 A fixture accounts missing");
    chargeAccountA = charge.id;
    apControlA = ap.accountId;
    await setSetting("accounting.ic_partner_map", { [TENANT_W57_B]: PARTNER_A_FOR_B });
    await setSetting("accounting.ic_charge_account", chargeAccountA);
    const { insertGroup, insertGroupMember } = await import(
      "../../modules/consolidation/infrastructure/consolidation.store"
    );
    const group = await insertGroup({
      name: "W57 Group",
      nameAr: "مجموعة W57",
      baseCurrency: "SAR",
      fxTranslationMethod: "CLOSING_RATE",
      createdBy: null,
    });
    await insertGroupMember({
      groupId: group.id,
      memberTenantId: TENANT_W57_A,
      ownershipPercent: "100.0000",
      createdBy: null,
    });
    await insertGroupMember({
      groupId: group.id,
      memberTenantId: TENANT_W57_B,
      ownershipPercent: "100.0000",
      createdBy: null,
    });
  });

  // Tenant B: the charge account (an income leaf) + the partner map.
  await withTenant(TENANT_W57_B, async () => {
    const { findAccountByCode, findActivePurpose } = await import(
      "../../modules/accounting/infrastructure/accounting.store"
    );
    const charge = await findAccountByCode("4100");
    const ar = await findActivePurpose("AR_CONTROL");
    if (charge === undefined || ar === undefined) throw new Error("W57 B fixture accounts missing");
    chargeAccountB = charge.id;
    arControlB = ar.accountId;
    await setSetting("accounting.ic_partner_map", { [TENANT_W57_A]: PARTNER_B_FOR_A });
    await setSetting("accounting.ic_charge_account", chargeAccountB);
  });

  const audit = new AuditService(new DrizzleAuditStore());
  service = new IntercompanyVoucherService(
    audit,
    new PostingService(audit, new PartnerSubledgerService(), new PostingBudgetGuard(audit)),
  );
});

describe("PHASE-053 W-57 — the group substrate (D-09: the counterparty resolution)", () => {
  it("refuses an ungrouped counterparty typed at the create", async () => {
    await expect(
      withTenant(TENANT_W57_A, () =>
        service.create(ACTOR, {
          counterpartyTenantId: TENANT_W57_C,
          entryDate: "2026-09-10",
          amount: "500.0000",
        }),
      ),
    ).rejects.toMatchObject({ code: "IC_COUNTERPARTY_NOT_GROUPED" });
  });
});

describe("PHASE-053 W-57 — THE SIMPLE CASE (G-70: the paired journals)", () => {
  it("create → DRAFT; the lifecycle through the gate; POST — EXACTLY TWO journals, mirrored and sign-inverted, both legs POSTED", async () => {
    const voucher = await withTenant(TENANT_W57_A, () =>
      service.create(ACTOR, {
        counterpartyTenantId: TENANT_W57_B,
        entryDate: "2026-09-10",
        amount: "500.0000",
        description: "W57 September allocation",
      }),
    );
    expect(voucher.status).toBe("DRAFT");
    expect(voucher.voucherNo).toMatch(/^ICV-2026-\d{4}$/);
    expect(voucher.currencyCode.trim()).toBe("SAR");
    expect(voucher.amount).toBe("500.0000");
    expect(voucher.amountBase).toBe("500.0000");

    const submitted = await withTenant(TENANT_W57_A, () =>
      service.submit(ACTOR, voucher.id),
    );
    expect(submitted.status).toBe("PENDING_APPROVAL");
    const approved = await withTenant(TENANT_W57_A, () =>
      service.approve(ACTOR, voucher.id, "ok"),
    );
    expect(approved.status).toBe("APPROVED");

    const posted = await withTenant(TENANT_W57_A, () => service.post(ACTOR, voucher.id));
    expect(posted.voucher.status).toBe("POSTED");
    expect(posted.legs).toHaveLength(2);

    // THE ISSUER'S LEG (tenant A — its own plane).
    const issuerLeg = posted.legs.find((leg) => leg.role === "ISSUER")!;
    expect(issuerLeg.side).toBe("IC_AP");
    expect(issuerLeg.direction).toBe("CREDIT");
    expect(issuerLeg.amount).toBe("500.0000");
    expect(issuerLeg.status).toBe("POSTED");
    expect(issuerLeg.journalEntryId).not.toBeNull();
    // THE COUNTERPARTY'S LEG (tenant B — its own plane, the mirrored
    // and SIGN-INVERTED pair).
    const counterpartyLeg = posted.legs.find((leg) => leg.role === "COUNTERPARTY")!;
    expect(counterpartyLeg.side).toBe("IC_AR");
    expect(counterpartyLeg.direction).toBe("DEBIT");
    expect(counterpartyLeg.amount).toBe("500.0000");
    expect(counterpartyLeg.status).toBe("POSTED");
    expect(counterpartyLeg.journalEntryId).not.toBeNull();
    // THE SHARED CORRELATION KEY (the pair's coordination anchor).
    expect(issuerLeg.correlationKey).toBe(counterpartyLeg.correlationKey);
    // G-70's structural face: TWO DIFFERENT journals (never one shared).
    expect(issuerLeg.journalEntryId).not.toBe(counterpartyLeg.journalEntryId);

    // THE ISSUER'S JOURNAL: DR charge / CR AP_CONTROL partner-stamped.
    const issuerLines = (
      await suClient.query(
        `SELECT l.account_id AS "accountId", l.direction, l.amount::text AS amount,
                l.partner_id AS "partnerId"
         FROM journal_lines l
         WHERE l.journal_entry_id = $1 AND l.tenant_id = $2
         ORDER BY l.direction`,
        [issuerLeg.journalEntryId, TENANT_W57_A],
      )
    ).rows;
    expect(issuerLines).toHaveLength(2);
    const issuerDebit = issuerLines.find((line) => line.direction === "DEBIT")!;
    expect(issuerDebit.accountId).toBe(chargeAccountA);
    const issuerCredit = issuerLines.find((line) => line.direction === "CREDIT")!;
    expect(issuerCredit.accountId).toBe(apControlA);
    expect(issuerCredit.partnerId).toBe(PARTNER_A_FOR_B);
    expect(issuerDebit.amount).toBe("500.0000");
    expect(issuerCredit.amount).toBe("500.0000");

    // THE COUNTERPARTY'S JOURNAL: DR AR_CONTROL partner-stamped / CR its
    // charge account — the mirrored, sign-inverted control line.
    const counterpartyLines = (
      await suClient.query(
        `SELECT l.account_id AS "accountId", l.direction, l.amount::text AS amount,
                l.partner_id AS "partnerId"
         FROM journal_lines l
         WHERE l.journal_entry_id = $1 AND l.tenant_id = $2
         ORDER BY l.direction`,
        [counterpartyLeg.journalEntryId, TENANT_W57_B],
      )
    ).rows;
    expect(counterpartyLines).toHaveLength(2);
    const counterpartyDebit = counterpartyLines.find((line) => line.direction === "DEBIT")!;
    expect(counterpartyDebit.accountId).toBe(arControlB);
    expect(counterpartyDebit.partnerId).toBe(PARTNER_B_FOR_A);
    const counterpartyCredit = counterpartyLines.find((line) => line.direction === "CREDIT")!;
    expect(counterpartyCredit.accountId).toBe(chargeAccountB);
    expect(counterpartyDebit.amount).toBe("500.0000");
    expect(counterpartyCredit.amount).toBe("500.0000");

    // EXACTLY TWO journals carry the voucher's source key across BOTH
    // tenants — one per tenant, never more.
    const journalCounts = (
      await suClient.query(
        `SELECT tenant_id AS "tenantId", COUNT(*)::int AS count
         FROM journal_entries
         WHERE source_type = 'intercompany_voucher' AND source_id = $1
         GROUP BY tenant_id`,
        [voucher.id],
      )
    ).rows;
    expect(journalCounts).toHaveLength(2);
    expect(journalCounts.every((row) => row.count === 1)).toBe(true);
  });

  it("the re-post after POSTED refuses typed (the CAS's zero-rows face)", async () => {
    const vouchers = await withTenant(TENANT_W57_A, () =>
      service.list({ status: "POSTED" }),
    );
    const posted = vouchers[0]!;
    await expect(
      withTenant(TENANT_W57_A, () => service.post(ACTOR, posted.id)),
    ).rejects.toMatchObject({ code: "IC_VOUCHER_STATE_INVALID" });
  });
});

describe("PHASE-053 W-57 — THE CROSS-TENANT ATTACK (the dedicated arm — zero cross-tenant session writes)", () => {
  it("the issuer's session CANNOT write the counterparty's leg row (RLS refuses) and CANNOT read it (zero rows)", async () => {
    const voucher = (
      await withTenant(TENANT_W57_A, () => service.list({ status: "POSTED" }))
    )[0]!;
    const correlationKey = voucher.correlationKey;

    // THE READ FACE: the issuer's session sees ONLY its own leg.
    const visibleLegs = await withTenant(TENANT_W57_A, () =>
      icStore.listLegsByCorrelation(correlationKey),
    );
    expect(visibleLegs).toHaveLength(1);
    expect(visibleLegs[0]!.role).toBe("ISSUER");

    // THE WRITE FACE: the issuer's session attempts the counterparty's
    // leg row directly — the RLS WITH CHECK refuses (the tenant GUC is
    // the issuer's; the counterparty's plane is invisible by
    // construction).
    await expect(
      withTenant(TENANT_W57_A, async () => {
        const { requireTenantContext } = await import("../../infra/db/tenant-context");
        const tx = requireTenantContext().tx;
        if (tx === undefined) throw new Error("attack arm requires the ambient scope");
        await tx.execute(
          (await import("drizzle-orm")).sql`
            INSERT INTO intercompany_voucher_legs
              (id, tenant_id, correlation_key, voucher_id, role, side,
               amount, amount_base, direction, status, journal_entry_id)
            VALUES (${generateUuidV7()}, ${TENANT_W57_B}::uuid, ${correlationKey},
                    ${voucher.id}::uuid, 'COUNTERPARTY', 'IC_AR',
                    '1.0000', '1.0000', 'DEBIT', 'PENDING', NULL)
          `,
        );
      }),
    ).rejects.toSatisfy((error: unknown) => {
      const text = `${(error as { message?: string }).message ?? ""} ${
        (error as { cause?: { message?: string } }).cause?.message ?? ""
      } ${(error as { cause?: { code?: string } }).cause?.code ?? ""}`;
      return /row-level security|42501/i.test(text);
    });

    // THE VOUCHER REGISTER'S FACE: the issuer's session cannot seed a
    // register row in the counterparty's plane either.
    await expect(
      withTenant(TENANT_W57_A, async () => {
        const { requireTenantContext } = await import("../../infra/db/tenant-context");
        const tx = requireTenantContext().tx;
        if (tx === undefined) throw new Error("attack arm requires the ambient scope");
        await tx.execute(
          (await import("drizzle-orm")).sql`
            INSERT INTO intercompany_vouchers
              (id, tenant_id, voucher_no, counterparty_tenant_id, correlation_key,
               entry_date, fiscal_period_id, currency_code, exchange_rate,
               amount, amount_base, status)
            VALUES (${generateUuidV7()}, ${TENANT_W57_B}::uuid, 'ICV-ATTACK-1',
                    ${TENANT_W57_A}::uuid, ${generateUuidV7()},
                    '2026-09-10', ${voucher.fiscalPeriodId}::uuid, 'SAR', '1',
                    '1.0000', '1.0000', 'DRAFT')
          `,
        );
      }),
    ).rejects.toSatisfy((error: unknown) => {
      const text = `${(error as { message?: string }).message ?? ""} ${
        (error as { cause?: { message?: string } }).cause?.message ?? ""
      } ${(error as { cause?: { code?: string } }).cause?.code ?? ""}`;
      return /row-level security|42501/i.test(text);
    });

    // ZERO RESIDUE: exactly one leg per tenant for the pair (the attack
    // landed nothing).
    const legs = (
      await suClient.query(
        `SELECT tenant_id AS "tenantId", role, COUNT(*)::int AS count
         FROM intercompany_voucher_legs
         WHERE correlation_key = $1
         GROUP BY tenant_id, role`,
        [correlationKey],
      )
    ).rows;
    expect(legs).toHaveLength(2);
    expect(legs.every((row) => row.count === 1)).toBe(true);
  });
});

describe("PHASE-053 W-57 — THE PAIR ATOMICITY (one leg never orphans)", () => {
  it("a counterparty-side failure rolls the WHOLE pair back typed — the voucher stays APPROVED, zero journals in either tenant", async () => {
    // The counterparty's partner map is cleared — its leg cannot resolve
    // (the fail-closed typed refusal), so the pair must refuse ENTIRELY.
    await suClient.query(
      `UPDATE tenant_settings SET value = '{}'::jsonb
       WHERE tenant_id = $1 AND key = 'accounting.ic_partner_map'`,
      [TENANT_W57_B],
    );
    const voucher = await withTenant(TENANT_W57_A, () =>
      service.create(ACTOR, {
        counterpartyTenantId: TENANT_W57_B,
        entryDate: "2026-09-20",
        amount: "800.0000",
      }),
    );
    await withTenant(TENANT_W57_A, () => service.submit(ACTOR, voucher.id));
    await withTenant(TENANT_W57_A, () => service.approve(ACTOR, voucher.id, null));

    await expect(
      withTenant(TENANT_W57_A, () => service.post(ACTOR, voucher.id)),
    ).rejects.toMatchObject({ code: "IC_PARTNER_UNMAPPED" });

    // ZERO RESIDUE: the voucher is STILL APPROVED (the CAS rolled back),
    // no journal landed in EITHER tenant, no leg rows exist.
    const after = await withTenant(TENANT_W57_A, () => service.get(voucher.id));
    expect(after.voucher.status).toBe("APPROVED");
    expect(after.legs).toHaveLength(0);
    const journals = (
      await suClient.query(
        `SELECT COUNT(*)::int AS count FROM journal_entries
         WHERE source_type = 'intercompany_voucher' AND source_id = $1`,
        [voucher.id],
      )
    ).rows;
    expect(journals[0]!.count).toBe(0);
    const legs = (
      await suClient.query(
        `SELECT COUNT(*)::int AS count FROM intercompany_voucher_legs
         WHERE correlation_key = $1`,
        [voucher.correlationKey],
      )
    ).rows;
    expect(legs[0]!.count).toBe(0);

    // The map restored — the pair now posts (the recovery's own proof).
    await suClient.query(
      `UPDATE tenant_settings
       SET value = $1::jsonb
       WHERE tenant_id = $2 AND key = 'accounting.ic_partner_map'`,
      [JSON.stringify({ [TENANT_W57_A]: PARTNER_B_FOR_A }), TENANT_W57_B],
    );
    const posted = await withTenant(TENANT_W57_A, () => service.post(ACTOR, voucher.id));
    expect(posted.voucher.status).toBe("POSTED");
    expect(posted.legs).toHaveLength(2);
  });
});

describe("PHASE-053 W-57 — THE REFUSALS (the state machine + the tenant DATA)", () => {
  it("refuses the post before the approval typed (the state machine's floor)", async () => {
    const voucher = await withTenant(TENANT_W57_A, () =>
      service.create(ACTOR, {
        counterpartyTenantId: TENANT_W57_B,
        entryDate: "2026-09-25",
        amount: "100.0000",
      }),
    );
    await expect(
      withTenant(TENANT_W57_A, () => service.post(ACTOR, voucher.id)),
    ).rejects.toMatchObject({ code: "IC_VOUCHER_STATE_INVALID" });
  });

  it("refuses an unmapped charge account typed (the fail-closed tenant DATA)", async () => {
    await suClient.query(
      `UPDATE tenant_settings SET value = '""'::jsonb
       WHERE tenant_id = $1 AND key = 'accounting.ic_charge_account'`,
      [TENANT_W57_B],
    );
    const voucher = await withTenant(TENANT_W57_A, () =>
      service.create(ACTOR, {
        counterpartyTenantId: TENANT_W57_B,
        entryDate: "2026-09-26",
        amount: "120.0000",
      }),
    );
    await withTenant(TENANT_W57_A, () => service.submit(ACTOR, voucher.id));
    await withTenant(TENANT_W57_A, () => service.approve(ACTOR, voucher.id, null));
    await expect(
      withTenant(TENANT_W57_A, () => service.post(ACTOR, voucher.id)),
    ).rejects.toMatchObject({ code: "IC_CHARGE_ACCOUNT_UNMAPPED" });
    // Restore for later waves.
    await suClient.query(
      `UPDATE tenant_settings
       SET value = $1::jsonb
       WHERE tenant_id = $2 AND key = 'accounting.ic_charge_account'`,
      [JSON.stringify(chargeAccountB), TENANT_W57_B],
    );
  });

  it("refuses a foreign voucher id typed (the A7-parity 404)", async () => {
    await expect(
      withTenant(TENANT_W57_B, () =>
        service.get("eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee"),
      ),
    ).rejects.toMatchObject({ code: "IC_VOUCHER_NOT_FOUND" });
    // The counterparty's own plane sees the ISSUER's register as foreign
    // too (RLS): the voucher register is the issuer's coordination
    // record — its counterparty face is its own leg (the W-63 inbox).
    const vouchersInB = await withTenant(TENANT_W57_B, () => service.list());
    expect(vouchersInB).toHaveLength(0);
  });
});
