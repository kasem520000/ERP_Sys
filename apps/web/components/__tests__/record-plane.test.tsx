/**
 * PHASE-062 (W-216 — T-08, D-08) THE RECORD PLANE's component tests (the
 * bulk-actions-bar pattern):
 *
 * - THE TIMELINE renders the audit trail over the delivered register
 *   (FD-14 — read-only): the action's own mono chip + the actor's name;
 *   the via-API-key arm renders its subtitle (the honest attribution).
 * - THE COMMENTS thread (FD-15): the author + the body + the edited
 *   marker; the TOMBSTONE renders honestly for a soft-deleted comment
 *   (never the body); the delete affordance rides ONLY the author's own
 *   comment (the author-or-moderate floor's client half).
 * - THE COMPOSER (FD-16): a canComment holder posts the exact body; a
 *   caller without ux.comments.create never sees the composer.
 * - THE UNIFIED ATTACHMENTS (FD-17): the folder badge + the version
 *   chain's superseded prefix + the signed download link; the manage
 *   controls (the folder stamp) ride ux.attachments.manage only.
 * - THE HONEST DECLINE: the sales_invoice card (no attachment owner
 *   plane) never renders the attachments panel.
 * - THE AR PARITY renders Arabic-first.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type {
  RecordCommentRow,
  RecordTimelineEntry,
  UnifiedAttachmentRow,
} from "../../lib/api-types";
import { RecordPlane } from "../record-plane";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

const bffFetchMock = vi.mocked(bffFetch);

beforeAll(() => {
  if (!Element.prototype.hasPointerCapture) {
    Object.defineProperty(Element.prototype, "hasPointerCapture", {
      value: () => false,
      writable: true,
      configurable: true,
    });
  }
  if (!Element.prototype.setPointerCapture) {
    Object.defineProperty(Element.prototype, "setPointerCapture", { value: () => {}, writable: true, configurable: true });
  }
  if (!Element.prototype.releasePointerCapture) {
    Object.defineProperty(Element.prototype, "releasePointerCapture", { value: () => {}, writable: true, configurable: true });
  }
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const RECORD_ID = "018f8000-0000-7000-8000-000000000001";
const MY_COMMENT_ID = "018f8000-0000-7000-8000-000000000002";
const THEIR_COMMENT_ID = "018f8000-0000-7000-8000-000000000003";
const ATTACHMENT_A = "018f8000-0000-7000-8000-00000000000a";
const ATTACHMENT_B = "018f8000-0000-7000-8000-00000000000b";
const CURRENT_USER = "018f7000-0000-7000-8000-0000000000u1";
const OTHER_USER = "018f7000-0000-7000-8000-0000000000u2";

const TIMELINE: readonly RecordTimelineEntry[] = [
  {
    id: "018f8000-0000-7000-8000-000000000010",
    action: "partner.updated",
    at: "2026-12-15T10:00:00Z",
    actorName: "Sara Ahmed",
    actorEmail: "sara@erp.test",
    viaApiKey: false,
    viaScimToken: false,
  },
  {
    id: "018f8000-0000-7000-8000-000000000011",
    action: "partner.created",
    at: "2026-12-15T09:00:00Z",
    actorName: null,
    actorEmail: "robot@erp.test",
    viaApiKey: true,
    viaScimToken: false,
  },
];

const MY_COMMENT: RecordCommentRow = {
  id: MY_COMMENT_ID,
  body: "Please review the credit terms.",
  mentions: [],
  authorId: CURRENT_USER,
  authorName: "Author One",
  authorEmail: "author@erp.test",
  createdAt: "2026-12-15T10:30:00Z",
  editedAt: "2026-12-15T10:31:00Z",
  deletedAt: null,
};

const THEIR_COMMENT: RecordCommentRow = {
  id: THEIR_COMMENT_ID,
  body: "I agree.",
  mentions: [],
  authorId: OTHER_USER,
  authorName: "Sara Ahmed",
  authorEmail: "sara@erp.test",
  createdAt: "2026-12-15T11:00:00Z",
  editedAt: null,
  deletedAt: null,
};

const COMMENTS: readonly RecordCommentRow[] = [MY_COMMENT, THEIR_COMMENT];

const ATTACHMENTS: readonly UnifiedAttachmentRow[] = [
  {
    id: ATTACHMENT_A,
    name: "contract-2026.pdf",
    contentType: "application/pdf",
    sizeBytes: 2048,
    folder: "/contracts/2026",
    supersedes: null,
    createdAt: "2026-12-15T09:00:00Z",
    downloadUrl: "/api/v1/files/download/signed-a",
  },
  {
    id: ATTACHMENT_B,
    name: "contract-2026-v2.pdf",
    contentType: "application/pdf",
    sizeBytes: 4096,
    folder: null,
    supersedes: ATTACHMENT_A,
    createdAt: "2026-12-15T10:00:00Z",
    downloadUrl: "/api/v1/files/download/signed-b",
  },
];

function reply<T>(data: T): { ok: true; data: T; meta: undefined } {
  return { ok: true, data, meta: undefined };
}

interface PlaneData {
  timeline?: readonly RecordTimelineEntry[];
  comments?: readonly RecordCommentRow[];
  attachments?: readonly UnifiedAttachmentRow[];
  onCommentPost?: (init: { method?: string; body?: unknown }) => { ok: true; data: unknown; meta: undefined };
  onFolderPut?: (init: { method?: string; body?: unknown }) => { ok: true; data: unknown; meta: undefined };
}

/** THE MOCK BEFORE THE RENDER (the reads ride the single implementation —
 * never an override raced against the mounted effect). */
