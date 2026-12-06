/**
 * PHASE-056 (W-101 — T-06, D-07): the inbound provider webhook's own domain
 * folds — the platform's documented HMAC signature scheme + the event
 * payload contract. THE HONESTY FLOOR (the red line §6.4): the signature
 * scheme is THE PLATFORM'S OWN documented convention (the PHASE-014
 * billing-webhook precedent verbatim — `t={unix},v1=HMAC-SHA256(secret,
 * "{t}.{rawBody}")` with the 300-second tolerance window + the S-11
 * dual-secret rotation window); the live providers' callback-auth
 * configuration rides the DR-002 pre-production checklist, never a
 * fabricated provider convention.
 *
 * THE PAYLOAD CONTRACT (the platform's documented webhook envelope — the
 * adapters normalize each provider's real callback shape into this at the
 * edge; the fake authority speaks it natively): `{id, type, created_unix,
 * data: {provider_ref, status, amount, currency}}` — the provider's own
 * event id (INV-041's dedup axis), the event type, and the provider's
 * invoice object carrying the provider_ref (the link's join key) + the
 * claimed status/amount. THE VERIFICATION FLOOR: the claim is NEVER
 * trusted alone — the service re-fetches the authoritative object through
 * the port before any posting (the callback-verification floor, W-99's
 * own law).
 */
import { createHmac, timingSafeEqual } from "node:crypto";

import { env } from "../../../config/env";

/** The PHASE-014 tolerance window (5 minutes), verbatim. */
export const PAYMENTS_WEBHOOK_TOLERANCE_SECONDS = 300;

/** The dev-default LOCAL-ONLY secret (the BILLING_WEBHOOK_SECRET envelope). */
export function paymentsWebhookSecret(): string {
  if (env.PAYMENTS_WEBHOOK_SECRET !== undefined && env.PAYMENTS_WEBHOOK_SECRET !== "") {
    return env.PAYMENTS_WEBHOOK_SECRET;
  }
  return "local-dev-payments-webhook-secret";
}

/**
 * The S-11 dual-secret rotation window (the PHASE-024 class): the CURRENT
 * secret first, then the PREVIOUS one while the provider-coordinated
 * rotation lands.
 */
export function acceptedPaymentsWebhookSecrets(): readonly string[] {
  const current = paymentsWebhookSecret();
  const previous = env.PAYMENTS_WEBHOOK_SECRET_PREVIOUS;
  if (previous === undefined || previous === "" || previous === current) {
    return [current];
  }
  return [current, previous];
}

/** Sign a webhook delivery (the platform's documented scheme). */
export function signPaymentsWebhook(
  rawBody: string,
  atUnixSeconds: number,
  secret: string,
): string {
  const mac = createHmac("sha256", secret).update(`${atUnixSeconds}.${rawBody}`).digest("hex");
  return `t=${atUnixSeconds},v1=${mac}`;
}

export type PaymentsWebhookVerdict =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: "malformed" | "stale" | "mismatch" };

/** Verify a signature header against raw bytes (constant-time compare). */
export function verifyPaymentsWebhookSignature(
  rawBody: string,
  signatureHeader: string,
  secret: string,
  nowUnixSeconds: number,
): PaymentsWebhookVerdict {
  const match = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(signatureHeader.trim());
  if (match === null) {
    return { ok: false, reason: "malformed" };
  }
  const timestamp = Number(match[1]);
  if (
    !Number.isFinite(timestamp) ||
    Math.abs(nowUnixSeconds - timestamp) > PAYMENTS_WEBHOOK_TOLERANCE_SECONDS
  ) {
    return { ok: false, reason: "stale" };
  }
  const expected = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
  const givenHex = match[2] ?? "";
  const given = Buffer.from(givenHex, "hex");
  const want = Buffer.from(expected, "hex");
  if (given.length !== want.length || !timingSafeEqual(given, want)) {
    return { ok: false, reason: "mismatch" };
  }
  return { ok: true };
}

/** The rotation-aware verification (malformed/stale are secret-independent). */
export function verifyPaymentsWebhookWithRotation(
  rawBody: string,
  signatureHeader: string,
  nowUnixSeconds: number,
): PaymentsWebhookVerdict {
  for (const secret of acceptedPaymentsWebhookSecrets()) {
    const verdict = verifyPaymentsWebhookSignature(rawBody, signatureHeader, secret, nowUnixSeconds);
    if (verdict.ok) {
      return verdict;
    }
    if (verdict.reason !== "mismatch") {
      return verdict;
    }
  }
  return { ok: false, reason: "mismatch" };
}

/** The platform's documented webhook envelope (the payload contract). */
export interface PaymentsWebhookPayload {
  /** The provider's own event id — INV-041's dedup axis. */
  readonly id: string;
  /** The event type (the dotted shape — e.g. `payment.paid`). */
  readonly type: string;
  readonly created_unix: number;
  /** The provider's invoice object (the claimed state — never trusted alone). */
  readonly data: {
    /** The provider's invoice id — the link's own join key. */
    readonly provider_ref: string;
    /** The provider's payment id when the callback carries one (PHASE-056
     * W-102 — the refund rail's own join key, recorded at the paid event's
     * processing seam; absent = the callback carried none). */
    readonly payment_ref?: string;
    /** The provider's BNPL plan when the checkout is BNPL-mode (PHASE-056
     * W-103 — the Tamara/Tabby-style capture: the provider's payment
     * response carrying the installment plan + its own fee figure; the
     * honesty floor: the fee exists ONLY as the provider's response or a
     * documented fixture — never a claimed tariff). */
    readonly bnpl?: PaymentsWebhookBnpl;
    readonly status: string;
    readonly amount: number;
    readonly currency: string;
  };
}

