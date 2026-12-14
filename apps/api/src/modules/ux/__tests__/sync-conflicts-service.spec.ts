import { describe, expect, it, vi } from "vitest";

import { resolveConflict } from "../application/sync-conflicts-service";
import type { AuditService } from "../../../modules/audit/api/audit";

/**
 * PHASE-062 (W-223 — T-15): the sync conflicts service's VALIDATION
 * FLOOR — the 0227 CHECK shapes re-expressed at the seam (the
 * conflict kind, the resolution trio, the entity type, the ref
 * object, the note, the optional uuids) + THE AUDIT LAW (every
 * resolution act records its own audit event — the 0227 header's
 * own letter). The store's acts fail on the AMBIENT TENANT CONTEXT
 * absence in a unit run — the store-context error (never the
 * validation error) proves the floor accepted the legal shapes.
 */
const audit = { record: vi.fn().mockResolvedValue(undefined) } as unknown as AuditService;

const LEGAL_INPUT = {
  deviceId: "1b2b3b4b-5b6b-4b7b-8b9b-0b1b2b3b4b5b",
  inboxCommandId: "2c3c4c5c-6d7d-4e8f-9a0a-1b2c3d4e5f6a",
  entityType: "sales_invoice",
  entityRef: { id: "inv-1", number: "INV-001" },
  conflictKind: "REJECTION",
  resolution: "KEEP_SERVER",
  resolutionNote: "The server price stands.",
};

describe("PHASE-062 W-223 the sync conflicts validation floor", () => {
  it("REFUSES an unknown conflict kind (the 0227 CHECK's own vocabulary)", async () => {
    await expect(
      resolveConflict({ audit }, "t1", "u1", { ...LEGAL_INPUT, conflictKind: "MERGE" }),
    ).rejects.toMatchObject({ code: "SYNC_CONFLICT_INVALID" });
  });

  it("REFUSES an unknown resolution (the trio is the phase doc's own set)", async () => {
    await expect(
      resolveConflict({ audit }, "t1", "u1", { ...LEGAL_INPUT, resolution: "DISCARD" }),
    ).rejects.toMatchObject({ code: "SYNC_CONFLICT_INVALID" });
  });

  it("REFUSES a too-short entity type (the 2–60 shape)", async () => {
    await expect(
      resolveConflict({ audit }, "t1", "u1", { ...LEGAL_INPUT, entityType: "x" }),
    ).rejects.toMatchObject({ code: "SYNC_CONFLICT_INVALID" });
  });

  it("REFUSES a non-object entity ref", async () => {
    await expect(
      resolveConflict({ audit }, "t1", "u1", { ...LEGAL_INPUT, entityRef: "inv-1" }),
    ).rejects.toMatchObject({ code: "SYNC_CONFLICT_INVALID" });
  });

  it("REFUSES an empty note (null clears, empty never)", async () => {
    await expect(
      resolveConflict({ audit }, "t1", "u1", { ...LEGAL_INPUT, resolutionNote: "" }),
    ).rejects.toMatchObject({ code: "SYNC_CONFLICT_INVALID" });
  });

  it("REFUSES a non-uuid device or inbox command id", async () => {
    await expect(
      resolveConflict({ audit }, "t1", "u1", { ...LEGAL_INPUT, deviceId: "not-a-uuid" }),
    ).rejects.toMatchObject({ code: "SYNC_CONFLICT_INVALID" });
    await expect(
      resolveConflict({ audit }, "t1", "u1", { ...LEGAL_INPUT, inboxCommandId: 42 }),
    ).rejects.toMatchObject({ code: "SYNC_CONFLICT_INVALID" });
  });

  it("the legal shapes pass validation (the store context error — never the validation error — proves the floor accepted)", async () => {
    await expect(
      resolveConflict({ audit }, "t1", "u1", LEGAL_INPUT),
    ).rejects.not.toMatchObject({ code: "SYNC_CONFLICT_INVALID" });
  });

  it("accepts all THREE resolution acts + all FOUR conflict kinds (the phase doc's own vocabulary, each a legal shape)", async () => {
    for (const resolution of ["KEEP_SERVER", "KEEP_CLIENT", "MANUAL_MERGE"]) {
      await expect(
        resolveConflict({ audit }, "t1", "u1", { ...LEGAL_INPUT, resolution }),
      ).rejects.not.toMatchObject({ code: "SYNC_CONFLICT_INVALID" });
    }
    for (const conflictKind of ["REJECTION", "VERSION", "TOMBSTONE", "SCHEMA"]) {
      await expect(
        resolveConflict({ audit }, "t1", "u1", { ...LEGAL_INPUT, conflictKind }),
      ).rejects.not.toMatchObject({ code: "SYNC_CONFLICT_INVALID" });
    }
  });
});
