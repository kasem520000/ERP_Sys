import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";

/**
 * PHASE-064 (W-255 — the plan-own R-15 wave) · `intake-service.spec` —
 * THE INVOICE-BY-EMAIL INTAKE over the faked settings/usage/OCR planes
 * (the unit law: no DB, no Nest container; the DEFAULT inbound provider
 * IS the port under test — the webhook payload parser, the D-03
 * provider-as-data law), the tenant-context + tenancy projections
 * mocked at their single seams (the reservation-sweep precedent):
 *
 * - (i) THE SIGNATURE GATE: the valid HMAC passes (the uppercase hex
 *   accepted — the header is case-folded); a mismatched HMAC, an
 *   absent/malformed header → the typed signature refusal; the env
 *   secret unset → the typed fail-closed refusal (the JoFotara GATE
 *   class — the surface refuses EVERY delivery rather than accepting
 *   one unsigned).
 * - (ii) THE ADDRESS PARSER (pure — D-09's honest v1): the plus-tagged
 *   local part resolves the tenant uuid (case-insensitive tag, the
 *   uuid canonicalized to lowercase); every other shape is null —
 *   never a guessed tenant.
 * - (iii) THE DEFAULT PROVIDER'S PARSE: the webhook payload shape
 *   normalizes (the spam/bounce flags as data, the attachments with
 *   the closed mime set); a malformed delivery refuses.
 * - (iv) THE INTAKE FLOW: the spam/bounce drops (the skipped
 *   ai_interactions row — feature "intake", the reason in the
 *   outcome — and NEVER a handoff); the unknown-address drop (a
 *   malformed address and an unknown tenant render the IDENTICAL
 *   shape — no existence oracle, no row possible); the
 *   not-entitled/not-opted-in/cap-exceeded/no-attachment drops; and
 *   THE STAGED HANDOFF to the OCR ingest (actorUserId NULL — the
 *   system-initiated extraction, source "email_intake").
 */

// The SINGLE mocked seam for the tenant plane: withTenant/withPlatformScope
// (the public webhook opens its OWN scopes — the public share-resolve
// class; the unit spec runs them as pass-throughs with the tenant
// existence fixture behind the platform scope).
const tenantContextMock = vi.hoisted(() => {
  const mock = {
    tenantsPresent: true,
    openedScopes: [] as string[],
    withTenant: (tenantId: string, fn: () => Promise<unknown>) => {
      mock.openedScopes.push(tenantId);
      return fn();
    },
    withPlatformScope: (
      fn: (tx: { execute: () => Promise<{ rows: unknown[] }> }) => Promise<unknown>,
    ) =>
      fn({
        execute: async () => ({
          rows: mock.tenantsPresent ? [{ "?column?": 1 }] : [],
        }),
      }),
    requireTenantContext: () => {
      throw new Error("unit spec: no ambient tenant context");
    },
  };
  return mock;
});
vi.mock("../../../infra/db/tenant-context", () => tenantContextMock);

// The pre-GUC entitlement projection (the FeatureEntitlementsGuard's own
// seam — the tafqeet spec precedent).
const tenancyMock = vi.hoisted(() => ({
  tenantActiveEntitlements: vi.fn(),
}));
vi.mock("../../tenancy/infrastructure/tenancy.store", () => tenancyMock);

import { IntakeService, WebhookInboundEmailProvider } from "../application/intake-service";
import { AiSettingsService } from "../application/ai-settings-service";
import { AiUsageService } from "../application/ai-usage-service";
import { OcrService } from "../application/ocr-service";
import { tenantIdFromIntakeAddress } from "../domain/inbound-email";
import {
  AiCostCapExceededError,
  AiIntakeNotConfiguredError,
  AiIntakeSignatureInvalidError,
  AiNotOptedInError,
} from "../domain/ai-errors";

const SECRET = "intake-unit-secret-0123456789abcdef";
const TENANT = "64060000-0000-4000-8000-000000000001";
const SUGGESTION_ID = "64060000-0000-4000-8000-0000000000f1";
const DOC_B64 = "aXRlbS1pbnZvaWNlLXBob3RvLWZpeHR1cmU=";

function sign(rawBody: string, secret: string = SECRET): string {
  return createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
}

/** The webhook payload the email platform posts (the default provider's
 * own wire shape — the spec drives the REAL provider, never a fake). */
