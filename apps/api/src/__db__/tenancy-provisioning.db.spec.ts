import { randomInt } from "node:crypto";

import { beforeAll, describe, expect, it } from "vitest";

import { ensureTestDb, superuserClient } from "./test-db";
import { RegistrationService } from "../modules/tenancy/application/registration-service";
import { OnboardingService } from "../modules/tenancy/application/onboarding-service";
import { EmailAlreadyRegisteredError, InvalidRegistrationInputError } from "../modules/tenancy/domain/tenancy-errors";
import { PasswordService } from "../modules/identity/api/identity";
import { AuditService } from "../modules/audit/api/audit";
import { DrizzleAuditStore } from "../modules/audit/infrastructure/drizzle-audit.store";
import { withTenant } from "../infra/db/tenant-context";

/**
 * PHASE-004 T4/T5 evidence — registration + onboarding on real PG16:
 * - acceptance 1: registration creates tenant + owner user + owner
 *   membership + trial subscription + materialized entitlements + audit
 *   events atomically (row-level SQL proof of the exact set);
 * - duplicate owner email → 409 EmailAlreadyRegisteredError and NO
 *   partial state (no tenant row, no user row);
 * - invalid country/currency/template/tax inputs → 422 shapes;
 * - acceptance 2: provisionWorkspace instantiates the CoA template (54
 *   accounts, 31 1:1 purpose markers), the system role templates, the
 *   numbering/fiscal/jurisdiction settings — and a re-run surfaces a
 *   created=0 diff with ZERO duplicates.
 */

const audit = new AuditService(new DrizzleAuditStore());
const passwords = new PasswordService();
const email = { enqueue: async () => undefined } as unknown as ConstructorParameters<typeof RegistrationService>[2];

let registration: RegistrationService;
let onboarding: OnboardingService;

const OWNER_PASSWORD = "an-extremely-strong-passphrase-1";

function makeRegistration(): RegistrationService {
  const service = new RegistrationService(passwords, audit, email as never);
  return service;
}

beforeAll(() => {
  ensureTestDb();
  registration = makeRegistration();
  onboarding = new OnboardingService(audit);
});

async function countRows(sql: string, params: unknown[]): Promise<number> {
  const su = await superuserClient();
  const result = await su.query<{ n: number }>(`SELECT count(*)::int AS n FROM (${sql}) q`, params);
  await su.end();
  return result.rows[0]?.n ?? 0;
}

