/**
 * PHASE-057 (W-118/W-119) · the analytics db-suite fixtures — the dedicated
 * analytics tenant's own seeded book (four DRAFT sales invoices over three
 * months and two branches + one item's two lines), idempotent from any
 * beforeAll (ON CONFLICT DO NOTHING — the reporting fixtures' own
 * re-entry discipline). The W-125 fourth invoice (March, the second
 * branch) is the cross-company arm's own book.
 */
import type { Client } from "pg";

import { superuserClient } from "../test-db";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { NumberingService } from "../../modules/accounting/application/numbering-service";
import { BuilderService } from "../../modules/analytics/application/builder-service";
import { KpiService } from "../../modules/analytics/application/kpi-service";
import { ScheduleService } from "../../modules/analytics/application/schedule-service";
import { AlertService } from "../../modules/analytics/application/alert-service";
import { DashboardService } from "../../modules/analytics/application/dashboard-service";
import { ComparisonService } from "../../modules/analytics/application/comparison-service";
import { ReportExportService } from "../../modules/analytics/application/report-export-service";
import { ShareService } from "../../modules/analytics/application/share-service";
import { ViewService } from "../../modules/analytics/application/view-service";
import { TemplateService } from "../../modules/communication/application/template-service";
import { OutboxService } from "../../modules/communication/application/outbox/outbox-service";
import { ProviderConfigService } from "../../modules/communication/application/provider-config.service";
import { PreferencesService } from "../../modules/communication/application/preferences-service";
import { InboxService } from "../../modules/notifications/application/inbox-service";
import { FilesService } from "../../modules/files/api/files";
import { S3FilesStore } from "../../modules/files/infrastructure/s3-files.store";

/** The dedicated analytics-suite tenant. */
export const TENANT_A = "57575757-5757-5757-5757-575757575757";
/** The acting user for the analytics specs. */
export const A_ACTOR = "5f5f5f5f-0000-4000-8000-00000000005f";
/**
 * PHASE-057 (W-120 — T-05): the scheduled-delivery recipient — carries BOTH
 * an email address and a phone number so the F-7 closure's demo-of-record
 * dispatches through BOTH 041 channels (EMAIL + WHATSAPP).
 */
export const A_RECIPIENT = "5f5f5f5f-0000-4000-8000-00000000006f";
/** PHASE-057 (W-125 — T-10): the HQ branch id — the cross-company arm's
 * baseline axis (same-tenant companies/branches — never cross-tenant). */
export const A_BRANCH_HQ = "58585858-0000-4000-8000-000000000001";
/** PHASE-057 (W-125 — T-10): the SECOND branch id — the arm's alternate. */
export const A_BRANCH_2 = "58585858-0000-4000-8000-000000000014";

const BRANCH_ID = A_BRANCH_HQ;
const BRANCH_2_ID = A_BRANCH_2;
const CUSTOMER_ID = "58585858-0000-4000-8000-000000000002";
const UOM_ID = "58585858-0000-4000-8000-000000000003";
const ITEM_ID = "58585858-0000-4000-8000-000000000004";
const CATEGORY_ID = "58585858-0000-4000-8000-000000000005";
const INVOICE_1 = "58585858-0000-4000-8000-000000000011";
const INVOICE_2 = "58585858-0000-4000-8000-000000000012";
const INVOICE_3 = "58585858-0000-4000-8000-000000000013";
/** PHASE-057 (W-125 — T-10): the second branch's own invoice (March — a
 * month the existing specs' Jan/Feb windows never touch, so the shipped
 * month-scoped assertions stay verbatim; the one full-year count
 * disclosure rides the builder spec's own dated note). */
const INVOICE_4 = "58585858-0000-4000-8000-000000000015";

/** The seeded book: Jan 1,500 net (2 invoices) + Feb 250 net (1 invoice)
 * on the HQ branch + Mar 300 net (1 invoice) on the SECOND branch (the
 * W-125 cross-company arm's own book — same-tenant companies only). */
