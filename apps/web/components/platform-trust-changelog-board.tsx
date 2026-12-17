"use client";

/**
 * PHASE-065 (W-278 — T-11, CR-35, D-18) — THE TRUST CHANGELOG AUTHORING
 * BOARD (the operator's authoring plane over the 062 changelog_entries
 * register — the campaigns console pattern): the entry list (the
 * version + the bilingual title + the published chip + published_at) +
 * the authoring form (the version + the bilingual title/body pair + the
 * optional note) + the publish/unpublish acts. The writes ride the
 * platform trust console's family under platform.trust.manage; the
 * public feed renders the PUBLISHED rows only.
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { Button, Input, useToast } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import { ErrorNotice, InfoNotice } from "./notices";

interface TrustChangelogRowView {
  readonly id: string;
  readonly entryVersion: string;
  readonly title: { readonly ar?: string; readonly en?: string };
  readonly body: { readonly ar?: string; readonly en?: string };
  readonly isPublished: boolean;
  readonly publishedAt: string | null;
  readonly note: string | null;
}

export function PlatformTrustChangelogBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [rows, setRows] = useState<readonly TrustChangelogRowView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState("");
  const [titleAr, setTitleAr] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [bodyAr, setBodyAr] = useState("");
  const [bodyEn, setBodyEn] = useState("");
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    const result = await bffFetch<readonly TrustChangelogRowView[]>(
      "platform/trust/changelog",
    );
    if (result.ok) {
      setRows(result.data);
      setError(null);
    } else {
      setError(d.trustChangelogBoardError);
    }
  }, [d]);

  useEffect(() => {
    void load();
  }, [load]);

  async function create(): Promise<void> {
    setBusy(true);
    // The body passes as the OBJECT — bffFetch owns the JSON encoding
    // (the house law; see the W-278 catch repair in the campaigns board).
    const result = await bffFetch<unknown>("platform/trust/changelog", {
      method: "POST",
      body: {
        entryVersion: version.trim(),
        title: { ar: titleAr, en: titleEn },
        body: { ar: bodyAr, en: bodyEn },
        note: note.trim() === "" ? undefined : note.trim(),
      },
    });
    setBusy(false);
    if (result.ok) {
      toast({ tone: "success", title: d.trustChangelogActDone });
      setVersion("");
      setTitleAr("");
      setTitleEn("");
      setBodyAr("");
      setBodyEn("");
      setNote("");
      await load();
    } else {
      toast({ tone: "danger", title: d.trustChangelogActFailed });
    }
  }

  async function transition(id: string, action: "PUBLISH" | "UNPUBLISH"): Promise<void> {
    setBusy(true);
    const result = await bffFetch<unknown>(`platform/trust/changelog/${id}`, {
      method: "PATCH",
      body: { action },
    });
    setBusy(false);
    if (result.ok) {
      toast({ tone: "success", title: d.trustChangelogActDone });
      await load();
    } else {
      toast({ tone: "danger", title: d.trustChangelogActFailed });
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.trustChangelogBoardTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.trustChangelogBoardTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.trustChangelogBoardIntro}</p>
        {rows === null ? (
          <p className="text-sm text-gray-600">{d.trustChangelogLoading}</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-gray-600">{d.trustChangelogEmpty}</p>
        ) : (
          <div className="max-h-96 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.trustChangelogColVersion}</th>
                  <th className="px-2 py-1 text-start">{d.trustChangelogColTitle}</th>
                  <th className="px-2 py-1 text-start">{d.trustChangelogColStatus}</th>
                  <th className="px-2 py-1 text-start">{d.trustChangelogColPublishedAt}</th>
                  <th className="px-2 py-1 text-start">{d.trustChangelogColActs}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-subtle">
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs">
                      {row.entryVersion}
                    </td>
                    <td className="px-2 py-1">{row.title[locale] ?? row.title.ar ?? row.title.en ?? "—"}</td>
                    <td className="px-2 py-1">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                          row.isPublished
                            ? "bg-success-weak text-success-text"
                            : "bg-warning-weak text-warning-text"
                        }`}
                      >
                        {row.isPublished ? d.trustChangelogPublished : d.trustChangelogDraft}
                      </span>
                    </td>
                    <td dir="ltr" className="px-2 py-1 text-xs text-gray-600">
                      {row.publishedAt ?? "—"}
                    </td>
                    <td className="px-2 py-1">
                      <span className="flex flex-wrap gap-2">
                        {row.isPublished ? (
                          <Button disabled={busy} onClick={() => void transition(row.id, "UNPUBLISH")}>
                            {d.trustChangelogUnpublish}
                          </Button>
                        ) : (
                          <Button disabled={busy} onClick={() => void transition(row.id, "PUBLISH")}>
                            {d.trustChangelogPublish}
                          </Button>
                        )}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.trustChangelogCreateTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.trustChangelogCreateTitle}</h2>
        <div className="flex max-w-xl flex-col gap-3">
          <Input
            id="trust-changelog-version"
            label={d.trustChangelogVersionLabel}
            type="text"
            value={version}
            onValueChange={setVersion}
            placeholder="1.2.3"
          />
          <Input id="trust-changelog-title-ar" label={d.trustChangelogTitleAr} type="text" value={titleAr} onValueChange={setTitleAr} />
          <Input id="trust-changelog-title-en" label={d.trustChangelogTitleEn} type="text" value={titleEn} onValueChange={setTitleEn} />
          <Input id="trust-changelog-body-ar" label={d.trustChangelogBodyAr} type="text" value={bodyAr} onValueChange={setBodyAr} />
          <Input id="trust-changelog-body-en" label={d.trustChangelogBodyEn} type="text" value={bodyEn} onValueChange={setBodyEn} />
          <Input id="trust-changelog-note" label={d.trustChangelogNoteLabel} type="text" value={note} onValueChange={setNote} />
          <Button
            variant="primary"
            disabled={
              busy ||
              version.trim() === "" ||
              titleAr.trim() === "" ||
              titleEn.trim() === "" ||
              bodyAr.trim() === "" ||
              bodyEn.trim() === ""
            }
            onClick={() => void create()}
          >
            {d.trustChangelogCreate}
          </Button>
          <InfoNotice>{d.trustChangelogFormNote}</InfoNotice>
        </div>
      </section>
    </div>
  );
}
