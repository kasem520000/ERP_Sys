import { describe, expect, it } from "vitest";

import { createViewSchema, updateViewSchema } from "../application/view-service";

/**
 * PHASE-062 (W-213 — T-05, D-06): the saved-views EXTENSION's validation
 * floor (the zod seam — the unit battery's arm; the DB round-trip rides
 * the 446-file DB suite at the gates wave): the columns/sort/isDefault
 * shapes the 0221 columns carry. THE VERBATIM LAW (D-10): the columns
 * record and the sort entries are shape-checked ONLY — the service never
 * interprets them (the view only writes URLs and list state).
 */
describe("PHASE-062 W-213 the saved-views list-plane zod floor", () => {
  it("ACCEPTS the full list state: filters + columns + sort + isDefault", () => {
    const parsed = createViewSchema.parse({
      surfaceKey: "partners.list",
      name: "My working set",
      filters: { kind: "CUSTOMER" },
      shared: false,
      columns: { creditLimit: { hidden: true }, status: { hidden: false } },
      sort: [
        { columnId: "name", direction: "asc" },
        { columnId: "code", direction: "desc" },
      ],
      isDefault: true,
    });
    expect(parsed.isDefault).toBe(true);
    expect(parsed.sort).toHaveLength(2);
    expect(parsed.columns).toEqual({ creditLimit: { hidden: true }, status: { hidden: false } });
  });

  it("DEFAULTS the absent list plane (no columns, no sort, no default flag)", () => {
    const parsed = createViewSchema.parse({
      surfaceKey: "partners.list",
      name: "Plain",
      filters: {},
    });
    expect(parsed.columns).toBeUndefined();
    expect(parsed.sort).toBeUndefined();
    expect(parsed.isDefault).toBeUndefined();
  });

  it("REFUSES a sort entry with an unknown direction (the closed enum)", () => {
    expect(() =>
      createViewSchema.parse({
        surfaceKey: "partners.list",
        name: "Bad sort",
        filters: {},
        sort: [{ columnId: "name", direction: "ascending" }],
      }),
    ).toThrow();
  });

  it("REFUSES a sort list over the 10-entry ceiling (the interactive multi-sort shape)", () => {
    const sort = Array.from({ length: 11 }, (_, i) => ({
      columnId: `col${i}`,
      direction: "asc" as const,
    }));
    expect(() =>
      createViewSchema.parse({
        surfaceKey: "partners.list",
        name: "Too many",
        filters: {},
        sort,
      }),
    ).toThrow();
  });

  it("REFUSES an array-typed columns value (the DB's own object CHECK, mirrored at the seam)", () => {
    expect(() =>
      createViewSchema.parse({
        surfaceKey: "partners.list",
        name: "Bad columns",
        filters: {},
        columns: ["creditLimit"],
      }),
    ).toThrow();
  });

  it("REFUSES an unknown member (the strict object — the closed vocabulary)", () => {
    expect(() =>
      createViewSchema.parse({
        surfaceKey: "partners.list",
        name: "Smuggled",
        filters: {},
        surprise: true,
      }),
    ).toThrow();
  });

  it("THE PATCH FLOOR accepts the list-plane-only patch (columns + isDefault)", () => {
    const parsed = updateViewSchema.parse({
      columns: { code: { hidden: true } },
      isDefault: true,
    });
    expect(parsed.isDefault).toBe(true);
    expect(parsed.columns).toEqual({ code: { hidden: true } });
    expect(parsed.filters).toBeUndefined();
  });

  it("THE PATCH FLOOR refuses a malformed default flag (the boolean floor)", () => {
    expect(() =>
      updateViewSchema.parse({
        isDefault: "yes",
      }),
    ).toThrow();
  });
});
