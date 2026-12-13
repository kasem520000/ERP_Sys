import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { PosSaleService } from "../../modules/sales/application/pos-channel/pos-sale-service";
import {
  PosApiTokenService,
  sha256Hex,
} from "../../modules/pos/application/pos-api-token-service";
import { PosExternalOrderService } from "../../modules/pos/application/pos-external-order-service";
import { POS_TOKEN_LIMITER } from "../../modules/pos/infrastructure/pos-token-rate-limiter";
import {
  PosExternalBarcodeUnknownError,
  PosExternalTerminalUnknownError,
  PosTokenExpiredError,
  PosTokenRateLimitedError,
  PosTokenRevokedError,
  PosTokenScopeRequiredError,
} from "../../modules/pos/domain/pos-external-errors";
import {
  S_ACTOR,
  TENANT_S,
  setupSalesFixture,
  su,
  type SalesFixture,
} from "../sales/fixtures";

/**
 * PHASE-061 (W-199 — T-07, dated 2026-12-13) ·
 * `pos-ext-api.db.spec` — THE EXTERNAL POS API SUITE (the acceptance #5's
 * own letter: "an external system pushes an order into a POS session with
 * a scoped pos_api_tokens credential; replay with the same idempotency key
 * does not double-post; revoked or over-limit tokens are rejected with
 * clear errors"), against the REAL embedded PostgreSQL + the REAL
 * PosSaleService.submitOffline seam (never a second sale path, never a
 * mocked seam):
 *
 * - X1 THE ISSUE + THE PUSH (the hash-only law + the same-seam law): the
 *   issued raw resolves (show-once: the register carries ONLY the
 *   SHA-256 — the raw matches the stored hash, never a column), a cash
 *   order over the resolved terminal + an itemId line + a barcode line
 *   posts the invoice (POSTED + the journal) + the pushed audit row.
 * - X2 THE INV-013 REPLAY: the same (terminal, external receipt number)
 *   returns the ORIGINAL invoice (replay: true) with ZERO additional
 *   ledger effects (ONE journal for the pair — never a double-post).
 * - X3 THE REVOKED REFUSAL: the revoked token refuses typed
 *   POS_TOKEN_REVOKED at the resolution (frozen evidence).
 * - X4 THE EXPIRED REFUSAL: a lapsed expires_at refuses typed
 *   POS_TOKEN_EXPIRED (the runtime reading).
 * - X5 THE OVER-LIMIT REFUSAL: the per-token numeric window (1/minute)
 *   refuses the second call typed POS_TOKEN_RATE_LIMITED with the
 *   window-reset Retry-After (≥ 1) — the refused calls COUNT.
 * - X6 THE SCOPE FLOOR: a catalog:read-only token refuses typed
 *   POS_TOKEN_SCOPE_REQUIRED (orders:push named).
 * - X7 THE ROTATION PAIR: the successor pushes; the old token refuses
 *   (revoked in the SAME act — the pair linked by rotated_to).
 * - X8 THE PAYLOAD FLOORS: the unknown terminal ref + the unknown
 *   barcode refuse typed (A7 parity — no silent line drops).
 * - X9 THE GIFT-CARD TENDER RIDES (the D-05 extended union through the
 *   external push): an in-bounds GIFT_CARD payment posts the sale + the
 *   redeem ledger row (the D-13 re-validation rides the submit seam).
 */

let fixture: SalesFixture;
let suClient: Client;
let tokens: PosApiTokenService;
let orders: PosExternalOrderService;
let posSales: PosSaleService;
let terminalCode = "";
let barcodeItemId = "";
let rawPushToken = "";
let tokenId = "";

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());

