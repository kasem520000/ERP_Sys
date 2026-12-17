"use client";

/**
 * PHASE-065 (W-279 — T-12, CR-35, D-19 — dated 2026-12-18) — THE PUBLIC
 * FEATURE-REQUEST BOARD (the anonymous voting lane): the visible rows
 * with the vote act + the submit form (the bilingual-capped title/body
 * + the HONEYPOT seam a human never sees) + the roadmap sections (the
 * PLANNED/IN_PROGRESS/SHIPPED rows grouped). The vote dedupes per the
 * edge-hashed fingerprint at the API — the client holds no identity.
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { Button, Input, useToast } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import { ErrorNotice, InfoNotice } from "./notices";

interface FeedbackRowView {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly category: string | null;
  readonly status: "OPEN" | "PLANNED" | "IN_PROGRESS" | "SHIPPED";
  readonly voteCount: number;
}

const STATUS_CLASSES: Record<FeedbackRowView["status"], string> = {
  OPEN: "bg-warning-weak text-warning-text",
  PLANNED: "bg-info-weak text-info-text",
  IN_PROGRESS: "bg-info-weak text-info-text",
  SHIPPED: "bg-success-weak text-success-text",
};

export function PublicFeedbackBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [rows, setRows] = useState<readonly FeedbackRowView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] = useState("");
  /** The honeypot seam — a HUMAN never sees or fills it. */
  const [honeypot, setHoneypot] = useState("");

  const load = useCallback(async () => {
    const result = await bffFetch<readonly FeedbackRowView[]>("public/feature-requests");
    if (result.ok) {
      setRows(result.data);
      setError(null);
    } else {
      setError(d.feedbackBoardError);
    }
  }, [d]);

  useEffect(() => {
    void load();
  }, [load]);

  async function submit(): Promise<void> {
    setBusy(true);
    const result = await bffFetch<{ id: string }>("public/feature-requests", {
      method: "POST",
      body: {
        title: title.trim(),
        body: body.trim(),
        category: category.trim() === "" ? undefined : category.trim(),
        companyWebsite: honeypot,
      },
    });
    setBusy(false);
    if (result.ok) {
      toast({ tone: "success", title: d.feedbackSubmitDone });
      setTitle("");
      setBody("");
      setCategory("");
      await load();
    } else {
      toast({ tone: "danger", title: d.feedbackSubmitFailed });
    }
  }

  async function vote(id: string): Promise<void> {
    setBusy(true);
    const result = await bffFetch<{ voteCount: number }>(
      `public/feature-requests/${id}/votes`,
      { method: "POST", body: {} },
    );
    setBusy(false);
    if (result.ok) {
      toast({ tone: "success", title: d.feedbackVoteDone });
      await load();
    } else {
      toast({ tone: "danger", title: d.feedbackVoteFailed });
    }
  }

  const open = rows?.filter((row) => row.status === "OPEN") ?? [];
  const planned = rows?.filter((row) => row.status === "PLANNED") ?? [];
  const inProgress = rows?.filter((row) => row.status === "IN_PROGRESS") ?? [];
  const shipped = rows?.filter((row) => row.status === "SHIPPED") ?? [];

  function section(
    heading: string,
    members: readonly FeedbackRowView[],
    voteable: boolean,
  ): JSX.Element | null {
    if (members.length === 0) {
      return null;
    }
    return (
      <section className="flex flex-col gap-3">
        <h2 className="text-md font-semibold text-gray-900">{heading}</h2>
        <div className="flex flex-col gap-3">
          {members.map((row) => (
            <article
              key={row.id}
              className="rounded-lg border border-subtle bg-surface-card p-4 shadow-e1"
            >
              <header className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-gray-900">{row.title}</h3>
                <span className="flex items-center gap-2">
                  <span
                    className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CLASSES[row.status]}`}
                  >
                    {row.status}
                  </span>
                  {voteable ? (
                    <Button disabled={busy} onClick={() => void vote(row.id)}>
                      {d.feedbackVote} · {row.voteCount}
                    </Button>
                  ) : (
                    <span dir="ltr" className="rounded-sm border border-subtle bg-gray-100 px-2 py-1 text-xs tabular-nums text-gray-900">
                      {row.voteCount}
                    </span>
                  )}
                </span>
              </header>
              <p className="mt-2 whitespace-pre-line text-sm text-gray-800">{row.body}</p>
              {row.category !== null ? (
                <p dir="ltr" className="mt-2 text-xs text-gray-600">{row.category}</p>
              ) : null}
            </article>
          ))}
        </div>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}
      {rows === null ? (
        <p className="text-sm text-gray-600">{d.feedbackLoading}</p>
      ) : rows.length === 0 ? (
        <InfoNotice>{d.feedbackEmpty}</InfoNotice>
      ) : (
        <>
          {section(d.feedbackSectionOpen, open, true)}
          {section(d.feedbackSectionPlanned, planned, true)}
          {section(d.feedbackSectionInProgress, inProgress, true)}
          {section(d.feedbackSectionShipped, shipped, false)}
        </>
      )}

      <section className="rounded-lg border border-subtle bg-surface-card p-4 shadow-e1">
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.feedbackSubmitTitle}</h2>
        <div className="flex max-w-xl flex-col gap-3">
          <Input
            id="feedback-title"
            label={d.feedbackTitleLabel}
            type="text"
            value={title}
            onValueChange={setTitle}
          />
          <Input
            id="feedback-body"
            label={d.feedbackBodyLabel}
            type="text"
            value={body}
            onValueChange={setBody}
          />
          <Input
            id="feedback-category"
            label={d.feedbackCategoryLabel}
            type="text"
            value={category}
            onValueChange={setCategory}
          />
          {/* The honeypot seam — hidden from humans (a bot's fill refuses
              the submission at the API's zod floor). */}
          <input
            type="text"
            name="companyWebsite"
            value={honeypot}
            onChange={(event) => setHoneypot(event.target.value)}
            className="hidden"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
          />
          <Button
            variant="primary"
            disabled={busy || title.trim() === "" || body.trim() === ""}
            onClick={() => void submit()}
          >
            {d.feedbackSubmit}
          </Button>
          <InfoNotice>{d.feedbackSubmitNote}</InfoNotice>
        </div>
      </section>
    </div>
  );
}