/** The provider's BNPL plan block (the Tamara/Tabby style). */
export interface PaymentsWebhookBnpl {
  /** The plan's installment count. */
  readonly installments: number;
  /** The plan's frequency (the platform's own installment vocabulary). */
  readonly frequency: "WEEKLY" | "BIWEEKLY" | "MONTHLY" | "QUARTERLY";
  /** The provider's own fee in the smallest currency unit (750 = 7.50 SAR). */
  readonly fee_amount: number;
}

export type PaymentsWebhookParse =
  | { readonly ok: true; readonly payload: PaymentsWebhookPayload }
  | { readonly ok: false; readonly reason: "shape" };

/** Parse the envelope from the raw body (fail-closed, typed — no partial parse). */
export function parsePaymentsWebhook(rawBody: string): PaymentsWebhookParse {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return { ok: false, reason: "shape" };
  }
  if (typeof parsed !== "object" || parsed === null) {
    return { ok: false, reason: "shape" };
  }
  const candidate = parsed as Record<string, unknown>;
  const { id, type, created_unix, data } = candidate;
  if (
    typeof id !== "string" ||
    id.length < 1 ||
    id.length > 128 ||
    typeof type !== "string" ||
    type.length < 3 ||
    type.length > 60 ||
    typeof created_unix !== "number" ||
    !Number.isFinite(created_unix) ||
    typeof data !== "object" ||
    data === null
  ) {
    return { ok: false, reason: "shape" };
  }
  const payload = data as Record<string, unknown>;
  if (
    typeof payload.provider_ref !== "string" ||
    payload.provider_ref.length < 1 ||
    payload.provider_ref.length > 128 ||
    typeof payload.status !== "string" ||
    typeof payload.amount !== "number" ||
    !Number.isFinite(payload.amount) ||
    typeof payload.currency !== "string"
  ) {
    return { ok: false, reason: "shape" };
  }
  // PHASE-056 (W-102 — T-07): the OPTIONAL payment_ref — the provider's
  // payment id when the callback carries one (the refund rail's join key,
  // recorded at the paid seam; absent = the callback carried none — never
  // a partial parse on the optional fields).
  const paymentRefUnknown = payload.payment_ref;
  if (paymentRefUnknown !== undefined && paymentRefUnknown !== null) {
    if (
      typeof paymentRefUnknown !== "string" ||
      paymentRefUnknown.length < 1 ||
      paymentRefUnknown.length > 128
    ) {
      return { ok: false, reason: "shape" };
    }
  }
  const paymentRef =
    typeof paymentRefUnknown === "string" && paymentRefUnknown.length >= 1
      ? paymentRefUnknown
      : undefined;
  // PHASE-056 (W-103 — T-08): the OPTIONAL bnpl block — the provider's
  // payment response carrying the Tamara/Tabby-style installment plan
  // when the checkout is BNPL-mode (the honesty floor: the fee exists ONLY
  // as the provider's response or a documented fixture, never a claimed
  // tariff; fail-closed parse — no partial parse on the optional block).
  const bnplUnknown = payload.bnpl;
  let bnpl: PaymentsWebhookBnpl | undefined;
  if (bnplUnknown !== undefined && bnplUnknown !== null) {
    if (typeof bnplUnknown !== "object") {
      return { ok: false, reason: "shape" };
    }
    const candidate = bnplUnknown as Record<string, unknown>;
    const { installments, frequency, fee_amount } = candidate;
    if (
      typeof installments !== "number" ||
      !Number.isInteger(installments) ||
      installments < 1 ||
      installments > 120 ||
      typeof frequency !== "string" ||
      !["WEEKLY", "BIWEEKLY", "MONTHLY", "QUARTERLY"].includes(frequency) ||
      typeof fee_amount !== "number" ||
      !Number.isFinite(fee_amount) ||
      fee_amount < 0
    ) {
      return { ok: false, reason: "shape" };
    }
    bnpl = {
      installments,
      frequency: frequency as PaymentsWebhookBnpl["frequency"],
      fee_amount,
    };
  }
  return {
    ok: true,
    payload: {
      id,
      type,
      created_unix,
      data: {
        provider_ref: payload.provider_ref,
        ...(paymentRef === undefined ? {} : { payment_ref: paymentRef }),
        ...(bnpl === undefined ? {} : { bnpl }),
        status: payload.status,
        amount: payload.amount,
        currency: payload.currency,
      },
    },
  };
}

/** Build a signed delivery (the spec harness's own act — the fake authority's twin). */
export function buildPaymentsWebhookDelivery(input: {
  payload: PaymentsWebhookPayload;
  secret: string;
  nowUnixSeconds: number;
}): { rawBody: string; signature: string } {
  const rawBody = JSON.stringify(input.payload);
  return {
    rawBody,
    signature: signPaymentsWebhook(rawBody, input.nowUnixSeconds, input.secret),
  };
}
