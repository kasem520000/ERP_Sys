/**
 * PHASE-064 (W-255 — the plan-own R-15 wave, dated 2026-12-17): THE
 * INVOICE-BY-EMAIL INTAKE WEBHOOK — `POST /api/v1/ai/intake/email` —
 * the ONE PUBLIC ROUTE this phase widens (PUBLIC_ROUTES 33 → 34, the
 * master plan's D-09 THE INTAKE LAW — the billing-webhook precedent:
 * the email provider cannot hold a session, and the presented
 * HMAC-SHA256 signature over the raw body IS the authentication).
 *
 * THE PUBLIC PLANE (the billing-webhook controller's own class): no
 * @RequirePermissions, no @RequireFeature — the route stays anonymous
 * by registry declaration (PUBLIC_ROUTES), and every tenant-plane
 * floor (the tenant resolution, the entitlement, the opt-in/cap
 * guardrails) lives INSIDE the service after the signature verifies.
 * The signature gate runs FIRST — no payload is processed unsigned.
 *
 * THE RESPONSE LAW (the address space is not enumerable): every
 * disposition shape — staged AND every skipped drop — renders the
 * IDENTICAL 202-style acceptance envelope `{disposition, detail}`.
 * The unknown-address drop is indistinguishable in shape from the
 * staged acceptance: the caller learns its delivery was accepted for
 * processing, never whether a tenant exists (no existence oracle —
 * A7 parity applied to the webhook plane). The typed signature
 * refusals (401/503) surface through the standing error filter's AI
 * family.
 *
 * Raw body: express.json parses the payload; the provider's bytes are
 * canonical JSON.stringify output (JSON.parse/stringify round-trips
 * preserve key order — the OQ-003 billing-webhook note verbatim), so
 * `JSON.stringify(request.body)` reproduces the signed bytes exactly.
 */
import { Body, Controller, HttpCode, HttpStatus, Post, Req } from "@nestjs/common";
import type { Request } from "express";

import { envelope } from "../../../infra/http/envelope";
import { INTAKE_SIGNATURE_HEADER } from "../domain/inbound-email";
import { IntakeService } from "../application/intake-service";

@Controller("api/v1/ai")
export class IntakeController {
  constructor(private readonly intake: IntakeService) {}

  @Post("intake/email")
  @HttpCode(HttpStatus.ACCEPTED)
  async intakeEmail(@Req() request: Request, @Body() _body: unknown): Promise<unknown> {
    void _body;
    const rawBody = JSON.stringify(request.body ?? {});
    // The provider's header plane normalized to the port's simple
    // record (single-valued headers only — a multi-value header never
    // carries the webhook contract; the signature itself is read
    // case-insensitively through express's own accessor).
    const headers: Record<string, string> = {};
    for (const [key, value] of Object.entries(request.headers)) {
      if (typeof value === "string") {
        headers[key] = value;
      }
    }
    // THE SIGNATURE GATE — the presented HMAC IS the authentication
    // (an unset platform secret → the typed 503 fail-closed refusal;
    // a mismatch → the typed 401; never a processed payload).
    this.intake.verifySignature(rawBody, request.header(INTAKE_SIGNATURE_HEADER));
    // THE INTAKE — the parse, the drops, the tenant scope, the handoff
    // to the OCR queue (the SAME confirmation gate as the upload
    // path); the uniform envelope never leaks a tenant's existence.
    const outcome = await this.intake.handleIntake(rawBody, headers);
    return envelope({ disposition: outcome.disposition, detail: outcome.detail });
  }
}
