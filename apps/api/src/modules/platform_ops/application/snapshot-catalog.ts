/**
 * PHASE-059 (W-154 — T-02, CR-29/H-19, dated 2026-12-09): THE SNAPSHOT
 * CATALOG — the DOCUMENTED ENTITY LIST (the D-02 settled reading's own
 * substrate: "the snapshot format: the documented per-entity JSON bundle
 * (the T-03 export substrate shared), entity-scoped or full").
 *
 * THE CATALOG IS THE CONTRACT (D-03's letter): "full" means the FULL
 * CATALOG (every documented class), never an undocumented claim; the
 * entity-scoped kind carries a dependency-closed SUBSET of these same
 * classes. The documented field maps — every class's wire shape, the
 * money axes, the dependency edges, the deliberately-out classes — live
 * at docs/operations/DATA_EXPORT_SCHEMA.md, and the version the bundle
 * carries is pinned there (SCHEMA_MANIFEST_VERSION — a bump is a
 * DOCUMENTED schema change, never a silent drift).
 *
 * THE FK-CLOSURE LAW: every class's in-tenant foreign keys resolve
 * WITHIN the catalog (dependency order below) or to GLOBAL registers
 * (tenants · users · currencies · jurisdictions — present in every
 * target database). This is what makes the restore path honest: a
 * bundle re-grafts onto a fresh tenant with FRESH uuidv7 ids and every
 * composite (id, tenant_id) FK edge translated consistently (the
 * global-PK law: two tenants can never share an id in one database) —
 * the catalog was derived from the live FK graph (the migration
 * scan), not from a wish list.
 *
 * THE SELF-REFERENCE CLASSES (item_categories.parent_id ·
 * cost_centers.parent_id · accounts.parent_id · journal_entries'
 * reversal pair) restore in id order: uuidv7 ids are time-ordered, so
 * a parent/original row always precedes its child/reversal (an
 * application-law invariant — a cross-process clock skew fails LOUDLY
 * on the FK, never silently).
 *
 * THE INV-042 LAW CARRIED: the catalog contains ZERO hard-delete
 * actions — the snapshot READS rows and the restore INSERTS rows;
 * the append-only guards (UPDATE/DELETE triggers) never fire.
 *
 * WHAT v1 DELIBERATELY LEAVES OUT (the honest disclosure, documented
 * with reasons in DATA_EXPORT_SCHEMA.md §scope): the operational
 * document planes (sales/purchasing/inventory movements/treasury/
 * payroll…), the derived stock/balance read-models rebuilt by their
 * owning jobs, the security planes (sessions, password hashes, sealed
 * credentials — never exportable), and the platform-scoped registers.
 * Later manifest versions extend coverage class-by-class with their
 * own FK closures — each bump is dated in the doc, never assumed.
 */

/** The bundle format discriminator (the restore path pins on it). */
export const SNAPSHOT_FORMAT = "erp.snapshot/1";

/** The documented schema-manifest version the v1 bundle carries. */
export const SCHEMA_MANIFEST_VERSION = 1;

/** One documented entity class of the snapshot catalog. */
export interface SnapshotClass {
  /** The class key (the bundle's `classes[].key` + scope_classes values). */
  readonly key: string;
  /** The table the class exports (a compile-time constant — never caller input). */
  readonly table: string;
  /**
   * The class's in-catalog dependency edges (FK closure): every edge
   * must appear EARLIER in the catalog order (restore order) and inside
   * any entity-scoped selection that includes this class.
   */
  readonly deps: readonly string[];
  /**
   * The money axes (the row/sum parity columns of the recorded drill):
   * every axis is a numeric column summed as exact wire text on both
   * sides of the drill and compared verbatim.
   */
  readonly sumAxes: readonly string[];
}

/**
 * THE TWENTY-ONE CLASSES of manifest v1 — dependency-ordered (the
 * restore order; the export order; the bundle order — all three the
 * same, deterministic by construction).
 */
