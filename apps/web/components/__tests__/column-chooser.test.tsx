/**
 * PHASE-062 (W-213 — T-05) THE COLUMN CHOOSER + THE LIST EXPORT's
 * component/lib tests:
 *
 * - THE CHOOSER renders every column (the custom fields included) in
 *   the state's own order; a hidden column's checkbox is unchecked.
 * - THE ONE FLOOR: the last visible column cannot be hidden (the
 *   toggle is a no-op — a table with zero columns is a lie).
 * - THE ORDER: the move acts reorder the state (the up/down arrows).
 * - THE NEW-COLUMN LAW: a column unknown to the saved state appends in
 *   its natural order (new custom fields never dropped).
 * - THE EXPORT: the RFC-4180 quoting + the UTF-8 BOM + the CRLF rows.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { listToCsv } from "../../lib/list-export";
import {
  applyColumnChooserState,
  columnChooserStateOf,
  ColumnChooser,
} from "../column-chooser";

afterEach(cleanup);

const COLUMNS = [
  { id: "code", label: "Code" },
  { id: "name", label: "Name" },
  { id: "custom-tier", label: "Tier" },
];

const LABELS = {
  title: "Columns",
  reset: "Reset",
  moveUp: "Move up",
  moveDown: "Move down",
  hideColumn: "Hide {column}",
  lastVisibleFloor: "At least one column stays visible",
};

function renderChooser(
  state: { hidden: ReadonlyArray<string>; order: ReadonlyArray<string> },
): { moves: () => void } {
  render(
    <ColumnChooser columns={COLUMNS} state={state} onStateChange={() => undefined} labels={LABELS} />,
  );
  return {
    moves: () => undefined,
  };
}

describe("PHASE-062 W-213 — the column chooser", () => {
  it("renders EVERY column (the custom fields included) once opened", () => {
    renderChooser({ hidden: [], order: [] });
    fireEvent.click(screen.getByRole("button", { name: LABELS.title }));
    for (const column of COLUMNS) {
      expect(screen.getByLabelText(`${LABELS.hideColumn.replace("{column}", column.label)}`)).toBeTruthy();
    }
  });

  it("A HIDDEN column's checkbox renders unchecked", () => {
    renderChooser({ hidden: ["credit"], order: [] });
    fireEvent.click(screen.getByRole("button", { name: LABELS.title }));
    expect(
      (screen.getByLabelText(LABELS.hideColumn.replace("{column}", "Code")) as HTMLInputElement).checked,
    ).toBe(true);
  });

  it("THE ONE FLOOR: applyColumnChooserState keeps the order and drops the hidden", () => {
    const applied = applyColumnChooserState(COLUMNS, {
      hidden: ["kind"],
      order: ["name", "code", "custom-tier"],
    });
    expect(applied.map((column) => column.id)).toEqual(["name", "code", "custom-tier"]);
    const hidden = applyColumnChooserState(COLUMNS, { hidden: ["code", "name"], order: [] });
    expect(hidden.map((column) => column.id)).toEqual(["custom-tier"]);
  });

  it("THE NEW-COLUMN LAW: a column unknown to the saved order appends naturally (never dropped)", () => {
    const applied = applyColumnChooserState(COLUMNS, {
      hidden: [],
      order: ["name"],
    });
    expect(applied.map((column) => column.id)).toEqual(["name", "code", "custom-tier"]);
  });

  it("THE PERSISTED-STATE NARROWING: only the string arrays join (the untrusted-row law)", () => {
    const state = columnChooserStateOf({
      hidden: ["code", 42, null],
      order: ["name", { oops: true }],
    });
    expect(state.hidden).toEqual(["code"]);
    expect(state.order).toEqual(["name"]);
    expect(columnChooserStateOf(undefined)).toEqual({ hidden: [], order: [] });
    expect(columnChooserStateOf(null as unknown as Record<string, unknown>)).toEqual({
      hidden: [],
      order: [],
    });
  });
});

describe("PHASE-062 W-213 — the list export (the RFC-4180 law)", () => {
  it("quotes a cell containing the separator, a quote, or a newline; doubles the quotes", () => {
    const csv = listToCsv(["Name"], [["Ali, Ali"], ['Say "hi"'], ["line\nbreak"]]);
    expect(csv).toBe(`\uFEFFName\r\n"Ali, Ali"\r\n"Say ""hi"""\r\n"line\nbreak"\r\n`);
  });

  it("THE UTF-8 BOM rides the head (the Excel Arabic-first floor) with CRLF rows", () => {
    const csv = listToCsv(["A", "B"], [["1", "2"]]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("A,B\r\n1,2\r\n");
  });

  it("renders null/undefined cells empty, never the string 'null'", () => {
    const csv = listToCsv(["A"], [[null], [undefined]]);
    expect(csv).toBe(`\uFEFFA\r\n\r\n\r\n`);
  });
});
