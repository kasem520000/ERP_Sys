/**
 * PHASE-062 (W-224 — T-18, D-15): the paste-from-Excel engine for the
 * line grids (R-14 — the v3.2 trio's third arm). THE GRID'S OWN
 * VALIDATION LAW: this module PARSES and ROUTES clipboard ranges — it
 * NEVER invents a validation rule. Every typed check (the decimal
 * patterns, the option matching) arrives from the surface's own spec
 * (the SAME regexes the grid's manual entry uses — never a bypass);
 * the per-row error surface NEVER silently drops a row (every pasted
 * row lands or surfaces its error — the phase doc's own law; only the
 * FULLY-EMPTY row is not data and is counted apart, disclosed).
 *
 * The clipboard range grammar (the honest subset — Excel's own copy
 * shape): rows split on CRLF/CR/LF; cells split on TAB (the TSV every
 * spreadsheet emits on copy). When NO row carries a tab and commas
 * appear, the CSV fallback parses with basic quoted-field support
 * ("" escapes); TSV is never unquoted. A trailing row break (the
 * copy's own terminator) is dropped.
 */

/** A parsed clipboard range: rows × cells (raw strings, untrimmed data
 * EXCEPT the row/cell terminators themselves — the validator trims
 * what its own law allows: decimal cells trim, option labels trim,
 * never a silent mutation of the payload). */
export type ClipboardGrid = readonly (readonly string[])[];

/** Splits the clipboard text into its cell grid (the grammar above). */
export function parseClipboardGrid(text: string): ClipboardGrid {
  if (text === "") {
    return [];
  }
  const rawRows = text.split(/\r\n|\r|\n/);
  // The copy's trailing terminator is not a row.
  const rows = rawRows[rawRows.length - 1] === "" ? rawRows.slice(0, -1) : rawRows;
  const anyTab = rows.some((row) => row.includes("\t"));
  if (anyTab) {
    return rows.map((row) => row.split("\t"));
  }
  if (rows.some((row) => row.includes(","))) {
    return rows.map((row) => parseCsvRow(row));
  }
  return rows.map((row) => [row]);
}

