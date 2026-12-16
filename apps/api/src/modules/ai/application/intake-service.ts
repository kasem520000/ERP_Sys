/**
 * PHASE-064 (W-255 — the plan-own R-15 wave, dated 2026-12-17) — THE
 * INVOICE-BY-EMAIL INTAKE (the v3.2/CR-50 extension; the master plan's
 * D-09 THE INTAKE LAW): the inbound front door to the W-253 OCR
 * pipeline. A supplier invoice forwarded to the tenant's intake
 * address (`invoices+{tenantId}@{domain}` — the 041 channel
 * substrate's INBOUND arm, domain/inbound-email.ts) lands the
 * attachment in the OCR queue through the SAME ingest the upload path
 * rides — and therefore under the SAME human confirmation gate
 * (INV-045 governs this path identically: the staged draft is never
 * posted, and the confirm is a session act under the confirming
 * human's own identity).
 *
 * THE DROP LAW (D-09's own letter — every non-staging shape is logged
 * + dropped, NEVER a guessed invoice): spam · bounce · an unknown
 * tenant address · a tenant without the ai.ocr entitlement · the
 * opt-in/cap guardrails · no invoice-shaped attachment — each lands a
 * `skipped` ai_interactions row (feature "intake", the drop reason in
 * the outcome) wherever a tenant exists to audit under, and the
 * webhook's response shape stays uniform (the disposition + the
 * reason, never a tenant-existence oracle — the address space is not
 * enumerable).
 *
 * THE SIGNATURE (the billing-webhook + 055 HMAC precedent): the
 * webhook is a PUBLIC route — the presented HMAC-SHA256 over the raw
 * body with the PLATFORM-level env secret
 * (`AI_INTAKE_WEBHOOK_SECRET`, never in the repo) IS the
 * authentication. The secret unset → the typed fail-closed refusal
 * (the JoFotara GATE class — the surface refuses EVERY delivery
 * rather than accepting one unsigned); a mismatch → the typed
 * signature refusal. No payload is processed before the signature
 * verifies.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";

import { withPlatformScope, withTenant } from "../../../infra/db/tenant-context";
import { tenantActiveEntitlements } from "../../tenancy/infrastructure/tenancy.store";
import {
  tenantIdFromIntakeAddress,
  type InboundEmailPort,
  type InboundIntakeAttachment,
  type InboundIntakeEvent,
  type IntakeAttachmentMimeType,
} from "../domain/inbound-email";
import type { ExtractionAdapterPort } from "../domain/model-adapter";
import {
  AiCostCapExceededError,
  AiIntakeNotConfiguredError,
  AiIntakeSignatureInvalidError,
  AiNotOptedInError,
} from "../domain/ai-errors";
import { AiSettingsService } from "./ai-settings-service";
import { AiUsageService } from "./ai-usage-service";
import { OcrService } from "./ocr-service";

/** The intake record's own provider id/model (the audit row's plane —
 * the inbound channel, never a model call: the drop costs nothing,
 * honestly zero). */
const INTAKE_PROVIDER_ID = "email-intake";
const INTAKE_MODEL = "inbound-webhook";

/** The intake feature's own ai_interactions feature label (the drops;
 * the staged handoff's own row carries feature "ocr" — the W-253
 * pipeline's record, disclosed). */
export const INTAKE_FEATURE = "intake";

/** The OCR ingest's own mime floor (the three invoice shapes). */
const INTAKE_MIME_TYPES: ReadonlySet<IntakeAttachmentMimeType> = new Set([
  "image/png",
  "image/jpeg",
  "application/pdf",
]);

/** The signed webhook payload shape the email platform posts (the
 * default provider's wire contract — the port's OWN parse, so a second
 * provider implements InboundEmailPort with its own shape and the
 * feature code never changes). */
interface WebhookIntakePayload {
  readonly recipient: string;
  readonly from: string;
  readonly subject: string;
  readonly spamFlag: boolean;
  readonly bounceFlag: boolean;
  readonly attachments: readonly { readonly mimeType: string; readonly dataBase64: string }[];
}

/** The default inbound provider: the webhook payload parser (the
 * platform's JSON delivery envelope, normalized into the port's
 * InboundIntakeEvent — the closed mime set keeps non-invoice shapes
 * OUT of the event; they drop with the no-attachment reason). */
