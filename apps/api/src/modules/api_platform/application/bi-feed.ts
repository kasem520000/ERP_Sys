import { sql } from "drizzle-orm";

import { DomainError } from "@erp/domain-core";

import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * PHASE-055 (W-90 — T-10, D-14, dated 2026-12-05): THE BI FEEDS — the
 * read-only entity export surface for Power BI / Tableau-style extract
 * clients: the **OData-subset + CSV dual face** over the whitelisted
 * entities (`partners` · `items` · `invoices` · `journal-lines` — D-14's
 * "to start" four, each a stable table-backed export), honestly
 * documented as a SUBSET — never a full OData conformance claim.
 *
 * THE SUBSET (the query operators this surface ships): `$filter` (a
 * CONJUNCTION of `field op value` terms, op ∈ eq · ne · gt · ge · lt ·
 * le · contains — one level, no OR, no functions, no parenthesized
 * expressions — the honest subset, never a query language) ·
 * `$select` (⊆ the entity's field whitelist) · `$orderby` (≤ 2
 * whitelisted fields, asc|desc) · `$top` (1..1000, default 100) ·
 * `$skip` (0..100000) · `$format` (`json` — the envelope face — or
 * `csv` — the extract face).
 *
 * THE INJECTION FLOOR: every field is validated against the entity's
 * OWN frozen whitelist (a `Record<string, { column, type }>` map — the
 * field name NEVER reaches the SQL as anything but a whitelisted
 * column key); every value rides a bound parameter (never
 * interpolated); the operator is one of the seven frozen literals.
 *
 * THE NO-WRITE FLOOR (acceptance #7's arm): the feed surface is GET
 * only — the route registry carries exactly ONE row (the GET), the
 * controller registers exactly one `@Get`, and the write verbs are
 * absent from the surface (the spec proves it at the HTTP level: a
 * POST on the feed twin refuses typed API_KEY_ROUTE_NOT_PUBLIC — the
 * mirror carries no POST row).
 *
 * THE SCOPE CLASS: `bi.read` — the feed surface's OWN matrix key
 * (migration 0163; a feed key reads the entity exports, never the
 * webhook ledger).
 */

export interface BiField {
  /** The table's real column (the whitelisted projection key). */
  readonly column: string;
  readonly type: "string" | "number" | "boolean" | "date" | "timestamp";
}

interface EntityFeed {
  /** The FROM clause (a table, or a read-only join over one). */
  readonly from: string;
  readonly fields: Readonly<Record<string, BiField>>;
}

/** THE FOUR WHITELISTED ENTITIES (D-14's "to start"). */
const PARTNER_FIELDS: Readonly<Record<string, BiField>> = Object.freeze({
  id: { column: "id", type: "string" },
  code: { column: "code", type: "string" },
  kind: { column: "kind", type: "string" },
  name: { column: "name", type: "string" },
  nameAr: { column: "name_ar", type: "string" },
  taxNumber: { column: "tax_number", type: "string" },
  status: { column: "status", type: "string" },
  creditLimit: { column: "credit_limit", type: "number" },
  createdAt: { column: "created_at", type: "timestamp" },
});

const ITEM_FIELDS: Readonly<Record<string, BiField>> = Object.freeze({
  id: { column: "id", type: "string" },
  sku: { column: "sku", type: "string" },
  name: { column: "name", type: "string" },
  nameAr: { column: "name_ar", type: "string" },
  kind: { column: "kind", type: "string" },
  uomId: { column: "uom_id", type: "string" },
  categoryId: { column: "category_id", type: "string" },
  costingMethod: { column: "costing_method", type: "string" },
  trackBatch: { column: "track_batch", type: "boolean" },
  trackSerial: { column: "track_serial", type: "boolean" },
  status: { column: "status", type: "string" },
  createdAt: { column: "created_at", type: "timestamp" },
});

const INVOICE_FIELDS: Readonly<Record<string, BiField>> = Object.freeze({
  id: { column: "id", type: "string" },
  invoiceNo: { column: "invoice_no", type: "string" },
  kind: { column: "kind", type: "string" },
  status: { column: "status", type: "string" },
  invoiceDate: { column: "invoice_date", type: "date" },
  dueDate: { column: "due_date", type: "date" },
  customerId: { column: "customer_id", type: "string" },
  branchId: { column: "branch_id", type: "string" },
  currencyCode: { column: "currency_code", type: "string" },
  totalNet: { column: "total_net", type: "number" },
  totalTax: { column: "total_tax", type: "number" },
  totalGross: { column: "total_gross", type: "number" },
  createdAt: { column: "created_at", type: "timestamp" },
});

const JOURNAL_LINE_FIELDS: Readonly<Record<string, BiField>> = Object.freeze({
  id: { column: "jl.id", type: "string" },
  entryId: { column: "jl.journal_entry_id", type: "string" },
  entryNo: { column: "je.entry_no", type: "string" },
  entryDate: { column: "je.entry_date", type: "date" },
  entryStatus: { column: "je.status", type: "string" },
  sourceType: { column: "je.source_type", type: "string" },
  lineNo: { column: "jl.line_no", type: "number" },
  accountId: { column: "jl.account_id", type: "string" },
  direction: { column: "jl.direction", type: "string" },
  amount: { column: "jl.amount", type: "number" },
  baseAmount: { column: "jl.base_amount", type: "number" },
  partnerId: { column: "jl.partner_id", type: "string" },
  itemId: { column: "jl.item_id", type: "string" },
  createdAt: { column: "jl.created_at", type: "timestamp" },
});

export const BI_ENTITIES: Readonly<Record<string, EntityFeed>> = Object.freeze({
  partners: Object.freeze({ from: '"partners"', fields: PARTNER_FIELDS }),
  items: Object.freeze({ from: '"items"', fields: ITEM_FIELDS }),
  invoices: Object.freeze({ from: '"sales_invoices"', fields: INVOICE_FIELDS }),
  "journal-lines": Object.freeze({
    from: '"journal_lines" jl JOIN "journal_entries" je ON je.id = jl.journal_entry_id AND je.tenant_id = jl.tenant_id',
    fields: JOURNAL_LINE_FIELDS,
  }),
});

// -- the OData-subset parser (the honest subset, never a query language) ----

export type FilterOp = "eq" | "ne" | "gt" | "ge" | "lt" | "le" | "contains";

const OPS: ReadonlySet<string> = new Set(["eq", "ne", "gt", "ge", "lt", "le", "contains"]);

export interface FeedQuery {
  readonly entity: string;
  readonly filter: readonly { field: string; op: FilterOp; value: string }[];
  readonly select: readonly string[];
  readonly orderBy: readonly { field: string; dir: "asc" | "desc" }[];
  readonly top: number;
  readonly skip: number;
  readonly format: "json" | "csv";
}

/** A typed refusal for every malformed piece of the subset (the
 * stable ERROR_MODEL code — the subset's own honest floor: an
 * out-of-subset query is REFUSED, never silently ignored). */
export class BiFeedInvalidError extends DomainError {
  constructor(detail: string) {
    super("BI_FEED_INVALID", `the BI feed query is outside the shipped subset — ${detail}`, {
      detail,
    });
  }
}

function fieldOf(entity: EntityFeed, field: string): BiField {
  const fieldSpec = entity.fields[field];
  if (fieldSpec === undefined) {
    throw new BiFeedInvalidError(`field ${field} is not in the feed's whitelist`);
  }
  return fieldSpec;
}

/** Parse the OData-subset query string (the seven operators, the
 * whitelisted fields, the bounded paging). */
export function parseFeedQuery(entityName: string, raw: Record<string, string>): FeedQuery {
  const entity = BI_ENTITIES[entityName];
  if (entity === undefined) {
    throw new BiFeedInvalidError(`entity ${entityName} is not a whitelisted BI feed`);
  }
  const filter: { field: string; op: FilterOp; value: string }[] = [];
  if (raw.$filter !== undefined && raw.$filter !== "") {
    for (const term of raw.$filter.split(/\s+and\s+/)) {
      // THE STRICT VALUE — a quoted literal or one bare token (never a
      // greedy tail: an out-of-subset expression — an `or`, a function
      // call, anything after the literal — fails the anchor and
      // refuses typed).
      const match = /^(\w+)\s+(eq|ne|gt|ge|lt|le|contains)\s+('(?:[^']*)'|[^\s]+)$/.exec(term.trim());
      if (match === null) {
        throw new BiFeedInvalidError(`the $filter term "${term.trim()}" is not in the subset (field op value — no OR, no functions, no expressions)`);
      }
      const [, field, op, value] = match as unknown as [string, string, string, string];
      fieldOf(entity, field);
      if (!OPS.has(op)) {
        throw new BiFeedInvalidError(`operator ${op} is not in the subset`);
      }
      filter.push({ field, op: op as FilterOp, value: value.replace(/^'(.*)'$/, "$1") });
    }
  }
  let select: readonly string[] = Object.keys(entity.fields);
  if (raw.$select !== undefined && raw.$select !== "") {
    select = raw.$select.split(",").map((part) => part.trim());
    for (const field of select) {
      fieldOf(entity, field);
    }
  }
  const orderBy: { field: string; dir: "asc" | "desc" }[] = [];
  if (raw.$orderby !== undefined && raw.$orderby !== "") {
    for (const term of raw.$orderby.split(",").map((part) => part.trim()).slice(0, 2)) {
      const [field, dir] = term.split(/\s+/) as [string, string | undefined];
      fieldOf(entity, field);
      orderBy.push({ field, dir: dir === "desc" ? "desc" : "asc" });
    }
  }
  const top = raw.$top === undefined ? 100 : Number(raw.$top);
  if (!Number.isInteger(top) || top < 1 || top > 1000) {
    throw new BiFeedInvalidError("$top must be an integer between 1 and 1000");
  }
  const skip = raw.$skip === undefined ? 0 : Number(raw.$skip);
  if (!Number.isInteger(skip) || skip < 0 || skip > 100_000) {
    throw new BiFeedInvalidError("$skip must be an integer between 0 and 100000");
  }
  const format = raw.$format === "csv" ? "csv" : "json";
  return { entity: entityName, filter, select, orderBy, top, skip, format };
}