function webhookPayload(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    recipient: `invoices+${TENANT}@invoices.erp.example`,
    from: "supplier@example.com",
    subject: "فاتورة ديسمبر 2026",
    spamFlag: false,
    bounceFlag: false,
    attachments: [{ mimeType: "image/png", dataBase64: DOC_B64 }],
    ...overrides,
  });
}

interface RecordedIntakeSkip {
  readonly actorUserId: string | null;
  readonly feature: string;
  readonly providerId: string;
  readonly disposition: string;
  readonly costAmount: string;
  readonly currencyCode: string;
  readonly outcome: Record<string, unknown>;
}

/** The fakes: plain objects with the needed methods (the ocr-service
 * spec's own builder law) — the usage recorder captures the drop rows,
 * the OCR service captures the handoff. */
function buildService(options: { readonly spendError?: Error } = {}) {
  const recordedSkips: RecordedIntakeSkip[] = [];
  const handoffs: {
    readonly input: {
      readonly actorUserId: string | null;
      readonly mimeType: string;
      readonly dataBase64: string;
      readonly source: string;
    };
  }[] = [];
  const settings = {
    guardrails: async () => ({ optIn: true, cap: "100.0000", thresholdPct: "80.00", currency: "USD" }),
  } as unknown as AiSettingsService;
  const usage = {
    assertCanSpend: async () => {
      if (options.spendError !== undefined) {
        throw options.spendError;
      }
      return { allowed: true as const };
    },
    recordCall: async (input: RecordedIntakeSkip) => {
      recordedSkips.push(input);
      return "64060000-0000-4000-8000-0000000000e1";
    },
  } as unknown as AiUsageService;
  const ocr = {
    ingest: async (input: {
      actorUserId: string | null;
      mimeType: string;
      dataBase64: string;
      source: string;
    }) => {
      handoffs.push({ input });
      return { suggestionId: SUGGESTION_ID, extraction: {}, partnerMatch: null };
    },
  } as unknown as OcrService;
  const service = new IntakeService(
    new WebhookInboundEmailProvider(),
    settings,
    usage,
    ocr,
  );
  return { service, recordedSkips, handoffs };
}

beforeEach(() => {
  vi.clearAllMocks();
  tenantContextMock.tenantsPresent = true;
  tenantContextMock.openedScopes = [];
  process.env.AI_INTAKE_WEBHOOK_SECRET = SECRET;
  tenancyMock.tenantActiveEntitlements.mockResolvedValue([
    { featureKey: "ai.ocr", source: "PLAN", expiresAt: null },
  ]);
});

afterEach(() => {
  delete process.env.AI_INTAKE_WEBHOOK_SECRET;
});

describe("PHASE-064 W-255 — (i) the signature gate (the billing-webhook precedent: the HMAC IS the authentication)", () => {
  it("the VALID HMAC over the raw body passes — and an UPPERCASE hex header passes (the header is case-folded)", () => {
    const body = webhookPayload();
    const service = buildService().service;
    expect(() => service.verifySignature(body, sign(body))).not.toThrow();
    expect(() => service.verifySignature(body, sign(body).toUpperCase())).not.toThrow();
  });

  it("a MISMATCHED HMAC (the wrong secret, the right shape) refuses with the typed signature error", () => {
    const body = webhookPayload();
    const service = buildService().service;
    expect(() => service.verifySignature(body, sign(body, "a-different-secret"))).toThrow(
      AiIntakeSignatureInvalidError,
    );
  });

  it("an ABSENT or MALFORMED signature header refuses with the typed signature error (never a processed payload)", () => {
    const body = webhookPayload();
    const service = buildService().service;
    expect(() => service.verifySignature(body, undefined)).toThrow(AiIntakeSignatureInvalidError);
    expect(() => service.verifySignature(body, "")).toThrow(AiIntakeSignatureInvalidError);
    expect(() => service.verifySignature(body, "not-hex-at-all")).toThrow(AiIntakeSignatureInvalidError);
    expect(() => service.verifySignature(body, `sha256=${sign(body)}`)).toThrow(
      AiIntakeSignatureInvalidError,
    );
  });

  it("the ENV SECRET UNSET refuses fail-closed with the typed not-configured error (the JoFotara GATE class)", () => {
    delete process.env.AI_INTAKE_WEBHOOK_SECRET;
    const body = webhookPayload();
    const service = buildService().service;
    expect(() => service.verifySignature(body, sign(body))).toThrow(AiIntakeNotConfiguredError);
  });
});

