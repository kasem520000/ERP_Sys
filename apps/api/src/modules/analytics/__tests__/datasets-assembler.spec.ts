import { describe, expect, it } from "vitest";

import { DATASETS } from "../registry/datasets";
import {
  assembleQuery,
  DisallowedOperatorError,
  EmptyQueryError,
  InvalidFilterValueError,
  InvalidLimitError,
  MissingRequiredFilterError,
  UnknownDatasetError,
  UnknownDimensionError,
  UnknownFilterError,
  UnknownMeasureError,
  UnknownOrderFieldError,
  type BuilderQuery,
} from "../application/query-assembler";

/**
 * PHASE-057 (W-116 — T-01) unit suite: the governed dataset registry's shape
 * laws + the assembly engine's whitelist validation, parameter binding, and
 * THE RAW-SQL BAN negative proofs (the acceptance #1 law — a raw-SQL or
 * expression input is rejected; values ALWAYS ride parameters). Pure
 * functions only — no database (the executor's EXPLAIN + execution + budget
 * gates are proven by src/__db__/analytics/ in the executor wave).
 */

describe("PHASE-057 W-116 — the governed dataset registry", () => {
  it("(a) ships the ~10 core datasets the phase doc §2.1 requires, frozen", () => {
    // PHASE-059 (W-167): 12 — the ops_finops governed dataset joined the
    // registry (the finops allocation views' dataset law, D-17).
    // PHASE-060 (W-185 — T-12, dated 2026-12-12): 13 — the sales_pipeline
    // governed dataset joined the registry (INV-043's KPI-feed surface —
    // the weighted-value measure carrying the pipeline store's derivation
    // verbatim; D-13's own letter).
    expect(DATASETS.length).toBe(13);
    expect(Object.isFrozen(DATASETS)).toBe(true);
    const ids = DATASETS.map((d) => d.id);
    expect(ids).toContain("sales");
    expect(ids).toContain("sales_by_item");
    // PHASE-060 (W-185 — T-12): the pipeline dataset (INV-043's KPI feed).
    expect(ids).toContain("sales_pipeline");
    expect(ids).toContain("ar_aging");
    expect(ids).toContain("ap_aging");
    expect(ids).toContain("inventory_stock");
    expect(ids).toContain("gl_movements");
    expect(ids).toContain("pos_sales");
    expect(ids).toContain("purchasing");
    expect(ids).toContain("supplier_invoices");
    expect(ids).toContain("treasury_receipts");
    expect(ids).toContain("payment_links");
    expect(ids).toContain("ops_finops");
  });

  it("(b) unique dataset ids, unique dimension/measure/filter ids per dataset", () => {
    const datasetIds = new Set<string>();
    for (const dataset of DATASETS) {
      expect(datasetIds.has(dataset.id), `duplicate dataset ${dataset.id}`).toBe(false);
      datasetIds.add(dataset.id);
      const dimIds = new Set<string>();
      for (const dimension of dataset.dimensions) {
        expect(dimIds.has(dimension.id), `duplicate dim ${dimension.id}`).toBe(false);
        dimIds.add(dimension.id);
      }
      const measureIds = new Set<string>();
      for (const measure of dataset.measures) {
        expect(measureIds.has(measure.id), `duplicate measure ${measure.id}`).toBe(false);
        measureIds.add(measure.id);
      }
      const filterIds = new Set<string>();
      for (const filter of dataset.filters) {
        expect(filterIds.has(filter.id), `duplicate filter ${filter.id}`).toBe(false);
        filterIds.add(filter.id);
        if (filter.defaultOperator !== undefined) {
          expect(filter.operators).toContain(filter.defaultOperator);
        }
      }
    }
  });

  it("(c) every requiresJoins reference resolves to a declared join id", () => {
    for (const dataset of DATASETS) {
      const joinIds = new Set(dataset.joins.map((j) => j.id));
      const check = (id: string | undefined, where: string) => {
        if (id === undefined) {
          return;
        }
        expect(joinIds.has(id), `${dataset.id} ${where} → unknown join '${id}'`).toBe(true);
      };
      for (const dimension of dataset.dimensions) {
        dimension.requiresJoins?.forEach((joinId) => check(joinId, `dimension ${dimension.id}`));
      }
      for (const measure of dataset.measures) {
        measure.requiresJoins?.forEach((joinId) => check(joinId, `measure ${measure.id}`));
      }
      for (const filter of dataset.filters) {
        filter.requiresJoins?.forEach((joinId) => check(joinId, `filter ${filter.id}`));
      }
    }
  });

  it("(d) every dataset declares an OA-06 budget (D-03)", () => {
    for (const dataset of DATASETS) {
      expect(dataset.budget.maxEstimatedCost).toBeGreaterThan(0);
      expect(dataset.budget.statementTimeoutMs).toBeGreaterThan(0);
    }
  });

  it("(e) bilingual labels on every surface (AR-first discipline)", () => {
    for (const dataset of DATASETS) {
      expect(dataset.title.ar.length).toBeGreaterThan(0);
      expect(dataset.title.en.length).toBeGreaterThan(0);
      for (const dimension of dataset.dimensions) {
        expect(dimension.label.ar.length).toBeGreaterThan(0);
        expect(dimension.label.en.length).toBeGreaterThan(0);
      }
      for (const measure of dataset.measures) {
        expect(measure.label.ar.length).toBeGreaterThan(0);
        expect(measure.label.en.length).toBeGreaterThan(0);
      }
      for (const filter of dataset.filters) {
        expect(filter.label.ar.length).toBeGreaterThan(0);
        expect(filter.label.en.length).toBeGreaterThan(0);
      }
    }
  });

  it("(f) the aging datasets pin the purpose accounts + open-only rows (the DATA-SLOT faithfulness)", () => {
    const ar = DATASETS.find((d) => d.id === "ar_aging");
    const ap = DATASETS.find((d) => d.id === "ap_aging");
    expect(ar?.scopeConditions.join(" ")).toContain("AR_CONTROL");
    expect(ar?.scopeConditions.join(" ")).toContain("'DEBIT'");
    expect(ap?.scopeConditions.join(" ")).toContain("AP_CONTROL");
    expect(ap?.scopeConditions.join(" ")).toContain("'CREDIT'");
    // The settled-lateral (the arOpenItemsAsOf shape) is the mandatory join.
    expect(ar?.joins.find((j) => j.id === "settled")?.mandatory).toBe(true);
    expect(ap?.joins.find((j) => j.id === "settled")?.mandatory).toBe(true);
    // The as-of filter is required on both (the aging as-of law).
    expect(ar?.filters.find((f) => f.id === "as_of")?.required).toBe(true);
    expect(ap?.filters.find((f) => f.id === "as_of")?.required).toBe(true);
  });

  it("(g) the POS dataset's channel pin is a scope condition, never a user filter", () => {
    const pos = DATASETS.find((d) => d.id === "pos_sales");
    expect(pos?.scopeConditions).toContain("i.channel = 'POS'");
  });
});

