"use client";

/**
 * PHASE-062 (W-224 — T-18, D-15): the paste-from-Excel COLUMN-MAPPING
 * DIALOG (R-14 — the v3.2 trio's third arm). The shared surface over
 * lib/grid-paste: the paste lands in a textarea (the honest clipboard
 * seam — no navigator.clipboard permission dependency), the parsed
 * range previews with its dimensions, every target field selects its
 * source column (or — skip —), the typed validation runs PER CELL as
 * the mapping changes (the grid's own spec — never a bypass), and the
 * per-row error table surfaces EVERY rejected row with its cells'
 * own errors — never a silent drop. Apply carries the outcome to the
 * caller: the accepted rows append through the surface's own line
 * builder; when rejections remain the dialog STAYS OPEN on its error
 * table (the honest posture — nothing disappears unexplained).
 */
import { useMemo, useState, type JSX } from "react";

import { Button, Dialog, Select, Textarea } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import {
  applyPasteGrid,
  parseClipboardGrid,
  type PasteGridSpec,
  type PasteOutcome,
} from "../lib/grid-paste";

export function GridPasteDialog<T>({
  locale,
  open,
  onClose,
  spec,
  onApply,
}: {
  locale: Locale;
  open: boolean;
  onClose: () => void;
  /** The surface's own typed spec (the grid's own validation — never a bypass). */
  spec: PasteGridSpec<T>;
  /** The applied outcome (accepted rows + the rejected register). */
  onApply: (outcome: PasteOutcome<T>) => void;
}): JSX.Element {
  const d = getDictionary(locale);
  const [pasted, setPasted] = useState("");
  const [mapping, setMapping] = useState<Record<string, number | null>>({});

  const grid = useMemo(() => parseClipboardGrid(pasted), [pasted]);
  const columnCount = grid.reduce((max, row) => Math.max(max, row.length), 0);

  // The default mapping: the first fields over the first columns (the
  // natural left-to-right paste; the user re-maps at the selects).
  const effectiveMapping: Record<string, number | null> = useMemo(() => {
    const result: Record<string, number | null> = {};
    let column = 0;
    for (const field of Object.keys(spec.fields)) {
      result[field] = column < columnCount ? column : null;
      column += 1;
    }
    return result;
  }, [spec, columnCount]);

  const mappingValue = useMemo(() => {
    if (Object.keys(mapping).length === 0) {
      return effectiveMapping;
    }
    return mapping;
  }, [mapping, effectiveMapping]);

  const outcome = useMemo(
    () => (grid.length === 0 ? null : applyPasteGrid(grid, mappingValue, spec)),
    [grid, mappingValue, spec],
  );

  function apply(): void {
    if (outcome === null) {
      return;
    }
    onApply(outcome);
    if (outcome.rejected.length === 0) {
      setPasted("");
      setMapping({});
      onClose();
    }
    // Rejections remain → the dialog stays open on its error table.
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())} title={d.pasteDialogTitle} size="lg">
      <p className="text-sm text-gray-600">{d.pasteHint}</p>
      <Textarea
        label={d.pasteAreaLabel}
        value={pasted}
        onValueChange={setPasted}
        rows={4}
        placeholder={d.pasteAreaPlaceholder}
      />
      {grid.length > 0 && (
        <p className="text-sm text-gray-600">
          {d.pasteParsedDimensions
            .replace("{rows}", String(grid.length))
            .replace("{columns}", String(columnCount))}
        </p>
      )}
      {grid.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {Object.entries(spec.fields).map(([field, fieldSpec]) => (
            <Select
              key={field}
              label={fieldSpec.label}
              value={mappingValue[field] === null || mappingValue[field] === undefined ? "skip" : String(mappingValue[field])}
              onValueChange={(value) =>
                setMapping((current) => ({
                  ...current,
                  [field]: value === "skip" ? null : Number(value),
                }))
              }
              options={[
                { value: "skip", label: d.pasteSkipColumn },
                ...Array.from({ length: columnCount }, (_, index) => ({
                  value: String(index),
                  label: `${d.pasteColumnLabel} ${index + 1}`,
                })),
              ]}
            />
          ))}
        </div>
      )}
      {outcome !== null && (
        <div className="rounded-md border border-subtle bg-surface-card p-3 text-sm">
          <p>
            {d.pasteSummary
              .replace("{accepted}", String(outcome.accepted.length))
              .replace("{rejected}", String(outcome.rejected.length))
              .replace("{skipped}", String(outcome.skippedEmpty))}
          </p>
          {outcome.rejected.length > 0 && (
            <div className="mt-3 max-h-48 overflow-y-auto">
              <p className="mb-2 font-medium">{d.pasteRowErrors}</p>
              <ul className="list-inside list-disc space-y-1 text-danger-text">
                {outcome.rejected.map((row) => (
                  <li key={row.row}>
                    <span className="font-mono" dir="ltr">
                      {d.pasteRowLabel} {row.row}
                    </span>
                    :{" "}
                    {row.errors
                      .map((error) => pasteErrorLabel(d, spec, error.field, error.reason))
                      .join(" · ")}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          {d.commonCancel}
        </Button>
        <Button disabled={outcome === null || outcome.accepted.length === 0} onClick={apply}>
          {d.pasteApply}
        </Button>
      </div>
    </Dialog>
  );
}

/** The localized cell-error label (the field's own label + the reason's
 * own vocabulary — the never-silent-drop surface). */
function pasteErrorLabel(
  d: ReturnType<typeof getDictionary>,
  spec: PasteGridSpec<unknown>,
  field: string,
  reason: "empty" | "pattern" | "unmatched" | "too-long",
): string {
  const label = spec.fields[field]?.label ?? field;
  const reasonLabel =
    reason === "empty"
      ? d.pasteErrorEmpty
      : reason === "pattern"
        ? d.pasteErrorPattern
        : reason === "unmatched"
          ? d.pasteErrorUnmatched
          : d.pasteErrorTooLong;
  return `${label}: ${reasonLabel}`;
}