function mockReads(data: PlaneData = {}): void {
  const timeline = data.timeline ?? TIMELINE;
  const comments = data.comments ?? COMMENTS;
  const attachments = data.attachments ?? ATTACHMENTS;
  bffFetchMock.mockImplementation(async (path: string, init?: { method?: string; body?: unknown }) => {
    if (typeof path !== "string") {
      return reply([]);
    }
    if (init?.method === "POST" && path.endsWith("/comments")) {
      return data.onCommentPost !== undefined ? data.onCommentPost(init) : reply(MY_COMMENT);
    }
    if (init?.method === "PUT" && path.endsWith(`/attachments/${ATTACHMENT_A}/folder`)) {
      return data.onFolderPut !== undefined ? data.onFolderPut(init) : reply({ updated: true });
    }
    if (path.endsWith("/timeline")) {
      return reply(timeline);
    }
    if (path.endsWith("/comments")) {
      return reply(comments);
    }
    if (path.endsWith("/attachments")) {
      return reply(attachments);
    }
    return reply([]);
  });
}

function renderPlane(
  props?: Partial<Parameters<typeof RecordPlane>[0]>,
  data: PlaneData = {},
): void {
  mockReads(data);
  render(
    <ToastProvider testMode={true}>
      <RecordPlane
        locale="en"
        recordType="partner"
        recordId={RECORD_ID}
        canComment={false}
        canManageAttachments={false}
        currentUserId={CURRENT_USER}
        {...props}
      />
    </ToastProvider>,
  );
}

