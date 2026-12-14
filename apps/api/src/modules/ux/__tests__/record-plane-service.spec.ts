import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  parseMentionHandles,
  RecordPlaneForbiddenError,
  RecordPlaneInvalidError,
  RecordPlaneService,
} from "../application/record-plane-service";
import * as store from "../infrastructure/record-plane.store";

/**
 * PHASE-062 (W-216 — T-08, D-08): the record-plane service's VALIDATION
 * FLOOR + THE RECORD-READ LAW + THE MENTION PARSE + the mention
 * notification's own floor (the store's own context error — or the mocked
 * store's resolved rows — never the validation error, proves the floor
 * ACCEPTED the legal shape):
 *
 * - THE RECORD GATE: an unknown record type refuses; a caller WITHOUT the
 *   record's own view key is refused (the generic surface never gets a
 *   blanket key — the phase doc's own law).
 * - THE BODY FLOOR: the 1..5000 comment body; the UUID record/comment ids.
 * - THE AUTHOR-OR-MODERATE FLOOR: another author's edit/delete refuses
 *   without ux.comments.moderate; the author's own edit passes.
 * - THE MENTION PARSE: distinct @local-part tokens; emails' own @ never
 *   parses; the author's own mention never notifies themselves.
 */
vi.mock("../infrastructure/record-plane.store", () => ({
  listTimeline: vi.fn().mockResolvedValue([]),
  listComments: vi.fn().mockResolvedValue([]),
  findComment: vi.fn().mockResolvedValue(undefined),
  insertComment: vi.fn().mockResolvedValue({
    id: "c1",
    body: "hi",
    mentions: [],
    authorId: "u1",
    authorName: "Author One",
    authorEmail: "author@erp.test",
    createdAt: "2026-12-15T00:00:00Z",
    editedAt: null,
    deletedAt: null,
  }),
  stampCommentEdit: vi.fn().mockResolvedValue(undefined),
  stampCommentDelete: vi.fn().mockResolvedValue(undefined),
  resolveMentionHandles: vi.fn().mockResolvedValue([
    { id: "u2", email: "sara@erp.test", fullName: "Sara" },
    { id: "u1", email: "author@erp.test", fullName: "Author One" },
  ]),
  findUserLocale: vi.fn().mockResolvedValue("ar"),
  listFileObjects: vi.fn().mockResolvedValue([]),
  setFileObjectFolder: vi.fn().mockResolvedValue(undefined),
  setFileObjectSupersedes: vi.fn().mockResolvedValue(undefined),
}));

const audit = { record: vi.fn().mockResolvedValue(undefined) };
const inbox = { record: vi.fn().mockResolvedValue({ inserted: true }) };

const storeMock = vi.mocked(store);

const RECORD_ID = "018f8000-0000-7000-8000-000000000001";
const COMMENT_ID = "018f8000-0000-7000-8000-000000000002";
const ATTACHMENT_A = "018f8000-0000-7000-8000-00000000000a";
const ATTACHMENT_B = "018f8000-0000-7000-8000-00000000000b";

function makeService(): RecordPlaneService {
  return new RecordPlaneService(audit as never, inbox as never);
}