describe("PHASE-064 W-255 — (ii) the address parser (D-09's honest v1: the address IS the tenant)", () => {
  it("extracts the tenant uuid from the plus-tagged local part — the tag case-insensitive, the uuid canonicalized to lowercase", () => {
    expect(tenantIdFromIntakeAddress(`invoices+${TENANT}@invoices.erp.example`)).toBe(TENANT);
    expect(tenantIdFromIntakeAddress(`Invoices+${TENANT.toUpperCase()}@erp.example`)).toBe(TENANT);
    expect(tenantIdFromIntakeAddress(`INVOICES+${TENANT}@mail.example.com`)).toBe(TENANT);
  });

  it("anything else is null — never a guessed tenant (the wrong tag, no plus, a non-uuid remainder, no @, a plain address)", () => {
    expect(tenantIdFromIntakeAddress(`billing+${TENANT}@erp.example`)).toBeNull();
    expect(tenantIdFromIntakeAddress(`${TENANT}@erp.example`)).toBeNull();
    expect(tenantIdFromIntakeAddress("invoices+not-a-uuid@erp.example")).toBeNull();
    expect(tenantIdFromIntakeAddress("invoices@erp.example")).toBeNull();
    expect(tenantIdFromIntakeAddress("invoices+@erp.example")).toBeNull();
    expect(tenantIdFromIntakeAddress("no-at-sign-at-all")).toBeNull();
    expect(tenantIdFromIntakeAddress("")).toBeNull();
  });
});

describe("PHASE-064 W-255 — (iii) the default provider's parse (the webhook payload shape normalizes; a malformed delivery refuses)", () => {
  it("normalizes the payload: the flags as data, the closed mime set kept, the non-invoice mimes excluded", async () => {
    const provider = new WebhookInboundEmailProvider();
    const event = await provider.parseInbound(
      webhookPayload({
        attachments: [
          { mimeType: "application/pdf", dataBase64: DOC_B64 },
          { mimeType: "text/csv", dataBase64: "bm90LWFuLWludm9pY2U=" },
        ],
      }),
      {},
    );
    expect(event).toEqual({
      tenantAddress: `invoices+${TENANT}@invoices.erp.example`,
      from: "supplier@example.com",
      subject: "فاتورة ديسمبر 2026",
      spam: false,
      bounced: false,
      attachments: [{ mimeType: "application/pdf", dataBase64: DOC_B64 }],
    });
  });

  it("a malformed body or a missing recipient refuses with the typed signature-class error (never a guessed event)", async () => {
    const provider = new WebhookInboundEmailProvider();
    await expect(provider.parseInbound("not json at all", {})).rejects.toBeInstanceOf(
      AiIntakeSignatureInvalidError,
    );
    await expect(provider.parseInbound(JSON.stringify({ from: "x@y.z" }), {})).rejects.toBeInstanceOf(
      AiIntakeSignatureInvalidError,
    );
  });
});