describe("public registration (acceptance 1)", () => {
  it("creates tenant + owner + membership + trial subscription + entitlements + audit, atomically", async () => {
    const result = await registration.register({
      businessName: "Provisioned Trading Co",
      businessNameAr: "شركة التوريدات التجارية",
      countryCode: "SA",
      baseCurrency: "SAR",
      industryTemplateKey: "industry.retail",
      taxRegistrationStatus: "REGISTERED",
      taxRegistrationNumber: "3001234567890003",
      ownerEmail: `owner-${Date.now()}@provision.test`,
      ownerFullName: "Owner One",
      ownerPassword: OWNER_PASSWORD,
      ip: `10.0.${randomInt(1, 250)}.1`,
    });

    // tenant profile per TABLES §tenants
    const tenants = await countRows(
      `SELECT 1 FROM tenants WHERE id = $1 AND status = 'ACTIVE'
         AND base_currency = 'SAR' AND country_code = 'SA'
         AND timezone = 'Asia/Riyadh' AND industry_template_key = 'industry.retail'`,
      [result.tenantId],
    );
    expect(tenants).toBe(1);

    // owner membership on the instantiated owner role
    const memberships = await countRows(
      `SELECT 1 FROM memberships m JOIN roles r ON r.id = m.role_id
        WHERE m.tenant_id = $1 AND m.user_id = $2 AND m.status = 'ACTIVE'
          AND r.key = 'owner' AND r.tenant_id = $1 AND r.is_system = false`,
      [result.tenantId, result.ownerUserId],
    );
    expect(memberships).toBe(1);

    // trial subscription (business plan; PHASE-014 model: status TRIAL +
    // trial_ends_at + the billing event) + full materialized entitlements
    const subscriptions = await countRows(
      `SELECT 1 FROM subscriptions s JOIN plans p ON p.id = s.plan_id
        WHERE s.tenant_id = $1 AND p.key = 'business' AND s.status = 'TRIAL'
          AND s.trial_ends_at IS NOT NULL`,
      [result.tenantId],
    );
    expect(subscriptions).toBe(1);
    const businessPlanKeys = await countRows(
      `SELECT 1 FROM plans WHERE key = 'business' AND cardinality(feature_keys) > 70`,
      [],
    );
    expect(businessPlanKeys).toBe(1);
    const entitlementCount = await countRows(
      `SELECT 1 FROM entitlements e
         WHERE e.tenant_id = $1 AND e.source = 'TRIAL'
           AND (SELECT cardinality(p.feature_keys) FROM plans p
                 JOIN subscriptions s ON s.plan_id = p.id
                  AND s.tenant_id = e.tenant_id AND s.status = 'TRIAL')
               = (SELECT count(*) FROM entitlements e2
                   WHERE e2.tenant_id = e.tenant_id AND e2.source = 'TRIAL')`,
      [result.tenantId],
    );
    expect(entitlementCount).toBeGreaterThan(70);

    // registration settings defaults incl. provisional tax keys
    const settings = await countRows(
      `SELECT 1 FROM tenant_settings
        WHERE tenant_id = $1 AND key = 'tax.registration.status' AND value = '"REGISTERED"'`,
      [result.tenantId],
    );
    expect(settings).toBe(1);

    // dual audit trail: platform row (tenant_id NULL) + tenant rows
    const platformRow = await countRows(
      `SELECT 1 FROM audit_events
        WHERE tenant_id IS NULL AND action = 'tenant.created' AND entity_id = $1
          AND via_platform_admin = true`,
      [result.tenantId],
    );
    expect(platformRow).toBe(1);
    const tenantRow = await countRows(
      `SELECT 1 FROM audit_events
        WHERE tenant_id = $1 AND action IN ('tenant.created', 'membership.created',
                                            'plan.assigned', 'entitlements.materialized',
                                            'settings.initialized')`,
      [result.tenantId],
    );
    expect(tenantRow).toBe(5);
  });

  it("duplicate owner email → 409 shape and zero partial state", async () => {
    const emailTaken = `dupe-${Date.now()}@provision.test`;
    const first = await registration.register({
      businessName: "First",
      businessNameAr: null,
      countryCode: "YE",
      baseCurrency: "YER",
      industryTemplateKey: "industry.retail",
      taxRegistrationStatus: "NOT_REGISTERED",
      taxRegistrationNumber: null,
      ownerEmail: emailTaken,
      ownerFullName: "First Owner",
      ownerPassword: OWNER_PASSWORD,
      ip: `10.1.${randomInt(1, 250)}.2`,
    });
    const tenantsBefore = await countRows(`SELECT 1 FROM tenants`, []);
    await expect(
      registration.register({
        businessName: "Second",
        businessNameAr: null,
        countryCode: "YE",
        baseCurrency: "YER",
        industryTemplateKey: "industry.retail",
        taxRegistrationStatus: "NOT_REGISTERED",
        taxRegistrationNumber: null,
        ownerEmail: emailTaken,
        ownerFullName: "Second Owner",
        ownerPassword: OWNER_PASSWORD,
        ip: `10.1.${randomInt(1, 250)}.3`,
      }),
    ).rejects.toBeInstanceOf(EmailAlreadyRegisteredError);
    const tenantsAfter = await countRows(`SELECT 1 FROM tenants`, []);
    expect(tenantsAfter).toBe(tenantsBefore);
    // the first tenant is untouched by the failed attempt
    const ownerRoles = await countRows(
      `SELECT 1 FROM memberships WHERE tenant_id = $1`,
      [first.tenantId],
    );
    expect(ownerRoles).toBe(1);
  });

  it("invalid inputs → typed 422 shapes (country/currency/template/tax)", async () => {
    const base = {
      businessName: "Invalid Co",
      businessNameAr: null,
      ownerEmail: `bad-${Date.now()}@provision.test`,
      ownerFullName: "Bad Owner",
      ownerPassword: OWNER_PASSWORD,
      ip: `10.2.${randomInt(1, 250)}.4`,
    };
    await expect(
      registration.register({
        ...base,
        countryCode: "XX",
        baseCurrency: "SAR",
        industryTemplateKey: "industry.retail",
        taxRegistrationStatus: "NOT_REGISTERED",
        taxRegistrationNumber: null,
      }),
    ).rejects.toBeInstanceOf(InvalidRegistrationInputError);
    await expect(
      registration.register({
        ...base,
        countryCode: "SA",
        baseCurrency: "YER", // must match the country's seeded currency
        industryTemplateKey: "industry.retail",
        taxRegistrationStatus: "NOT_REGISTERED",
        taxRegistrationNumber: null,
      }),
    ).rejects.toBeInstanceOf(InvalidRegistrationInputError);
    await expect(
      registration.register({
        ...base,
        countryCode: "SA",
        baseCurrency: "SAR",
        industryTemplateKey: "industry.does_not_exist",
        taxRegistrationStatus: "NOT_REGISTERED",
        taxRegistrationNumber: null,
      }),
    ).rejects.toBeInstanceOf(InvalidRegistrationInputError);
    await expect(
      registration.register({
        ...base,
        countryCode: "SA",
        baseCurrency: "SAR",
        industryTemplateKey: "industry.retail",
        taxRegistrationStatus: "REGISTERED",
        taxRegistrationNumber: null, // required while REGISTERED
      }),
    ).rejects.toBeInstanceOf(InvalidRegistrationInputError);
  });
});