/** A single CSV row with basic quoted-field support ("" escapes). */
function parseCsvRow(row: string): readonly string[] {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < row.length; i += 1) {
    const char = row[i];
    if (quoted) {
      if (char === '"') {
        if (row[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      cells.push(cell);
      cell = "";
    } else {
      cell += char;
    }
  }
  cells.push(cell);
  return cells;
}

/** A target field's typed validation (THE GRID'S OWN LAW — the surface
 * passes the same machinery its manual entry uses). */
export interface PasteFieldSpec {
  readonly label: string;
  /** text: a free cell (maxLength bounds it) · decimal: the surface's
   * own regex · option: exact match against the grid's own options. */
  readonly kind: "text" | "decimal" | "option";
  readonly required: boolean;
  /** kind === "decimal": the grid's own regex (e.g. QTY_RE) — REQUIRED. */
  readonly pattern?: RegExp;
  /** kind === "option": the grid's own picker options (label or id). */
  readonly options?: readonly { value: string; label: string }[];
  /** kind === "text": the surface's own length ceiling. */
  readonly maxLength?: number;
}

/** The per-surface paste spec: the fields the paste can carry + the
 * row-level law (the either/or shapes a single cell cannot express)
 * + the surface's own line builder (validated cells → the draft line
 * — the SAME shape the grid's Add-line produces). */
export interface PasteGridSpec<T> {
  readonly fields: Readonly<Record<string, PasteFieldSpec>>;
  /** The row-level law (null = the row passes; a key = the surfaced
   * error). Applied AFTER the per-cell checks — both surface. */
  readonly rowValidator?: (cells: Readonly<Record<string, string>>) => string | null;
  /** Builds the surface's draft line from the validated cells (the
   * unmapped/empty fields carry the surface's own defaults). */
  readonly makeLine: (cells: Readonly<Record<string, string>>) => T;
}

/** A cell's typed error (the per-row surface's own vocabulary). */
export type PasteCellErrorReason = "empty" | "pattern" | "unmatched" | "too-long";

export interface PasteCellError {
  readonly field: string;
  readonly reason: PasteCellErrorReason;
}

/** A rejected row: its 1-based source index + every surfaced error. */
export interface PasteRowError {
  readonly row: number;
  readonly errors: readonly PasteCellError[];
}

/** The paste outcome — the never-silently-drop law's own shape. */
export interface PasteOutcome<T> {
  readonly accepted: readonly T[];
  readonly rejected: readonly PasteRowError[];
  /** Fully-empty source rows — not data, counted apart (disclosed). */
  readonly skippedEmpty: number;
  readonly totalRows: number;
}

/** The column mapping: field key → source column index (null = skip). */
export type PasteColumnMapping = Readonly<Record<string, number | null>>;

/** True when the row carries NO non-whitespace cell (not data). */
function isFullyEmptyRow(cells: readonly string[]): boolean {
  return cells.every((cell) => cell.trim() === "");
}

/** THE TYPED VALIDATION — one row against the spec (the grid's own
 * machinery, cell by cell — never a bypass). */
function validateRow<T>(
  cells: readonly string[],
  mapping: PasteColumnMapping,
  spec: PasteGridSpec<T>,
): { values: Record<string, string>; errors: PasteCellError[] } {
  const values: Record<string, string> = {};
  const errors: PasteCellError[] = [];
  for (const [field, fieldSpec] of Object.entries(spec.fields)) {
    const column = mapping[field];
    const raw = column === null || column === undefined ? "" : (cells[column] ?? "");
    const value = raw.trim();
    if (value === "") {
      if (fieldSpec.required) {
        errors.push({ field, reason: "empty" });
      } else {
        values[field] = "";
      }
      continue;
    }
    if (fieldSpec.kind === "decimal") {
      const pattern = fieldSpec.pattern;
      if (pattern === undefined || !pattern.test(value)) {
        errors.push({ field, reason: "pattern" });
      } else {
        values[field] = value;
      }
    } else if (fieldSpec.kind === "option") {
      const match = fieldSpec.options?.find(
        (option) => option.label === value || option.value === value,
      );
      if (match === undefined) {
        errors.push({ field, reason: "unmatched" });
      } else {
        values[field] = match.value;
      }
    } else {
      const max = fieldSpec.maxLength;
      if (max !== undefined && value.length > max) {
        errors.push({ field, reason: "too-long" });
      } else {
        values[field] = value;
      }
    }
  }
  return { values, errors };
}

/** Parses the mapped grid through the spec: every row lands in
 * `accepted` or surfaces in `rejected` (the never-silently-drop
 * law); fully-empty rows count apart (`skippedEmpty` — disclosed,
 * never an error). */
export function applyPasteGrid<T>(
  grid: ClipboardGrid,
  mapping: PasteColumnMapping,
  spec: PasteGridSpec<T>,
): PasteOutcome<T> {
  const accepted: T[] = [];
  const rejected: PasteRowError[] = [];
  let skippedEmpty = 0;
  grid.forEach((cells, index) => {
    if (isFullyEmptyRow(cells)) {
      skippedEmpty += 1;
      return;
    }
    const { values, errors } = validateRow(cells, mapping, spec);
    if (errors.length > 0) {
      rejected.push({ row: index + 1, errors });
      return;
    }
    const rowError = spec.rowValidator?.(values) ?? null;
    if (rowError !== null) {
      rejected.push({ row: index + 1, errors: [{ field: rowError, reason: "pattern" }] });
      return;
    }
    accepted.push(spec.makeLine(values));
  });
  return { accepted, rejected, skippedEmpty, totalRows: grid.length };
}
