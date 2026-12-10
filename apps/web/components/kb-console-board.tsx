"use client";

/**
 * PHASE-059 (W-163 — T-11, D-12) — THE KB AUTHORING CONSOLE board:
 * the articles board (every state), the review-ladder acts (PUBLISHED
 * | ARCHIVED — the stamps the service writes; the bilingual pair is
 * NOT NULL at the table, so every article is fully bilingual by
 * construction). Every act is audited with the author trail.
 */
import { useState } from "react";
import type { JSX } from "react";

import { Badge, Button, DataTable, type DataTableSort } from "@erp/ui";

import { Card } from "./card";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { KbArticleConsoleRow } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { formatDateTime, formatMessage, kbArticleStatusLabel, localizedApiError } from "../lib/messages";
import { ErrorNotice, SuccessNotice } from "./notices";
import { activeLocaleHeader } from "./table-header";

export function KbConsoleBoard({
  locale,
  articles,
}: {
  locale: Locale;
  articles: readonly KbArticleConsoleRow[];
}): JSX.Element {
  const d = getDictionary(locale);
  const [board, setBoard] = useState<readonly KbArticleConsoleRow[]>(articles);
  const [sort, setSort] = useState<DataTableSort[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function refresh(): Promise<void> {
    setBusy("refresh");
    setError(null);
    const res = await bffFetch<readonly KbArticleConsoleRow[]>("platform/kb/articles");
    setBusy(null);
    if (!res.ok) {
      setError(localizedApiError(d, res.error, res.retryAfterSeconds));
      return;
    }
    setBoard(res.data);
    setNotice(null);
  }

  async function transition(row: KbArticleConsoleRow, target: "PUBLISHED" | "ARCHIVED"): Promise<void> {
    setBusy(`move:${row.id}`);
    setError(null);
    setNotice(null);
    const res = await bffFetch<KbArticleConsoleRow>(`platform/kb/articles/${encodeURIComponent(row.id)}`, {
      method: "PATCH",
      body: { status: target },
    });
    setBusy(null);
    if (!res.ok) {
      setError(localizedApiError(d, res.error, res.retryAfterSeconds));
      return;
    }
    setBoard((rows) => rows.map((item) => (item.id === row.id ? res.data : item)));
    setNotice(
      target === "PUBLISHED"
        ? formatMessage(d.kbConsolePublishedToast, { slug: row.slug })
        : formatMessage(d.kbConsoleArchivedToast, { slug: row.slug }),
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}
      {notice !== null ? <SuccessNotice>{notice}</SuccessNotice> : null}
      <Card
        title={d.kbConsoleBoardTitle}
        actions={
          <Button variant="secondary" loading={busy === "refresh"} onClick={() => void refresh()}>
            {d.supportConsoleRefresh}
          </Button>
        }
      >
        <DataTable
          columns={[
            {
              id: "article",
              header: activeLocaleHeader(d.kbConsoleColArticle),
              accessor: (row) => row.slug,
              sortable: true,
              render: (row) => (
                <span className="flex min-w-0 flex-col">
                  <span dir="ltr" className="truncate font-mono text-xs text-muted-foreground">{row.slug}</span>
                  <span className="truncate font-medium">{row.title}</span>
                  <span className="truncate text-xs text-muted-foreground">{row.titleAr}</span>
                </span>
              ),
            },
            {
              id: "status",
              header: activeLocaleHeader(d.kbConsoleColStatus),
              accessor: (row) => row.status,
              sortable: true,
              render: (row) => (
                <Badge tone={row.status === "PUBLISHED" ? "primary" : "neutral"}>
                  {kbArticleStatusLabel(d, row.status)}
                </Badge>
              ),
            },
            {
              id: "author",
              header: activeLocaleHeader(d.kbConsoleColAuthor),
              accessor: (row) => row.authorName ?? "—",
              sortable: true,
            },
            {
              id: "stats",
              header: activeLocaleHeader(d.kbConsoleColStats),
              accessor: (row) => String(row.helpfulCount),
              sortable: true,
              render: (row) => (
                <span dir="ltr" className="font-mono text-xs">
                  ✓ {row.helpfulCount} · 👁 {row.viewCount}
                  {row.publishedAt !== null ? ` · ${formatDateTime(row.publishedAt, locale)}` : ""}
                </span>
              ),
            },
            {
              id: "acts",
              header: activeLocaleHeader(d.kbConsolePublishAction),
              accessor: (row) => row.status,
              render: (row) => (
                <span className="flex flex-wrap gap-1">
                  {row.status === "DRAFT" ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={busy === `move:${row.id}`}
                      onClick={() => void transition(row, "PUBLISHED")}
                    >
                      {d.kbConsolePublishAction}
                    </Button>
                  ) : null}
                  {row.status !== "ARCHIVED" ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={busy === `move:${row.id}`}
                      onClick={() => void transition(row, "ARCHIVED")}
                    >
                      {d.kbConsoleArchiveAction}
                    </Button>
                  ) : null}
                </span>
              ),
            },
          ]}
          rows={[...board]}
          rowKey={(row) => row.id}
          sort={sort}
          onSortChange={setSort}
          empty={{ title: d.kbConsoleEmpty }}
        />
      </Card>
      <p className="max-w-3xl text-xs text-muted-foreground" lang={locale}>
        {d.kbConsoleSubtitle}
      </p>
    </div>
  );
}
