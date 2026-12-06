import { describe, expect, it } from "vitest";

import {
  BUILTIN_TEMPLATES,
  findBuiltinTemplate,
} from "../../communication/application/template-catalog";
import { renderTemplate } from "../../communication/application/template-service";
import { TemplateRenderError } from "../../communication/domain/communication-errors";
import { FakePaymentsProvider } from "../domain/payments-port";
import {
  PAYMENT_LINK_EXPIRY_DAYS,
  PAYMENT_LINK_NUMBER_FORMAT,
  PAYMENT_LINK_REDIRECT_PATH,
  PAYMENT_LINK_TEMPLATE_KEY,
  effectiveLinkStatus,
  generateLinkToken,
  paymentLinkCallbackUrl,
  paymentLinkUrl,
  recipientShapeReason,
} from "../application/payment-links";
import { ROUTE_PERMISSIONS, PUBLIC_ROUTES } from "../../../infra/auth/route-permissions";

/**
 * PHASE-056 (W-100 — T-05): the payment-links unit battery — the pure
 * arms of the link lifecycle service (D-09's ladder's own folds): the
 * documented expiry constant, the payer/callback URL shapes, the token's
 * unguessable shape, the runtime EXPIRED reading (never a stored
 * transition), the recipient shape floors, the builtin delivery pair's
 * catalog + render contract (fail-closed — a missing required variable
 * refuses, never a partially-rendered message), and the registry's own
 * route rows (the session-plane management surface + the public
 * redirect). The DB-side arms (the 0165 register + the 0170 pre-GUC
 * resolution + the outbox evidence) live in __db__/payments/.
 */

describe("PHASE-056 W-100: the payment links (T-05) — the pure lifecycle folds", () => {
  it("D-09's expiry window is the 30-day documented constant (never a claimed policy)", () => {
    expect(PAYMENT_LINK_EXPIRY_DAYS).toBe(30);
  });

  it("the PL- number format matches migration 0165's CHECK shape", () => {
    // '^PL-[0-9]{4}-[0-9]{6}$' — rendered with {YYYY} + {SEQ:6}.
    const year = "2026";
    const rendered = PAYMENT_LINK_NUMBER_FORMAT.replace("{YYYY}", year).replace(
      "{SEQ:6}",
      "000001",
    );
    expect(rendered).toBe("PL-2026-000001");
    expect(rendered).toMatch(/^PL-[0-9]{4}-[0-9]{6}$/);
  });

  it("the payer URL is the platform's token-bearing redirect (trailing slashes trimmed)", () => {
    expect(paymentLinkUrl("https://pay.example.com", "ab".repeat(32))).toBe(
      `https://pay.example.com${PAYMENT_LINK_REDIRECT_PATH}/${"ab".repeat(32)}`,
    );
    expect(paymentLinkUrl("https://pay.example.com/", "cd".repeat(32))).toBe(
      `https://pay.example.com${PAYMENT_LINK_REDIRECT_PATH}/${"cd".repeat(32)}`,
    );
    expect(PAYMENT_LINK_REDIRECT_PATH).toBe("/api/v1/pay/pl");
  });

  it("the provider callback URL is the W-101 inbound webhook's documented route", () => {
    expect(paymentLinkCallbackUrl("https://pay.example.com", "moyasar")).toBe(
      "https://pay.example.com/api/v1/payments/webhooks/moyasar",
    );
    expect(paymentLinkCallbackUrl("https://pay.example.com/", "tap")).toBe(
      "https://pay.example.com/api/v1/payments/webhooks/tap",
    );
  });

  it("the link token is 64-hex and never repeats (the 055 show-once class — unguessable)", () => {
    const seen = new Set<string>();
    for (let index = 0; index < 1_000; index += 1) {
      const token = generateLinkToken();
      expect(token).toMatch(/^[a-f0-9]{64}$/);
      seen.add(token);
    }
    expect(seen.size).toBe(1_000);
  });

  it("EXPIRED is the runtime reading of a lapsed ISSUED link — never a second stored transition", () => {
    const future = new Date(Date.now() + 60_000).toISOString();
    const lapsed = new Date(Date.now() - 60_000).toISOString();
    // ISSUED + live → ISSUED.
    expect(effectiveLinkStatus({ status: "ISSUED", expiresAt: future })).toBe("ISSUED");
    // ISSUED + lapsed → the runtime EXPIRED reading (the stored row stays ISSUED).
    expect(effectiveLinkStatus({ status: "ISSUED", expiresAt: lapsed })).toBe("EXPIRED");
    // The terminal states are their own — PAID is the provider event's
    // reflection (W-101), CANCELLED the back office's own record.
    expect(effectiveLinkStatus({ status: "PAID", expiresAt: lapsed })).toBe("PAID");
    expect(effectiveLinkStatus({ status: "CANCELLED", expiresAt: future })).toBe("CANCELLED");
    expect(effectiveLinkStatus({ status: "EXPIRED", expiresAt: future })).toBe("EXPIRED");
    // The reading honors an injected clock (the deterministic test seam).
    expect(
      effectiveLinkStatus({
        status: "ISSUED",
        expiresAt: new Date("2026-12-06T12:00:00Z").toISOString(),
        now: new Date("2026-12-06T12:00:00Z"),
      }),
    ).toBe("EXPIRED");
  });

  it("the recipient floors: EMAIL the email shape, WHATSAPP/SMS the E.164 shape", () => {
    expect(recipientShapeReason("EMAIL", "customer@example.com")).toBeNull();
    expect(recipientShapeReason("EMAIL", "not-an-email")).toContain("email address");
    expect(recipientShapeReason("WHATSAPP", "+966500000000")).toBeNull();
    expect(recipientShapeReason("SMS", "966500000000")).toContain("E.164");
    expect(recipientShapeReason("WHATSAPP", "+966 50 000 0000")).toContain("E.164");
  });
});

