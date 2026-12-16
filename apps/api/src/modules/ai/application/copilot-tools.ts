/**
 * PHASE-064 (W-251 — T-05, the D-04a swap: the API precedes the chat
 * surface that consumes it) — THE TOOL WHITELIST: the copilot's FIVE
 * tools over the EXISTING read surfaces (the phase doc §2 item 1's own
 * letter: "tool-calling over whitelisted READ APIs — GL balance query,
 * customer statement, stock availability, top items, aging summary; the
 * whitelist is explicit and versioned; no free-form SQL, no arbitrary
 * endpoints").
 *
 * THE DUAL-SCOPING LAW (the phase doc §4's own letter — INV-045 clause
 * (3)): every tool call re-checks the acting user's OWN data permission
 * (the 245-discipline keys applied to AI exactly as to humans): a user
 * without the underlying read permission gets the TYPED refusal
 * (`AiToolPermissionRefusedError`), the refusal is audited at the
 * copilot plane (W-252), and no data leaks through the answer text —
 * the tool NEVER executes before the check passes.
 *
 * The executors call the SAME query services the report contracts call
 * (reportingServices() — the single-authority law: never a second
 * implementation of any read).
 */
import { z } from "zod";

import type { SessionContext } from "../../../infra/context/session-context";
import { AiToolPermissionRefusedError } from "../domain/ai-errors";
import { reportingServices } from "../../reporting/registry/services";

/** One whitelisted tool (the registry is FROZEN + versioned — the phase
 * doc's own letter; a change is a versioned act, never a silent edit). */
export interface CopilotTool {
  readonly name: string;
  readonly version: number;
  readonly description: { readonly ar: string; readonly en: string };
  /** The JSON-schema-ish parameters object (data, never executed). */
  readonly parameters: Readonly<Record<string, unknown>>;
  /** The underlying data permission the acting user must hold (the
   * dual-scoping law — checked BEFORE any execution). */
  readonly requiredPermission: string;
  /** The report anchor the answer's source link carries (the
   * drill-down target — D-04: every answer cites its records). */
  readonly reportKey: string;
  /** The params schema (validated BEFORE the executor runs). */
  readonly paramsSchema: z.ZodType<Record<string, unknown>>;
  execute(params: Record<string, unknown>): Promise<unknown>;
}

const ISO_DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "ISO date (YYYY-MM-DD)");
const UUID = z.string().uuid();

/** THE PERMISSION CHECK (INV-045 clause (3) — the tool never executes
 * before it passes; the typed refusal carries the tool + the missing
 * permission). */
export function assertToolPermission(
  tool: Pick<CopilotTool, "name" | "requiredPermission">,
  identity: Pick<SessionContext, "permissions">,
): void {
  if (!(identity.permissions ?? new Set<string>()).has(tool.requiredPermission)) {
    throw new AiToolPermissionRefusedError(tool.name, tool.requiredPermission);
  }
}

/** The frozen registry (acceptance #4's "the whitelist is explicit and
 * versioned"). */