describe("provisionWorkspace (acceptance 2)", () => {
  const OWNER_PASSWORD2 = "an-extremely-strong-passphrase-2";

  it("instantiates CoA (64 accounts, 41 markers) + 8 system roles + defaults — idempotently", async () => {
    const created = await registration.register({
      businessName: "Onboard Co",
      businessNameAr: "شركة التهيئة",
      countryCode: "SA",
      baseCurrency: "SAR",
      industryTemplateKey: "industry.grocery",
      taxRegistrationStatus: "NOT_REGISTERED",
      taxRegistrationNumber: null,
      ownerEmail: `onboard-${Date.now()}@provision.test`,
      ownerFullName: "Onboarding Owner",
      ownerPassword: OWNER_PASSWORD2,
      ip: `10.3.${randomInt(1, 250)}.5`,
    });

    const first = await withTenant(created.tenantId, async () =>
      onboarding.provision(created.ownerUserId, { fiscalCalendarStartMonth: 4 }),
    );
    expect(first.accounts.created).toBe(103); // PHASE-066 (W-294 — T-13, dated 2026-12-19): +2 — the 0259 ECL purpose pair (1196 ECL_ALLOWANCE · 5950 ECL_EXPENSE — the IFRS 9 charge/release journal legs, the 0258 precedent; the ECL registers themselves landed at the W-286 foundation's 0252) — re-anchored with a LIVE tenancy run in THIS increment (the honest chain: 101 + 2 = 103) // PHASE-066 (W-292 — T-07, dated 2026-12-19): +2 — the 0258 provision purpose pair (2192 PROVISION_LIABILITY · 5940 PROVISION_EXPENSE — the IAS 37 addition/use/release journal legs, the 0254/0255/0256 precedent) + **THE W-289/W-290 LAG CATCH** (the live tenancy run's own proof at THIS wave: the tenancy pin pair never carried the W-289 +3 [the 0255 HFS/IP trio 1215 HFS_VALUATION_ADJUSTMENT · 4210 RENTAL_INCOME · 5920 HFS_WRITE_DOWN_LOSS — the W-289 wave's DB window never ran the tenancy pair] and the W-290 re-anchor computed off that stale base without a live run; the honest chain: 94 [the W-288 DB-proven base] + 3 [W-289] + 2 [W-290's 0256 pair] + 2 [W-292's 0258 pair] = 101, caught live, repaired in THIS increment — the W-170 pin-site-lag class re-proven at the claim site) // PHASE-066 (W-290 — T-05, dated 2026-12-19): +2 accounts + 2 purposes — the 0256 impairment purpose pair (1225 ACCUMULATED_IMPAIRMENT · 5930 IMPAIRMENT_LOSS — the IAS 36 loss/reversal journal legs, the 0254/0255 precedent) // PHASE-066 (W-288 — T-03, dated 2026-12-18): +3 accounts + 3 purposes — the 0254 government-grant purpose trio (1185 GRANT_RECEIVABLE · 2191 GRANT_DEFERRED_INCOME · 4940 GRANT_INCOME — the IAS 20 grant journal legs' own purpose family, the 0207 rebate-pair precedent; the pin-site law honored in THIS increment) // PHASE-061 (W-193 — dated 2026-12-12): +4 accounts — the 0212 loyalty pair (2197 LOYALTY_POINTS_LIABILITY · 5256 LOYALTY_EXPENSE) + the 0213 gift-card pair (2198 GIFT_CARD_LIABILITY · 4930 GIFT_CARD_BREAKAGE — the honest catch: the first draft's 4910 collided with the 0037 ASSET_DISPOSAL_GAIN marker and its ON CONFLICT DO UPDATE would have overwritten a delivered row; re-bound to the free 4930, self-caught at the first DB run, repaired in the same increment); // PHASE-060 (W-179/W-184 — dated 2026-12-12): +3 accounts + 3 purposes — the 0207 rebate pair (2195 REBATE_ACCRUAL · 5255 REBATE_EXPENSE — golden G-75's own legs) + the 0210 transit marker (2196 DROP_SHIP_TRANSIT — golden G-76's own credit leg); the W-189 gates wave's own catch of these pins' lag (the W-170 pin-site-lag class), fixed at the claim site; // PHASE-054 (W-68, dated 2026-12-03): +2 accounts + 2 purposes — the 0153 template markers instantiate the G-71 purpose pair (2155 TAX_PROVISION_LIABILITY · 5970 TAX_PROVISION_EXPENSE) — the W-81 closure sweep's honest catch of these pins' lag, fixed at the claim site; 65 + the four PHASE-042 markers (0065/0066: 5125/5430/5990/5995) + the four PHASE-044 markers (0067 §10: 4895 · 0070 §8: 1290/2135/4990) + the three PHASE-043 tolling markers (0077 §6: 1420/2136/5126) + the three PHASE-049 CMMS markers (0108 §4: 5310 MAINTENANCE_EXPENSE · 2138 LABOR_CLEARING · 2137 EXTERNAL_ACCRUAL) + the one PHASE-050 QMS marker (0116 §11: 5320 QUALITY_EXPENSE — D-06's own dependency; G-62 rides the EXISTING INVENTORY_SHRINKAGE pair and G-63's credit leg the EXISTING EXTERNAL_ACCRUAL, no new markers for either)
    expect(first.accounts.existing).toBe(0);
    expect(first.purposes.created).toBe(80); // PHASE-066 (W-294 — T-13, dated 2026-12-19): +2 — the 0259 ECL purpose pair (ECL_ALLOWANCE · ECL_EXPENSE — the G-84 charge/release journal legs, the 0258 precedent) — re-anchored with a LIVE tenancy run in THIS increment (the honest chain: 78 + 2 = 80) // PHASE-066 (W-292 — T-07, dated 2026-12-19): +2 — the 0258 provision purpose pair (2192 PROVISION_LIABILITY · 5940 PROVISION_EXPENSE) + **THE W-289/W-290 LAG CATCH** (the purposes twin of the accounts catch above: the W-289 +3 [the 0255 HFS/IP purpose trio HFS_VALUATION_ADJUSTMENT · RENTAL_INCOME · HFS_WRITE_DOWN_LOSS] never landed on this site and the W-290 re-anchor computed off the stale base; the honest chain: 71 [the W-288 DB-proven base] + 3 + 2 + 2 = 78, caught live at THIS wave's tenancy run, repaired in the same increment) // PHASE-066 (W-290 — T-05, dated 2026-12-19): +2 purposes — the 0256 impairment purpose pair (1225 ACCUMULATED_IMPAIRMENT · 5930 IMPAIRMENT_LOSS) // PHASE-066 (W-288 — T-03, dated 2026-12-18): +3 purposes — the 0254 government-grant purpose trio (GRANT_RECEIVABLE · GRANT_DEFERRED_INCOME · GRANT_INCOME — the 0207 rebate-pair precedent) // PHASE-061 (W-193): +4 purposes — LOYALTY_POINTS_LIABILITY · LOYALTY_EXPENSE · GIFT_CARD_LIABILITY · GIFT_CARD_BREAKAGE; // PHASE-060 (W-179/W-184): +3 purposes — REBATE_ACCRUAL · REBATE_EXPENSE · DROP_SHIP_TRANSIT; // PHASE-054 (W-68): the 0153 marker pair +2 (the W-81 closure sweep's catch, fixed at the claim site); 41 + CONSOLIDATION_ADJUSTMENT (0041) + the four PHASE-042 purposes + the four PHASE-044 purposes (DEPOSIT_FORFEITURE · QUARANTINE_INVENTORY · CONSIGNATION_PAYABLE · TRANSFER_PRICING_ADJUSTMENT) + the three PHASE-043 tolling purposes (0077 §6: TOLLING_MATERIALS · TOLLING_CONVERSION_PAYABLE · TOLLING_YIELD_LOSS) + the three PHASE-049 CMMS purposes (0108 §4: MAINTENANCE_EXPENSE · LABOR_CLEARING · EXTERNAL_ACCRUAL) + the one PHASE-050 QMS purpose (0116 §11: QUALITY_EXPENSE)
    // owner was cloned at registration → 8 system-role clones here (owner
    // already exists: created 7, existing 1? — the registration clones
    // 'owner'; provision clones the remaining 8 keys incl. owner as skip).
    expect(first.roles.created.sort()).toEqual([
      "accountant",
      "cashier",
      "payroll_officer",
      "purchasing",
      "sales",
      "viewer",
      "warehouse",
    ]);
    expect(first.roles.existing).toEqual(["owner"]);

    // the SA/SAR workspace spot checks (acceptance 2): template accounts
    // carry bilingual names; purposes resolve 1:1.
    const su = await superuserClient();
    const accounts = await su.query<{ code: string; name_ar: string; is_postable: boolean }>(
      `SELECT code, name_ar, is_postable FROM accounts WHERE tenant_id = $1 ORDER BY code`,
      [created.tenantId],
    );
    await su.end();
    expect(accounts.rows).toHaveLength(103); // PHASE-066 (W-294 — T-13, dated 2026-12-19): +2 — the 0259 ECL purpose pair (1196 ECL_ALLOWANCE · 5950 ECL_EXPENSE) — **THE RAW-BOARD CATCH**: the wave's first pin-site sweep re-anchored the diff.* pins but MISSED this raw board-length site; the LIVE tenancy-provisioning run caught it (expected 101, got 103), repaired in THIS increment — the W-170 pin-site-lag class, re-proven at the claim site // PHASE-066 (W-292 — T-07, dated 2026-12-19): +2 — the 0258 provision purpose pair (2192 · 5940) + **THE W-289/W-290 LAG CATCH** (the live tenancy run's proof: this site never carried the W-289 +3 [the 0255 HFS/IP trio 1215 · 4210 · 5920 — the W-289 wave's DB window never ran the tenancy pair] and the prior draft's own repair arithmetic missed it too [94 → 96 → 98, three short]; the honest chain: 94 [the W-288 DB-proven base] + 3 + 2 + 2 = 101, caught live, repaired in THIS increment — the W-170 pin-site-lag class) // PHASE-066 (W-290): +2 — the 0256 impairment pair (1225 · 5930) // PHASE-066 (W-288): +3 — the 0254 grant trio (1185 · 2191 · 4940) // PHASE-061 (W-193): +4 accounts — 2197/5256 loyalty + 2198/4930 gift-card (4910 collided with 0037 ASSET_DISPOSAL_GAIN, re-bound to the free 4930 — self-caught at this wave's first DB run); // PHASE-060 (W-179/W-184 — dated 2026-12-12): +3 accounts + 3 purposes — the 0207 rebate pair (2195 REBATE_ACCRUAL · 5255 REBATE_EXPENSE — golden G-75's own legs) + the 0210 transit marker (2196 DROP_SHIP_TRANSIT — golden G-76's own credit leg); the W-189 gates wave's own catch of these pins' lag (the W-170 pin-site-lag class), fixed at the claim site; // PHASE-054 (W-68, dated 2026-12-03): +2 — the 0153 template markers instantiate the G-71 purpose pair (2155 TAX_PROVISION_LIABILITY · 5970 TAX_PROVISION_EXPENSE — the W-81 closure sweep's honest catch of this pin's lag, fixed at the claim site); 42 + 1151 + 2150/5250 (0024/0025) + 1160/5120/5400/5410/5420 (0026; 0027 adds no account row — the 2130 template row is UPDATED in place) + 1220/3210/4910/5910 (0037 fixed assets; the 1210/5300 template rows are UPDATED in place) + 1170/2160/4920/5260 (0038 notes/installments — 1160/2150 were TAKEN by 0026 WIP + 0025 COMMISSION_ACCRUAL; the first draft collided and this counter caught it) + 2170/2180/2190/5270/5280/5295 (0040 payroll — 2160/5260/5250/5290 all TAKEN, hence the 5295 half-step; verified free across the chain) + 3220 (0041 consolidation — the CONSOLIDATION_ADJUSTMENT equity leaf; a PRE-EXISTING 034-tree drift: the restored-lineage migration added the account but this pin stayed 64, and the PHASE-035 evidence run covered only its spec subset — repaired in PHASE-036 as a recorded gate repair) + 5125/5430/5990/5995 (0065/0066 PHASE-042: REWORK_EXPENSE + DOWNTIME_EXPENSE + PURCHASE_PRICE_VARIANCE + STANDARD_REVALUATION — the 0026 additive-marker pattern) + 4895/1290/2135/4990 (0067 §10 + 0070 §8 PHASE-044: DEPOSIT_FORFEITURE + QUARANTINE_INVENTORY + CONSIGNATION_PAYABLE + TRANSFER_PRICING_ADJUSTMENT) + 1420/2136/5126 (0077 §6 PHASE-043: TOLLING_MATERIALS + TOLLING_CONVERSION_PAYABLE + TOLLING_YIELD_LOSS) + 5310/2138/2137 (0108 §4 PHASE-049: MAINTENANCE_EXPENSE + LABOR_CLEARING + EXTERNAL_ACCRUAL — the CMMS G-59/G-61 purposes; 2135/2136 were TAKEN by consignment/tolling, hence the 2137/2138 pair — verified free across the chain) + 5320 (0116 §11 PHASE-050: QUALITY_EXPENSE — the QMS G-63 purpose; verified free across the chain) + 1180/2145 (0122 §8 PHASE-051: LC_MARGIN_DEPOSIT — the G-64 margin deposit asset under 1150 · CUSTOMS_DUTY_PAYABLE — the G-65/G-66 customs duty liability under 2100; both verified free across the chain)
    expect(accounts.rows.find((row) => row.code === "1000")?.name_ar).toBe("الأصول");
    expect(accounts.rows.find((row) => row.code === "1111")?.is_postable).toBe(true);
    expect(accounts.rows.find((row) => row.code === "1000")?.is_postable).toBe(false);

    // re-run: zero duplicates, diff surfaced
    const second = await withTenant(created.tenantId, async () =>
      onboarding.provision(created.ownerUserId, {}),
    );
    expect(second.accounts.created).toBe(0);
    expect(second.accounts.existing).toBe(103); // PHASE-066 (W-294): the 0259 ECL pair rides the same idempotent re-run (the pins above) // PHASE-066 (W-292): the 0258 provision pair + the W-289/W-290 lag catch (the accounts pin above) ride the same idempotent re-run // PHASE-066 (W-290): the 0256 impairment pair rides the same idempotent re-run // PHASE-066 (W-288): the 0254 grant trio rides the same idempotent re-run // PHASE-061 (W-193): 87 → 91 (the four 0212/0213 markers); // the PHASE-042/043/044/049/050/051/054 markers above — idempotent re-run (the 054 0153 marker pair +2, the W-81 closure sweep's catch)
    expect(second.purposes.created).toBe(0);
    expect(second.purposes.existing).toBe(80); // PHASE-066 (W-294): the 0259 ECL pair rides the same idempotent re-run (the pins above) // PHASE-066 (W-292): the 0258 provision pair + the W-289/W-290 lag catch (the purposes pin above) ride the same idempotent re-run // PHASE-066 (W-290): the 0256 impairment pair rides the same idempotent re-run // PHASE-066 (W-288): the 0254 grant trio rides the same idempotent re-run // PHASE-061 (W-193): 64 → 68 (the four 0212/0213 purpose markers); // the 054 0153 marker pair +2 (the W-81 closure sweep's catch)
    expect(second.roles.created).toEqual([]);

    // still exactly 64 accounts / 41 active purposes / 9 roles after 0040
    // (54/31 after 0037; +4/+4 from the 027 CoA rows — 1170/2160/4920/5260;
    // the first draft collided with 0026 WIP 1160 + 0025 COMMISSION_ACCRUAL
    // 2150 — caught by THIS counter, codes moved to 1170/2160)
    // (the 1160/5120/5410/5420 markers + the 5400 group from 0026 — the
    // group row carries no purpose_key; 0027 UPDATEs the 2130 template row
    // in place to the DEFERRED_REVENUE marker, +1 purpose, no new account;
    // 0037 adds the 1220/3210/4910/5910 rows + the 1210/5300 in-place
    // purpose UPDATEs + four more purpose markers — fixed assets)
    const after = await superuserClient();
    const counts = await after.query<{
      accounts: number;
      purposes: number;
      roles: number;
    }>(
      `SELECT
         (SELECT count(*) FROM accounts WHERE tenant_id = $1)::int AS accounts,
         (SELECT count(*) FROM account_purposes WHERE tenant_id = $1 AND active_to IS NULL)::int AS purposes,
         (SELECT count(*) FROM roles WHERE tenant_id = $1 AND is_system = false)::int AS roles`,
      [created.tenantId],
    );
    await after.end();
    // 8 tenant roles: owner (registration) + the 7 business templates —
    // platform_admin is platform staff only, never a tenant role (§2).
    expect(counts.rows[0]).toEqual({ accounts: 103, purposes: 80, roles: 8 }); // PHASE-066 (W-294 — T-13, dated 2026-12-19): +2 accounts + 2 purposes — the 0259 ECL purpose pair (1196 ECL_ALLOWANCE · 5950 ECL_EXPENSE) — **THE SECOND RAW-COUNT CATCH** of the wave's pin-site sweep misses (the deep-equal counts twin of the raw-board catch above; both caught LIVE by the tenancy run, both repaired in THIS increment — the W-170 pin-site-lag class, now swept site-by-site across the whole file) // PHASE-066 (W-292 — T-07, dated 2026-12-19): +2 accounts + 2 purposes — the 0258 provision purpose pair (2192 PROVISION_LIABILITY · 5940 PROVISION_EXPENSE — the IAS 37 addition/use/release journal legs, the 0254/0255/0256 precedent) + THE W-289/W-290 LAG CATCH (the +3 the 0255 HFS/IP trio [1215 · 4210 · 5920 accounts + HFS_VALUATION_ADJUSTMENT · RENTAL_INCOME · HFS_WRITE_DOWN_LOSS purposes] was owed since W-289 but never re-anchored on this site [the W-289 wave's DB window never ran the tenancy pair]; the honest chain: 94/71 [W-288's DB-proven base] → 97/74 [W-289, owed] → 99/76 [W-290's 0256 pair] → 101/78 [W-292's 0258 pair], caught live at THIS wave's tenancy run, repaired in the same increment — the W-170 pin-site-lag class) // PHASE-066 (W-290 — T-05, dated 2026-12-19): +2 accounts + 2 purposes — the 0256 impairment purpose pair (1225 ACCUMULATED_IMPAIRMENT · 5930 IMPAIRMENT_LOSS) // PHASE-066 (W-288 — T-03, dated 2026-12-18): +3 accounts + 3 purposes — the 0254 government-grant purpose trio (1185 · 2191 · 4940) // PHASE-061 (W-193 — dated 2026-12-12): +4 accounts + 4 purposes — the 0212 loyalty pair (2197 LOYALTY_POINTS_LIABILITY · 5256 LOYALTY_EXPENSE — golden G-77's own legs) + the 0213 gift-card pair (2198 GIFT_CARD_LIABILITY · 4910 GIFT_CARD_BREAKAGE — golden G-78's register + INV-044's expiry recognition leg); // PHASE-060 (W-179/W-184 — dated 2026-12-12): +3 accounts + 3 purposes — the 0207 rebate pair (2195 REBATE_ACCRUAL · 5255 REBATE_EXPENSE — golden G-75's own legs) + the 0210 transit marker (2196 DROP_SHIP_TRANSIT — golden G-76's own credit leg); the W-189 gates wave's own catch of these pins' lag (the W-170 pin-site-lag class), fixed at the claim site; // PHASE-054 (W-68): the 0153 marker pair +2/+2 (the W-81 closure sweep's catch, fixed at the claim site) // 64/41 + the 0041 consolidation pair + the four PHASE-042 markers (0065/0066) + the four PHASE-044 markers (0067 §10: 4895 · 0070 §8: 1290/2135/4990) + the three PHASE-043 tolling markers (0077 §6: 1420/2136/5126) + the three PHASE-049 CMMS markers (0108 §4: 5310 · 2138 · 2137) + the one PHASE-050 QMS marker (0116 §11: 5320 QUALITY_EXPENSE)

    // numbering + fiscal + jurisdiction settings written (policy rows only)
    const settings = await superuserClient();
    const rows = await settings.query<{ key: string; value: unknown }>(
      `SELECT key, value FROM tenant_settings WHERE tenant_id = $1
        AND key IN ('numbering.defaults', 'fiscal_calendar.start_month', 'tax.jurisdiction.binding')`,
      [created.tenantId],
    );
    await settings.end();
    expect(rows.rows).toHaveLength(3);
    const fiscal = rows.rows.find((row) => row.key === "fiscal_calendar.start_month");
    expect((fiscal?.value as number)).toBe(4);
    const numbering = rows.rows.find((row) => row.key === "numbering.defaults");
    expect((numbering?.value as { assign_at: string }).assign_at).toBe("posting");
  });
});
