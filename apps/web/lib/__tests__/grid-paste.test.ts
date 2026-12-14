import { describe, expect, it } from "vitest";

/**
 * PHASE-062 (W-224 — T-18): the paste-from-Excel engine's LAWS — the
 * clipboard grammar (TSV rows/cells, the CSV fallback with quotes, the
 * trailing-terminator drop), the typed validation PER CELL (the grid's
 * own patterns/options — never a bypass), the row-level either/or laws,
 * and THE NEVER-SILENTLY-DROP LAW: every non-empty pasted row lands in
 * accepted or surfaces in rejected (only the fully-empty row counts
 * apart — disclosed, never an error).
 */
import {
  applyPasteGrid,
  parseClipboardGrid,
  type PasteGridSpec,
} from "../grid-paste";

interface TestLine {
  readonly itemId: string;
  readonly qty: string;
  readonly unitPrice: string;
}

const QTY_RE = /^\d+(\.\d{1,6})?$/;
const PRICE_RE = /^\d+(\.\d{1,6})?$/;

const SPEC: PasteGridSpec<TestLine> = {
  fields: {
    itemId: {
      label: "Item",
      kind: "option",
      required: true,
      options: [
        { value: "id-1", label: "SKU-1" },
        { value: "id-2", label: "SKU-2" },
      ],
    },
    qty: { label: "Qty", kind: "decimal", required: true, pattern: QTY_RE },
    unitPrice: { label: "Price", kind: "decimal", required: true, pattern: PRICE_RE },
  },
  makeLine: (cells) => ({
    itemId: cells.itemId ?? "",
    qty: cells.qty ?? "",
    unitPrice: cells.unitPrice ?? "",
  }),
};

const MAPPING = { itemId: 0, qty: 1, unitPrice: 2 } as const;

describe("PHASE-062 W-224 the clipboard grammar", () => {
  it("splits TSV rows on CRLF/CR/LF and cells on TAB", () => {
    expect(parseClipboardGrid("a\tb\nc\td\r\ne\tf\rg\th")).toEqual([
      ["a", "b"],
      ["c", "d"],
      ["e", "f"],
      ["g", "h"],
    ]);
  });

  it("drops the copy's trailing row terminator (never a phantom row)", () => {
    expect(parseClipboardGrid("a\tb\n")).toEqual([["a", "b"]]);
  });

  it("falls back to CSV with basic quoted-field support when no TAB exists", () => {
    expect(parseClipboardGrid('a,"b,1",c\nd,e,f')).toEqual([
      ["a", "b,1", "c"],
      ["d", "e", "f"],
    ]);
  });

  it("keeps a single column when neither TAB nor comma exists", () => {
    expect(parseClipboardGrid("solo")).toEqual([["solo"]]);
  });

  it("returns an empty grid for empty text", () => {
    expect(parseClipboardGrid("")).toEqual([]);
  });
});

describe("PHASE-062 W-224 the typed validation floor", () => {
  it("accepts legal rows and builds the surface's own line shape", () => {
    const grid = [
      ["SKU-1", "5", "12.5"],
      ["id-2", "2.25", "0.5"],
    ];
    const outcome = applyPasteGrid(grid, MAPPING, SPEC);
    expect(outcome.accepted).toEqual([
      { itemId: "id-1", qty: "5", unitPrice: "12.5" },
      { itemId: "id-2", qty: "2.25", unitPrice: "0.5" },
    ]);
    expect(outcome.rejected).toEqual([]);
    expect(outcome.totalRows).toBe(2);
  });

  it("REFUSES a cell that fails the grid's own decimal pattern (never a bypass)", () => {
    const outcome = applyPasteGrid([["SKU-1", "abc", "12.5"]], MAPPING, SPEC);
    expect(outcome.accepted).toEqual([]);
    expect(outcome.rejected).toEqual([
      { row: 1, errors: [{ field: "qty", reason: "pattern" }] },
    ]);
  });

  it("REFUSES an option cell that matches no known label or id (unmatched — never a guess)", () => {
    const outcome = applyPasteGrid([["SKU-9", "5", "12.5"]], MAPPING, SPEC);
    expect(outcome.rejected).toEqual([
      { row: 1, errors: [{ field: "itemId", reason: "unmatched" }] },
    ]);
  });

  it("REFUSES an empty cell on a required field", () => {
    const outcome = applyPasteGrid([["SKU-1", "", "12.5"]], MAPPING, SPEC);
    expect(outcome.rejected).toEqual([{ row: 1, errors: [{ field: "qty", reason: "empty" }] }]);
  });

  it("surfaces EVERY error on the row (both cells, both reasons)", () => {
    const outcome = applyPasteGrid([["nope", "", "x"]], MAPPING, SPEC);
    expect(outcome.rejected[0]?.errors).toEqual([
      { field: "itemId", reason: "unmatched" },
      { field: "qty", reason: "empty" },
      { field: "unitPrice", reason: "pattern" },
    ]);
  });

  it("trims the cells before validation (the copy's own padding)", () => {
    const outcome = applyPasteGrid([[" SKU-1 ", " 5 ", "12.5"]], MAPPING, SPEC);
    expect(outcome.accepted).toEqual([{ itemId: "id-1", qty: "5", unitPrice: "12.5" }]);
  });
});