export async function seedAnalyticsTenant(): Promise<Client> {
  const su = await superuserClient();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone)
     VALUES ($1, 'Analytics Tenant', 'مستأجر التحليلات', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A],
  );
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, 'analytics@iso.test', 'Analytics Actor', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [A_ACTOR],
  );
  await su.query(
    `INSERT INTO users (id, email, phone, full_name, password_hash, status, locale)
     VALUES ($1, 'analytics.recipient@iso.test', '+966555550111',
             'Analytics Recipient', 'x', 'ACTIVE', 'ar')
     ON CONFLICT (id) DO NOTHING`,
    [A_RECIPIENT],
  );
  // The recipient's ACTIVE membership in the dedicated tenant — the 041
  // preference dispatcher's own join (a user outside the tenant degrades
  // to no-recipient on every channel). The membership rides a dedicated
  // tenant role (the identity-flows seeding shape).
  await su.query(
    `INSERT INTO roles (id, tenant_id, key, name, name_ar, is_system)
     VALUES ($1, $2, 'analytics_recipient', 'Analytics Recipient Role', 'دور مستلم التحليلات', false)
     ON CONFLICT (id) DO NOTHING`,
    ["6d6d6d6d-0000-4000-8000-00000000006d", TENANT_A],
  );
  await su.query(
    `INSERT INTO memberships (id, tenant_id, user_id, role_id, status)
     VALUES ($1, $2, $3, $4, 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [
      "6f6f6f6f-0000-4000-8000-00000000006f",
      TENANT_A,
      A_RECIPIENT,
      "6d6d6d6d-0000-4000-8000-00000000006d",
    ],
  );
  // PHASE-057 (W-120): the analytics.self_service entitlement for the
  // dedicated tenant — the sweep's own gate (the 0179 §2 plan-grant shape).
  await su.query(
    `INSERT INTO entitlements (id, tenant_id, feature_key, source)
     VALUES ($1, $2, 'analytics.self_service', 'PLAN')
     ON CONFLICT (tenant_id, feature_key) DO NOTHING`,
    ["6e6e6e6e-0000-4000-8000-00000000006e", TENANT_A],
  );
  await su.query(
    `INSERT INTO branches (id, tenant_id, code, name, name_ar)
     VALUES ($1, $2, 'HQ', 'HQ', 'الرئيسي')
     ON CONFLICT (id) DO NOTHING`,
    [BRANCH_ID, TENANT_A],
  );
  await su.query(
    `INSERT INTO branches (id, tenant_id, code, name, name_ar)
     VALUES ($1, $2, 'STORE2', 'Store 2', 'الفرع الثاني')
     ON CONFLICT (id) DO NOTHING`,
    [BRANCH_2_ID, TENANT_A],
  );
  await su.query(
    `INSERT INTO partners (id, tenant_id, kind, code, name, name_ar)
     VALUES ($1, $2, 'CUSTOMER', 'C-1', 'ISO Analytics Customer', 'عميل التحليلات')
     ON CONFLICT (id) DO NOTHING`,
    [CUSTOMER_ID, TENANT_A],
  );
  await su.query(
    `INSERT INTO uoms (id, tenant_id, code, name)
     VALUES ($1, $2, 'EA', 'Each')
     ON CONFLICT (id) DO NOTHING`,
    [UOM_ID, TENANT_A],
  );
  await su.query(
    `INSERT INTO item_categories (id, tenant_id, code, name)
     VALUES ($1, $2, 'GEN', 'General')
     ON CONFLICT (id) DO NOTHING`,
    [CATEGORY_ID, TENANT_A],
  );
  await su.query(
    `INSERT INTO items (id, tenant_id, sku, name, kind, uom_id, category_id)
     VALUES ($1, $2, 'SKU-AN-1', 'Analytics Item', 'STOCK', $3, $4)
     ON CONFLICT (id) DO NOTHING`,
    [ITEM_ID, TENANT_A, UOM_ID, CATEGORY_ID],
  );
  const invoices: Array<[string, string, string, number, number]> = [
    [INVOICE_1, BRANCH_ID, "2026-01-10", 1000, 150],
    [INVOICE_2, BRANCH_ID, "2026-01-20", 500, 75],
    [INVOICE_3, BRANCH_ID, "2026-02-05", 250, 37.5],
    [INVOICE_4, BRANCH_2_ID, "2026-03-10", 300, 45],
  ];
  for (const [id, branchId, date, net, tax] of invoices) {
    await su.query(
      `INSERT INTO sales_invoices
         (id, tenant_id, branch_id, customer_id, kind, invoice_date, due_date,
          currency_code, status, total_net, total_tax, total_gross, channel)
       VALUES ($1, $2, $3, $4, 'CREDIT', $5, $5, 'SAR', 'DRAFT', $6, $7, $8, 'STANDARD')
       ON CONFLICT (id) DO NOTHING`,
      [id, TENANT_A, branchId, CUSTOMER_ID, date, net, tax, net + tax],
    );
  }
  const lines: Array<[string, string, number, number, number]> = [
    ["58585858-0000-4000-8000-000000000021", INVOICE_1, 4, 500, 575],
    ["58585858-0000-4000-8000-000000000022", INVOICE_1, 2, 250, 287.5],
  ];
  for (const [index, [id, invoiceId, qty, net, tax]] of lines.entries()) {
    await su.query(
      `INSERT INTO sales_invoice_lines
         (id, tenant_id, invoice_id, line_no, item_id, qty, unit_price,
          net_amount, tax_amount)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (id) DO NOTHING`,
      [id, TENANT_A, invoiceId, index + 1, ITEM_ID, qty, net, net, tax],
    );
  }
  return su;
}

function buildNumbering(): NumberingService {
  const audit = new AuditService(new DrizzleAuditStore());
  return new NumberingService(audit);
}

export function buildBuilderService(): BuilderService {
  return new BuilderService(buildNumbering());
}

export function buildKpiService(): KpiService {
  return new KpiService(buildNumbering());
}

/**
 * PHASE-057 (W-120 — T-05): the scheduled-delivery service over the SAME
 * app-role wiring the module rides — the 041 ports (TemplateService +
 * OutboxService on the SANDBOX defaults) + the files store (s3rver-backed
 * writeObject + the signed download URL) + the builder executor.
 */
export function buildScheduleService(): {
  schedules: ScheduleService;
  builder: BuilderService;
  outbox: OutboxService;
  providers: ProviderConfigService;
} {
  const numbering = buildNumbering();
  const builder = new BuilderService(numbering);
  const providers = new ProviderConfigService();
  const inbox = new InboxService();
  const outbox = new OutboxService(providers, inbox);
  const templates = new TemplateService();
  const files = new FilesService(new S3FilesStore());
  return {
    schedules: new ScheduleService(numbering, builder, templates, outbox, files),
    builder,
    outbox,
    providers,
  };
}

/**
 * PHASE-057 (W-121 — T-06): the report-alerts service over the SAME
 * app-role wiring the module rides — the notifications module's inbox (the
 * 'analytics' category) + the communication module's preference-aware
 * dispatcher on the 041 ports.
 */
export function buildAlertService(): {
  alerts: AlertService;
  outbox: OutboxService;
  providers: ProviderConfigService;
} {
  const numbering = buildNumbering();
  const providers = new ProviderConfigService();
  const inbox = new InboxService();
  const outbox = new OutboxService(providers, inbox);
  const templates = new TemplateService();
  const preferences = new PreferencesService(outbox, templates, inbox);
  return {
    alerts: new AlertService(numbering, inbox, preferences),
    outbox,
    providers,
  };
}

/**
 * PHASE-057 (W-124 — T-09): the dashboards service over the SAME app-role
 * wiring the module rides — the SAME builder executor (the widget runs)
 * + the SAME KPI service (the tiles' snapshot reads).
 */
export function buildDashboardService(): DashboardService {
  const numbering = buildNumbering();
  const builder = new BuilderService(numbering);
  const kpis = new KpiService(numbering);
  return new DashboardService(builder, kpis);
}

/**
 * PHASE-057 (W-125 — T-10): the comparison service over the SAME app-role
 * wiring the module rides — the SAME builder executor (BOTH sides'
 * re-runs ride runDefinition; the comparison never re-implements
 * execution).
 */
export function buildComparisonService(): {
  comparisons: ComparisonService;
  builder: BuilderService;
} {
  const numbering = buildNumbering();
  const builder = new BuilderService(numbering);
  return { comparisons: new ComparisonService(builder), builder };
}

/**
 * PHASE-057 (W-126 — T-11): the export + share services over the SAME
 * app-role wiring the module rides — the SAME builder executor (the
 * export run + the public resolve's read-only render) + the files store
 * (the artifact + the signed URL — the W-120 pipeline verbatim).
 */
export function buildShareServices(): {
  shares: ShareService;
  exports: ReportExportService;
  builder: BuilderService;
} {
  const numbering = buildNumbering();
  const builder = new BuilderService(numbering);
  const files = new FilesService(new S3FilesStore());
  return {
    shares: new ShareService(numbering, builder),
    exports: new ReportExportService(builder, files),
    builder,
  };
}

/**
 * PHASE-057 (W-127 — T-12): the saved-views service over the SAME app-role
 * wiring the module rides — the SAME builder executor (the closed-catalog
 * law at the builder:<definition id> seam — a view never pins a dead
 * report); NO numbering (the register's own key is the 4-column unique).
 */
export function buildViewService(): { views: ViewService; builder: BuilderService } {
  const numbering = buildNumbering();
  const builder = new BuilderService(numbering);
  return { views: new ViewService(builder), builder };
}
