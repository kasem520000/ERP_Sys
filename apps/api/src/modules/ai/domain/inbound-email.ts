/**
 * PHASE-064 (W-255 — the plan-own R-15 wave, dated 2026-12-17) — THE
 * INBOUND EMAIL PORT: the 041 channel substrate's INBOUND arm (the
 * master plan's D-09 THE INTAKE LAW). The 041 outbound family
 * (communication/domain/channel-port.ts) owns the SEND side behind a
 * provider port; this file is the RECEIVE side of the same discipline —
 * an inbound email provider (the email platform's webhook delivery)
 * behind a minimal port, never a vendor-specific code path in the
 * feature (the BR-067 channel-port isolation law applied to inbound).
 *
 * THE HONEST V1 READING (D-09's own disclosure): the intake address is
 * `invoices+{tenantId}@{domain}` — the tenant uuid embedded in the
 * plus-tagged local part, parseable by construction (the tenant id
 * never travels in a header the provider could rewrite; the address
 * IS the tenant resolution). A second provider (an IMAP poller, a
 * different webhook vendor) implements THIS port with its own
 * parseInbound — the feature code never changes (the 041/BR-067 law).
 */

/** The intake attachment's closed mime set (the OCR pipeline's own
 * ingestion floor — an invoice arrives as a photo or a PDF, never a
 * guessed shape; other mimes drop with the no-attachment reason). */
export type IntakeAttachmentMimeType = "image/png" | "image/jpeg" | "application/pdf";

/** One inbound attachment (base64 bytes — the provider's delivery
 * envelope; the bytes ride to the OCR queue verbatim). */
export interface InboundIntakeAttachment {
  readonly mimeType: IntakeAttachmentMimeType;
  readonly dataBase64: string;
}

/** The normalized inbound event (the port's OUTPUT — the provider's
 * spam/bounce verdicts arrive as data; the intake service owns every
 * drop decision, never the provider). */
export interface InboundIntakeEvent {
  /** The recipient intake address (`invoices+{tenantId}@{domain}`). */
  readonly tenantAddress: string;
  readonly from: string;
  readonly subject: string;
  /** The provider's spam verdict (the drop is OURS — logged + dropped,
   * never a guessed invoice). */
  readonly spam: boolean;
  /** The provider's bounce verdict. */
  readonly bounced: boolean;
  readonly attachments: readonly InboundIntakeAttachment[];
}

/**
 * THE INBOUND EMAIL PORT (the 041 provider-port family's inbound arm):
 * parse one provider delivery (the raw webhook body + headers) into
 * the normalized event. The default implementation is the webhook
 * payload parser (application/intake-service.ts — the JSON shape the
 * email platform posts); a different provider implements this port
 * and the feature code stays untouched.
 */
export interface InboundEmailPort {
  parseInbound(rawBody: string, headers: Record<string, string>): Promise<InboundIntakeEvent>;
}

/** The signature header the webhook providers carry (the provider's
 * convention — HMAC-SHA256 over the raw body, hex, verified against
 * the platform-level env secret). */
export const INTAKE_SIGNATURE_HEADER = "x-ai-intake-signature";

/** The intake address's plus-tag (the `invoices` in
 * `invoices+{tenantId}@{domain}`). */
export const INTAKE_ADDRESS_TAG = "invoices";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * THE ADDRESS PARSER (D-09's honest v1): extract the tenant uuid from
 * `invoices+{uuid}@{domain}` — the plus-tagged local part, the tag
 * case-insensitive, the uuid canonicalized to lowercase (the tenants
 * register's own form). Anything else (a different tag, no plus tag, a
 * non-uuid remainder, no @) is null — the unknown-address drop, never
 * a guess: the caller may not fabricate a tenant from a malformed
 * address.
 */
export function tenantIdFromIntakeAddress(address: string): string | null {
  const trimmed = address.trim();
  const at = trimmed.lastIndexOf("@");
  if (at <= 0 || at === trimmed.length - 1) {
    return null;
  }
  const local = trimmed.slice(0, at);
  const plus = local.indexOf("+");
  if (plus <= 0) {
    return null;
  }
  const tag = local.slice(0, plus).toLowerCase();
  const tenantId = local.slice(plus + 1);
  if (tag !== INTAKE_ADDRESS_TAG || !UUID_RE.test(tenantId)) {
    return null;
  }
  return tenantId.toLowerCase();
}
