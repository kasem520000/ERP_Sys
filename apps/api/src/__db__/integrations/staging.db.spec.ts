import { beforeAll, describe, expect, it } from "vitest";

import { withTenant } from "../../infra/db/tenant-context";
import { superuserClient, ensureTestDb } from "../test-db";
import { TENANT_S, S_ACTOR, setupSalesFixture, salesInvoices, type SalesFixture } from "../sales/fixtures";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { NumberingService } from "../../modules/accounting/application/numbering-service";
import { FakeCommerceAdapter } from "../../modules/integrations/adapters/commerce-adapters";
import type { CommerceAdapter } from "../../modules/integrations/adapters/commerce-adapters";
import type { ChannelOrder } from "../../modules/sales/adapters/commerce/commerce-port";
import { CommerceConnectionsService } from "../../modules/integrations/application/commerce-connections";
import { StoreOrderStagingService } from "../../modules/integrations/application/store-order-staging";
import type { CommerceConnectionRow } from "../../modules/integrations/infrastructure/commerce-connections.store";
import {
  StagedOrderNotFoundError,
  StagingReviewRefusalError,
} from "../../modules/integrations/domain/store-order-staging-errors";

/**
 * PHASE-056 (W-105 — T-10, D-11) · the store order staging DB suite — the
 * money's honest landing rail over real PostgreSQL:
 *
 * - THE IMPORT LADDER: the pull through the W-104 seam (the connection's
 *   channel port) → the UPSERT-BY-NATURAL-KEY (a NEW order inserts PENDING
 *   then runs the match) → the item match rules (SKU exact 1.0 · barcode
 *   exact 0.9 · name+price 0.6 at the floor · the drift 0.4 below) → the
 *   never-auto-post floor (any below-floor line lands the row REVIEW);
 * - THE IDEMPOTENT RE-IMPORT (the PHASE-023 T8 discipline): unchanged
 *   financials → skipped (no duplicate rows); a CHANGED financial → the
 *   SERVER-DECISION conflict (ADR-0012) with the previous payload
 *   preserved in conflict_detail;
 * - THE CONSERVATIVE FLOOR: a SYSTEM-CONTEXT import (actor null) NEVER
 *   stamps MATCHED — the all-matched row queues REVIEW (never a fabricated
 *   human review);
 * - THE REVIEW QUEUE + THE RESOLUTION: the human maps every below-floor
 *   line to an item → MATCHED with the resolving human's stamps;
 * - THE NEVER-AUTO-POST FLOOR: the draft mapping REFUSES on a REVIEW row
 *   (typed, the unmatched SKUs disclosed); the MATCHED row maps to a REAL
 *   sales-invoice DRAFT through the EXISTING service (a DRAFTED row is
 *   still a DRAFT — posting is a human act).
 */

const fakeSalla = new FakeCommerceAdapter();

let connectionsService: CommerceConnectionsService;
let staging: StoreOrderStagingService;
let sales: SalesFixture;
let connection: CommerceConnectionRow;

function orderOf(input: {
  id: string;
  items: readonly { sku: string; qty: number; unitPrice: string }[];
  raw?: Record<string, unknown>;
  total?: string;
}): ChannelOrder {
  return {
    channelOrderId: input.id,
    orderDate: "2026-06-15T10:00:00Z",
    currencyCode: "SAR",
    total: input.total ?? "150.00",
    items: input.items,
    customerName: "Staging Customer",
    raw: input.raw,
  };
}

async function connectSalla(): Promise<CommerceConnectionRow> {
  fakeSalla.scriptExchange({
    accessToken: "staging-at-secret",
    refreshToken: "staging-rt-secret",
    expiresInSeconds: 1_209_560,
    scopes: ["orders.read", "products.write"],
  });
  return connectionsService.connect({
    platform: "salla",
    storeName: "Staging Store",
    storeUrl: "https://staging-store.example.com",
    authorizationCode: "code-1",
    redirectUri: "https://erp.example.com/integrations/salla/callback",
    consumerKey: null,
    consumerSecret: null,
    description: null,
    descriptionAr: null,
    actorId: S_ACTOR,
  });
}

