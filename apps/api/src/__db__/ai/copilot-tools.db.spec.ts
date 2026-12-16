import { beforeAll, describe, expect, it } from "vitest";
import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, superuserClient } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { AuditService } from "../../modules/audit/application/audit.service";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { AiToolPermissionRefusedError } from "../../modules/ai/domain/ai-errors";
import { assertToolPermission, findCopilotTool } from "../../modules/ai/application/copilot-tools";

/**
 * PHASE-064 (W-251 — T-05) · `copilot-tools.db.spec` — the whitelisted
 * tools over the REAL read surfaces (the single-authority law: the
 * tools call the SAME query services the report contracts call) +
 * THE PERMISSION TEETH (the dual-scoping law's tool layer —
 * acceptance #2's own arm: a user without the underlying data
 * permission gets the TYPED refusal BEFORE any execution; the
 * answer-path + audit-row proof rides the W-252 copilot spec).
 *
 * The fixture tenant: a FRESH tenant (the 063 TENANT_SP precedent —
 * the shared TENANT_A/B carry the isolation suite's pinned fixtures)
 * with a fiscal year + periods + two accounts + a customer + a posted
 * journal entry through the REAL PostingService (the partner leg
 * writes the subledger — the statement + aging data) + an item with a
 * stock move.
 */

const TENANT_AI = "64030000-0000-4000-8000-000000000001";
const AI_ACTOR = "64030000-0000-4000-8000-000000000064";
const AI_ASSET_ACCOUNT = "64030000-0000-4000-8000-0000000000a1";
const AI_REVENUE_ACCOUNT = "64030000-0000-4000-8000-0000000000a2";
const AI_CUSTOMER = "64030000-0000-4000-8000-0000000000c1";
const AI_ITEM = "64030000-0000-4000-8000-0000000000d1";
const AI_WAREHOUSE = "64030000-0000-4000-8000-0000000000e1";
const AI_BRANCH = "64030000-0000-4000-8000-0000000000e2";
const AI_UOM = "64030000-0000-4000-8000-0000000000f1";
const AI_CATEGORY = "64030000-0000-4000-8000-0000000000f2";