export const SNAPSHOT_CATALOG: readonly SnapshotClass[] = [
  { key: "uoms", table: "uoms", deps: [], sumAxes: [] },
  { key: "credit_terms", table: "credit_terms", deps: [], sumAxes: [] },
  {
    key: "price_lists",
    table: "price_lists",
    deps: [],
    sumAxes: [],
  },
  { key: "tax_codes", table: "tax_codes", deps: [], sumAxes: [] },
  { key: "tenant_settings", table: "tenant_settings", deps: [], sumAxes: [] },
  { key: "branches", table: "branches", deps: ["price_lists"], sumAxes: [] },
  { key: "uom_conversions", table: "uom_conversions", deps: ["uoms"], sumAxes: ["factor"] },
  {
    key: "item_categories",
    table: "item_categories",
    deps: ["tax_codes"],
    sumAxes: [],
  },
  {
    key: "items",
    table: "items",
    deps: ["uoms", "item_categories", "tax_codes"],
    sumAxes: ["base_price", "reorder_level", "reorder_qty"],
  },
  { key: "barcodes", table: "barcodes", deps: ["items", "uoms"], sumAxes: [] },
  {
    key: "price_list_items",
    table: "price_list_items",
    deps: ["price_lists", "items", "uoms"],
    sumAxes: ["unit_price"],
  },
  {
    key: "partners",
    table: "partners",
    deps: ["credit_terms", "price_lists"],
    sumAxes: ["credit_limit"],
  },
  { key: "partner_contacts", table: "partner_contacts", deps: ["partners"], sumAxes: [] },
  {
    key: "partner_addresses",
    table: "partner_addresses",
    deps: ["partners"],
    sumAxes: [],
  },
  { key: "fiscal_years", table: "fiscal_years", deps: [], sumAxes: [] },
  { key: "fiscal_periods", table: "fiscal_periods", deps: ["fiscal_years"], sumAxes: [] },
  { key: "cost_centers", table: "cost_centers", deps: [], sumAxes: [] },
  { key: "accounts", table: "accounts", deps: [], sumAxes: [] },
  {
    key: "journal_entries",
    table: "journal_entries",
    deps: ["fiscal_periods"],
    sumAxes: [],
  },
  {
    key: "journal_lines",
    table: "journal_lines",
    deps: ["journal_entries", "accounts", "partners", "items", "cost_centers"],
    sumAxes: ["amount", "base_amount"],
  },
  {
    key: "partner_subledger_entries",
    table: "partner_subledger_entries",
    deps: ["partners", "journal_entries", "journal_lines"],
    sumAxes: ["amount", "base_amount"],
  },
];

/** The catalog keyed by class key (the scope-validation lookups). */
const CATALOG_BY_KEY: ReadonlyMap<string, SnapshotClass> = new Map(
  SNAPSHOT_CATALOG.map((entry) => [entry.key, entry]),
);

/** A catalog class by key; undefined when the key is not documented. */
export function snapshotClass(key: string): SnapshotClass | undefined {
  return CATALOG_BY_KEY.get(key);
}

/** The class keys in catalog order (the canonical traversal). */
export function snapshotClassKeys(): readonly string[] {
  return SNAPSHOT_CATALOG.map((entry) => entry.key);
}

/**
 * THE FULL-ORDER SELECTION: every catalog key (kind = FULL rides this —
 * a fresh frozen array so callers can never mutate the catalog).
 */
export function fullScopeKeys(): readonly string[] {
  return snapshotClassKeys();
}

/**
 * THE DEPENDENCY-CLOSURE SELECTION (the entity-scoped law, D-02): a
 * scope is legal when (a) every key is a documented class and (b) every
 * in-catalog dependency of every member is itself a member. Returns the
 * ordered selection (catalog order) on success; the TYPED refusals
 * (BackupClassUnknownError · BackupScopeNotClosedError) are thrown by
 * the caller domain — this helper stays pure so both the service and
 * the DB spec can drive the same law.
 *
 * The closure requirement is the honest shape: a scoped bundle whose
 * rows reference classes outside the scope would break the composite
 * FKs on restore — the validation refuses it UP FRONT, naming the
 * missing edges, instead of failing mid-restore.
 */
export function closedScopeKeys(scope: readonly string[]): readonly string[] {
  for (const key of scope) {
    if (!CATALOG_BY_KEY.has(key)) {
      return [];
    }
  }
  const members = new Set(scope);
  return SNAPSHOT_CATALOG.filter((entry) => members.has(entry.key)).map(
    (entry) => entry.key,
  );
}

/** The in-catalog dependency edges missing from a candidate scope
 * (the closure gap — empty when the scope is closed). */
export function scopeClosureGap(scope: readonly string[]): readonly string[] {
  const members = new Set(scope);
  const missing = new Set<string>();
  for (const key of members) {
    const entry = CATALOG_BY_KEY.get(key);
    if (entry === undefined) {
      continue;
    }
    for (const dep of entry.deps) {
      if (!members.has(dep)) {
        missing.add(dep);
      }
    }
  }
  return [...missing];
}

/** Every class key is unique and the deps are forward-closed (the
 * catalog's own self-check — a violation is a programming error, loud
 * at module load; the DB spec re-asserts it against the live FK graph). */
for (const [index, entry] of SNAPSHOT_CATALOG.entries()) {
  for (const dep of entry.deps) {
    const depIndex = SNAPSHOT_CATALOG.findIndex((candidate) => candidate.key === dep);
    if (depIndex === -1 || depIndex >= index) {
      throw new Error(
        `snapshot catalog order violation: '${entry.key}' depends on '${dep}' ` +
          `(index ${depIndex}) which does not precede it (index ${index})`,
      );
    }
  }
}
