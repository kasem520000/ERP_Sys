import { describe, expect, it } from "vitest";

import { ROUTE_PERMISSIONS } from "../../../infra/auth/route-permissions";
import {
  PaymentRefundAmountInvalidError,
  PaymentRefundPaymentRefMissingError,
  PaymentRefundReceiptMissingError,
  PaymentRefundStateInvalidError,
} from "../domain/payment-link-errors";

/**
 * PHASE-056 (W-102 — T-07): the refunds rail's unit battery — the registry's
 * own route row (the refunds' own permission key per D-03's letter) + the
 * typed refusal family's own shapes (the lifecycle floor, the money floors,
 * the join-key floor, the mirror-anchor floor — every refusal bilingual,
 * fail-closed, named). The DB-side arms (the provider refund call + the
 * reversal journal through the ONE posting engine + the never-over-refund
 * floors over real PostgreSQL + the webhook-replay never-double-reverse
 * proofs) live in __db__/payments/refunds.db.spec.
 */

describe("PHASE-056 W-102: the registry's own route row (the refunds' own key)", () => {
  it("ROUTE_PERMISSIONS carries the refund request on billing.refunds.manage (D-03's one-key-per-area letter)", () => {
    const rows = ROUTE_PERMISSIONS.filter(
      (rule) => rule.path === "/api/v1/billing/payment-links/:id/refund",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.method).toBe("POST");
    expect(rows[0]?.permission).toBe("billing.refunds.manage");
  });

  it("the refund row is the ONLY billing.refunds.manage row (the key's own area)", () => {
    const rows = ROUTE_PERMISSIONS.filter(
      (rule) => rule.permission === "billing.refunds.manage",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.path).toBe("/api/v1/billing/payment-links/:id/refund");
  });
});

describe("PHASE-056 W-102: the typed refusal family (acceptance #5's own floors — fail-closed, named, bilingual)", () => {
  it("the lifecycle refusal names the link + its state (only a PAID link refunds)", () => {
    const error = new PaymentRefundStateInvalidError("PL-2026-000001", "ISSUED");
    expect(error.code).toBe("PAYMENT_REFUND_STATE_INVALID");
    expect(error.message).toContain("PL-2026-000001");
    expect(error.message).toContain("ISSUED");
  });

  it("the money refusal names the bounds (the never-over-refund floor)", () => {
    const error = new PaymentRefundAmountInvalidError({
      requested: "300.0000",
      remaining: "250.0000",
      refunded: "0.0000",
      amount: "250.0000",
    });
    expect(error.code).toBe("PAYMENT_REFUND_AMOUNT_INVALID");
    expect(error.message).toContain("300.0000");
    expect(error.message).toContain("250.0000");
  });

  it("the join-key refusal names the link (the provider's payment ref is never guessed)", () => {
    const error = new PaymentRefundPaymentRefMissingError("PL-2026-000001");
    expect(error.code).toBe("PAYMENT_REFUND_PAYMENT_REF_MISSING");
    expect(error.message).toContain("PL-2026-000001");
  });

  it("the mirror-anchor refusal names the receipt law (the rate's own anchor)", () => {
    const error = new PaymentRefundReceiptMissingError("PL-2026-000001");
    expect(error.code).toBe("PAYMENT_REFUND_RECEIPT_MISSING");
    expect(error.message).toContain("PL-2026-000001");
  });

  it("every refusal carries its bilingual pair (the dictionary's own law)", () => {
    for (const error of [
      new PaymentRefundStateInvalidError("PL-2026-000001", "EXPIRED"),
      new PaymentRefundAmountInvalidError({
        requested: "0.0000",
        remaining: "250.0000",
        refunded: "0.0000",
        amount: "250.0000",
      }),
      new PaymentRefundPaymentRefMissingError("PL-2026-000001"),
      new PaymentRefundReceiptMissingError("PL-2026-000001"),
    ]) {
      const details = error.details as { bilingual?: { ar?: string; en?: string } };
      expect(details.bilingual?.ar).toBeTruthy();
      expect(details.bilingual?.en).toBeTruthy();
    }
  });
});