describe("PHASE-062 W-224 the never-silently-drop law", () => {
  it("every non-empty row lands in accepted or surfaces in rejected", () => {
    const grid = [
      ["SKU-1", "5", "12.5"],
      ["SKU-9", "5", "12.5"],
      ["SKU-2", "bad", "12.5"],
    ];
    const outcome = applyPasteGrid(grid, MAPPING, SPEC);
    expect(outcome.accepted.length).toBe(1);
    expect(outcome.rejected.map((row) => row.row)).toEqual([2, 3]);
    expect(outcome.totalRows).toBe(3);
  });

  it("counts the FULLY-EMPTY row apart (disclosed, never an error)", () => {
    const grid = [
      ["SKU-1", "5", "12.5"],
      ["", "", ""],
      ["   ", "\t", ""],
    ];
    const outcome = applyPasteGrid(grid, MAPPING, SPEC);
    expect(outcome.accepted.length).toBe(1);
    expect(outcome.rejected).toEqual([]);
    expect(outcome.skippedEmpty).toBe(2);
  });

  it("the row-level either/or law surfaces as its own rejection (the BOTH-set arm)", () => {
    const spec: PasteGridSpec<{ itemId: string; accountId: string }> = {
      fields: {
        itemId: {
          label: "Item",
          kind: "option",
          required: false,
          options: [{ value: "id-1", label: "SKU-1" }],
        },
        accountId: {
          label: "Account",
          kind: "option",
          required: false,
          options: [{ value: "acc-1", label: "ACC-1" }],
        },
      },
      rowValidator: (cells) =>
        (cells.itemId ?? "") !== "" && (cells.accountId ?? "") !== "" ? "item-or-account" : null,
      makeLine: (cells) => ({ itemId: cells.itemId ?? "", accountId: cells.accountId ?? "" }),
    };
    const outcome = applyPasteGrid(
      [
        ["SKU-1", "ACC-1"],
        ["SKU-1", ""],
      ],
      { itemId: 0, accountId: 1 },
      spec,
    );
    expect(outcome.accepted).toEqual([{ itemId: "id-1", accountId: "" }]);
    expect(outcome.rejected).toEqual([
      { row: 1, errors: [{ field: "item-or-account", reason: "pattern" }] },
    ]);
  });

  it("an unmapped field (null column) carries the surface's own default", () => {
    const outcome = applyPasteGrid([["5", "12.5"]], { itemId: null, qty: 0, unitPrice: 1 }, SPEC);
    // qty/unitPrice valid; itemId unmapped → required-empty surfaces.
    expect(outcome.rejected).toEqual([{ row: 1, errors: [{ field: "itemId", reason: "empty" }] }]);
  });

  it("a too-long text cell surfaces its own reason", () => {
    const spec: PasteGridSpec<{ memo: string }> = {
      fields: { memo: { label: "Memo", kind: "text", required: false, maxLength: 3 } },
      makeLine: (cells) => ({ memo: cells.memo ?? "" }),
    };
    const outcome = applyPasteGrid([["abcdef"]], { memo: 0 }, spec);
    expect(outcome.rejected).toEqual([{ row: 1, errors: [{ field: "memo", reason: "too-long" }] }]);
  });
});