describe("PHASE-062 W-216 — the record plane", () => {
  it("THE TIMELINE renders the audit trail (FD-14 — the action chip + the actor; the via-API-key arm's honest attribution)", async () => {
    renderPlane();
    const panel = await waitFor(() => screen.getByTestId("timeline-panel"));
    expect(within(panel).getByText("partner.updated")).toBeTruthy();
    expect(within(panel).getByText("Sara Ahmed")).toBeTruthy();
    expect(within(panel).getByText("via API key")).toBeTruthy();
  });

  it("THE COMMENTS thread renders the author + the body + the edited marker (FD-15)", async () => {
    renderPlane();
    await waitFor(() => screen.getByText("Please review the credit terms."));
    expect(screen.getByText("Author One")).toBeTruthy();
    expect(screen.getByText("(edited)")).toBeTruthy();
  });

  it("THE TOMBSTONE renders honestly for a soft-deleted comment (never the body)", async () => {
    renderPlane(
      {},
      {
        comments: [
          {
            ...MY_COMMENT,
            deletedAt: "2026-12-15T12:00:00Z",
          },
        ],
      },
    );
    await waitFor(() => screen.getByText("Comment deleted"));
    expect(screen.queryByText("Please review the credit terms.")).toBeNull();
  });

  it("THE DELETE affordance rides ONLY the author's own comment (the author-or-moderate floor's client half)", async () => {
    renderPlane();
    await waitFor(() => screen.getByText("I agree."));
    const deleteButtons = screen.queryAllByRole("button", { name: "Delete" });
    expect(deleteButtons.length).toBe(1);
  });

  it("THE COMPOSER: a canComment holder posts the exact body; a caller without the key never sees it (FD-16)", async () => {
    // The key-less caller: the composer never renders.
    renderPlane();
    await waitFor(() => screen.getByText("I agree."));
    expect(screen.queryByRole("button", { name: "Send" })).toBeNull();
    expect(screen.queryByPlaceholderText("Write a comment…")).toBeNull();
    cleanup();

    // The key holder: the composer posts the exact body.
    renderPlane(
      { canComment: true },
      {
        onCommentPost: (init) => {
          expect(init.body).toEqual({ body: "Ping @sara for the review" });
          return reply(MY_COMMENT);
        },
      },
    );
    const composer = await waitFor(() => screen.getByPlaceholderText("Write a comment…"));
    fireEvent.change(composer, { target: { value: "Ping @sara for the review" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => screen.getByText("Comment posted"));
  });

  it("THE UNIFIED ATTACHMENTS: the folder badge + the version chain's prefix + the signed download link (FD-17)", async () => {
    renderPlane();
    const link = await waitFor(() => screen.getByRole("link", { name: "contract-2026.pdf" }));
    expect(link.getAttribute("href")).toBe("/api/v1/files/download/signed-a");
    expect(screen.getByText("/contracts/2026")).toBeTruthy();
    expect(screen.getByText(/^Supersedes:$/)).toBeTruthy();
    expect(screen.getByText(ATTACHMENT_A.slice(0, 8))).toBeTruthy();
  });

  it("THE MANAGE CONTROLS ride ux.attachments.manage only (a session without the key renders the register read-only)", async () => {
    renderPlane();
    await waitFor(() => screen.getByRole("link", { name: "contract-2026.pdf" }));
    expect(screen.queryByRole("button", { name: "Set folder" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Link version" })).toBeNull();
  });

  it("A manage holder stamps the folder through the exact PUT body", async () => {
    renderPlane(
      { canManageAttachments: true },
      {
        onFolderPut: (init) => {
          expect(init.body).toEqual({ folder: "/contracts/2027" });
          return reply({ updated: true });
        },
      },
    );
    const folderInputs = await waitFor(() => screen.getAllByLabelText("Folder"));
    const firstFolderInput = folderInputs[0];
    if (firstFolderInput === undefined) {
      throw new Error("the folder input never rendered");
    }
    fireEvent.change(firstFolderInput, { target: { value: "/contracts/2027" } });
    const setButtons = screen.getAllByRole("button", { name: "Set folder" });
    const firstSetButton = setButtons[0];
    if (firstSetButton === undefined) {
      throw new Error("the set-folder act never rendered");
    }
    fireEvent.click(firstSetButton);
    await waitFor(() => screen.getByText("Folder updated"));
  });

  it("THE HONEST DECLINE: the sales_invoice card (no attachment owner plane) never renders the attachments panel", async () => {
    renderPlane({ recordType: "sales_invoice" });
    await waitFor(() => screen.getByTestId("timeline-panel"));
    expect(screen.queryByRole("heading", { name: "Attachments" })).toBeNull();
    expect(screen.queryByRole("link", { name: "contract-2026.pdf" })).toBeNull();
  });

  it("THE AR PARITY renders Arabic-first", async () => {
    renderPlane({ locale: "ar" });
    expect(await waitFor(() => screen.getByRole("heading", { name: "السجل الزمني" }))).toBeTruthy();
    expect(screen.getByRole("heading", { name: "التعليقات" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "المرفقات" })).toBeTruthy();
    expect(screen.getByText("عبر مفتاح API")).toBeTruthy();
  });
});
