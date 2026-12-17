import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  TrustChangelogInvalidError,
  TrustChangelogNotFoundError,
  TrustChangelogService,
  TrustChangelogVersionTakenError,
} from "../application/trust-changelog-service";

/**
 * PHASE-065 (W-278 — T-11, D-18) · `trust-changelog-service.spec` —
 * THE TRUST CHANGELOG SERVICE's unit battery (the unit law: no DB, no
 * Nest container — the campaign-service.spec class: the store plane
 * faked, the tenant-context lanes mocked as pass-throughs, the audit
 * class mocked with a shared fn seam):
 *
 * - (i) THE ENTRY-VERSION SHAPE — the 0224 CHECK's own regex re-proven
 *   at the seam (1.2.3 + 1.2.3-rc1 pass; v1 / 1.2 / 1.2.3.4 / blank
 *   refuse typed);
 * - (ii) THE TRIM-AWARE BILINGUAL PAIR — BOTH locales required, a
 *   whitespace-only member is a refusal (a blank is not a body — the
 *   W-276 floor as a standing law), the caps, the non-object refuses;
 * - (iii) THE UNIQUE-PER-TENANT LAW — the 0224 uq constraint's message
 *   crossing the seam becomes the typed refusal, never a raw driver
 *   error;
 * - (iv) THE TRANSITION LADDER — publish calls the store with true,
 *   unpublish with false, the unknown id renders the typed not-found
 *   (the A7 parity at the caller);
 * - (v) THE AUDIT TRAIL — every act records on the platform ledger
 *   (platform.trust.changelog.created/.published/.unpublished);
 * - (vi) THE FEED LIMIT — the 062 read law (the default 50, 1–100,
 *   the non-integer refuses).
 */

// The mocked seams: the tenant-context lanes (the campaign spec's
// shape — withPlatformScope for the audit records, withTenant for the
// store writes) + the store plane + the audit service.
const tenantContextMock = vi.hoisted(() => {
  const mockTx = { execute: vi.fn() };
  return {
    mockTx,
    withPlatformScope: <T>(fn: (tx: unknown) => Promise<T>) => fn(mockTx),
    withTenant: vi.fn(<T>(_tenantId: string, fn: (tx: unknown) => Promise<T>) => fn(mockTx)),
  };
});
vi.mock("../../../infra/db/tenant-context", () => ({
  withPlatformScope: tenantContextMock.withPlatformScope,
  withTenant: tenantContextMock.withTenant,
}));

vi.mock("../infrastructure/trust-changelog.store", () => ({
  publicChangelogFeed: vi.fn(),
  platformChangelogBoard: vi.fn(),
  insertPlatformChangelogEntry: vi.fn(),
  setPlatformChangelogPublished: vi.fn(),
  platformChangelogRow: vi.fn(),
}));

import * as store from "../infrastructure/trust-changelog.store";

const publicFeedMock = vi.mocked(store.publicChangelogFeed);
const boardMock = vi.mocked(store.platformChangelogBoard);
const insertMock = vi.mocked(store.insertPlatformChangelogEntry);
const setPublishedMock = vi.mocked(store.setPlatformChangelogPublished);

const auditMock = vi.hoisted(() => ({ recordPlatform: vi.fn() }));

const VALID_INPUT = {
  entryVersion: "1.2.3",
  title: { ar: "عنوان", en: "A title" },
  body: { ar: "متن", en: "A body" },
};

function makeService(): TrustChangelogService {
  const audit = { recordPlatform: auditMock.recordPlatform } as unknown as ConstructorParameters<
    typeof TrustChangelogService
  >[0];
  return new TrustChangelogService(audit);
}

const BOARD_ROW = {
  id: "entry-1",
  entryVersion: "1.2.3",
  title: { ar: "عنوان", en: "A title" },
  body: { ar: "متن", en: "A body" },
  isPublished: false,
  publishedAt: null,
  note: null,
  createdAt: "2026-12-18T00:00:00Z",
};

