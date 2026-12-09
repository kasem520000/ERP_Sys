import { createHmac } from "node:crypto";

/**
 * PHASE-058 (W-142 — T-10, CR-28/G-03, dated 2026-12-09): THE SHARED
 * ERASURE LAW — the hashed-placeholder substrate BOTH privacy writers
 * ride (the DSR erase at W-140 + the retention automation here — one
 * anonymization law, never two). Extracted from the DSR service's own
 * functions at the retention wave (the same HMAC, the same salt
 * resolution, the same shapes — the byte-level identity is the point:
 * a retention-scrubbed row and a DSR-scrubbed row are
 * indistinguishable).
 *
 * The placeholders are HASHED (HMAC-SHA256 under the platform salt) —
 * never a plaintext marker that could leak a counter or a sequence; the
 * salt resolution is the purge-hash-key pattern verbatim (a dedicated
 * env key first; the identity key as the documented fallback;
 * fail-open only weakens linkability, never confidentiality).
 */

/** The DSR pseudonymization salt — the purge-hash-key pattern verbatim. */
function erasureHashKey(): string {
  const dedicated = process.env.DSR_HASH_KEY;
  if (dedicated !== undefined && dedicated !== "") {
    return dedicated;
  }
  const identity = process.env.IDENTITY_SECRET_KEY;
  if (identity !== undefined && identity !== "") {
    return identity;
  }
  return "dsr-hash-key-development-fallback";
}

/** HMAC-SHA256(subjectRef:column) under the platform salt — the hashed
 * placeholder (the D-11 letter: hashed placeholders, never a plaintext
 * marker). */
export function hashedPlaceholder(subjectRef: string, column: string): string {
  return createHmac("sha256", erasureHashKey())
    .update(`${subjectRef}:${column}`)
    .digest("hex")
    .slice(0, 16);
}

/** The scrubbed subject's name placeholder (the CHECK floors stay
 * satisfied: 1–200 chars for the partners/employees/users shapes). */
export function erasedNamePlaceholder(subjectRef: string): string {
  return `ERASED-DSR-${hashedPlaceholder(subjectRef, "name")}`;
}

/**
 * The scrubbed USER's email placeholder: lowercase, contains '@', and
 * unique by construction (the HMAC of the user's own id — the
 * expression index on lower(email) stays satisfied; login dies with the
 * DEACTIVATED terminal anyway).
 */
export function erasedEmailPlaceholder(userId: string): string {
  return `erased-dsr-${hashedPlaceholder(userId, "email")}@erased.invalid`;
}