beforeAll(async () => {
  ensureTestDb();
  sales = await setupSalesFixture();
  const audit = new AuditService(new DrizzleAuditStore());
  const numbering = new NumberingService(audit);
  const adapters = new Map<string, CommerceAdapter>([["salla", fakeSalla]]) as unknown as ReadonlyMap<
    "salla" | "zid" | "shopify" | "woocommerce",
    CommerceAdapter
  >;
  connectionsService = new CommerceConnectionsService(adapters, numbering, audit);
  staging = new StoreOrderStagingService(adapters, salesInvoices, audit);
  connection = await withTenant(TENANT_S, () => connectSalla());
});

describe("PHASE-056 W-105: the import ladder + the item match rules (D-11)", () => {
  it("imports the batch: SKU exact + name+price at the floor land MATCHED; the unmatched and the drift land REVIEW", async () => {
    fakeSalla.enqueueOrders([
      // A: SKU exact (S-A) — confidence 1.0.
      orderOf({ id: "STG-A", items: [{ sku: "S-A", qty: 1, unitPrice: "100.000000" }] }),
      // B: an unknown SKU with an unknown name — UNMATCHED → REVIEW.
      orderOf({
        id: "STG-B",
        items: [{ sku: "UNKNOWN-SKU", qty: 2, unitPrice: "25.00" }],
        raw: { items: [{ name: "Special custom item" }] },
      }),
      // C: the name+price fallback — S-B's own name + base price exact → 0.6 (the floor).
      orderOf({
        id: "STG-C",
        items: [{ sku: "NO-SKU", qty: 1, unitPrice: "40.000000" }],
        raw: { items: [{ name: "Sales S-B" }] },
        total: "40.00",
      }),
      // D: the name+price DRIFT — the name matches but the price is off → 0.4 (below the floor).
      orderOf({
        id: "STG-D",
        items: [{ sku: "NO-SKU", qty: 1, unitPrice: "55.000000" }],
        raw: { items: [{ name: "Sales S-B" }] },
        total: "55.00",
      }),
    ]);
    const outcome = await withTenant(TENANT_S, () =>
      staging.importOrders({ connectionId: connection.id, batchKey: "staging-batch-001", actorId: S_ACTOR }),
    );
    expect(outcome).toEqual({
      pulled: 4,
      imported: 4,
      skipped: 0,
      conflicts: 0,
      matched: 2,
      reviewQueued: 2,
    });
    const rows = await withTenant(TENANT_S, () => staging.list({ connectionId: connection.id, limit: 100 }));
    const byChannel = new Map(rows.map((row) => [row.channelOrderId, row]));
    // A: SKU exact → MATCHED (stamped by the import actor — the session-plane batch act).
    const a = byChannel.get("STG-A")!;
    expect(a.matchStatus).toBe("MATCHED");
    expect(a.reviewedBy).toBe(S_ACTOR);
    expect(a.reviewedAt).not.toBeNull();
    // B: unmatched → REVIEW (the queue).
    expect(byChannel.get("STG-B")!.matchStatus).toBe("REVIEW");
    // C: name+price at the floor → MATCHED.
    expect(byChannel.get("STG-C")!.matchStatus).toBe("MATCHED");
    // D: the price drift → REVIEW (a human decides).
    const d = byChannel.get("STG-D")!;
    expect(d.matchStatus).toBe("REVIEW");
    const summary = d.matchSummary as { floor: number; lines: { rule: string; confidence: number; itemId: string | null }[] };
    expect(summary.lines[0]!.rule).toBe("NAME_PRICE");
    expect(summary.lines[0]!.confidence).toBe(0.4);
    expect(summary.lines[0]!.itemId).toBeNull();
  });

  it("the idempotent re-import: unchanged financials → skipped, ZERO duplicate rows", async () => {
    fakeSalla.enqueueOrders([
      orderOf({ id: "STG-A", items: [{ sku: "S-A", qty: 1, unitPrice: "100.000000" }] }),
    ]);
    const outcome = await withTenant(TENANT_S, () =>
      staging.importOrders({ connectionId: connection.id, batchKey: "staging-batch-002", actorId: S_ACTOR }),
    );
    expect(outcome.imported).toBe(0);
    expect(outcome.skipped).toBe(1);
    const rows = await withTenant(TENANT_S, () => staging.list({ connectionId: connection.id, limit: 100 }));
    expect(rows.filter((row) => row.channelOrderId === "STG-A")).toHaveLength(1);
  });

  it("the SERVER-DECISION conflict: a re-import with CHANGED financials flags CONFLICT with the previous payload preserved", async () => {
    fakeSalla.enqueueOrders([
      // The same STG-A order with a changed total (the financial drift).
      orderOf({ id: "STG-A", items: [{ sku: "S-A", qty: 1, unitPrice: "100.000000" }], total: "175.00" }),
    ]);
    const outcome = await withTenant(TENANT_S, () =>
      staging.importOrders({ connectionId: connection.id, batchKey: "staging-batch-003", actorId: S_ACTOR }),
    );
    expect(outcome.conflicts).toBe(1);
    expect(outcome.imported).toBe(0);
    const rows = await withTenant(TENANT_S, () => staging.list({ connectionId: connection.id, limit: 100 }));
    const conflicted = rows.find((row) => row.channelOrderId === "STG-A")!;
    expect(conflicted.matchStatus).toBe("CONFLICT");
    // The previous payload is PRESERVED (the human's own evidence — never LWW).
    const detail = conflicted.conflictDetail as { previous: Record<string, unknown>; incoming: Record<string, unknown> };
    expect(detail.previous).toBeDefined();
    expect(detail.incoming).toBeDefined();
    expect(String(detail.incoming.total)).toBe("175.00");
  });

  it("the CONSERVATIVE FLOOR: a system-context import (actor null) NEVER stamps MATCHED — the all-matched row queues REVIEW", async () => {
    fakeSalla.enqueueOrders([
      orderOf({ id: "STG-SYS", items: [{ sku: "S-A", qty: 1, unitPrice: "100.000000" }] }),
    ]);
    const outcome = await withTenant(TENANT_S, () =>
      staging.importOrders({ connectionId: connection.id, batchKey: "staging-batch-004", actorId: null }),
    );
    expect(outcome.reviewQueued).toBe(1);
    expect(outcome.matched).toBe(0);
    const rows = await withTenant(TENANT_S, () => staging.list({ connectionId: connection.id, limit: 100 }));
    const sysRow = rows.find((row) => row.channelOrderId === "STG-SYS")!;
    expect(sysRow.matchStatus).toBe("REVIEW");
    expect(sysRow.reviewedBy).toBeNull();
  });
});