describe("PHASE-057 W-116 — the assembly engine (whitelist + binding)", () => {
  const baseQuery: BuilderQuery = {
    datasetId: "sales",
    dimensionIds: ["month", "branch"],
    measureIds: ["net_total", "invoice_count"],
    filters: [
      { filterId: "date_from", operator: "gte", values: ["2026-01-01"] },
      { filterId: "date_to", operator: "lte", values: ["2026-12-31"] },
    ],
    orderBy: [{ fieldId: "month", direction: "asc" }],
    limit: 500,
  };

  it("(a) assembles the parameterized statement with aliased columns", () => {
    const assembled = assembleQuery(baseQuery);
    expect(assembled.sql).toContain("FROM sales_invoices i");
    expect(assembled.sql).toContain("to_char(i.invoice_date, 'YYYY-MM') AS d_month");
    expect(assembled.sql).toContain("b.name AS d_branch");
    expect(assembled.sql).toContain("SUM(i.total_net)::text AS m_net_total");
    expect(assembled.sql).toContain("COUNT(*)::int AS m_invoice_count");
    expect(assembled.sql).toContain("JOIN branches b");
    // scopeConditions are always applied even when no user filter matches them
    expect(assembled.sql).toContain("WHERE");
    // values ride parameters — never literals
    expect(assembled.params).toEqual(["2026-01-01", "2026-12-31", 500]);
    expect(assembled.sql).toContain("(i.invoice_date) >= $1::date");
    expect(assembled.sql).toContain("(i.invoice_date) <= $2::date");
    expect(assembled.sql).toContain("LIMIT $3");
    expect(assembled.sql).toContain("GROUP BY d_month, d_branch");
    expect(assembled.sql).toContain("ORDER BY d_month ASC");
    expect(assembled.columns.map((c) => c.id)).toEqual([
      "month",
      "branch",
      "net_total",
      "invoice_count",
    ]);
    expect(assembled.columns.find((c) => c.id === "invoice_count")?.dataType).toBe("integer");
    expect(assembled.columns.find((c) => c.id === "net_total")?.dataType).toBe("text");
  });

  it("(b) adds ONLY the joins the chosen fields require", () => {
    const assembled = assembleQuery({
      ...baseQuery,
      dimensionIds: ["month"],
      measureIds: ["gross_total"],
    });
    expect(assembled.sql).not.toContain("JOIN branches b");
    expect(assembled.sql).not.toContain("JOIN partners p");
  });

  it("(c) rewrites the `$as_of` named token to the bound parameter (the aging law)", () => {
    const assembled = assembleQuery({
      datasetId: "ar_aging",
      dimensionIds: ["bucket", "customer"],
      measureIds: ["outstanding_total"],
      filters: [{ filterId: "as_of", operator: "lte", values: ["2026-12-07"] }],
      limit: 100,
    });
    // $as_of → $1: the bucket CASE recomputes per the bound as-of
    expect(assembled.sql).toContain("$1::date - COALESCE(CASE WHEN i.id IS NOT NULL THEN i.due_date WHEN cn.id IS NOT NULL THEN cn.note_date ELSE NULL END, s.entry_date)");
    // the mandatory settled-lateral + purpose pin are always in
    expect(assembled.sql).toContain("LEFT JOIN LATERAL");
    expect(assembled.sql).toContain("purpose_key = 'AR_CONTROL'");
    expect(assembled.params).toEqual(["2026-12-07", 100]);
  });

  it("(d) in / between operators bind multiple values; is_null binds none", () => {
    const inQuery = assembleQuery({
      datasetId: "sales",
      dimensionIds: ["status"],
      measureIds: ["net_total"],
      filters: [
        { filterId: "status", operator: "in", values: ["POSTED", "DRAFT"] },
      ],
      limit: 10,
    });
    expect(inQuery.sql).toContain("(i.status) IN ($1, $2)");
    expect(inQuery.params).toEqual(["POSTED", "DRAFT", 10]);

    const nullQuery = assembleQuery({
      datasetId: "sales_by_item",
      dimensionIds: ["item_category"],
      measureIds: ["net_total"],
      filters: [{ filterId: "item", operator: "is_null", values: [] }],
      limit: 10,
    });
    expect(nullQuery.sql).toContain("(l.item_id) IS NULL");
    expect(nullQuery.params).toEqual([10]);

    const betweenQuery = assembleQuery({
      datasetId: "sales",
      dimensionIds: ["month"],
      measureIds: ["net_total"],
      filters: [
        { filterId: "date_from", operator: "gte", values: ["2026-01-01"] },
        { filterId: "date_to", operator: "lte", values: ["2026-06-30"] },
      ],
      limit: 10,
    });
    expect(betweenQuery.sql).toContain("(i.invoice_date) >= $1::date");
    expect(betweenQuery.sql).toContain("(i.invoice_date) <= $2::date");
  });

  it("(e) validates the limit and the pick cardinality", () => {
    expect(() => assembleQuery({ ...baseQuery, limit: 0 })).toThrow(InvalidLimitError);
    expect(() => assembleQuery({ ...baseQuery, limit: 1001 })).toThrow(InvalidLimitError);
    expect(() => assembleQuery({ ...baseQuery, limit: 12.5 })).toThrow(InvalidLimitError);
    expect(() =>
      assembleQuery({ ...baseQuery, dimensionIds: [], measureIds: [] }),
    ).toThrow(EmptyQueryError);
    expect(() =>
      assembleQuery({ ...baseQuery, dimensionIds: ["month", "month"] }),
    ).toThrow(/Duplicate dimension pick/);
  });
});

