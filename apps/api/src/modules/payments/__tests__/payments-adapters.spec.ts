/**
 * PHASE-056 (W-99 — T-04): the payments adapters' battery — the port
 * contract + the documented-shape harness e2e (acceptance #2's adapter
 * arms: authorize → capture → refund → the authoritative re-fetch — the
 * webhook's own verification floor) + the adapters' request-construction
 * and response-parsing arms against the DOCUMENTED wire shapes (recorded
 * fixtures from the public API references, the captured evidence at
 * audit-evidence/phase056-w98/) + the placeholder-port refusal arms.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ConfiguredCheckoutAdapter,
  MoyasarAdapter,
  ProviderCallError,
  TapAdapter,
} from "../adapters/provider-adapters";
import { FakePaymentsProvider, fromMinorUnits, toMinorUnits } from "../domain/payments-port";

const LINK_INPUT = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  invoiceNumber: "SAL-2026-000001",
  amount: "250.00",
  currencyCode: "SAR",
  description: "Invoice SAL-2026-000001",
  callbackUrl: "https://erp.example.test/api/v1/billing/payment-links/callback/moyasar",
  successUrl: "https://erp.example.test/billing/payment-links/return",
  backUrl: "https://erp.example.test/billing",
  expiresAt: "2027-01-01T00:00:00.000Z",
} as const;

describe("the documented smallest-currency-unit convention (the adapters' floor)", () => {
  it("converts major amounts per the documented examples (SAR 2dp, KWD 3dp)", () => {
    expect(toMinorUnits("1.00", "SAR")).toBe(100);
    expect(toMinorUnits("1.00", "KWD")).toBe(1000);
    expect(toMinorUnits("250.00", "SAR")).toBe(25_000);
    expect(fromMinorUnits(25_000, "SAR")).toBe("250.00");
    expect(fromMinorUnits(1000, "KWD")).toBe("1.000");
  });

  it("refuses non-positive amounts (the money floor)", () => {
    expect(() => toMinorUnits("0", "SAR")).toThrow();
    expect(() => toMinorUnits("-5.00", "SAR")).toThrow();
    expect(() => toMinorUnits("not-a-number", "SAR")).toThrow();
  });
});

describe("the fake authority e2e (the documented-shape harness — the fake-eta pattern)", () => {
  it("the full rail: issue → hosted checkout → the authoritative re-fetch → refund", async () => {
    const provider = new FakePaymentsProvider();
    // authorize: the link issues with the documented initiated shape.
    const link = await provider.createPaymentLink(LINK_INPUT);
    expect(link.status).toBe("initiated");
    expect(link.url).toContain("https://checkout.fake-authority.test/");
    // capture: the hosted checkout completes.
    const settled = provider.settle(link.providerRef, "paid");
    expect(settled?.status).toBe("paid");
    // the verification re-fetch (the callback-verification floor — never
    // trust the callback alone): the authoritative object carries the
    // paid state + the normalized amount.
    const fetched = await provider.fetchPaymentLink(link.providerRef);
    expect(fetched.status).toBe("paid");
    expect(fetched.paidAmount).toBe("250.00");
    expect(fetched.currencyCode).toBe("SAR");
    // refund: the full refund flips the invoice refunded.
    const paymentId = provider.invoices.get(link.providerRef)!.payments[0]!.id;
    const refund = await provider.refundPayment({
      providerRef: link.providerRef,
      paymentRef: paymentId,
      currencyCode: "SAR",
    });
    expect(refund.status).toBe("succeeded");
    const afterRefund = await provider.fetchPaymentLink(link.providerRef);
    expect(afterRefund.status).toBe("refunded");
  });

  it("the partial refund leaves the invoice paid (the never-over-refund floor at the service)", async () => {
    const provider = new FakePaymentsProvider();
    const link = await provider.createPaymentLink(LINK_INPUT);
    provider.settle(link.providerRef, "paid");
    const paymentId = provider.invoices.get(link.providerRef)!.payments[0]!.id;
    const refund = await provider.refundPayment({
      providerRef: link.providerRef,
      paymentRef: paymentId,
      amount: "100.00",
      currencyCode: "SAR",
    });
    expect(refund.status).toBe("succeeded");
    const fetched = await provider.fetchPaymentLink(link.providerRef);
    expect(fetched.status).toBe("paid");
  });

  it("the unknown reference refuses typed (never a silent success)", async () => {
    const provider = new FakePaymentsProvider();
    await expect(provider.fetchPaymentLink("nope")).rejects.toThrow(/unknown invoice/);
  });
});

describe("the Moyasar adapter (the production candidate — the documented REST shapes)", () => {
  const requests: { url: string; init: RequestInit }[] = [];
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
      requests.push({ url: String(url), init: init ?? {} });
      if (String(url).endsWith("/v1/invoices")) {
        return new Response(
          JSON.stringify({
            id: "msr_inv_001",
            status: "initiated",
            amount: 25_000,
            currency: "SAR",
            url: "https://pay.moyasar.com/invoices/msr_inv_001",
            expired_at: LINK_INPUT.expiresAt,
            payments: [],
          }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({ id: "msr_inv_001", status: "not_found_error" }), {
        status: 404,
      });
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    requests.length = 0;
  });

  it("creates the documented invoice body (smallest currency unit + the callback/success/back/expiry shapes)", async () => {
    const adapter = new MoyasarAdapter({
      baseUrl: "https://api.moyasar.test",
      credential: "sk_test_the_documented_key",
    });
    const link = await adapter.createPaymentLink(LINK_INPUT);
    expect(link).toEqual({
      providerRef: "msr_inv_001",
      url: "https://pay.moyasar.com/invoices/msr_inv_001",
      status: "initiated",
    });
    expect(requests).toHaveLength(1);
    const [request] = requests!;
    expect(request!.url).toBe("https://api.moyasar.test/v1/invoices");
    // The documented basic-auth convention (the secret key as the user).
    const expectedAuth = `Basic ${Buffer.from("sk_test_the_documented_key:").toString("base64")}`;
    expect(request!.init.headers).toMatchObject({ Authorization: expectedAuth });
    expect(JSON.parse(String(request!.init.body))).toEqual({
      amount: 25_000,
      currency: "SAR",
      description: "Invoice SAL-2026-000001",
      callback_url: LINK_INPUT.callbackUrl,
      success_url: LINK_INPUT.successUrl,
      back_url: LINK_INPUT.backUrl,
      expired_at: LINK_INPUT.expiresAt,
    });
  });

  it("the provider failure is the typed ProviderCallError (never a silent success)", async () => {
    fetchMock.mockImplementation(async () => new Response("{}", { status: 401 }));
    const adapter = new MoyasarAdapter({ baseUrl: "https://api.moyasar.test", credential: "bad" });
    await expect(adapter.createPaymentLink(LINK_INPUT)).rejects.toBeInstanceOf(ProviderCallError);
  });
});

describe("the Tap adapter (the documented Charges API shapes)", () => {
  const requests: { url: string; init: RequestInit }[] = [];

  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, init?: RequestInit) => {
        requests.push({ url: String(url), init: init ?? {} });
        if (String(url).endsWith("/v2/charges")) {
          return new Response(
            JSON.stringify({
              id: "chg_TAP001",
              status: "INITIATED",
              amount: 250,
              currency: "SAR",
              transaction: { url: "https://checkout.tap.test/hosted/chg_TAP001" },
              reference: { order: "SAL-2026-000001" },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response("{}", { status: 500 });
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    requests.length = 0;
  });

  it("creates the documented charge body (the bearer + the amount/customer/source/redirect/post shapes)", async () => {
    const adapter = new TapAdapter({
      baseUrl: "https://api.tap.test",
      credential: "sk_test_the_documented_key",
    });
    const link = await adapter.createPaymentLink(LINK_INPUT);
    expect(link.providerRef).toBe("chg_TAP001");
    expect(link.url).toBe("https://checkout.tap.test/hosted/chg_TAP001");
    expect(link.status).toBe("initiated");
    const [request] = requests!;
    expect(request!.url).toBe("https://api.tap.test/v2/charges");
    expect(request!.init.headers).toMatchObject({
      Authorization: "Bearer sk_test_the_documented_key",
    });
    const body = JSON.parse(String(request!.init.body)) as Record<string, unknown>;
    expect(body.amount).toBe(250);
    expect(body.currency).toBe("SAR");
    expect(body).toHaveProperty("customer");
    expect(body).toHaveProperty("source");
    expect(body).toHaveProperty("redirect");
    expect(body).toHaveProperty("post");
  });

  it("the charge without a hosted url refuses typed (the hosted-checkout floor)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ id: "chg_noURL", status: "INITIATED" }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
      ),
    );
    const adapter = new TapAdapter({ baseUrl: "https://api.tap.test", credential: "sk" });
    await expect(adapter.createPaymentLink(LINK_INPUT)).rejects.toBeInstanceOf(ProviderCallError);
  });
});

describe("the configured-base adapters (the placeholder-port law)", () => {
  it("the unconfigured base refuses typed, naming the DR-002 checklist (never a guessed endpoint)", async () => {
    const adapter = new ConfiguredCheckoutAdapter("hyperpay", {
      baseUrl: "",
      credential: "",
    });
    expect(adapter.id).toBe("hyperpay");
    await expect(adapter.createPaymentLink(LINK_INPUT)).rejects.toThrow(/pre-production checklist/);
    const paytabs = new ConfiguredCheckoutAdapter("paytabs", { baseUrl: "", credential: "" });
    await expect(paytabs.refundPayment({
      providerRef: "x",
      paymentRef: "y",
      currencyCode: "SAR",
    })).rejects.toBeInstanceOf(ProviderCallError);
  });

  it("the configured base creates the documented hosted-checkout pattern body", async () => {
    const requests: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, init?: RequestInit) => {
        requests.push({ url: String(url), init: init ?? {} });
        return new Response(
          JSON.stringify({
            id: "pt_checkout_001",
            url: "https://hosted.paytabs.test/pay/pt_checkout_001",
            status: "INITIATED",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }),
    );
    const adapter = new ConfiguredCheckoutAdapter("paytabs", {
      baseUrl: "https://configured-base.test/payment/request",
      credential: "the-configured-key",
    });
    const link = await adapter.createPaymentLink(LINK_INPUT);
    expect(link.providerRef).toBe("pt_checkout_001");
    expect(link.url).toBe("https://hosted.paytabs.test/pay/pt_checkout_001");
    const [request] = requests!;
    expect(request!.init.headers).toMatchObject({
      Authorization: "Bearer the-configured-key",
    });
    const body = JSON.parse(String(request!.init.body)) as Record<string, unknown>;
    expect(body.amount).toBe(250);
    expect(body).toHaveProperty("callback_url");
    expect(body).toHaveProperty("return_url");
  });
});