describe("PHASE-056 W-105: the review queue + the never-auto-post floor", () => {
  it("the draft mapping REFUSES on a REVIEW row (typed, the unmatched SKUs disclosed)", async () => {
    const rows = await withTenant(TENANT_S, () => staging.list({ connectionId: connection.id, matchStatus: "REVIEW", limit: 100 }));
    const b = rows.find((row) => row.channelOrderId === "STG-B")!;
    await expect(
      withTenant(TENANT_S, () =>
        staging.mapToDraft({ stagingId: b.id, customerId: sales.customerId, branchId: sales.branchId, actorId: S_ACTOR }),
      ),
    ).rejects.toThrow(StagingReviewRefusalError);
  });

  it("the HUMAN resolution maps the unmatched line → MATCHED with the resolving human's stamps", async () => {
    const rows = await withTenant(TENANT_S, () => staging.list({ connectionId: connection.id, matchStatus: "REVIEW", limit: 100 }));
    const b = rows.find((row) => row.channelOrderId === "STG-B")!;
    const resolved = await withTenant(TENANT_S, () =>
      staging.resolveMatch({
        stagingId: b.id,
        lineMatches: [{ lineIndex: 1, itemId: sales.items.c }],
        actorId: S_ACTOR,
      }),
    );
    expect(resolved.matchStatus).toBe("MATCHED");
    expect(resolved.reviewedBy).toBe(S_ACTOR);
    const summary = resolved.matchSummary as { lines: { rule: string; itemId: string | null; itemSku: string }[] };
    expect(summary.lines[0]!.rule).toBe("MANUAL");
    expect(summary.lines[0]!.itemSku).toBe("S-C");
  });

  it("the resolution refuses a line already matched above the floor (fail-closed)", async () => {
    const rows = await withTenant(TENANT_S, () => staging.list({ connectionId: connection.id, matchStatus: "MATCHED", limit: 100 }));
    const c = rows.find((row) => row.channelOrderId === "STG-C")!;
    await expect(
      withTenant(TENANT_S, () =>
        staging.resolveMatch({
          stagingId: c.id,
          lineMatches: [{ lineIndex: 1, itemId: sales.items.a }],
          actorId: S_ACTOR,
        }),
      ),
    ).rejects.toThrow(/already matched/);
  });

  it("the CONFLICT row refuses the resolution typed (ADR-0012 — the human resolves the conflict itself)", async () => {
    const rows = await withTenant(TENANT_S, () => staging.list({ connectionId: connection.id, limit: 100 }));
    const conflicted = rows.find((row) => row.channelOrderId === "STG-A")!;
    expect(conflicted.matchStatus).toBe("CONFLICT");
    await expect(
      withTenant(TENANT_S, () =>
        staging.resolveMatch({
          stagingId: conflicted.id,
          lineMatches: [{ lineIndex: 1, itemId: sales.items.a }],
          actorId: S_ACTOR,
        }),
      ),
    ).rejects.toThrow(/CONFLICT/);
  });

  it("an unknown staging id refuses with NO existence oracle (A7 parity)", async () => {
    await expect(
      withTenant(TENANT_S, () =>
        staging.getStagedOrder("00000000-0000-4000-8000-00000000000e"),
      ),
    ).rejects.toThrow(StagedOrderNotFoundError);
  });
});

