import { describe, expect, it } from "vitest";

import { PUBLIC_ROUTES } from "../../../infra/auth/route-permissions";
import {
  PAYMENTS_WEBHOOK_TOLERANCE_SECONDS,
  acceptedPaymentsWebhookSecrets,
  buildPaymentsWebhookDelivery,
  parsePaymentsWebhook,
  paymentsWebhookSecret,
  signPaymentsWebhook,
  verifyPaymentsWebhookSignature,
  verifyPaymentsWebhookWithRotation,
  type PaymentsWebhookPayload,
} from "../domain/provider-webhook";

/**
 * PHASE-056 (W-101 — T-06): the inbound provider webhook's unit battery —
 * the platform's documented HMAC scheme (the PHASE-014 billing-webhook
 * precedent verbatim): the sign/verify round-trip, the malformed/stale/
 * mismatch refusals, the dual-secret rotation window, the payload
 * envelope's parse contract (fail-closed, no partial parse), and the
 * delivery builder. The DB-side arms (the INV-041 ledger + the receipt
 * posting + G-73's tie) live in __db__/payments/provider-events.db.spec.
 */

const SECRET = "test-payments-webhook-secret";
const NOW = 1_800_000_000;

function samplePayload(): PaymentsWebhookPayload {
  return {
    id: "evt_20261206_000001",
    type: "payment.paid",
    created_unix: NOW,
    data: {
      provider_ref: "fkinv_88888888_000001",
      status: "paid",
      amount: 2500000,
      currency: "SAR",
    },
  };
}

describe("PHASE-056 W-101: the platform's documented HMAC signature scheme (the PHASE-014 precedent)", () => {
  it("the tolerance window is the PHASE-014 300-second constant", () => {
    expect(PAYMENTS_WEBHOOK_TOLERANCE_SECONDS).toBe(300);
  });

  it("PUBLIC_ROUTES carries the inbound provider webhook (the signature IS the authentication)", () => {
    expect(
      PUBLIC_ROUTES.some(
        (route) => route.method === "POST" && route.path === "/api/v1/payments/webhooks/:provider",
      ),
    ).toBe(true);
  });

  it("signs and verifies (the t=…,v1=… round-trip over \"{t}.{rawBody}\")", () => {
    const rawBody = JSON.stringify(samplePayload());
    const signature = signPaymentsWebhook(rawBody, NOW, SECRET);
    expect(signature).toMatch(/^t=\d+,v1=[0-9a-f]{64}$/);
    expect(verifyPaymentsWebhookSignature(rawBody, signature, SECRET, NOW)).toEqual({ ok: true });
  });

  it("refuses malformed headers (never a partial parse)", () => {
    const rawBody = JSON.stringify(samplePayload());
    expect(verifyPaymentsWebhookSignature(rawBody, "garbage", SECRET, NOW)).toEqual({
      ok: false,
      reason: "malformed",
    });
    expect(verifyPaymentsWebhookSignature(rawBody, `t=${NOW}`, SECRET, NOW)).toEqual({
      ok: false,
      reason: "malformed",
    });
  });

  it("refuses stale timestamps (outside the ±300s window)", () => {
    const rawBody = JSON.stringify(samplePayload());
    const stale = signPaymentsWebhook(rawBody, NOW - PAYMENTS_WEBHOOK_TOLERANCE_SECONDS - 1, SECRET);
    expect(verifyPaymentsWebhookSignature(rawBody, stale, SECRET, NOW)).toEqual({
      ok: false,
      reason: "stale",
    });
  });

  it("refuses signature mismatches (fail-closed, constant-time compare)", () => {
    const rawBody = JSON.stringify(samplePayload());
    const signature = signPaymentsWebhook(rawBody, NOW, "another-secret");
    expect(verifyPaymentsWebhookSignature(rawBody, signature, SECRET, NOW)).toEqual({
      ok: false,
      reason: "mismatch",
    });
    // A tampered body under a valid signature mismatches too.
    const good = signPaymentsWebhook(rawBody, NOW, SECRET);
    expect(verifyPaymentsWebhookSignature(`${rawBody} `, good, SECRET, NOW)).toEqual({
      ok: false,
      reason: "mismatch",
    });
  });

  it("the rotation window: the current secret first, then the previous (the S-11 class)", () => {
    expect(acceptedPaymentsWebhookSecrets().length).toBeGreaterThanOrEqual(1);
    expect(paymentsWebhookSecret()).toContain("webhook-secret");
    // The rotation-aware verify accepts the previous secret's signature
    // while the window is open (this test env has no previous set — the
    // single-secret path; the shape is the PHASE-024 precedent's own).
    const rawBody = JSON.stringify(samplePayload());
    const signature = signPaymentsWebhook(rawBody, NOW, paymentsWebhookSecret());
    expect(verifyPaymentsWebhookWithRotation(rawBody, signature, NOW)).toEqual({ ok: true });
    // malformed/stale surface immediately (secret-independent).
    expect(verifyPaymentsWebhookWithRotation(rawBody, "garbage", NOW)).toEqual({
      ok: false,
      reason: "malformed",
    });
  });

  it("the delivery builder produces the signed pair (the spec harness's own act)", () => {
    const payload = samplePayload();
    const delivery = buildPaymentsWebhookDelivery({ payload, secret: SECRET, nowUnixSeconds: NOW });
    expect(JSON.parse(delivery.rawBody)).toEqual(payload);
    expect(verifyPaymentsWebhookSignature(delivery.rawBody, delivery.signature, SECRET, NOW)).toEqual(
      { ok: true },
    );
  });
});