const ENTRY_DATE = "2026-12-05";
const AS_OF = "2026-12-31";

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'AI Tools (test)', 'أدوات المساعد (فحص)', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_AI],
  );
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, 'ai-tools-a@testerp.local', 'AI Tools A', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [AI_ACTOR],
  );
  // The chart pair + the customer (the direct-insert pattern; the pair
  // is deliberately postable for the PostingService).
  await su.query(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable)
     VALUES
       ($1, $2, '1100', 'AR Control (AI probe)', 'ذمم العملاء (فحص)', 'ASSET', true),
       ($3, $2, '4100', 'Sales Revenue (AI probe)', 'إيراد المبيعات (فحص)', 'REVENUE', true)
     ON CONFLICT (id) DO NOTHING`,
    [AI_ASSET_ACCOUNT, TENANT_AI, AI_REVENUE_ACCOUNT],
  );
  // The AR_CONTROL purpose link (the AR statement + aging reads
  // resolve the control account through the purposes register).
  await su.query(
    `INSERT INTO account_purposes (id, tenant_id, purpose_key, account_id, active_from)
     VALUES ($1, $2, 'AR_CONTROL', $3, '2026-01-01')
     ON CONFLICT DO NOTHING`,
    [generateUuidV7(), TENANT_AI, AI_ASSET_ACCOUNT],
  );
  await su.query(
    `INSERT INTO partners (id, tenant_id, kind, code, name)
     VALUES ($1, $2, 'CUSTOMER', 'AI-CUST-01', 'مؤسسة الخليج للتجارة')
     ON CONFLICT (id) DO NOTHING`,
    [AI_CUSTOMER, TENANT_AI],
  );
  // The fiscal year + the 2026 periods (the posting engine's own floor).
  const fiscalYearId = generateUuidV7();
  await su.query(
    `INSERT INTO fiscal_years (id, tenant_id, name, start_date, end_date)
     VALUES ($1, $2, 'FY2026 (AI probe)', '2026-01-01', '2026-12-31')
     ON CONFLICT (id) DO NOTHING`,
    [fiscalYearId, TENANT_AI],
  );
  for (let month = 1; month <= 12; month += 1) {
    const start = new Date(Date.UTC(2026, month - 1, 1)).toISOString().slice(0, 10);
    const end = new Date(Date.UTC(2026, month, 0)).toISOString().slice(0, 10);
    await su.query(
      `INSERT INTO fiscal_periods (id, tenant_id, fiscal_year_id, name, kind, start_date, end_date, status)
       VALUES ($1, $2, $3, $4, 'REGULAR', $5, $6, 'OPEN')`,
      [generateUuidV7(), TENANT_AI, fiscalYearId, `2026-${String(month).padStart(2, "0")}`, start, end],
    );
  }
  // The item axis (the stock tool's own read).
  await su.query(
    `INSERT INTO branches (id, tenant_id, code, name, name_ar)
     VALUES ($1, $2, 'MAIN', 'AI Branch', 'فرع الفحص') ON CONFLICT (id) DO NOTHING`,
    [AI_BRANCH, TENANT_AI],
  );
  await su.query(
    `INSERT INTO uoms (id, tenant_id, code, name, name_ar, is_system)
     VALUES ($1, $2, 'PCS', 'Pieces', 'حبة', true) ON CONFLICT (id) DO NOTHING`,
    [AI_UOM, TENANT_AI],
  );
  await su.query(
    `INSERT INTO item_categories (id, tenant_id, code, name, name_ar)
     VALUES ($1, $2, 'AI-CAT', 'AI Category', 'فئة الفحص') ON CONFLICT (id) DO NOTHING`,
    [AI_CATEGORY, TENANT_AI],
  );
  await su.query(
    `INSERT INTO items (id, tenant_id, sku, name, name_ar, kind, uom_id, category_id)
     VALUES ($1, $2, 'AI-ITEM-01', 'Probe Item', 'صنف الفحص', 'STOCK', $3, $4)
     ON CONFLICT (id) DO NOTHING`,
    [AI_ITEM, TENANT_AI, AI_UOM, AI_CATEGORY],
  );
  await su.query(
    `INSERT INTO warehouses (id, tenant_id, branch_id, code, name, name_ar)
     VALUES ($1, $2, $3, 'AI-WH', 'AI Warehouse', 'مخزن الفحص') ON CONFLICT (id) DO NOTHING`,
    [AI_WAREHOUSE, TENANT_AI, AI_BRANCH],
  );
  // One stock move: 10 units IN (the availability tool's own read).
  await su.query(
    `INSERT INTO stock_moves (id, tenant_id, item_id, warehouse_id, direction, move_kind,
        qty, unit_cost, value_amount, source_type, source_id, moved_at)
     VALUES ($1, $2, $3, $4, 'IN', 'adjust', 10, 25, 250, 'stock_adjustment', $5, $6)`,
    [generateUuidV7(), TENANT_AI, AI_ITEM, AI_WAREHOUSE, generateUuidV7(), "2026-11-01"],
  );
  // The posted journal entry through the REAL PostingService: DR the
  // AR partner leg / CR the revenue leg (the partner subledger rows
  // ride the same act — the statement + the aging data).
  await withTenant(TENANT_AI, async () => {
    await posting.post(
      {
        source: { docType: "ai_tools_probe", docId: "64030000-0000-4000-8000-0000000000b1", operation: "post" },
        entryDate: ENTRY_DATE,
        description: { en: "AI tools probe entry", ar: "قيد فحص أدوات المساعد" },
        currency: "SAR",
        lines: [
          {
            accountId: AI_ASSET_ACCOUNT,
            direction: "DEBIT",
            amount: "1000.0000",
            partnerId: AI_CUSTOMER,
          },
          {
            accountId: AI_REVENUE_ACCOUNT,
            direction: "CREDIT",
            amount: "1000.0000",
          },
        ],
      },
      { postedBy: AI_ACTOR },
    );
  });
  await su.end();
});

describe("PHASE-064 W-251 — the whitelisted tools over the REAL read surfaces", () => {
  it("gl_balance executes the SAME trial-balance query the report rides (balanced, the partner leg posted)", async () => {
    await withTenant(TENANT_AI, async () => {
      const tool = findCopilotTool("gl_balance")!;
      const result = (await tool.execute({ dateFrom: "2026-01-01", dateTo: "2026-12-31" })) as {
        balanced: boolean;
        netDebit: string;
        netCredit: string;
        accountTypes: number;
        source: { reportKey: string };
      };
      expect(result.balanced).toBe(true);
      expect(result.netDebit).toBe("1000.0000");
      expect(result.netCredit).toBe("1000.0000");
      expect(result.accountTypes).toBeGreaterThan(0);
      expect(result.source.reportKey).toBe("financial.trial-balance");
    });
  });

  it("customer_statement executes the REAL subledger statement (the INV-009 tie green)", async () => {
    await withTenant(TENANT_AI, async () => {
      const tool = findCopilotTool("customer_statement")!;
      const result = (await tool.execute({
        partnerId: AI_CUSTOMER,
        asOf: AS_OF,
      })) as { closingBalance: string; subledgerTieOk: boolean; entries: number };
      expect(result.closingBalance).toBe("1000.0000");
      expect(result.subledgerTieOk).toBe(true);
      expect(result.entries).toBeGreaterThan(0);
    });
  });

  it("aging_summary executes the REAL aging read (the outstanding base carries the posted leg)", async () => {
    await withTenant(TENANT_AI, async () => {
      const tool = findCopilotTool("aging_summary")!;
      const result = (await tool.execute({ asOf: AS_OF })) as {
        customers: number;
        outstandingBase: string;
      };
      expect(result.customers).toBeGreaterThan(0);
      expect(result.outstandingBase).toBe("1000.0000");
    });
  });

  it("stock_availability executes the REAL on-hand read (the seeded move)", async () => {
    await withTenant(TENANT_AI, async () => {
      const tool = findCopilotTool("stock_availability")!;
      const result = (await tool.execute({})) as { rows: number; totalQty: string };
      expect(result.rows).toBe(1);
      expect(result.totalQty).toBe("10.0000");
    });
  });

  it("top_items executes the REAL item-revenue read (no seeded sales — the empty window is the honest result)", async () => {
    await withTenant(TENANT_AI, async () => {
      const tool = findCopilotTool("top_items")!;
      const result = (await tool.execute({
        dateFrom: "2026-01-01",
        dateTo: "2026-12-31",
      })) as { items: unknown[] };
      expect(Array.isArray(result.items)).toBe(true);
      expect(result.items).toHaveLength(0);
    });
  });

  it("THE PERMISSION TEETH (acceptance #2's tool-layer arm): a user WITHOUT the underlying permission is refused TYPED — BEFORE any execution; a user WITH it passes", async () => {
    const statementTool = findCopilotTool("customer_statement")!;
    const identityWithout = { permissions: new Set(["reports.financial.tb.read"]) };
    expect(() => assertToolPermission(statementTool, identityWithout)).toThrow(
      AiToolPermissionRefusedError,
    );
    try {
      assertToolPermission(statementTool, identityWithout);
    } catch (error) {
      const typed = error as AiToolPermissionRefusedError;
      expect(typed.toolName).toBe("customer_statement");
      expect(typed.requiredPermission).toBe("sales.statements.read");
    }
    const identityWith = { permissions: new Set(["sales.statements.read"]) };
    expect(() => assertToolPermission(statementTool, identityWith)).not.toThrow();
    // The same law on every tool (the per-tool permission bind).
    for (const tool of COPILOT_TOOL_ITER()) {
      const bare = { permissions: new Set<string>() };
      expect(() => assertToolPermission(tool, bare)).toThrow(AiToolPermissionRefusedError);
    }
  });
});

function COPILOT_TOOL_ITER(): NonNullable<ReturnType<typeof findCopilotTool>>[] {
  // The registry is frozen — the iteration reads the same five entries.
  return [
    findCopilotTool("gl_balance"),
    findCopilotTool("customer_statement"),
    findCopilotTool("stock_availability"),
    findCopilotTool("top_items"),
    findCopilotTool("aging_summary"),
  ].filter((tool) => tool !== undefined) as NonNullable<ReturnType<typeof findCopilotTool>>[];
}
