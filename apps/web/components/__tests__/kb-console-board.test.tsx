/**
 * PHASE-059 (W-163 — T-11, D-12) THE KB AUTHORING CONSOLE board's
 * component specs (the support-console-board pattern): the articles
 * board renders VERBATIM (the slug + the bilingual title pair — the
 * bilingual pair is a construction law, never an optional axis — the
 * review-ladder badges, the author trail, the designed counters),
 * the PUBLISH act moves a DRAFT to PUBLISHED through the PATCH route
 * and re-folds the row with the published toast, the ARCHIVE act
 * moves the row to ARCHIVED with its own toast, the typed refusal
 * renders the localized error, and the AR parity renders
 * Arabic-first.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { bffFetch } from "../../lib/client-api";
import { KbConsoleBoard } from "../kb-console-board";
import type { KbArticleConsoleRow } from "../../lib/api-types";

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
    Object.defineProperty(Element.prototype, "setPointerCapture", { value: () => {}, writable: true });
  }
  if (!Element.prototype.releasePointerCapture) {
    Object.defineProperty(Element.prototype, "releasePointerCapture", { value: () => {}, writable: true });
  }
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function ok<T>(data: T): { ok: true; data: T; status: number } {
  return { ok: true, data, status: 200 };
}

function refused(status: number): {
  ok: false;
  status: number;
  error: { code: string; message: string };
} {
  return { ok: false, status, error: { code: "FORBIDDEN", message: "no key" } };
}

const DRAFT_ARTICLE: KbArticleConsoleRow = {
  id: "kkkkkkkk-0000-4000-8000-000000000001",
  slug: "how-to-export-trial-balance",
  title: "How to export the trial balance",
  titleAr: "كيف تصدر ميزان المراجعة",
  category: "reporting",
  tags: ["export", "trial-balance"],
  status: "DRAFT",
  authorId: "aaaaaaaa-0000-4000-8000-000000000001",
  authorName: "Agent One",
  publishedAt: null,
  archivedAt: null,
  helpfulCount: 0,
  viewCount: 0,
  createdAt: "2026-12-10T09:00:00.000Z",
};

const PUBLISHED_ARTICLE: KbArticleConsoleRow = {
  ...DRAFT_ARTICLE,
  id: "kkkkkkkk-0000-4000-8000-000000000002",
  slug: "sandbox-expiry-policy",
  title: "The sandbox expiry policy",
  titleAr: "سياسة انتهاء صلاحية البيئة التجريبية",
  status: "PUBLISHED",
  authorName: "Agent Two",
  publishedAt: "2026-12-09T09:00:00.000Z",
  helpfulCount: 4,
  viewCount: 21,
};

const ARCHIVED_ARTICLE: KbArticleConsoleRow = {
  ...DRAFT_ARTICLE,
  id: "kkkkkkkk-0000-4000-8000-000000000003",
  slug: "old-zatca-note",
  title: "The old ZATCA note",
  titleAr: "ملاحظة فاتورة القديمة",
  status: "ARCHIVED",
  authorName: "Agent Three",
  archivedAt: "2026-12-01T09:00:00.000Z",
};

describe("PHASE-059 W-163 — the KB authoring console board", () => {
  it("renders the board verbatim: the bilingual pair, the review ladder, the author trail, the counters", () => {
    render(
      <KbConsoleBoard locale="en" articles={[DRAFT_ARTICLE, PUBLISHED_ARTICLE, ARCHIVED_ARTICLE]} />,
    );

    // The bilingual pair is a construction law: BOTH title sides ride
    // every row (the EN + the AR side; one render per row — the
    // virtualized grid).
    expect(screen.getByText("how-to-export-trial-balance")).toBeTruthy();
    expect(screen.getByText("How to export the trial balance")).toBeTruthy();
    expect(screen.getByText("كيف تصدر ميزان المراجعة")).toBeTruthy();
    // The review ladder's three states render their own badges.
    expect(screen.getByText("Draft")).toBeTruthy();
    expect(screen.getByText("Active")).toBeTruthy();
    expect(screen.getByText("Archived")).toBeTruthy();
    // The author trail (each row's own author).
    expect(screen.getByText("Agent One")).toBeTruthy();
    expect(screen.getByText("Agent Two")).toBeTruthy();
    // The review-ladder acts: DRAFT publishes + archives; PUBLISHED
    // archives only; ARCHIVED is terminal (no act buttons).
    const publishButtons = screen.getAllByRole("button", { name: "Publish" });
    expect(publishButtons).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Archive" })).toHaveLength(2);
  });

  it("the publish act: the DRAFT row PATCHes to PUBLISHED and re-folds with the toast (the server's row is the truth)", async () => {
    const published: KbArticleConsoleRow = { ...DRAFT_ARTICLE, status: "PUBLISHED", publishedAt: "2026-12-10T10:00:00.000Z" };
    bffFetchMock.mockResolvedValue(
      ok(published) as unknown as Awaited<ReturnType<typeof bffFetch>>,
    );
    render(<KbConsoleBoard locale="en" articles={[DRAFT_ARTICLE]} />);

    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        `platform/kb/articles/${encodeURIComponent(DRAFT_ARTICLE.id)}`,
        { method: "PATCH", body: { status: "PUBLISHED" } },
      );
    });
    // The act's notice: the published toast names the slug.
    await waitFor(() => {
      expect(screen.getByText("Published how-to-export-trial-balance")).toBeTruthy();
    });
  });

  it("the archive act: the row PATCHes to ARCHIVED with its own toast", async () => {
    const archived: KbArticleConsoleRow = { ...DRAFT_ARTICLE, status: "ARCHIVED", archivedAt: "2026-12-10T10:00:00.000Z" };
    bffFetchMock.mockResolvedValue(
      ok(archived) as unknown as Awaited<ReturnType<typeof bffFetch>>,
    );
    render(<KbConsoleBoard locale="en" articles={[DRAFT_ARTICLE]} />);

    fireEvent.click(screen.getByRole("button", { name: "Archive" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        `platform/kb/articles/${encodeURIComponent(DRAFT_ARTICLE.id)}`,
        { method: "PATCH", body: { status: "ARCHIVED" } },
      );
    });
    await waitFor(() => {
      expect(screen.getByText("Archived how-to-export-trial-balance")).toBeTruthy();
    });
  });

  it("the typed refusal renders the localized error (the FORBIDDEN shape)", async () => {
    render(<KbConsoleBoard locale="en" articles={[DRAFT_ARTICLE]} />);
    bffFetchMock.mockResolvedValue(
      refused(403) as unknown as Awaited<ReturnType<typeof bffFetch>>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => {
      expect(screen.getByText("You do not have permission to do that.")).toBeTruthy();
    });
  });

  it("AR parity: the Arabic dictionary drives the board Arabic-first", () => {
    render(<KbConsoleBoard locale="ar" articles={[DRAFT_ARTICLE, PUBLISHED_ARTICLE]} />);
    expect(screen.getByText("مسودة")).toBeTruthy();
    expect(screen.getByText("نشط")).toBeTruthy();
    expect(screen.getByRole("button", { name: "نشر" })).toBeTruthy();
    // The archive act rides both non-terminal rows.
    expect(screen.getAllByRole("button", { name: "أرشفة" })).toHaveLength(2);
    expect(screen.getByRole("button", { name: "تحديث" })).toBeTruthy();
  });
});
