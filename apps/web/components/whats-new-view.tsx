"use client";

/**
 * PHASE-062 (W-221 — T-13; TB-22 — the in-app changelog): the
 * tenant's PUBLISHED entries newest-first from GET ux/changelog —
 * bilingual title/body rendered in the active locale (the
 * locale_variants jsonb precedent: {ar, en} objects resolved at the
 * seam), the honest directed empty when the tenant has none (TB-07 —
 * the authoring plane rides PHASE-065's public-feed binding; the
 * empty state says so plainly, never a fabricated entry).
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { Badge, Icon } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import { formatDateTime } from "../lib/messages";
import { ErrorNotice } from "./notices";
import { DirectedEmptyState, PageSkeleton } from "./unified-states";

export interface ChangelogEntry {
  readonly id: string;
  readonly entryVersion: string;
  readonly title: Record<string, unknown>;
  readonly body: Record<string, unknown>;
  readonly publishedAt: string;
}

function localizedVariant(value: Record<string, unknown>, locale: Locale): string {
  const own = value[locale];
  if (typeof own === "string" && own !== "") {
    return own;
  }
  // The canonical fallback: the OTHER dictionary's copy — never a
  // missing entry render (the AR/EN parity law's own floor).
  const other = locale === "ar" ? value.en : value.ar;
  return typeof other === "string" ? other : "—";
}

export function WhatsNewView({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const [entries, setEntries] = useState<readonly ChangelogEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    const result = await bffFetch<readonly ChangelogEntry[]>("ux/changelog?limit=50");
    if (result.ok) {
      setEntries(result.data);
    } else {
      setError(result.error.code);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (error !== null) {
    return <ErrorNotice>{d.changelogUnavailable}</ErrorNotice>;
  }
  if (entries === null) {
    return <PageSkeleton sections={2} rows={3} />;
  }
  if (entries.length === 0) {
    return (
      <DirectedEmptyState
        icon="sparkles"
        title={d.changelogEmptyTitle}
        description={d.changelogEmptyBody}
        actionHref={`/${locale}/help`}
        actionLabel={d.changelogEmptyAction}
        actionLabelAria={d.changelogEmptyAction}
      />
    );
  }
  return (
    <ol className="flex flex-col gap-4">
      {entries.map((entry) => (
        <li
          key={entry.id}
          className="rounded-lg border border-subtle bg-surface-card p-4 shadow-e1"
        >
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="primary">{entry.entryVersion}</Badge>
            <h2 className="text-md font-semibold text-gray-900">
              {localizedVariant(entry.title, locale)}
            </h2>
          </div>
          <p className="mt-1 flex items-center gap-1 text-xs text-gray-600">
            <Icon name="calendar-days" size={12} aria-hidden="true" />
            {formatDateTime(entry.publishedAt, locale)}
          </p>
          <p className="mt-2 whitespace-pre-line text-sm text-gray-800">
            {localizedVariant(entry.body, locale)}
          </p>
        </li>
      ))}
    </ol>
  );
}
