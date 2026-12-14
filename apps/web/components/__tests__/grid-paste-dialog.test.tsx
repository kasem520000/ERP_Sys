import { afterEach, beforeAll, describe, expect, it } from "vitest";

/**
 * PHASE-062 (W-224 — T-18): the paste-from-Excel COLUMN-MAPPING DIALOG's
 * LAWS — the paste lands through the textarea (the honest clipboard
 * seam), the parsed dimensions surface, every target field selects its
 * source column (or — skip —), the typed validation previews per cell
 * as the mapping changes (the grid's own spec — never a bypass), the
 * per-row error table surfaces EVERY rejected row (never a silent
 * drop), and Apply carries the accepted rows through the surface's own
 * line builder (staying open on rejections — nothing disappears
 * unexplained). Rendered with @testing-library/react against jsdom.
 */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";

import { GridPasteDialog } from "../../components/grid-paste-dialog";
import type { PasteGridSpec } from "../../lib/grid-paste";

interface TestLine {
  readonly itemId: string;
  readonly qty: string;
}

const QTY_RE = /^\d+(\.\d{1,6})?$/;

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
  },
  makeLine: (cells) => ({ itemId: cells.itemId ?? "", qty: cells.qty ?? "" }),
};

beforeAll(() => {
  // jsdom lacks pointer capture + scrollIntoView (Radix Select's own
  // requirements — the ldap-configs-board pattern).
  if (!Element.prototype.hasPointerCapture) {
    Object.defineProperty(Element.prototype, "hasPointerCapture", {
      value: () => false,
      writable: true,
      configurable: true,
    });
  }
  if (!Element.prototype.setPointerCapture) {
    Object.defineProperty(Element.prototype, "setPointerCapture", { value: () => {}, writable: true, configurable: true });
  }
  if (!Element.prototype.releasePointerCapture) {
    Object.defineProperty(Element.prototype, "releasePointerCapture", { value: () => {}, writable: true, configurable: true });
  }
  if (!Element.prototype.scrollIntoView) {
    Object.defineProperty(Element.prototype, "scrollIntoView", { value: () => {}, writable: true, configurable: true });
  }
});

function renderDialog(
  onApply: (accepted: readonly TestLine[], rejected: number) => void,
): void {
  render(
    <GridPasteDialog
      locale="en"
      open
      onClose={() => undefined}
      spec={SPEC}
      onApply={(outcome) => onApply(outcome.accepted, outcome.rejected.length)}
    />,
  );
}

describe("PHASE-062 W-224 the paste dialog's laws", () => {
  afterEach(() => {
    cleanup();
  });

  it("parses the pasted range through the textarea and surfaces the dimensions", async () => {
    renderDialog(() => undefined);
    const user = userEvent.setup();
    const area = screen.getByLabelText("Pasted range");
    await user.type(area, "SKU-1\t5\nSKU-2\t3");
    expect(screen.getByText(/Parsed: 2 rows × 2 columns/)).toBeDefined();
  });

  it("previews the per-cell validation as the paste lands (the summary counts)", async () => {
    renderDialog(() => undefined);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Pasted range"), "SKU-1\t5\nNOPE\tbad");
    expect(screen.getByText(/Valid rows: 1 · rejected rows: 1 · empty rows skipped: 0/)).toBeDefined();
  });

  it("surfaces every rejected row with its cells' own errors (never a silent drop)", async () => {
    renderDialog(() => undefined);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Pasted range"), "NOPE\tbad");
    expect(screen.getByText(/Rejected rows/)).toBeDefined();
    expect(screen.getByText(/Row 1/)).toBeDefined();
    expect(screen.getByText(/Item: matches no known option/)).toBeDefined();
    expect(screen.getByText(/Qty: fails the grid's own validation/)).toBeDefined();
  });

  it("Apply is disabled until a parse carries at least one valid row", async () => {
    renderDialog(() => undefined);
    const user = userEvent.setup();
    const apply = screen.getByRole("button", { name: "Append the valid rows" });
    expect(apply.hasAttribute("disabled")).toBe(true);
    await user.type(screen.getByLabelText("Pasted range"), "NOPE\tbad");
    expect(apply.hasAttribute("disabled")).toBe(true);
  });

  it("Apply carries the accepted rows through the surface's own line builder", async () => {
    let accepted: readonly TestLine[] = [];
    renderDialog((rows) => {
      accepted = rows;
    });
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Pasted range"), "SKU-1\t5\nSKU-2\t2.5");
    await user.click(screen.getByRole("button", { name: "Append the valid rows" }));
    expect(accepted).toEqual([
      { itemId: "id-1", qty: "5" },
      { itemId: "id-2", qty: "2.5" },
    ]);
  });

  it("the column-mapping selects render with the skip option (the re-mapping floor)", async () => {
    renderDialog(() => undefined);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Pasted range"), "SKU-1\t5");
    // Both target fields render their mapping selects; the Item field's
    // select carries the first column pinned by the default mapping.
    const area = screen.getByText(/Parsed: 1 rows × 2 columns/);
    expect(area).toBeDefined();
    // Re-map qty to the skip option through the keyboard (Radix Select's
    // own open + select): the mapping law — a skipped column never feeds
    // a field (its errors clear, its required-empty surfaces).
    const qtySelect = screen.getAllByRole("combobox")[1]!;
    await user.click(qtySelect);
    const skipOption = await screen.findByText("— skip —");
    expect(skipOption).toBeDefined();
    await user.click(skipOption);
    // qty skipped → required-empty surfaces in the preview.
    expect(screen.getByText(/Valid rows: 0 · rejected rows: 1/)).toBeDefined();
    expect(screen.getByText(/Qty: required value/)).toBeDefined();
  });
});