export class WebhookInboundEmailProvider implements InboundEmailPort {
  async parseInbound(rawBody: string, _headers: Record<string, string>): Promise<InboundIntakeEvent> {
    void _headers;
    let parsed: Partial<WebhookIntakePayload>;
    try {
      parsed = JSON.parse(rawBody) as Partial<WebhookIntakePayload>;
    } catch {
      // A malformed delivery is the typed signature-class refusal's
      // sibling at the parse plane — never a guessed event.
      throw new AiIntakeSignatureInvalidError();
    }
    const recipient = typeof parsed.recipient === "string" ? parsed.recipient : "";
    if (recipient === "") {
      throw new AiIntakeSignatureInvalidError();
    }
    const attachments: InboundIntakeAttachment[] = [];
    for (const attachment of Array.isArray(parsed.attachments) ? parsed.attachments : []) {
      if (
        attachment !== null &&
        typeof attachment === "object" &&
        typeof attachment.mimeType === "string" &&
        typeof attachment.dataBase64 === "string" &&
        INTAKE_MIME_TYPES.has(attachment.mimeType as IntakeAttachmentMimeType)
      ) {
        attachments.push({
          mimeType: attachment.mimeType as IntakeAttachmentMimeType,
          dataBase64: attachment.dataBase64,
        });
      }
    }
    return {
      tenantAddress: recipient,
      from: typeof parsed.from === "string" ? parsed.from : "",
      subject: typeof parsed.subject === "string" ? parsed.subject : "",
      spam: parsed.spamFlag === true,
      bounced: parsed.bounceFlag === true,
      attachments,
    };
  }
}

@Injectable()
export class IntakeService {
  constructor(
    @Inject("AI_INBOUND_EMAIL_PORT") private readonly inbound: InboundEmailPort,
    private readonly settings: AiSettingsService,
    private readonly usage: AiUsageService,
    private readonly ocr: OcrService,
  ) {}

