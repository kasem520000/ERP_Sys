import { describe, expect, it } from "vitest";

import {
  COPILOT_TOOL_NAMES,
  COPILOT_TOOLS,
  assertToolPermission,
  copilotToolDefinitions,
  findCopilotTool,
} from "../application/copilot-tools";
import { AiToolPermissionRefusedError } from "../domain/ai-errors";

/**
 * PHASE-064 (W-251 — T-05) — the tool whitelist spec: the registry's
 * own shape (explicit + versioned + FROZEN — acceptance #4's letter) +
 * THE DUAL-SCOPING LAW (the per-call permission re-check — INV-045
 * clause (3); the typed refusal, acceptance #2's tool-layer arm).
 */

describe("PHASE-064 T-05 — the copilot tool whitelist", () => {
  it("the registry is EXPLICIT + VERSIONED: exactly the five whitelisted tools, each with its bilingual description + its own data permission + its report anchor", () => {
    expect(COPILOT_TOOL_NAMES).toEqual([
      "gl_balance",
      "customer_statement",
      "stock_availability",
      "top_items",
      "aging_summary",
    ]);
    for (const tool of COPILOT_TOOLS) {
      expect(tool.version).toBe(1);
      expect(tool.description.ar.length).toBeGreaterThan(0);
      expect(tool.description.en.length).toBeGreaterThan(0);
      expect(tool.parameters).toHaveProperty("type", "object");
      expect(tool.reportKey).toMatch(/^[a-z]+\.[a-z-]+$/);
    }
    // The permission bind (the underlying data permissions — the
    // 245-discipline keys the report contracts themselves ride).
    expect(findCopilotTool("gl_balance")?.requiredPermission).toBe("reports.financial.tb.read");
    expect(findCopilotTool("customer_statement")?.requiredPermission).toBe("sales.statements.read");
    expect(findCopilotTool("stock_availability")?.requiredPermission).toBe("inventory.stock.read");
    expect(findCopilotTool("top_items")?.requiredPermission).toBe("reports.sales.by-item.read");
    expect(findCopilotTool("aging_summary")?.requiredPermission).toBe("reports.ar.aging.read");
  });

  it("THE DUAL-SCOPING LAW (INV-045 clause (3)): the tool NEVER executes without its permission — the typed refusal names the tool + the missing permission", () => {
    const tool = findCopilotTool("customer_statement")!;
    const without = { permissions: new Set(["reports.financial.tb.read"]) };
    expect(() => assertToolPermission(tool, without)).toThrow(AiToolPermissionRefusedError);
    try {
      assertToolPermission(tool, without);
    } catch (error) {
      const typed = error as AiToolPermissionRefusedError;
      expect(typed.toolName).toBe("customer_statement");
      expect(typed.requiredPermission).toBe("sales.statements.read");
    }
    const with_ = { permissions: new Set(["sales.statements.read"]) };
    expect(() => assertToolPermission(tool, with_)).not.toThrow();
  });

  it("the adapter-facing definitions are DATA (the port never hardcodes a tool — D-04): the AR/EN descriptions resolve per locale", () => {
    const ar = copilotToolDefinitions("ar");
    const en = copilotToolDefinitions("en");
    expect(ar).toHaveLength(5);
    expect(en).toHaveLength(5);
    expect(ar[0]?.description).toContain("ميزان المراجعة");
    expect(en[0]?.description).toContain("trial balance");
    expect(ar[0]?.name).toBe(en[0]?.name);
  });

  it("the params schemas refuse malformed input BEFORE any execution (the typed zod refusal — never a guessed execution)", () => {
    const tool = findCopilotTool("gl_balance")!;
    expect(() => tool.paramsSchema.parse({ dateFrom: "not-a-date", dateTo: "2026-12-31" })).toThrow();
    expect(tool.paramsSchema.parse({ dateFrom: "2026-12-01", dateTo: "2026-12-31" })).toEqual({
      dateFrom: "2026-12-01",
      dateTo: "2026-12-31",
    });
    const statement = findCopilotTool("customer_statement")!;
    expect(() =>
      statement.paramsSchema.parse({ partnerId: "not-a-uuid", asOf: "2026-12-31" }),
    ).toThrow();
  });
});