describe("PHASE-056 W-100: the builtin delivery pair (the 041 channels on the template-catalog)", () => {
  /** The builtin's EffectiveTemplate shape (the fallback resolution's own face). */
  const asEffective = (template: NonNullable<ReturnType<typeof findBuiltinTemplate>>) => ({
    ...template,
    id: `builtin:${template.key}`,
    subject: template.subject ?? null,
    isActive: true,
    overridden: false,
  });

  it("payments.link ships every channel × locale (EMAIL subject required; WhatsApp/SMS body-only)", () => {
    const rows = BUILTIN_TEMPLATES.filter(
      (template) => template.key === PAYMENT_LINK_TEMPLATE_KEY,
    );
    expect(rows).toHaveLength(6);
    for (const channel of ["EMAIL", "WHATSAPP", "SMS"] as const) {
      for (const locale of ["ar", "en"] as const) {
        const template = findBuiltinTemplate(PAYMENT_LINK_TEMPLATE_KEY, channel, locale);
        expect(template, `${channel}/${locale}`).toBeDefined();
        if (template === undefined) continue;
        expect(template.module).toBe("payments");
        expect(template.body).toContain("{{payment_url}}");
        expect(template.body).toContain("{{amount_due}}");
        if (channel === "EMAIL") {
          expect(template.subject ?? "").toContain("{{invoice_number}}");
        } else {
          expect(template.subject).toBeUndefined();
        }
        expect(template.variables.map((variable) => variable.name)).toContain("payment_url");
        expect(template.variables.map((variable) => variable.name)).toContain("expiry_date");
      }
    }
  });

  it("the full variable set renders byte-stable (no leftover placeholders, the URL verbatim)", () => {
    const template = findBuiltinTemplate(PAYMENT_LINK_TEMPLATE_KEY, "EMAIL", "ar");
    if (template === undefined) throw new Error("the builtin ar EMAIL pair is missing");
    const variables = {
      customer_name: "شركة الأمل",
      invoice_number: "SAL-2026-000123",
      amount_due: "1,250.00 SAR",
      payment_url: `https://pay.example.com${PAYMENT_LINK_REDIRECT_PATH}/${"ab".repeat(32)}`,
      expiry_date: "2027-01-05",
    };
    const rendered = renderTemplate(asEffective(template), variables);
    expect(rendered.body).not.toContain("{{");
    expect(rendered.body).toContain(variables.payment_url);
    expect(rendered.subject).not.toContain("{{");
  });

  it("FAIL-CLOSED: a missing required variable refuses typed — never a partially-rendered send", () => {
    const template = findBuiltinTemplate(PAYMENT_LINK_TEMPLATE_KEY, "WHATSAPP", "en");
    if (template === undefined) throw new Error("the builtin en WHATSAPP pair is missing");
    expect(() =>
      renderTemplate(asEffective(template), {
        customer_name: "Customer",
        invoice_number: "SAL-2026-000123",
        amount_due: "250.00 SAR",
        expiry_date: "2027-01-05",
        // payment_url omitted — the required floor refuses.
      }),
    ).toThrow(TemplateRenderError);
  });

  it("the WhatsApp positional parameters follow the declared order", () => {
    const template = findBuiltinTemplate(PAYMENT_LINK_TEMPLATE_KEY, "WHATSAPP", "ar");
    if (template === undefined) throw new Error("the builtin ar WHATSAPP pair is missing");
    const rendered = renderTemplate(asEffective(template), {
      customer_name: "عميل",
      invoice_number: "SAL-2026-000001",
      amount_due: "250.00 SAR",
      expiry_date: "2027-01-05",
      payment_url: `https://pay.example.com${PAYMENT_LINK_REDIRECT_PATH}/${"cd".repeat(32)}`,
    });
    expect(rendered.whatsappParams).toEqual([
      "عميل",
      "SAL-2026-000001",
      "250.00 SAR",
      "2027-01-05",
      `https://pay.example.com${PAYMENT_LINK_REDIRECT_PATH}/${"cd".repeat(32)}`,
    ]);
  });
});