describe("PHASE-056 W-101: the payload envelope's parse contract (fail-closed)", () => {
  it("parses the documented envelope", () => {
    const parsed = parsePaymentsWebhook(JSON.stringify(samplePayload()));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.payload.id).toBe("evt_20261206_000001");
      expect(parsed.payload.type).toBe("payment.paid");
      expect(parsed.payload.data.provider_ref).toBe("fkinv_88888888_000001");
      expect(parsed.payload.data.status).toBe("paid");
      expect(parsed.payload.data.amount).toBe(2500000);
      expect(parsed.payload.data.currency).toBe("SAR");
    }
  });

  it("refuses non-JSON bodies (no partial parse)", () => {
    expect(parsePaymentsWebhook("not json")).toEqual({ ok: false, reason: "shape" });
  });

  it("refuses shape violations (missing/oversized/mistyped fields)", () => {
    const cases: string[] = [
      JSON.stringify({ id: "evt_1" }),
      JSON.stringify({ ...samplePayload(), id: "" }),
      JSON.stringify({ ...samplePayload(), type: "x" }),
      JSON.stringify({ ...samplePayload(), created_unix: "not-a-number" }),
      JSON.stringify({ ...samplePayload(), data: null }),
      JSON.stringify({ ...samplePayload(), data: { ...samplePayload().data, provider_ref: "" } }),
      JSON.stringify({ ...samplePayload(), data: { ...samplePayload().data, amount: "2500000" } }),
      JSON.stringify({ ...samplePayload(), data: { ...samplePayload().data, currency: 76 } }),
    ];
    for (const body of cases) {
      expect(parsePaymentsWebhook(body)).toEqual({ ok: false, reason: "shape" });
    }
  });

  it("the OPTIONAL payment_ref (PHASE-056 W-102 — the refund rail's join key): present, absent, and malformed", () => {
    // present: the provider's payment id rides the envelope's data.
    const withRef = samplePayload();
    const parsed = parsePaymentsWebhook(
      JSON.stringify({ ...withRef, data: { ...withRef.data, payment_ref: "fkpay_88888888_000001" } }),
    );
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.payload.data.payment_ref).toBe("fkpay_88888888_000001");
    }
    // absent: the envelope carried none (the refund rail refuses typed
    // fail-closed at its own seam — never a guess).
    const parsedBare = parsePaymentsWebhook(JSON.stringify(samplePayload()));
    expect(parsedBare.ok).toBe(true);
    if (parsedBare.ok) {
      expect(parsedBare.payload.data.payment_ref).toBeUndefined();
    }
    // malformed: an empty or non-string payment_ref refuses (no partial parse).
    const withEmpty = samplePayload();
    expect(
      parsePaymentsWebhook(
        JSON.stringify({ ...withEmpty, data: { ...withEmpty.data, payment_ref: "" } }),
      ),
    ).toEqual({ ok: false, reason: "shape" });
    const withTyped = samplePayload();
    expect(
      parsePaymentsWebhook(
        JSON.stringify({ ...withTyped, data: { ...withTyped.data, payment_ref: 42 } }),
      ),
    ).toEqual({ ok: false, reason: "shape" });
  });

  it("the OPTIONAL bnpl block (PHASE-056 W-103 — the Tamara/Tabby-style plan): present, absent, and malformed", () => {
    // present: the provider's payment response carrying the plan (4
    // monthly installments, the provider's own 7.50 SAR fee in minor units).
    const withBnpl = samplePayload();
    const parsed = parsePaymentsWebhook(
      JSON.stringify({
        ...withBnpl,
        data: { ...withBnpl.data, bnpl: { installments: 4, frequency: "MONTHLY", fee_amount: 750 } },
      }),
    );
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.payload.data.bnpl).toEqual({
        installments: 4,
        frequency: "MONTHLY",
        fee_amount: 750,
      });
    }
    // absent: a plain payment envelope (no BNPL block).
    const parsedBare = parsePaymentsWebhook(JSON.stringify(samplePayload()));
    expect(parsedBare.ok).toBe(true);
    if (parsedBare.ok) {
      expect(parsedBare.payload.data.bnpl).toBeUndefined();
    }
    // malformed: the count out of bounds, the frequency off the
    // platform's vocabulary, a negative fee, or a non-object — each
    // refuses (no partial parse; the honesty floor — the fee exists only
    // as the provider's response, never a claimed tariff).
    const withCount = samplePayload();
    expect(
      parsePaymentsWebhook(
        JSON.stringify({
          ...withCount,
          data: { ...withCount.data, bnpl: { installments: 0, frequency: "MONTHLY", fee_amount: 750 } },
        }),
      ),
    ).toEqual({ ok: false, reason: "shape" });
    const withFrequency = samplePayload();
    expect(
      parsePaymentsWebhook(
        JSON.stringify({
          ...withFrequency,
          data: { ...withFrequency.data, bnpl: { installments: 4, frequency: "ANNUALLY", fee_amount: 750 } },
        }),
      ),
    ).toEqual({ ok: false, reason: "shape" });
    const withNegativeFee = samplePayload();
    expect(
      parsePaymentsWebhook(
        JSON.stringify({
          ...withNegativeFee,
          data: { ...withNegativeFee.data, bnpl: { installments: 4, frequency: "MONTHLY", fee_amount: -1 } },
        }),
      ),
    ).toEqual({ ok: false, reason: "shape" });
    const withNonObject = samplePayload();
    expect(
      parsePaymentsWebhook(
        JSON.stringify({ ...withNonObject, data: { ...withNonObject.data, bnpl: "tamara" } }),
      ),
    ).toEqual({ ok: false, reason: "shape" });
  });
});