describe("PHASE-057 W-116 — THE RAW-SQL BAN (the negative proofs, acceptance #1)", () => {
  const baseQuery: BuilderQuery = {
    datasetId: "sales",
    dimensionIds: ["month"],
    measureIds: ["net_total"],
    filters: [],
    limit: 100,
  };

  it("(a) unknown ids fail typed — there is no field that accepts SQL text", () => {
    expect(() => assembleQuery({ ...baseQuery, datasetId: "pg_catalog" })).toThrow(
      UnknownDatasetError,
    );
    expect(() =>
      assembleQuery({ ...baseQuery, dimensionIds: ["1; DROP TABLE sales_invoices"] }),
    ).toThrow(UnknownDimensionError);
    expect(() =>
      assembleQuery({ ...baseQuery, measureIds: ["net) FROM sales_invoices; --"] }),
    ).toThrow(UnknownMeasureError);
    expect(() =>
      assembleQuery({
        ...baseQuery,
        filters: [{ filterId: "1=1) OR true", operator: "eq", values: ["x"] }],
      }),
    ).toThrow(UnknownFilterError);
  });

  it("(b) an injection-shaped VALUE rides a parameter — it never reaches SQL text", () => {
    const assembled = assembleQuery({
      datasetId: "sales",
      dimensionIds: ["status"],
      measureIds: ["net_total"],
      filters: [
        {
          filterId: "status",
          operator: "eq",
          values: ["POSTED'; DROP TABLE sales_invoices; --"],
        },
      ],
      limit: 10,
    });
    expect(assembled.params).toContain("POSTED'; DROP TABLE sales_invoices; --");
    expect(assembled.sql).not.toContain("DROP TABLE");
    expect(assembled.sql).toContain("(i.status) = $1");
  });

  it("(c) disallowed operators and wrong value shapes fail typed", () => {
    expect(() =>
      assembleQuery({
        datasetId: "sales",
        dimensionIds: ["month"],
        measureIds: ["net_total"],
        filters: [{ filterId: "status", operator: "gt", values: ["POSTED"] }],
        limit: 10,
      }),
    ).toThrow(DisallowedOperatorError);
    expect(() =>
      assembleQuery({
        datasetId: "sales",
        dimensionIds: ["month"],
        measureIds: ["net_total"],
        filters: [{ filterId: "branch", operator: "eq", values: ["not-a-uuid"] }],
        limit: 10,
      }),
    ).toThrow(InvalidFilterValueError);
    expect(() =>
      assembleQuery({
        datasetId: "sales",
        dimensionIds: ["month"],
        measureIds: ["net_total"],
        filters: [{ filterId: "date_from", operator: "gte", values: ["01/01/2026"] }],
        limit: 10,
      }),
    ).toThrow(InvalidFilterValueError);
  });

  it("(d) required filters are enforced (the aging as-of law)", () => {
    expect(() =>
      assembleQuery({
        datasetId: "ar_aging",
        dimensionIds: ["bucket"],
        measureIds: ["outstanding_total"],
        filters: [],
        limit: 10,
      }),
    ).toThrow(MissingRequiredFilterError);
  });

  it("(e) a named-param token without its filter fails typed (never a NULL as-of)", () => {
    expect(() =>
      assembleQuery({
        datasetId: "ar_aging",
        dimensionIds: ["bucket"],
        measureIds: ["outstanding_total"],
        filters: [],
        limit: 10,
      }),
    ).toThrow(MissingRequiredFilterError);
  });

  it("(f) order fields must be chosen dimensions or measures", () => {
    expect(() =>
      assembleQuery({
        ...baseQuery,
        orderBy: [{ fieldId: "customer", direction: "desc" }],
      }),
    ).toThrow(UnknownOrderFieldError);
  });
});
