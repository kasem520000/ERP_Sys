import { describe, expect, it } from "vitest";

import {
  checkDimensionCompleteness,
  resolveRequiredDimensions,
  type DimensionDefinition,
  type DimensionHotSlot,
} from "./dimension-completeness";

/**
 * PHASE-053 (W-52 — the unit-first law) the dimension-completeness
 * fold's own proofs (INV-038 — the acceptance #2 arm's pure half):
 * the resolution's fail-closed parses + the completeness check's
 * BY-PATH refusals + the XOR law's slot-mismatch refusal.
 */

function hot(slot: DimensionHotSlot, code = slot.toLowerCase()): DimensionDefinition {
  return {
    code,
    kind: "HOT",
    hotSlot: slot,
    status: "ACTIVE",
    values: [
      { code: `${code}_v1`, name: "First" },
      { code: `${code}_v2`, name: "Second" },
    ],
  };
}

function bag(code: string): DimensionDefinition {
  return {
    code,
    kind: "BAG",
    hotSlot: null,
    status: "ACTIVE",
    values: [
      { code: `${code}_x`, name: "X" },
      { code: `${code}_y`, name: "Y" },
    ],
  };
}

describe("resolveRequiredDimensions (the fail-closed config parse)", () => {
  const definitions = [hot("DEPARTMENT"), hot("EMPLOYEE"), bag("product_line")];

  it("resolves the array of codes against the register", () => {
    const result = resolveRequiredDimensions(["department", "product_line"], definitions);
    expect(result.failures).toEqual([]);
    expect(result.required.map((d) => d.code)).toEqual(["department", "product_line"]);
  });

  it("null (the column's legacy default) resolves to EMPTY — no requirement", () => {
    const result = resolveRequiredDimensions(null, definitions);
    expect(result.required).toEqual([]);
    expect(result.failures).toEqual([]);
  });

  it("a non-array shape is the typed config refusal", () => {
    const result = resolveRequiredDimensions({ all: ["department"] }, definitions);
    expect(result.failures).toHaveLength(1);
    expect(result.failures[0]?.kind).toBe("DIMENSION_CONFIG_SHAPE");
  });

  it("an unknown code is refused BY NAME (never a guess)", () => {
    const result = resolveRequiredDimensions(["department", "channel"], definitions);
    expect(result.failures).toEqual([{ kind: "DIMENSION_UNKNOWN", code: "channel" }]);
    expect(result.required.map((d) => d.code)).toEqual(["department"]);
  });

  it("an INACTIVE definition is refused (the deactivated register never silently enforces)", () => {
    const inactive: DimensionDefinition = { ...hot("REGION"), status: "INACTIVE" };
    const result = resolveRequiredDimensions(["region"], [inactive]);
    expect(result.failures).toEqual([{ kind: "DIMENSION_INACTIVE", code: "region" }]);
  });
});

describe("checkDimensionCompleteness (INV-038 — the BY-PATH refusals)", () => {
  it("a fully stamped line passes", () => {
    const failures = checkDimensionCompleteness(
      {
        lineNo: 1,
        stamps: { departmentId: "department_v1", dimensions: { product_line: "product_line_x" } },
      },
      [hot("DEPARTMENT"), bag("product_line")],
    );
    expect(failures).toEqual([]);
  });

  it("a missing HOT dimension is refused naming the column BY PATH", () => {
    const failures = checkDimensionCompleteness(
      { lineNo: 3, stamps: {} },
      [hot("DEPARTMENT")],
    );
    expect(failures).toEqual([
      { kind: "DIMENSION_REQUIRED", dimensionCode: "department", path: "line[3].department_id" },
    ]);
  });

  it("a missing BAG dimension is refused naming the bag key BY PATH", () => {
    const failures = checkDimensionCompleteness(
      { lineNo: 7, stamps: { dimensions: {} } },
      [bag("product_line")],
    );
    expect(failures).toEqual([
      { kind: "DIMENSION_REQUIRED", dimensionCode: "product_line", path: "line[7].dimensions.product_line" },
    ]);
  });

  it("an unregistered HOT value is refused naming the value BY PATH", () => {
    const failures = checkDimensionCompleteness(
      { lineNo: 2, stamps: { departmentId: "not_registered" } },
      [hot("DEPARTMENT")],
    );
    expect(failures).toEqual([
      {
        kind: "DIMENSION_VALUE_UNKNOWN",
        dimensionCode: "department",
        valueId: "not_registered",
        path: "line[2].department_id",
      },
    ]);
  });

  it("an unregistered BAG value is refused naming the value BY PATH", () => {
    const failures = checkDimensionCompleteness(
      { lineNo: 5, stamps: { dimensions: { product_line: "zzz" } } },
      [bag("product_line")],
    );
    expect(failures).toEqual([
      {
        kind: "DIMENSION_VALUE_UNKNOWN",
        dimensionCode: "product_line",
        valueId: "zzz",
        path: "line[5].dimensions.product_line",
      },
    ]);
  });

  it("THE XOR LAW: a HOT dimension's value on the bag is the slot-mismatch refusal", () => {
    const failures = checkDimensionCompleteness(
      { lineNo: 4, stamps: { dimensions: { department: "department_v1" } } },
      [hot("DEPARTMENT")],
    );
    expect(failures).toEqual([
      { kind: "DIMENSION_SLOT_MISMATCH", dimensionCode: "department", path: "line[4].dimensions.department" },
    ]);
  });

  it("the EMPLOYEE slot's value is never registry-checked (the employees registry is its source)", () => {
    const failures = checkDimensionCompleteness(
      { lineNo: 6, stamps: { employeeId: "00000000-0000-4000-8000-000000000001" } },
      [hot("EMPLOYEE")],
    );
    expect(failures).toEqual([]);
  });

  it("every missing dimension is reported together (the complete verdict, never the first only)", () => {
    const failures = checkDimensionCompleteness(
      { lineNo: 9, stamps: {} },
      [hot("DEPARTMENT"), hot("REGION"), bag("product_line")],
    );
    expect(failures).toHaveLength(3);
    expect(failures.map((f) => f.kind)).toEqual([
      "DIMENSION_REQUIRED",
      "DIMENSION_REQUIRED",
      "DIMENSION_REQUIRED",
    ]);
  });
});