describe("PHASE-056 W-105: the DRAFT mapping through the EXISTING service", () => {
  it("maps a MATCHED row to a REAL sales-invoice DRAFT (the order's own lines + prices) → DRAFTED with the link", async () => {
    const rows = await withTenant(TENANT_S, () => staging.list({ connectionId: connection.id, limit: 100 }));
    const b = rows.find((row) => row.channelOrderId === "STG-B")!;
    expect(b.matchStatus).toBe("MATCHED");
    const drafted = await withTenant(TENANT_S, () =>
      staging.mapToDraft({
        stagingId: b.id,
        customerId: sales.customerId,
        branchId: sales.branchId,
        actorId: S_ACTOR,
      }),
    );
    expect(drafted.matchStatus).toBe("DRAFTED");
    expect(drafted.draftInvoiceId).not.toBeNull();
    // The draft is a REAL invoice through the EXISTING service — a DRAFT,
    // posting a human act (never auto-posted by the staging rail).
    const invoice = await withTenant(TENANT_S, () => salesInvoices.find(drafted.draftInvoiceId!));
    expect(invoice.status).toBe("DRAFT");
    expect(invoice.customerId).toBe(sales.customerId);
    const withLines = await withTenant(TENANT_S, () => salesInvoices.findWithLines(drafted.draftInvoiceId!));
    expect(withLines.lines).toHaveLength(1);
    expect(withLines.lines[0]!.itemId).toBe(sales.items.c);
    expect(Number(withLines.lines[0]!.qty)).toBe(2);
  });

  it("the mapped draft mapping is IDEMPOTENT (a re-call returns the recorded link — never a second draft)", async () => {
    const rows = await withTenant(TENANT_S, () => staging.list({ connectionId: connection.id, limit: 100 }));
    const b = rows.find((row) => row.channelOrderId === "STG-B")!;
    const again = await withTenant(TENANT_S, () =>
      staging.mapToDraft({
        stagingId: b.id,
        customerId: sales.customerId,
        branchId: sales.branchId,
        actorId: S_ACTOR,
      }),
    );
    expect(again.draftInvoiceId).toBe(b.draftInvoiceId);
    const su = await superuserClient();
    const counts = await su.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM sales_invoices WHERE note LIKE '%STG-B%'`,
    );
    expect(Number(counts.rows[0]!.count)).toBe(1);
  });

  it("the foreign-currency floor: a non-base staged order maps only with the operator's exchange rate (a human decision)", async () => {
    fakeSalla.enqueueOrders([
      {
        channelOrderId: "STG-USD",
        orderDate: "2026-06-15T10:00:00Z",
        currencyCode: "USD",
        total: "10.00",
        items: [{ sku: "S-A", qty: 1, unitPrice: "10.000000" }],
        customerName: null,
      },
    ]);
    await withTenant(TENANT_S, () =>
      staging.importOrders({ connectionId: connection.id, batchKey: "staging-batch-005", actorId: S_ACTOR }),
    );
    const rows = await withTenant(TENANT_S, () => staging.list({ connectionId: connection.id, limit: 100 }));
    const usd = rows.find((row) => row.channelOrderId === "STG-USD")!;
    await expect(
      withTenant(TENANT_S, () =>
        staging.mapToDraft({ stagingId: usd.id, customerId: sales.customerId, branchId: sales.branchId, actorId: S_ACTOR }),
      ),
    ).rejects.toThrow(/exchange rate/);
  });
});