describe("PHASE-064 W-255 — (iv) the intake flow (the drop law: every non-staging shape logged + dropped, never a guessed invoice)", () => {
  it("the SPAM arm drops with the skipped row (feature intake, the reason in the outcome) and NEVER hands off to the OCR queue", async () => {
    const { service, recordedSkips, handoffs } = buildService();
    const outcome = await service.handleIntake(
      webhookPayload({ spamFlag: true, bounceFlag: true }),
      {},
    );
    expect(outcome).toEqual({ disposition: "skipped", detail: "spam" });
    expect(recordedSkips).toHaveLength(1);
    expect(recordedSkips[0]).toMatchObject({
      actorUserId: null,
      feature: "intake",
      disposition: "skipped",
      costAmount: "0.0000",
      currencyCode: "USD",
    });
    expect(recordedSkips[0]!.outcome).toEqual({
      reason: "spam",
      from: "supplier@example.com",
      subject: "فاتورة ديسمبر 2026",
    });
    expect(handoffs).toHaveLength(0);
    // The skip row landed under the resolved tenant's own scope.
    expect(tenantContextMock.openedScopes).toEqual([TENANT]);
  });

  it("the BOUNCE arm drops identically (the reason recorded, never a handoff)", async () => {
    const { service, recordedSkips, handoffs } = buildService();
    const outcome = await service.handleIntake(webhookPayload({ bounceFlag: true }), {});
    expect(outcome).toEqual({ disposition: "skipped", detail: "bounce" });
    expect(recordedSkips).toHaveLength(1);
    expect(recordedSkips[0]!.outcome).toMatchObject({ reason: "bounce" });
    expect(handoffs).toHaveLength(0);
  });

  it("an UNKNOWN ADDRESS drops with the identical unknown-address shape — no row possible, no handoff (the address space is not enumerable)", async () => {
    const { service, recordedSkips, handoffs } = buildService();
    const outcome = await service.handleIntake(
      webhookPayload({ recipient: "billing@erp.example" }),
      {},
    );
    expect(outcome).toEqual({ disposition: "skipped", detail: "unknown-address" });
    expect(recordedSkips).toHaveLength(0);
    expect(handoffs).toHaveLength(0);
  });

  it("a WELL-FORMED address whose tenant does not exist renders the IDENTICAL unknown-address drop (no existence oracle)", async () => {
    tenantContextMock.tenantsPresent = false;
    const { service, recordedSkips, handoffs } = buildService();
    const outcome = await service.handleIntake(webhookPayload(), {});
    expect(outcome).toEqual({ disposition: "skipped", detail: "unknown-address" });
    expect(recordedSkips).toHaveLength(0);
    expect(handoffs).toHaveLength(0);
  });

  it("a tenant WITHOUT the ai.ocr entitlement drops (the drop audited under the tenant)", async () => {
    tenancyMock.tenantActiveEntitlements.mockResolvedValue([
      { featureKey: "ai.copilot", source: "PLAN", expiresAt: null },
    ]);
    const { service, recordedSkips, handoffs } = buildService();
    const outcome = await service.handleIntake(webhookPayload(), {});
    expect(outcome).toEqual({ disposition: "skipped", detail: "not-entitled" });
    expect(recordedSkips).toHaveLength(1);
    expect(recordedSkips[0]!.outcome).toMatchObject({ reason: "not-entitled" });
    expect(handoffs).toHaveLength(0);
  });

  it("the OPT-IN floor drops (assertCanSpend's own typed refusal, recorded — never surfaced as a tenant 403 to a public caller)", async () => {
    const { service, recordedSkips, handoffs } = buildService({ spendError: new AiNotOptedInError() });
    const outcome = await service.handleIntake(webhookPayload(), {});
    expect(outcome).toEqual({ disposition: "skipped", detail: "not-opted-in" });
    expect(recordedSkips).toHaveLength(1);
    expect(recordedSkips[0]!.outcome).toMatchObject({ reason: "not-opted-in" });
    expect(handoffs).toHaveLength(0);
  });

  it("the COST CAP drops identically (the hard stop recorded, never a handoff)", async () => {
    const { service, recordedSkips, handoffs } = buildService({
      spendError: new AiCostCapExceededError("100.0000", "100.0000"),
    });
    const outcome = await service.handleIntake(webhookPayload(), {});
    expect(outcome).toEqual({ disposition: "skipped", detail: "cap-exceeded" });
    expect(recordedSkips).toHaveLength(1);
    expect(recordedSkips[0]!.outcome).toMatchObject({ reason: "cap-exceeded" });
    expect(handoffs).toHaveLength(0);
  });

  it("a delivery with NO invoice-shaped attachment drops (zero attachments or other mimes)", async () => {
    const { service, recordedSkips, handoffs } = buildService();
    const outcome = await service.handleIntake(
      webhookPayload({ attachments: [{ mimeType: "text/csv", dataBase64: "bm90LWFuLWludm9pY2U=" }] }),
      {},
    );
    expect(outcome).toEqual({ disposition: "skipped", detail: "no-attachment" });
    expect(recordedSkips).toHaveLength(1);
    expect(recordedSkips[0]!.outcome).toMatchObject({ reason: "no-attachment" });
    expect(handoffs).toHaveLength(0);
  });

  it("THE STAGED HANDOFF: the invoice-shaped attachment rides to the OCR ingest with actorUserId NULL + source email_intake — and the intake feature records NO row (the ocr pipeline's own row carries the record)", async () => {
    const { service, recordedSkips, handoffs } = buildService();
    const outcome = await service.handleIntake(webhookPayload(), {});
    expect(outcome).toEqual({ disposition: "staged", detail: SUGGESTION_ID });
    expect(handoffs).toHaveLength(1);
    expect(handoffs[0]!.input).toEqual({
      actorUserId: null,
      mimeType: "image/png",
      dataBase64: DOC_B64,
      source: "email_intake",
    });
    expect(recordedSkips).toHaveLength(0);
    // The handoff ran inside the resolved tenant's own scope.
    expect(tenantContextMock.openedScopes).toEqual([TENANT]);
  });
});