  /**
   * THE SIGNATURE GATE (the billing-webhook precedent verbatim):
   * HMAC-SHA256 over the raw body with the platform-level env secret,
   * hex, compared constant-time. The env unset → the typed
   * fail-closed refusal (503 — the surface refuses every delivery);
   * an absent/malformed/mismatched signature → the typed refusal
   * (401). This runs BEFORE any parsing — no payload is processed
   * unsigned.
   */
  verifySignature(rawBody: string, signatureHeader: string | undefined): void {
    const secret = process.env.AI_INTAKE_WEBHOOK_SECRET;
    if (secret === undefined || secret === "") {
      throw new AiIntakeNotConfiguredError();
    }
    const given = (signatureHeader ?? "").trim().toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(given)) {
      throw new AiIntakeSignatureInvalidError();
    }
    const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
    const givenBytes = Buffer.from(given, "hex");
    const expectedBytes = Buffer.from(expected, "hex");
    if (givenBytes.length !== expectedBytes.length || !timingSafeEqual(givenBytes, expectedBytes)) {
      throw new AiIntakeSignatureInvalidError();
    }
  }

  /**
   * THE INTAKE: parse the delivery (the port) → the spam/bounce drops
   * → the tenant resolution (the address IS the tenant) → the ai.ocr
   * entitlement (the pre-GUC projection the session guards ride) →
   * the tenant scope + the opt-in/cap guardrails (assertCanSpend's
   * own typed refusals, dropped not surfaced — a public webhook never
   * renders a tenant's 403) → the invoice-shaped attachment → THE
   * HANDOFF to the OCR ingest (actorUserId null, source
   * "email_intake" — the SAME confirmation gate as the upload path).
   *
   * The optional `extractionAdapterOverride` is the TESTS' injection
   * seam (the W-253 ingest's own — the DB spec drives the REAL
   * services over a scripted fixture adapter; production resolves the
   * tenant's adapter family through the settings plane).
   */
  async handleIntake(
    rawBody: string,
    headers: Record<string, string>,
    extractionAdapterOverride?: ExtractionAdapterPort,
  ): Promise<{ readonly disposition: "staged" | "skipped"; readonly detail: string }> {
    // (a) THE PARSE (the 041 inbound port — the provider's verdicts
    // arrive as data; every drop decision is OURS).
    const event = await this.inbound.parseInbound(rawBody, headers);
    // (b) THE SPAM/BOUNCE ARM (D-09: logged + dropped, never a guessed
    // invoice). The skip row lands under the tenant the recipient
    // address resolves to WHEN one exists (the audit is best-effort
    // here by mechanical necessity — an unknown address has no tenant
    // to audit under; the drop itself is uniform either way).
    if (event.spam || event.bounced) {
      const reason = event.spam ? "spam" : "bounce";
      const spamTenant = await this.resolveIntakeTenant(event.tenantAddress);
      if (spamTenant !== null) {
        await withTenant(spamTenant, () => this.recordIntakeSkip(reason, event));
      }
      return { disposition: "skipped", detail: reason };
    }
    // (c) THE TENANT RESOLUTION (the address IS the tenant — the
    // embedded uuid parsed + the existence check; an unparseable
    // address and an unknown tenant render the IDENTICAL
    // unknown-address drop: no existence oracle, the address space is
    // not enumerable). No ai_interactions row is possible on this arm
    // (the register's tenant FK — there is no tenant to audit under);
    // the honest disclosure, never a fabricated row.
    const tenantId = await this.resolveIntakeTenant(event.tenantAddress);
    if (tenantId === null) {
      return { disposition: "skipped", detail: "unknown-address" };
    }
    // (d) THE ENTITLEMENT (the pre-GUC definer projection — the SAME
    // projection the FeatureEntitlementsGuard rides on session routes;
    // an unflagged tenant's intake drops, the drop audited).
    const entitlements = await tenantActiveEntitlements(tenantId);
    if (!entitlements.some((row) => row.featureKey === "ai.ocr")) {
      await withTenant(tenantId, () => this.recordIntakeSkip("not-entitled", event));
      return { disposition: "skipped", detail: "not-entitled" };
    }
    // (e) THE TENANT SCOPE + the guardrails + the attachment + the
    // handoff — the manual withTenant the public share-resolve class
    // uses (the public route has no session; the tenant scope opens
    // from the RESOLUTION's own output, never a client header).
    return withTenant(tenantId, async () => {
      // THE GUARDRAILS (assertCanSpend's own typed refusals — the
      // intake DROPS them, never surfaces a tenant's 403 to a public
      // caller; the drop is the recorded skipped row).
      try {
        await this.usage.assertCanSpend();
      } catch (error) {
        if (error instanceof AiNotOptedInError) {
          await this.recordIntakeSkip("not-opted-in", event);
          return { disposition: "skipped" as const, detail: "not-opted-in" };
        }
        if (error instanceof AiCostCapExceededError) {
          await this.recordIntakeSkip("cap-exceeded", event);
          return { disposition: "skipped" as const, detail: "cap-exceeded" };
        }
        throw error;
      }
      // THE INVOICE-SHAPED ATTACHMENT (the closed mime set; zero
      // attachments or only other mimes → the no-attachment drop;
      // multiple invoice attachments ride the FIRST — deterministic,
      // disclosed).
      const invoiceShaped = event.attachments.filter((attachment) =>
        INTAKE_MIME_TYPES.has(attachment.mimeType),
      );
      if (invoiceShaped.length === 0) {
        await this.recordIntakeSkip("no-attachment", event);
        return { disposition: "skipped" as const, detail: "no-attachment" };
      }
      const attachment = invoiceShaped[0]!;
      // THE HANDOFF (the W-253 ingest verbatim — the same confirmation
      // gate; actorUserId NULL: the SYSTEM initiated the extraction,
      // disclosed on the row; source "email_intake"). The staged
      // handoff's own ai_interactions row carries feature "ocr" (the
      // pipeline's own record) — the intake feature's rows are the
      // drops.
      const staged = await this.ocr.ingest(
        {
          actorUserId: null,
          mimeType: attachment.mimeType,
          dataBase64: attachment.dataBase64,
          source: "email_intake",
        },
        extractionAdapterOverride,
      );
      return { disposition: "staged" as const, detail: staged.suggestionId };
    });
  }

  /**
   * THE TENANT RESOLUTION (pre-GUC): the address's embedded uuid + the
   * platform-scope existence read (the admin-plane GUC — the same
   * envelope listActiveTenantIds reads; the tenant-existence floor is
   * the register's own FK). Existence only — the honest v1: a
   * suspended tenant's intake still stages (the staged row is inert —
   * its confirmation gate is a session act the suspended plane
   * refuses by construction); the suspended-tenant read stays with
   * the session plane, never this webhook.
   */
  private async resolveIntakeTenant(address: string): Promise<string | null> {
    const tenantId = tenantIdFromIntakeAddress(address);
    if (tenantId === null) {
      return null;
    }
    return withPlatformScope(async (tx) => {
      const rows = (await tx.execute(
        sql`SELECT 1 FROM tenants WHERE id = ${tenantId}::uuid LIMIT 1`,
      )) as unknown as { rows: unknown[] };
      return rows.rows.length > 0 ? tenantId : null;
    });
  }

  /** ONE skipped intake row (feature "intake", the reason + the
   * sender/subject in the outcome — the tenant's own review plane;
   * the cost honestly zero: a drop is not a model call). Runs under
   * the caller's ambient tenant scope. */
  private async recordIntakeSkip(reason: string, event: InboundIntakeEvent): Promise<void> {
    const guardrails = await this.settings.guardrails();
    await this.usage.recordCall({
      actorUserId: null,
      feature: INTAKE_FEATURE,
      providerId: INTAKE_PROVIDER_ID,
      model: INTAKE_MODEL,
      promptTokens: null,
      completionTokens: null,
      outcome: { reason, from: event.from, subject: event.subject },
      disposition: "skipped",
      costAmount: "0.0000",
      currencyCode: guardrails.currency,
    });
  }
}