describe("PHASE-056 W-100: the registry's own route rows (the session plane + the public redirect)", () => {
  it("ROUTE_PERMISSIONS carries the six payment-links rows (five manage + the refund act)", () => {
    const rows = ROUTE_PERMISSIONS.filter((rule) =>
      rule.path.startsWith("/api/v1/billing/payment-links"),
    );
    // PHASE-056 (W-102): +1 — the refund request route
    // (billing.refunds.manage, the 0169 seeded refunds' own key per D-03's
    // one-key-per-area letter); ROUTE_PERMISSIONS 1,407 → 1,408.
    expect(rows).toHaveLength(6);
    expect(new Set(rows.map((rule) => rule.permission))).toEqual(
      new Set(["billing.payment_links.manage", "billing.refunds.manage"]),
    );
    expect(rows.map((rule) => `${rule.method} ${rule.path}`)).toEqual([
      "POST /api/v1/billing/payment-links",
      "GET /api/v1/billing/payment-links",
      "GET /api/v1/billing/payment-links/:id",
      "POST /api/v1/billing/payment-links/:id/cancel",
      "POST /api/v1/billing/payment-links/:id/deliver",
      "POST /api/v1/billing/payment-links/:id/refund",
    ]);
  });

  it("PUBLIC_ROUTES carries the hosted-checkout redirect (the token IS the credential)", () => {
    expect(
      PUBLIC_ROUTES.some(
        (route) => route.method === "GET" && route.path === "/api/v1/pay/pl/:token",
      ),
    ).toBe(true);
  });
});

describe("PHASE-056 W-100: the fake authority's hosted URL (the documented-shape harness)", () => {
  it("the created link's URL is the fake authority's hosted page (the provider's page, never ours)", async () => {
    const provider = new FakePaymentsProvider();
    const created = await provider.createPaymentLink({
      tenantId: "88888888-8888-8888-8888-888888888888",
      invoiceNumber: "SAL-2026-000123",
      amount: "250.00",
      currencyCode: "SAR",
      description: "Invoice SAL-2026-000123",
      callbackUrl: "https://pay.example.com/api/v1/payments/webhooks/sandbox",
      successUrl: paymentLinkUrl("https://pay.example.com", "ab".repeat(32)),
      backUrl: paymentLinkUrl("https://pay.example.com", "ab".repeat(32)),
      expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    });
    expect(created.url).toMatch(/^https:\/\/checkout\.fake-authority\.test\/invoices\//);
    expect(created.status).toBe("initiated");
    expect(created.providerRef).toContain("fkinv_");
  });
});