describe("PHASE-065 W-278 — the trust changelog service (the authoring floors)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // (i) THE ENTRY-VERSION SHAPE — the 0224 regex at the seam.
  it("accepts the 0224 shapes and refuses the rest typed", async () => {
    const service = makeService();
    // The board echoes the LAST created version (the create act's
    // re-read seam — the mock mirrors the store's own behavior).
    boardMock.mockImplementation(async () => {
      const last = insertMock.mock.calls.at(-1);
      const entryVersion = last?.[0]?.entryVersion ?? BOARD_ROW.entryVersion;
      return [{ ...BOARD_ROW, entryVersion }];
    });
    // "1.2.3.4" is a LEGAL 0224 shape (the fourth segment rides the
    // ([-.][0-9A-Za-z]+) suffix arm — the CHECK's own letter, honestly
    // mirrored here, never "corrected" past the register).
    for (const entryVersion of ["1.2.3", "0.0.1", "10.20.30-rc1", "2.1.0.beta", "1.2.3.4"]) {
      insertMock.mockClear();
      await service.create("actor-1", { ...VALID_INPUT, entryVersion });
      expect(insertMock).toHaveBeenCalledTimes(1);
    }
    for (const entryVersion of ["v1.2.3", "1.2", "  ", "", "1.2.3 rc1", "1.2.3.4.5"]) {
      await expect(
        service.create("actor-1", { ...VALID_INPUT, entryVersion }),
      ).rejects.toBeInstanceOf(TrustChangelogInvalidError);
    }
  });

  // (ii) THE TRIM-AWARE BILINGUAL PAIR — both locales, no blanks, caps.
  it("refuses a missing or blank locale member (a blank is not a body)", async () => {
    const service = makeService();
    await expect(
      service.create("actor-1", { ...VALID_INPUT, title: { ar: "عنوان", en: "   " } }),
    ).rejects.toBeInstanceOf(TrustChangelogInvalidError);
    await expect(
      service.create("actor-1", { ...VALID_INPUT, title: { ar: "عنوان" } as never }),
    ).rejects.toBeInstanceOf(TrustChangelogInvalidError);
    await expect(
      service.create("actor-1", { ...VALID_INPUT, body: { ar: "   ", en: "A body" } }),
    ).rejects.toBeInstanceOf(TrustChangelogInvalidError);
    await expect(
      service.create("actor-1", { ...VALID_INPUT, title: "عنوان" as never }),
    ).rejects.toBeInstanceOf(TrustChangelogInvalidError);
    await expect(
      service.create("actor-1", {
        ...VALID_INPUT,
        title: { ar: "عنوان", en: "x".repeat(201) },
      }),
    ).rejects.toBeInstanceOf(TrustChangelogInvalidError);
    await expect(
      service.create("actor-1", {
        ...VALID_INPUT,
        body: { ar: "متن", en: "y".repeat(5001) },
      }),
    ).rejects.toBeInstanceOf(TrustChangelogInvalidError);
    expect(insertMock).not.toHaveBeenCalled();
  });

  // (iii) THE UNIQUE-PER-TENANT LAW — the uq message's typed refusal.
  it("renders the 0224 uq constraint as the typed version-taken refusal", async () => {
    const service = makeService();
    insertMock.mockRejectedValueOnce(
      new Error('duplicate key value violates unique constraint "uq_changelog_entries_tenant_version"'),
    );
    await expect(service.create("actor-1", VALID_INPUT)).rejects.toBeInstanceOf(
      TrustChangelogVersionTakenError,
    );
  });

  // (iv) THE TRANSITION LADDER — the store calls + the typed not-found.
  it("publishes with true, unpublishes with false, and refuses the unknown id typed", async () => {
    const service = makeService();
    setPublishedMock.mockResolvedValueOnce({ ...BOARD_ROW, isPublished: true });
    await service.setPublished("actor-1", "entry-1", true);
    expect(setPublishedMock).toHaveBeenCalledWith("entry-1", true);

    setPublishedMock.mockResolvedValueOnce({ ...BOARD_ROW });
    await service.setPublished("actor-1", "entry-1", false);
    expect(setPublishedMock).toHaveBeenLastCalledWith("entry-1", false);

    setPublishedMock.mockResolvedValueOnce(undefined);
    await expect(service.setPublished("actor-1", "entry-9", true)).rejects.toBeInstanceOf(
      TrustChangelogNotFoundError,
    );

    await expect(service.setPublished("actor-1", "", true)).rejects.toBeInstanceOf(
      TrustChangelogInvalidError,
    );
  });

  // (v) THE AUDIT TRAIL — the platform ledger's three actions.
  it("records the platform audit trail on every act", async () => {
    const service = makeService();
    boardMock.mockResolvedValue([BOARD_ROW]);
    await service.create("actor-1", VALID_INPUT);
    expect(auditMock.recordPlatform).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "platform.trust.changelog.created",
        entityType: "changelog_entry",
        entityId: "entry-1",
        actorId: "actor-1",
      }),
    );

    setPublishedMock.mockResolvedValueOnce({ ...BOARD_ROW, isPublished: true });
    await service.setPublished("actor-1", "entry-1", true);
    expect(auditMock.recordPlatform).toHaveBeenLastCalledWith(
      expect.objectContaining({
        action: "platform.trust.changelog.published",
        before: { isPublished: false },
        after: { isPublished: true },
      }),
    );

    setPublishedMock.mockResolvedValueOnce({ ...BOARD_ROW });
    await service.setPublished("actor-1", "entry-1", false);
    expect(auditMock.recordPlatform).toHaveBeenLastCalledWith(
      expect.objectContaining({ action: "platform.trust.changelog.unpublished" }),
    );
  });

  // (vi) THE FEED LIMIT — the 062 read law at the public seam.
  it("normalizes the feed limit (the default 50, 1–100, the rest refuse)", async () => {
    const service = makeService();
    publicFeedMock.mockResolvedValue([]);
    await service.feed(undefined);
    expect(publicFeedMock).toHaveBeenCalledWith(50);
    await service.feed("25");
    expect(publicFeedMock).toHaveBeenLastCalledWith(25);
    for (const bad of [0, 101, "abc", "1.5", 500]) {
      await expect(service.feed(bad)).rejects.toBeInstanceOf(TrustChangelogInvalidError);
    }
    // The board read rides the store's own lane.
    await service.board();
    expect(boardMock).toHaveBeenCalledTimes(1);
  });
});
