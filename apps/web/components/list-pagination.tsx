"use client";

/**
 * PHASE-062 (W-213 — T-05, CR-32; FD-05 the unified server-side
 * pagination): THE SHARED PAGINATION BAR — the one interaction pattern
 * every cursor-paginated list adopts (the partners surface first): the
 * PAGE-SIZE CHOICE over the platform's shared budget (25/50/100 — the
 * cap rides the API's own limit ≤ 200 law, the OA-06 per-list budget
 * discipline) + the prev/next cursor stack.
 *
 * THE LAWS:
 * 1. THE SHARED BUDGET: the page-size vocabulary is the platform's own
 *    (25/50/100) — never a free-form number; the API's cursor envelope
 *    caps at 200 (API_CONVENTIONS §4).
 * 2. THE CURSOR STACK: prev/next navigate the cursor history the
 *    surface owns (the partners-table precedent's own shape, lifted).
 * 3. THE HONEST DISABLE: no more pages → the next button disables; no
 *    history → the prev button disables (never a dead click).
 */
import type { JSX } from "react";

import { Button, Select } from "@erp/ui";

/** The platform's shared page-size vocabulary (the budget law). */
export const PAGE_SIZE_OPTIONS = [25, 50, 100] as const;
export type PageSize = (typeof PAGE_SIZE_OPTIONS)[number];

export function ListPagination({
  pageSize,
  onPageSizeChange,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  busy,
  labels,
}: {
  pageSize: PageSize;
  onPageSizeChange: (size: PageSize) => void;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  busy: boolean;
  labels: {
    readonly pageSize: string;
    readonly prev: string;
    readonly next: string;
  };
}): JSX.Element {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2" data-testid="list-pagination">
      <div className="w-32">
        <Select
          id="list-page-size"
          label={labels.pageSize}
          value={String(pageSize)}
          onValueChange={(value) => {
            const parsed = Number.parseInt(value, 10);
            if ((PAGE_SIZE_OPTIONS as readonly number[]).includes(parsed)) {
              onPageSizeChange(parsed as PageSize);
            }
          }}
          options={PAGE_SIZE_OPTIONS.map((size) => ({
            value: String(size),
            label: String(size),
          }))}
        />
      </div>
      <Button variant="secondary" size="sm" disabled={busy || !hasPrev} onClick={onPrev}>
        {labels.prev}
      </Button>
      <Button variant="secondary" size="sm" disabled={busy || !hasNext} onClick={onNext}>
        {labels.next}
      </Button>
    </div>
  );
}