export const COPILOT_TOOLS: readonly CopilotTool[] = Object.freeze([
  {
    name: "gl_balance",
    version: 1,
    description: {
      ar: "رصيد الأستاذ العام (ميزان المراجعة) لفترة محددة — الإجماليات ورصيد الإقفال لكل نوع حساب",
      en: "The general-ledger balance (trial balance) for a period — the totals and closing balance per account type",
    },
    parameters: {
      type: "object",
      properties: {
        dateFrom: { type: "string", description: "ISO date (YYYY-MM-DD)" },
        dateTo: { type: "string", description: "ISO date (YYYY-MM-DD)" },
      },
      required: ["dateFrom", "dateTo"],
    },
    requiredPermission: "reports.financial.tb.read",
    reportKey: "financial.trial-balance",
    paramsSchema: z.object({ dateFrom: ISO_DATE, dateTo: ISO_DATE }),
    async execute(params: Record<string, unknown>) {
      const parsed = this.paramsSchema.parse(params) as { dateFrom: string; dateTo: string };
      const { statements } = reportingServices();
      const tb = await statements.trialBalance({
        fromDate: parsed.dateFrom,
        toDate: parsed.dateTo,
        asOf: null,
      });
      const net = tb.rows.reduce(
        (sum, row) => sum + (Number.parseFloat(row.closingDebit) - Number.parseFloat(row.closingCredit)),
        0,
      );
      return {
        kind: "gl_balance",
        netDebit: tb.rows.reduce((s, r) => s + Number.parseFloat(r.closingDebit), 0).toFixed(4),
        netCredit: tb.rows.reduce((s, r) => s + Number.parseFloat(r.closingCredit), 0).toFixed(4),
        balanced: Math.abs(net) < 0.00005,
        accountTypes: tb.rows.length,
        source: { reportKey: this.reportKey, params: parsed },
      };
    },
  },
  {
    name: "customer_statement",
    version: 1,
    description: {
      ar: "كشف حساب عميل — الرصيد الافتتاحي والحركات والرصيد الختامي حتى تاريخ محدد",
      en: "A customer's statement — opening balance, movements, and closing balance as of a date",
    },
    parameters: {
      type: "object",
      properties: {
        partnerId: { type: "string", format: "uuid", description: "العميل / the customer" },
        asOf: { type: "string", description: "ISO date (YYYY-MM-DD)" },
      },
      required: ["partnerId", "asOf"],
    },
    requiredPermission: "sales.statements.read",
    reportKey: "partner.statement",
    paramsSchema: z.object({ partnerId: UUID, asOf: ISO_DATE }),
    async execute(params: Record<string, unknown>) {
      const parsed = this.paramsSchema.parse(params) as { partnerId: string; asOf: string };
      const { ar } = reportingServices();
      const statement = await ar.statement({ customerId: parsed.partnerId, asOf: parsed.asOf });
      return {
        kind: "customer_statement",
        partnerId: parsed.partnerId,
        customerName: statement.customerName,
        asOf: parsed.asOf,
        currencyCode: statement.currencyCode,
        openingBalance: statement.openingBalance,
        closingBalance: statement.closingBalance,
        entries: statement.entries.length,
        subledgerTieOk: statement.subledgerTie.ok,
        source: { reportKey: this.reportKey, params: parsed },
      };
    },
  },
  {
    name: "stock_availability",
    version: 1,
    description: {
      ar: "توافر المخزون — الكميات المتاحة لكل صنف في كل مستودع حتى الآن",
      en: "Stock availability — the on-hand quantities per item per warehouse",
    },
    parameters: {
      type: "object",
      properties: {
        warehouseIds: {
          type: "array",
          items: { type: "string", format: "uuid" },
          description: "مستودعات محددة (اختياري) / specific warehouses (optional)",
        },
      },
    },
    requiredPermission: "inventory.stock.read",
    reportKey: "inventory.stock-on-hand",
    paramsSchema: z.object({ warehouseIds: z.array(UUID).optional() }),
    async execute(params: Record<string, unknown>) {
      const parsed = this.paramsSchema.parse(params) as { warehouseIds?: string[] };
      const { inventory } = reportingServices();
      const rows = await inventory.onHand({
        warehouseIds: parsed.warehouseIds ?? undefined,
      });
      const total = rows.reduce((s, r) => s + Number.parseFloat(r.qty), 0);
      return {
        kind: "stock_availability",
        rows: rows.length,
        totalQty: total.toFixed(4),
        lowStock: rows.filter((r) => Number.parseFloat(r.qty) < 0).length,
        source: { reportKey: this.reportKey, params: parsed },
      };
    },
  },
  {
    name: "top_items",
    version: 1,
    description: {
      ar: "أفضل الأصناف مبيعاً خلال فترة — الكميات والإيرادات",
      en: "The top-selling items over a period — quantities and revenue",
    },
    parameters: {
      type: "object",
      properties: {
        dateFrom: { type: "string", description: "ISO date (YYYY-MM-DD)" },
        dateTo: { type: "string", description: "ISO date (YYYY-MM-DD)" },
      },
      required: ["dateFrom", "dateTo"],
    },
    requiredPermission: "reports.sales.by-item.read",
    reportKey: "sales.by-item",
    paramsSchema: z.object({ dateFrom: ISO_DATE, dateTo: ISO_DATE }),
    async execute(params: Record<string, unknown>) {
      const parsed = this.paramsSchema.parse(params) as { dateFrom: string; dateTo: string };
      const { salesAnalytics } = reportingServices();
      const rows = await salesAnalytics.itemRevenue({
        fromDate: parsed.dateFrom,
        toDate: parsed.dateTo,
        branchIds: null,
      });
      const top = rows.slice(0, 10);
      return {
        kind: "top_items",
        items: top.map((row) => ({
          sku: row.sku,
          name: row.itemName,
          nameAr: row.itemNameAr,
          qtySold: row.qtySold,
          netSales: row.netSales,
        })),
        source: { reportKey: this.reportKey, params: parsed },
      };
    },
  },
  {
    name: "aging_summary",
    version: 1,
    description: {
      ar: "ملخص أعمار الديون — المستحقات غير المسددة حسب فترات التقادم",
      en: "The aging summary — the outstanding receivables by aging bucket",
    },
    parameters: {
      type: "object",
      properties: {
        asOf: { type: "string", description: "ISO date (YYYY-MM-DD)" },
        partnerId: {
          type: "string",
          format: "uuid",
          description: "عميل محدد (اختياري) / a specific customer (optional)",
        },
      },
      required: ["asOf"],
    },
    requiredPermission: "reports.ar.aging.read",
    reportKey: "ar.aging",
    paramsSchema: z.object({ asOf: ISO_DATE, partnerId: UUID.optional() }),
    async execute(params: Record<string, unknown>) {
      const parsed = this.paramsSchema.parse(params) as { asOf: string; partnerId?: string };
      const { ar } = reportingServices();
      const rows = await ar.aging({ asOf: parsed.asOf, customerId: parsed.partnerId });
      const outstandingBase = rows.reduce((s, r) => s + Number.parseFloat(r.baseTotal), 0);
      return {
        kind: "aging_summary",
        asOf: parsed.asOf,
        customers: rows.length,
        outstandingBase: outstandingBase.toFixed(4),
        source: { reportKey: this.reportKey, params: parsed },
      };
    },
  },
] as const);

export const COPILOT_TOOL_NAMES: readonly string[] = COPILOT_TOOLS.map((tool) => tool.name);

export function findCopilotTool(name: string): CopilotTool | undefined {
  return COPILOT_TOOLS.find((tool) => tool.name === name);
}

/** The whitelist as the ADAPTER sees it (ToolDefinition[] — data only;
 * the port never hardcodes a tool, D-04's own law). */
export function copilotToolDefinitions(locale: "ar" | "en"): readonly {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}[] {
  return COPILOT_TOOLS.map((tool) => ({
    name: tool.name,
    description: locale === "ar" ? tool.description.ar : tool.description.en,
    parameters: { ...tool.parameters },
  }));
}