function gateWith(permissions: readonly string[]) {
  return {
    tenantId: "t1",
    actorId: "u1",
    permissions: new Set(permissions),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("PHASE-062 W-216 — the record gate (the phase doc's own law)", () => {
  it("REFUSES an unknown record type", async () => {
    await expect(
      makeService().timeline(gateWith(["partners.view"]), "creature", RECORD_ID),
    ).rejects.toBeInstanceOf(RecordPlaneInvalidError);
  });

  it("REFUSES a caller without the record's OWN view key (never a blanket key)", async () => {
    await expect(
      makeService().timeline(gateWith(["items.view"]), "partner", RECORD_ID),
    ).rejects.toBeInstanceOf(RecordPlaneForbiddenError);
    await expect(
      makeService().listComments(gateWith(["sales.invoices.view"]), "partner", RECORD_ID),
    ).rejects.toBeInstanceOf(RecordPlaneForbiddenError);
  });

  it("REFUSES a non-UUID record id (the floor before any read)", async () => {
    await expect(
      makeService().timeline(gateWith(["partners.view"]), "partner", "not-a-uuid"),
    ).rejects.toBeInstanceOf(RecordPlaneInvalidError);
  });

  it("READS the timeline through the record's audit axis when the gate holds", async () => {
    const rows = await makeService().timeline(gateWith(["partners.view"]), "partner", RECORD_ID);
    expect(rows).toEqual([]);
    expect(storeMock.listTimeline).toHaveBeenCalledWith("partner", RECORD_ID, 100);
  });
});

describe("PHASE-062 W-216 — the comment floor (FD-15)", () => {
  it("REFUSES an empty or oversized body (the 1..5000 floor)", async () => {
    await expect(
      makeService().createComment(gateWith(["partners.view"]), "partner", RECORD_ID, { body: "   " }),
    ).rejects.toBeInstanceOf(RecordPlaneInvalidError);
    await expect(
      makeService().createComment(gateWith(["partners.view"]), "partner", RECORD_ID, {
        body: "x".repeat(5001),
      }),
    ).rejects.toBeInstanceOf(RecordPlaneInvalidError);
  });

  it("REFUSES another author's edit without ux.comments.moderate (the author-or-moderate floor)", async () => {
    storeMock.findComment.mockResolvedValue({
      id: COMMENT_ID,
      body: "original",
      mentions: [],
      authorId: "someone-else",
      authorName: null,
      authorEmail: null,
      createdAt: "2026-12-15T00:00:00Z",
      editedAt: null,
      deletedAt: null,
    });
    await expect(
      makeService().editComment(gateWith(["partners.view"]), "partner", RECORD_ID, COMMENT_ID, {
        body: "changed",
      }),
    ).rejects.toBeInstanceOf(RecordPlaneForbiddenError);
  });

  it("ACCEPTS the author's own edit (a create-only author edits their OWN comment)", async () => {
    storeMock.findComment.mockResolvedValue({
      id: COMMENT_ID,
      body: "original",
      mentions: [],
      authorId: "u1",
      authorName: "Author One",
      authorEmail: "author@erp.test",
      createdAt: "2026-12-15T00:00:00Z",
      editedAt: null,
      deletedAt: null,
    });
    await makeService().editComment(gateWith(["partners.view"]), "partner", RECORD_ID, COMMENT_ID, {
      body: "changed",
    });
    expect(storeMock.stampCommentEdit).toHaveBeenCalled();
  });

  it("REFUSES the delete of a soft-deleted comment (the tombstone's own law)", async () => {
    storeMock.findComment.mockResolvedValue({
      id: COMMENT_ID,
      body: "gone",
      mentions: [],
      authorId: "u1",
      authorName: null,
      authorEmail: null,
      createdAt: "2026-12-15T00:00:00Z",
      editedAt: null,
      deletedAt: "2026-12-15T01:00:00Z",
    });
    await expect(
      makeService().deleteComment(gateWith(["partners.view"]), "partner", RECORD_ID, COMMENT_ID),
    ).rejects.toBeInstanceOf(RecordPlaneInvalidError);
  });
});

describe("PHASE-062 W-216 — the mention parse + notify (FD-16)", () => {
  it("PARSES the distinct @local-part tokens (emails' own @ never parses)", () => {
    expect(parseMentionHandles("hey @sara and @sara again, email me at me@erp.test")).toEqual([
      "sara",
    ]);
    expect(parseMentionHandles("@ali @bob.hussein @sara_ahmed-x2")).toEqual([
      "ali",
      "bob.hussein",
      "sara_ahmed-x2",
    ]);
    expect(parseMentionHandles("no mentions here")).toEqual([]);
  });

  it("NOTIFIES each resolved mention through the 041 inbox EXCEPT the author themselves (once per comment)", async () => {
    await makeService().createComment(gateWith(["partners.view"]), "partner", RECORD_ID, {
      body: "ping @sara and @author",
    });
    // sara resolves + notifies; author@… resolves to u1 (the author) and is
    // skipped — the author's own mention never notifies themselves.
    expect(inbox.record).toHaveBeenCalledTimes(1);
    const firstCall = vi.mocked(inbox.record).mock.calls[0];
    if (firstCall === undefined) {
      throw new Error("the mention notification never fired");
    }
    const call = firstCall[0] as { userId: string; dedupeKey: string };
    expect(call.userId).toBe("u2");
    expect(call.dedupeKey).toContain("ux.mention.");
    // The audit letter: the comment's own event.
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "record_comment.created", entityType: "partner" }),
    );
  });
});

describe("PHASE-062 W-216 — the unified attachments floor (FD-17)", () => {
  it("REFUSES the attachments read on a record type with NO owner plane (the invoice's honest decline)", async () => {
    await expect(
      makeService().listAttachments(gateWith(["sales.invoices.view"]), "sales_invoice", RECORD_ID, vi.fn()),
    ).rejects.toBeInstanceOf(RecordPlaneInvalidError);
  });

  it("REFUSES a malformed folder key (the 0222 CHECK re-expressed at the seam)", async () => {
    await expect(
      makeService().setAttachmentFolder(gateWith(["partners.view"]), "partner", RECORD_ID, ATTACHMENT_A, "not-rooted"),
    ).rejects.toBeInstanceOf(RecordPlaneInvalidError);
    await expect(
      makeService().setAttachmentFolder(gateWith(["partners.view"]), "partner", RECORD_ID, ATTACHMENT_A, 42),
    ).rejects.toBeInstanceOf(RecordPlaneInvalidError);
  });

  it("ACCEPTS the legal folder shape (rooted, segments 1..60) and stamps it", async () => {
    await makeService().setAttachmentFolder(
      gateWith(["partners.view"]),
      "partner",
      RECORD_ID,
      ATTACHMENT_A,
      "/contracts/2026",
    );
    expect(storeMock.setFileObjectFolder).toHaveBeenCalledWith(ATTACHMENT_A, "/contracts/2026");
  });

  it("REFUSES a self-supersede (the version chain is acyclic at the seam)", async () => {
    await expect(
      makeService().supersedeAttachment(gateWith(["items.view"]), "item", RECORD_ID, ATTACHMENT_A, ATTACHMENT_A),
    ).rejects.toBeInstanceOf(RecordPlaneInvalidError);
  });

  it("STAMPS the version chain — the new row supersedes its predecessor", async () => {
    await makeService().supersedeAttachment(gateWith(["items.view"]), "item", RECORD_ID, ATTACHMENT_B, ATTACHMENT_A);
    expect(storeMock.setFileObjectSupersedes).toHaveBeenCalledWith(ATTACHMENT_B, ATTACHMENT_A);
  });
});
