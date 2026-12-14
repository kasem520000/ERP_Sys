"use client";

/**
 * PHASE-062 (W-221 — T-13; TB-06/TB-07 — the skeleton/empty-state
 * UNIFICATION): the guidance family's two shared state shapes every
 * new surface composes —
 *
 * - DirectedEmptyState: the @erp/ui EmptyState primitive with the
 *   GUIDANCE LAW the audit's TB-07 names — an empty screen never
 *   dead-ends: it carries a DIRECTED action (the one act that fills
 *   the screen) or the honest "why it is empty" note. The wrapper
 *   owns the bilingual wording + the link's keyboard/RTL shape so the
 *   family's empty states read as ONE voice.
 * - PageSkeleton: the @erp/ui LoadingState with the page-level
 *   section count (TB-06 — the skeleton mirrors the real layout's
 *   shape, never a single spinner).
 *
 * Both are pure presentation — the surfaces own their data.
 */
import type { JSX } from "react";

import { EmptyState, LoadingState } from "@erp/ui";

export function DirectedEmptyState({
  title,
  description,
  actionHref,
  actionLabel,
  actionLabelAria,
  icon,
}: {
  title: string;
  description: string;
  /** The DIRECTED act — the surface that fills the empty state. */
  actionHref: string;
  actionLabel: string;
  actionLabelAria?: string;
  icon?: "inbox" | "search" | "file-text" | "boxes" | "sparkles";
}): JSX.Element {
  return (
    <EmptyState
      icon={icon}
      title={title}
      description={description}
      primaryAction={
        <a
          href={actionHref}
          aria-label={actionLabelAria}
          className="inline-flex min-h-11 items-center rounded-md bg-primary-600 px-4 text-sm font-medium text-white outline-none hover:bg-primary-700 focus-visible:ring-2 focus-visible:ring-primary-300"
        >
          {actionLabel}
        </a>
      }
    />
  );
}

export function PageSkeleton({
  sections = 2,
  rows = 5,
}: {
  sections?: number;
  rows?: number;
}): JSX.Element {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      {Array.from({ length: sections }).map((_, i) => (
        <div key={i} className="rounded-lg border border-subtle bg-surface-card p-4">
          <div className="mb-3 h-4 w-1/3 animate-pulse rounded-sm bg-gray-100 motion-reduce:animate-none" />
          <LoadingState variant="table" rows={rows} />
        </div>
      ))}
    </div>
  );
}