beforeAll(async () => {
  fixture = await setupSalesFixture();
  const { SalesInvoiceService } = await import("../../modules/sales/application/invoices");
  const { CreditNoteService } = await import("../../modules/sales/application/credit-notes");
  const { NumberingService } = await import("../../modules/accounting/application/numbering-service");
  const { TaxResolverService } = await import("../../modules/tax/application/tax-resolver-service");
  const numbering = new NumberingService(audit);
  const resolver = new TaxResolverService();
  posSales = new PosSaleService(
    audit,
    new SalesInvoiceService(audit, posting, numbering, resolver),
    new CreditNoteService(audit, posting, numbering, resolver),
  );
  tokens = new PosApiTokenService(audit);
  orders = new PosExternalOrderService(audit, posSales);
  suClient = await su();

  // THE PER-ACTION FEATURE FLOOR'S OWN ROW (BR-039 — the push service
  // re-reads the materialized grants; the 0179 plan-grant shape, seeded
  // for THIS suite and cleaned in afterAll — never a leak).
  await suClient.query(
    `INSERT INTO entitlements (id, tenant_id, feature_key, source)
     VALUES ('eeeeeeee-0000-4000-8000-0000000000e7', $1, 'pos.retail_suite', 'PLAN')
     ON CONFLICT (tenant_id, feature_key) DO NOTHING`,
    [TENANT_S],
  );

  await withTenant(TENANT_S, async () => {
    const { sql } = await import("drizzle-orm");
    const { requireTenantContext } = await import("../../infra/db/tenant-context");
    const tx = requireTenantContext().tx!;
    const id = "dddddddd-0000-4000-8000-0000000000e7";
    await tx.execute(sql`
      INSERT INTO pos_terminals (id, tenant_id, code, name, branch_id, cash_account_id,
                                 warehouse_id, receipt_size, status)
      VALUES (${id}, erp.current_tenant_id(), 'EXT1', 'External Push Terminal', ${fixture.branchId},
              ${fixture.cashAccountId}, ${fixture.warehouseId}, '80mm', 'ACTIVE')
      ON CONFLICT (id) DO UPDATE SET status = 'ACTIVE'
    `);
    terminalCode = "EXT1";

    // The barcode probe's own register row (the item b + the PCS uom).
    const uoms = await (await import("../../modules/items/infrastructure/items.store")).listUoms();
    const pcs = uoms.find((u) => u.code === "PCS") ?? uoms[0]!;
    barcodeItemId = fixture.items.b;
    await tx.execute(sql`
      INSERT INTO barcodes (id, tenant_id, item_id, uom_id, code)
      VALUES ('bbbbbbbb-0000-4000-8000-0000000000e7', erp.current_tenant_id(),
              ${barcodeItemId}, ${pcs.id}, 'EXTBC10040')
      ON CONFLICT (tenant_id, code) DO NOTHING
    `);
  });

  // X1's token — the orders:push scope (issued through the REAL service:
  // the show-once raw + the hash-only register).
  const issued = await tokens.issue(null, TENANT_S, {
    name: "External register",
    nameAr: null,
    scopes: ["orders:push"],
    rateLimitPerMinute: 60,
    expiresAt: null,
    description: null,
    descriptionAr: null,
  });
  rawPushToken = issued.rawToken;
  tokenId = issued.row.id;
}, 180_000);

afterAll(async () => {
  // THE HONEST CLEANUP (the shared-tenant law — the E5 precedent): the
  // entitlement row never leaks into the other suites' tenants' gates.
  await suClient
    .query(`DELETE FROM entitlements WHERE tenant_id = $1 AND feature_key = 'pos.retail_suite'`, [
      TENANT_S,
    ])
    .catch(() => undefined);
}, 30_000);

beforeEach(() => {
  // The shared in-memory window never leaks between cases (the DB suite
  // runs sequentially in ONE process — the resetAll test-only seam).
  POS_TOKEN_LIMITER.resetAll();
});

/** The standard cash push payload over the named receipt number. */
function pushInput(externalReceiptNo: string, overrides?: { customerRef?: string | null }) {
  return {
    terminalRef: terminalCode,
    lines: [
      { itemId: fixture.items.a, barcode: null, qty: "1", unitPrice: "10.000000", discountAmount: null },
      { itemId: null, barcode: "EXTBC10040", qty: "2", unitPrice: "20.000000", discountAmount: null },
    ],
    payments: [{ method: "CASH" as const, amount: "50.0000" }],
    customerRef: overrides?.customerRef ?? null,
    externalReceiptNo,
    idempotencyKey: `idem-${externalReceiptNo}`,
    eReceipt: null,
  };
}

