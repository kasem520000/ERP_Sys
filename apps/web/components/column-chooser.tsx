"use client";

/**
 * PHASE-062 (W-213 — T-05, CR-32; FD-02 the column chooser; FD-06 the
 * one interaction pattern): THE COLUMN CHOOSER — the per-list column
 * state (hidden/order) the surface persists per user in
 * report_views.columns (the 0221 column; the saved-views EXTENSION's
 * plane). Custom fields from PHASE-036 appear as columns automatically
 * (the surface passes its full column list — the chooser never
 * distinguishes them).
 *
 * THE LAWS:
 * 1. THE ONE FLOOR: at least one column stays visible — hiding the
 *    last visible column is refused (a table with zero columns is a
 *    lie; the button disables).
 * 2. THE ORDER: the up/down arrows move a column within the order;
 *    the state is the caller's own (never a re-render of the data).
 * 3. THE PERSISTENCE IS THE SURFACE'S OWN ACT (D-10's letter): the
 *    chooser only reports the state — the surface saves it into the
 *    user's saved view (columns + sort together, the one view row).
 */
import { useCallback, useState } from "react";
import type { JSX, ReactNode } from "react";

import { Button, Icon } from "@erp/ui";

export interface ColumnChooserColumn {
  readonly id: string;
  readonly label: string;
}

/** The chooser's persisted state (the report_views.columns shape). */
export interface ColumnChooserState {
  readonly hidden: ReadonlyArray<string>;
  readonly order: ReadonlyArray<string>;
}

export const COLUMN_CHOOSER_DEFAULT: ColumnChooserState = { hidden: [], order: [] };

export function columnChooserStateOf(persisted: Record<string, unknown> | undefined): ColumnChooserState {
  if (typeof persisted !== "object" || persisted === null || Array.isArray(persisted)) {
    return COLUMN_CHOOSER_DEFAULT;
  }
  const hidden = Array.isArray(persisted.hidden)
    ? persisted.hidden.filter((entry): entry is string => typeof entry === "string")
    : [];
  const order = Array.isArray(persisted.order)
    ? persisted.order.filter((entry): entry is string => typeof entry === "string")
    : [];
  return { hidden, order };
}

export function applyColumnChooserState<Column extends { id: string }>(
  columns: readonly Column[],
  state: ColumnChooserState,
): Column[] {
  const byId = new Map(columns.map((column) => [column.id, column]));
  const ordered: Column[] = [];
  for (const id of state.order) {
    const column = byId.get(id);
    if (column !== undefined) {
      ordered.push(column);
      byId.delete(id);
    }
  }
  // Unknown-to-the-state columns (new custom fields since the save)
  // append in their natural order — never dropped (D-06's own letter).
  for (const column of byId.values()) {
    ordered.push(column);
  }
  const hidden = new Set(state.hidden);
  return ordered.filter((column) => !hidden.has(column.id));
}

export function ColumnChooser({
  columns,
  state,
  onStateChange,
  labels,
}: {
  columns: readonly ColumnChooserColumn[];
  state: ColumnChooserState;
  onStateChange: (state: ColumnChooserState) => void;
  labels: {
    readonly title: string;
    readonly reset: string;
    readonly moveUp: string;
    readonly moveDown: string;
    readonly hideColumn: string;
    readonly lastVisibleFloor: string;
  };
}): JSX.Element {
  const [open, setOpen] = useState(false);

  const ordered = applyColumnChooserState(columns, state);
  const hiddenSet = new Set(state.hidden);

  const toggle = useCallback(
    (id: string) => {
      if (hiddenSet.has(id)) {
        onStateChange({ ...state, hidden: state.hidden.filter((entry) => entry !== id) });
      } else {
        // THE ONE FLOOR: never the last visible column.
        if (ordered.length <= 1) {
          return;
        }
        onStateChange({ ...state, hidden: [...state.hidden, id] });
      }
    },
    [state, hiddenSet, ordered.length, onStateChange],
  );

  const move = useCallback(
    (id: string, delta: -1 | 1) => {
      const currentOrder = ordered.map((column) => column.id);
      const from = currentOrder.indexOf(id);
      const to = from + delta;
      if (from < 0 || to < 0 || to >= currentOrder.length) {
        return;
      }
      const next = [...currentOrder];
      const moving = next[from] ?? "";
      const displaced = next[to] ?? "";
      next[from] = displaced;
      next[to] = moving;
      onStateChange({ ...state, order: next });
    },
    [ordered, state, onStateChange],
  );

  return (
    <div className="relative" data-testid="column-chooser">
      <Button variant="secondary" size="sm" onClick={() => setOpen((value) => !value)}>
        {labels.title}
      </Button>
      {open ? (
        <div className="absolute z-[var(--erp-z-raised)] mt-1 w-72 rounded-md border border-subtle bg-surface-card p-2 shadow-md">
          <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto">
            {ordered.map((column, index) => (
              <li
                key={column.id}
                className="flex items-center gap-2 rounded-sm px-1 py-1 hover:bg-surface-sunken"
              >
                <label className="flex min-w-0 flex-1 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={!hiddenSet.has(column.id)}
                    onChange={() => toggle(column.id)}
                    aria-label={labels.hideColumn.replace("{column}", column.label)}
                  />
                  <span className="truncate text-gray-800">{column.label}</span>
                </label>
                <span className="flex items-center gap-0.5">
                  <button
                    type="button"
                    aria-label={`${labels.moveUp}: ${column.label}`}
                    disabled={index === 0}
                    className="rounded p-1 text-gray-500 hover:bg-surface-card disabled:opacity-30"
                    onClick={() => move(column.id, -1)}
                  >
                    <Icon name="chevron-up" size={14} />
                  </button>
                  <button
                    type="button"
                    aria-label={`${labels.moveDown}: ${column.label}`}
                    disabled={index === ordered.length - 1}
                    className="rounded p-1 text-gray-500 hover:bg-surface-card disabled:opacity-30"
                    onClick={() => move(column.id, 1)}
                  >
                    <Icon name="chevron-down" size={14} />
                  </button>
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex items-center justify-between border-t border-subtle pt-2">
            <span className="text-xs text-gray-500">{labels.lastVisibleFloor}</span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onStateChange(COLUMN_CHOOSER_DEFAULT)}
            >
              {labels.reset}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** The toolbar slot helper (the one interaction pattern's compose). */
export function ListToolbar({ children }: { children: ReactNode }): JSX.Element {
  return <div className="flex flex-wrap items-center gap-2">{children}</div>;
}
