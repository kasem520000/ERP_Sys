import { describe, expect, it } from "vitest";

import { readDraft, writeDraft } from "../application/document-drafts-service";

/**
 * PHASE-062 (W-214 — T-06, D-06): the document drafts service's
 * VALIDATION FLOOR (the W-211 pattern — the store's own context error,
 * never the validation error, proves the floor ACCEPTED the legal
 * shape): the surface key's shape (the 0221 CHECK re-expressed), the
 * entity link (a UUID or the NULL new-draft case), the payload (an
 * object, size-capped), the own-row law (the session's userId).
 */
describe("PHASE-062 W-214 the document drafts validation floor", () => {
  it("REFUSES a malformed surface key (the 0221 CHECK at the seam)", async () => {
    await expect(readDraft({ userId: "u1", surfaceKey: "Partners List" })).rejects.toMatchObject({
      code: "DOCUMENT_DRAFT_INVALID",
    });
    await expect(readDraft({ userId: "u1", surfaceKey: "" })).rejects.toMatchObject({
      code: "DOCUMENT_DRAFT_INVALID",
    });
    await expect(readDraft({ userId: "u1", surfaceKey: "x" })).rejects.toMatchObject({
      code: "DOCUMENT_DRAFT_INVALID",
    });
  });

  it("REFUSES a non-UUID entity link (a UUID or the NULL new-draft case)", async () => {
    await expect(
      writeDraft({ userId: "u1", surfaceKey: "partners.form", entityId: "not-a-uuid", payload: {} }),
    ).rejects.toMatchObject({ code: "DOCUMENT_DRAFT_INVALID" });
  });

  it("REFUSES a non-object payload (the jsonb object law)", async () => {
    await expect(
      writeDraft({ userId: "u1", surfaceKey: "partners.form", payload: ["a", "b"] }),
    ).rejects.toMatchObject({ code: "DOCUMENT_DRAFT_INVALID" });
    await expect(
      writeDraft({ userId: "u1", surfaceKey: "partners.form", payload: "text" }),
    ).rejects.toMatchObject({ code: "DOCUMENT_DRAFT_INVALID" });
  });

  it("REFUSES a payload over the autosave budget (32 KiB serialized)", async () => {
    const big: Record<string, string> = {};
    for (let i = 0; i < 1024; i += 1) {
      big[`key${i}`] = "x".repeat(64);
    }
    await expect(
      writeDraft({ userId: "u1", surfaceKey: "partners.form", payload: big }),
    ).rejects.toMatchObject({ code: "DOCUMENT_DRAFT_INVALID" });
  });

  it("ACCEPTS the legal shape (the null-entity new-draft case included) — the store context error, never the validation error", async () => {
    await expect(
      writeDraft({
        userId: "u1",
        surfaceKey: "partners.form",
        payload: { name: "Acme", creditLimit: "1000.00" },
      }),
    ).rejects.not.toMatchObject({ code: "DOCUMENT_DRAFT_INVALID" });
    await expect(
      writeDraft({
        userId: "u1",
        surfaceKey: "partners.form",
        entityId: "018f8000-0000-7000-8000-000000000001",
        payload: {},
      }),
    ).rejects.not.toMatchObject({ code: "DOCUMENT_DRAFT_INVALID" });
  });
});