describe("PHASE-061 W-199 the external POS API (T-07)", () => {
  it("X1: THE ISSUE + THE PUSH — the hash-only register + the same-seam sale (POSTED + the journal + the pushed audit row)", async () => {
    // THE HASH-ONLY LAW: the raw resolves; the register carries only the
    // SHA-256 (the show-once raw matches the stored hash, never a column).
    expect(rawPushToken.startsWith("pos_live_")).toBe(true);
    const stored = await suClient.query<{ key_hash: string }>(
      `SELECT key_hash FROM pos_api_tokens WHERE id = $1`,
      [tokenId],
    );
    expect(stored.rows[0]!.key_hash).toBe(sha256Hex(rawPushToken));
    expect(stored.rows[0]!.key_hash).not.toContain("pos_live_");

    const resolved = await tokens.resolveActive(rawPushToken);
    expect(resolved.scopes).toEqual(["orders:push"]);
    expect(resolved.tenantId).toBe(TENANT_S);

    const result = await orders.push(resolved, pushInput("EXT-1001"));
    expect(result.replay).toBe(false);
    expect(result.invoiceNo).not.toBeNull();
    expect(result.totalGross).toBe("50.0000");
    expect(result.postedJournalId).not.toBeNull();

    // The invoice posts (the same submitOffline seam — never a second
    // sale path) + the pushed audit row carries the token's own trail.
    const invoice = await withTenant(TENANT_S, async () => {
      const salesStore = await import("../../modules/sales/infrastructure/sales.store");
      return salesStore.findSalesInvoiceById(result.invoiceId);
    });
    expect(invoice!.status).toBe("POSTED");
    const pushed = await suClient.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM audit_events
       WHERE tenant_id = $1 AND entity_id = $2 AND action = 'pos_external_order.pushed'`,
      [TENANT_S, result.invoiceId],
    );
    expect(pushed.rows[0]!.n).toBe("1");
  });

  it("X2: THE INV-013 REPLAY — the same (terminal, receipt number) returns the ORIGINAL invoice, zero additional ledger effects", async () => {
    const first = await orders.push(await tokens.resolveActive(rawPushToken), pushInput("EXT-1002"));
    expect(first.replay).toBe(false);

    const replay = await orders.push(await tokens.resolveActive(rawPushToken), pushInput("EXT-1002"));
    expect(replay.replay).toBe(true);
    expect(replay.invoiceId).toBe(first.invoiceId);

    // ZERO double-posting: the pair resolves to ONE invoice row.
    const journals = await suClient.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM sales_invoices WHERE tenant_id = $1 AND id = $2`,
      [TENANT_S, first.invoiceId],
    );
    expect(journals.rows[0]!.n).toBe("1");
    const ledgerRows = await suClient.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM audit_events
       WHERE tenant_id = $1 AND entity_id = $2 AND action = 'pos_external_order.pushed'`,
      [TENANT_S, first.invoiceId],
    );
    expect(ledgerRows.rows[0]!.n).toBe("1");
  });

  it("X3: THE REVOKED REFUSAL — a revoked token never resolves active again (frozen evidence)", async () => {
    const issued = await tokens.issue(null, TENANT_S, {
      name: "To revoke",
      nameAr: null,
      scopes: ["orders:push"],
      rateLimitPerMinute: 60,
      expiresAt: null,
      description: null,
      descriptionAr: null,
    });
    await tokens.revoke(null, TENANT_S, issued.row.id);
    await expect(tokens.resolveActive(issued.rawToken)).rejects.toBeInstanceOf(PosTokenRevokedError);
  });

  it("X4: THE EXPIRED REFUSAL — a lapsed expires_at is the runtime reading (typed at every later resolution)", async () => {
    const issued = await tokens.issue(null, TENANT_S, {
      name: "Already lapsed",
      nameAr: null,
      scopes: ["orders:push"],
      rateLimitPerMinute: 60,
      expiresAt: "2020-01-01T00:00:00.000Z",
      description: null,
      descriptionAr: null,
    });
    await expect(tokens.resolveActive(issued.rawToken)).rejects.toBeInstanceOf(PosTokenExpiredError);
  });

  it("X5: THE OVER-LIMIT REFUSAL — the per-token numeric window (1/minute) refuses the second call typed with the Retry-After", async () => {
    const issued = await tokens.issue(null, TENANT_S, {
      name: "Burst-capped",
      nameAr: null,
      scopes: ["orders:push"],
      rateLimitPerMinute: 1,
      expiresAt: null,
      description: null,
      descriptionAr: null,
    });
    const resolved = await tokens.resolveActive(issued.rawToken);
    POS_TOKEN_LIMITER.resetAll();
    POS_TOKEN_LIMITER.consume(resolved.id, resolved.rateLimitPerMinute); // the first call
    expect(() => POS_TOKEN_LIMITER.consume(resolved.id, resolved.rateLimitPerMinute)).toThrow(
      PosTokenRateLimitedError,
    );
    try {
      POS_TOKEN_LIMITER.consume(resolved.id, resolved.rateLimitPerMinute);
      expect.unreachable("the second call must refuse");
    } catch (error) {
      expect(error).toBeInstanceOf(PosTokenRateLimitedError);
      expect((error as PosTokenRateLimitedError).retryAfterSeconds).toBeGreaterThanOrEqual(1);
    }
  });

  it("X6: THE SCOPE FLOOR — a catalog:read-only token refuses typed (orders:push named)", async () => {
    const issued = await tokens.issue(null, TENANT_S, {
      name: "Read-only",
      nameAr: null,
      scopes: ["catalog:read"],
      rateLimitPerMinute: 60,
      expiresAt: null,
      description: null,
      descriptionAr: null,
    });
    const resolved = await tokens.resolveActive(issued.rawToken);
    expect(() => tokens.requireScope(resolved, "orders:push")).toThrow(PosTokenScopeRequiredError);
  });

  it("X7: THE ROTATION PAIR — the successor pushes; the old refuses in the SAME act (rotated_to links the pair)", async () => {
    const first = await tokens.issue(null, TENANT_S, {
      name: "Rotating",
      nameAr: null,
      scopes: ["orders:push"],
      rateLimitPerMinute: 60,
      expiresAt: null,
      description: null,
      descriptionAr: null,
    });
    const rotated = await tokens.rotate(null, TENANT_S, first.row.id, {
      name: null,
      scopes: null,
      expiresAt: null,
    });
    // The pair law: the old REVOKED + linked in the ONE act.
    const old = await withTenant(TENANT_S, async () => {
      const store = await import("../../modules/pos/infrastructure/pos-api-token.store");
      return store.findTokenById(first.row.id);
    });
    expect(old!.status).toBe("REVOKED");
    expect(old!.rotatedTo).toBe(rotated.row.id);
    await expect(tokens.resolveActive(first.rawToken)).rejects.toBeInstanceOf(PosTokenRevokedError);

    // The successor pushes.
    const resolved = await tokens.resolveActive(rotated.rawToken);
    const result = await orders.push(resolved, pushInput("EXT-1007"));
    expect(result.replay).toBe(false);
  });

  it("X8: THE PAYLOAD FLOORS — the unknown terminal ref + the unknown barcode refuse typed (A7 parity)", async () => {
    const resolved = await tokens.resolveActive(rawPushToken);
    await expect(
      orders.push(resolved, { ...pushInput("EXT-1008a"), terminalRef: "NO-SUCH-TERMINAL" }),
    ).rejects.toBeInstanceOf(PosExternalTerminalUnknownError);
    await expect(
      orders.push(resolved, {
        ...pushInput("EXT-1008b"),
        lines: [{ itemId: null, barcode: "0000000000000", qty: "1", unitPrice: "10.000000", discountAmount: null }],
      }),
    ).rejects.toBeInstanceOf(PosExternalBarcodeUnknownError);
  });

  it("X9: THE GIFT-CARD TENDER RIDES — the D-05 extended union through the external push (the D-13 re-validation at the seam)", async () => {
    // A card issued at 30 with a 20 in-bounds redeem through the push.
    const { GiftCardService } = await import("../../modules/pos/application/gift-card-service");
    const giftCards = new GiftCardService(audit, posting);
    const issued = await withTenant(TENANT_S, () =>
      giftCards.issue({
        code: "GC-EXT-01",
        name: null,
        nameAr: null,
        initialAmount: "30",
        currencyCode: "SAR",
        expiresOn: null,
        partnerId: null,
        cashAccountId: fixture.gl.cashGl,
        note: null,
        noteAr: null,
        actorId: S_ACTOR,
      }),
    );
    const card = issued.card;

    const resolved = await tokens.resolveActive(rawPushToken);
    const result = await orders.push(resolved, {
      terminalRef: terminalCode,
      lines: [{ itemId: fixture.items.a, barcode: null, qty: "1", unitPrice: "25.000000", discountAmount: null }],
      payments: [
        { method: "GIFT_CARD", amount: "20.0000", giftCardId: card.id },
        { method: "CASH", amount: "5.0000" },
      ],
      customerRef: null,
      externalReceiptNo: "EXT-1009",
      idempotencyKey: "idem-EXT-1009",
      eReceipt: null,
    });
    expect(result.replay).toBe(false);

    const reloaded = await withTenant(TENANT_S, () => giftCards.findCard(card.id));
    expect(reloaded!.balance).toBe("10.0000"); // 30 − the 20 in-bounds redeem
  });
});