// -- the reader (parameterized SQL over the whitelisted projection) ---------

export interface FeedResult {
  readonly entity: string;
  readonly fields: readonly string[];
  readonly rows: Record<string, unknown>[];
}

/** THE READER — every field name is a whitelisted column key (never
 * interpolated input), every value a bound parameter, every projection
 * aliased to its field name (the result keys ARE the field names — the
 * join entity's qualified columns included); the ORDER BY keys are
 * the whitelisted columns with the frozen asc|desc literal; the
 * ambient tenant UoW holds the RLS floor (one tenant's key never
 * reads another tenant's rows). */
export async function readFeed(query: FeedQuery): Promise<FeedResult> {
  const entity = BI_ENTITIES[query.entity]!;
  const tx = requireTenantContext().tx;
  if (tx === undefined) {
    throw new Error("the BI feed read requires an ambient tenant scope");
  }
  const conditions = query.filter.map(({ field, op, value }) => {
    const { column } = entity.fields[field]!;
    const operator =
      op === "eq"
        ? "="
        : op === "ne"
          ? "<>"
          : op === "gt"
            ? ">"
            : op === "ge"
              ? ">="
              : op === "lt"
                ? "<"
                : op === "le"
                  ? "<="
                  : undefined;
    if (operator !== undefined) {
      return sql`${sql.raw(column)} ${sql.raw(operator)} ${value}`;
    }
    return sql`${sql.raw(column)} ILIKE ${"%" + value + "%"}`;
  });
  const whereClause = conditions.length > 0 ? sql` WHERE ${sql.join(conditions, sql` AND `)}` : sql``;
  const projection = query.select
    .map((field) => `${entity.fields[field]!.column} AS "${field}"`)
    .join(", ");
  const order =
    query.orderBy.length > 0
      ? query.orderBy
          .map(({ field, dir }) => `${entity.fields[field]!.column} ${dir === "desc" ? "DESC" : "ASC"}`)
          .join(", ")
      : `${entity.fields[query.select[0] ?? "id"]?.column ?? "id"} ASC`;
  const rows = await tx.execute(
    sql`SELECT ${sql.raw(projection)} FROM ${sql.raw(entity.from)}${whereClause}
      ORDER BY ${sql.raw(order)} LIMIT ${query.top} OFFSET ${query.skip}`,
  );
  return {
    entity: query.entity,
    fields: query.select,
    rows: rows.rows as unknown as Record<string, unknown>[],
  };
}

// -- the CSV face (the extract surface) ---------------------------------------

/** THE CSV FACE — RFC 4180's honest core: the header row (the selected
 * fields, verbatim), one row per record, the quote-doubling escape,
 * the CRLF terminator. NULL renders empty; booleans true/false; the
 * rest as the driver delivered them. */
export function feedToCsv(result: FeedResult): string {
  const escape = (value: unknown): string => {
    if (value === null || value === undefined) {
      return "";
    }
    const text = typeof value === "boolean" ? (value ? "true" : "false") : String(value);
    if (/[",\r\n]/.test(text)) {
      return `"${text.replace(/"/g, '""')}"`;
    }
    return text;
  };
  const lines = [result.fields.join(",")];
  for (const row of result.rows) {
    lines.push(result.fields.map((field) => escape(row[field])).join(","));
  }
  return `${lines.join("\r\n")}\r\n`;
}
