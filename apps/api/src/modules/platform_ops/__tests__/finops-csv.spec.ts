import { describe, expect, it } from "vitest";

import {
  FINOPS_CSV_HEADER,
  FINOPS_INGEST_MAX_LINES,
  parseCsvFields,
  parseFinopsCsv,
} from "../application/finops-service";
import {
  FinopsCsvShapeError,
  FinopsLineInvalidError,
} from "../domain/finops-errors";

/**
 * PHASE-059 (W-167 — T-15, CR-29/PL-12, dated 2026-12-11) ·
 * `finops-csv.spec` — THE PURE PARSE's own proof (the colocated
 * convention; NO DB here): the documented CSV shape's every floor —
 * the exact-header contract, the RFC4180-lite field parser, the typed
 * line refusals with the line numbers, the line cap, the CRLF
 * normalization. The INGESTION's DB arms (the idempotent natural key,
 * the tenant-axis scoping, the allocation formula) live at
 * `src/__db__/platform-ops/finops-allocation.db.spec.ts` — the same
 * law both sides: validation-first, never a half-import.
 */

const HEADER = FINOPS_CSV_HEADER.join(",");

describe("PHASE-059 W-167 — the finops CSV parse (the documented shape, FINOPS.md §2)", () => {
  it("(a) the exact header parses + the well-formed rows validate end-to-end", () => {
    const lines = parseFinopsCsv(
      `${HEADER}\n2026-11,compute,api,018f3a6c-1c2b-7d3e-8f4a-5b6c7d8e9f0a,120.5000,SAR\n` +
        `2026-11,storage,,,80.0000,SAR\n`,
    );
    expect(lines).toHaveLength(2);
    expect(lines[0]).toEqual({
      billingPeriod: "2026-11",
      service: "compute",
      module: "api",
      tenantId: "018f3a6c-1c2b-7d3e-8f4a-5b6c7d8e9f0a",
      costAmount: "120.5000",
      currency: "SAR",
    });
    // The shared line: empty tenant + empty module both land as NULL.
    expect(lines[1]).toEqual({
      billingPeriod: "2026-11",
      service: "storage",
      module: null,
      tenantId: null,
      costAmount: "80.0000",
      currency: "SAR",
    });
  });

  it("(b) the header contract is machine-compared — quoted or missing headers refuse typed", () => {
    expect(() => parseFinopsCsv("billing_period,service,module,tenant_id\n2026-11,storage,, ,1.00,SAR")).toThrow(
      FinopsCsvShapeError,
    );
    expect(() => parseFinopsCsv('"billing_period",service,module,tenant_id,cost_amount,currency\nx')).toThrow(
      FinopsCsvShapeError,
    );
    expect(() => parseFinopsCsv("")).toThrow(FinopsCsvShapeError);
    // No data lines after the header → the honest shape refusal.
    expect(() => parseFinopsCsv(`${HEADER}\n`)).toThrow(FinopsCsvShapeError);
  });

  it("(c) every line floor refuses typed WITH THE LINE NUMBER (never a mid-import surprise)", () => {
    const bad = (row: string): (() => void) => () =>
      parseFinopsCsv(`${HEADER}\n2026-11,storage,,,80.0000,SAR\n${row}\n`);
    // The period: the regex shape + the calendar month.
    expect(bad("2026-13,storage,,,80.0000,SAR")).toThrow(/line 3: billing_period/);
    expect(bad("202611,storage,,,80.0000,SAR")).toThrow(/line 3: billing_period/);
    // The service length floor.
    expect(bad("2026-11,,,,80.0000,SAR")).toThrow(/line 3: service/);
    // The tenant axis: empty (shared) or a uuid — nothing else.
    expect(bad("2026-11,storage,,not-a-uuid,80.0000,SAR")).toThrow(/line 3: tenant_id/);
    // The money wire shape: non-negative, ≤ 4 dp, ≤ 15 int digits.
    expect(bad("2026-11,storage,,,-80.0000,SAR")).toThrow(/line 3: cost_amount/);
    expect(bad("2026-11,storage,,,80.00001,SAR")).toThrow(/line 3: cost_amount/);
    // The currency: the supported set only.
    expect(bad("2026-11,storage,,,80.0000,XXX")).toThrow(/line 3: currency/);
    // The field count.
    expect(bad("2026-11,storage,,,80.0000")).toThrow(/line 3: expected 6 fields/);
    // Every refusal names the line — the operator's own evidence trail.
    let thrown: unknown;
    try {
      parseFinopsCsv(`${HEADER}\n2026-11,storage,,,80.0000,SAR\n2026-13,storage,,,80.0000,SAR\n`);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(FinopsLineInvalidError);
    expect((thrown as FinopsLineInvalidError).details).toEqual({
      lineNo: 3,
      reason: expect.stringContaining("billing_period"),
    });
  });

  it("(d) the RFC4180-lite field parser: quoted fields, escaped quotes, commas inside quotes", () => {
    expect(parseCsvFields('a,b,c', 1)).toEqual(["a", "b", "c"]);
    expect(parseCsvFields('"a,x",b,c', 1)).toEqual(["a,x", "b", "c"]);
    expect(parseCsvFields('"a""x",b,c', 1)).toEqual([`a"x`, "b", "c"]);
    // A stray quote after a closed field opens a NEW quoted section —
    // the RFC-consistent UNTERMINATED reading (never a guessed field).
    expect(() => parseCsvFields('""",b', 1)).toThrow(/line 1: unterminated quoted field/);
    expect(() => parseCsvFields('"unterminated,b', 1)).toThrow(/line 1: unterminated quoted field/);
    // The quoted shape rides the real parse: a service label with a comma.
    const lines = parseFinopsCsv(
      `${HEADER}\n2026-11,"compute, eu-west",,018f3a6c-1c2b-7d3e-8f4a-5b6c7d8e9f0a,1.0000,SAR\n`,
    );
    expect(lines[0]?.service).toBe("compute, eu-west");
  });

  it("(e) CRLF normalizes + blank lines skip + the documented line cap holds", () => {
    // CRLF: the Windows-export class.
    const crlf = parseFinopsCsv(`${HEADER}\r\n2026-11,storage,,,80.0000,SAR\r\n`);
    expect(crlf).toHaveLength(1);
    expect(crlf[0]?.billingPeriod).toBe("2026-11");
    // Blank lines between rows skip (the export's own trailing newline).
    const gapped = parseFinopsCsv(`${HEADER}\n2026-11,storage,,,80.0000,SAR\n\n\n`);
    expect(gapped).toHaveLength(1);
    // The documented cap: 5,001 lines refuses with the cap named.
    const rows = Array.from(
      { length: FINOPS_INGEST_MAX_LINES + 1 },
      (_, index) => `2026-11,svc${index},,,1.0000,SAR`,
    ).join("\n");
    expect(() => parseFinopsCsv(`${HEADER}\n${rows}\n`)).toThrow(/exceed the documented cap/);
    // Exactly the cap parses (the boundary is inclusive).
    const atCap = rows.split("\n").slice(0, FINOPS_INGEST_MAX_LINES).join("\n");
    expect(parseFinopsCsv(`${HEADER}\n${atCap}\n`)).toHaveLength(FINOPS_INGEST_MAX_LINES);
  });

  it("(f) the module length floor (empty = unallocated; 1..60 chars valued)", () => {
    const long = "x".repeat(61);
    expect(() =>
      parseFinopsCsv(`${HEADER}\n2026-11,storage,${long},,80.0000,SAR\n`),
    ).toThrow(/line 2: module/);
    const ok = parseFinopsCsv(`${HEADER}\n2026-11,storage,wms,,80.0000,SAR\n`);
    expect(ok[0]?.module).toBe("wms");
  });
});
