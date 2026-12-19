/**
 * PHASE-066 (W-289 — T-04, CR-42, L2-03/IFRS 5 + L2-04/IAS 40) — the
 * asset-extensions store: the ONLY ifrs-plane reader/writer of the 0250
 * §4 additive column family on the EXISTING 0037 assets register (the
 * stores-before pattern; every query rides the ambient tenant UoW —
 * RLS preserved by construction, the grants.store precedent verbatim).
 * The register row itself is NEVER re-shaped here: the G-21 economic
 * columns (cost, accumulated, category) stay the fixed-assets family's
 * own frozen substrate — this store surfaces the HFS status/checklist/
 * costs columns and the IP class/model flag ONLY, and every guarded
 * UPDATE carries the ladder in its WHERE clause (the typed refusal at
 * the service, the 0250 CHECKs the final belt).
 *
 * THE SANCTIONED READ-ONLY PROBES (the grants store's own law — the
 * cross-module read pattern): the BR-112 reversal cap derives its
 * remaining write-down balance from THE POSTING ENGINE'S OWN JOURNALS
 * (the journal_entries/journal_lines reads keyed on the asset_hfs
 * source keys, never a second posting ledger, never a write); the IP
 * disclosure pack's rental-income leg reads the RENTAL_INCOME purpose
 * account's posted lines (the 0255 template marker — the engine's own
 * journals), and its transfers leg reads the append-only audit trail's
 * own election events (never a second event source).
 */
import { sql } from "drizzle-orm";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("ifrs asset-extensions store access requires an ambient tenant scope");
  }
  return context.tx;
}

/** The IFRS 5 held-for-sale status (0250 §4's CHECK vocabulary:
 * HELD_FOR_SALE when the criteria checklist completes the
 * classification, WITHDRAWN when they cease to be met; NULL = never
 * classified). */
export type HfsStatus = "HELD_FOR_SALE" | "WITHDRAWN";

/** The IAS 40 model election (0250 §4's CHECK vocabulary). */
export type IpModel = "fair_value" | "cost";

/** One IFRS 5 criterion row (the standard's own criteria as the typed
 * checklist — the closed vocabulary lives at the service floor; the
 * jsonb column stores exactly this shape). */
export interface HfsCriterionItem {
  code: string;
  met: boolean;
}

/** The criteria jsonb's own shape (0250 §4's DEFAULT '{}'::jsonb). */
export interface HfsCriteria {
  items: readonly HfsCriterionItem[];
}

/** The ifrs-plane asset projection (the extension columns + the
 * register's own identity — the fixed-assets family's AssetRow stays
 * the register's full read model, imported by the service for the
 * carrying figures). */
export interface AssetExtensionRow {
  id: string;
  code: string;
  name: string;
  nameAr: string;
  status: string;
  /** Canonical numeric string (numeric(19,4) — never a JS float). */
  cost: string;
  hfsStatus: HfsStatus | null;
  hfsCriteria: HfsCriteria | null;
  /** Canonical numeric string or null (never classified). */
  hfsCostsToSell: string | null;
  hfsClassifiedAt: string | null;
  hfsRemeasuredAt: string | null;
  isInvestmentProperty: boolean;
  ipModel: IpModel | null;
}

const EXTENSION_COLUMNS = sql`id, code, name, name_ar AS "nameAr", status,
  cost::text AS "cost", hfs_status AS "hfsStatus", hfs_criteria AS "hfsCriteria",
  hfs_costs_to_sell::text AS "hfsCostsToSell",
  hfs_classified_at::text AS "hfsClassifiedAt",
  hfs_remeasured_at::text AS "hfsRemeasuredAt",
  is_investment_property AS "isInvestmentProperty", ip_model AS "ipModel"`;

/** The ifrs-plane asset read (A7 parity: a foreign id renders the same
 * not-found as an unknown one under RLS). */
export async function findAssetExtension(assetId: string): Promise<AssetExtensionRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${EXTENSION_COLUMNS} FROM assets WHERE id = ${assetId} LIMIT 1
  `);
  return (rows.rows as unknown as AssetExtensionRow[])[0];
}

/** The tenant's held-for-sale fleet (the IFRS 5 board — the HFS board
 * probe 0250 §4's own listing; both the live classifications and the
 * withdrawn history, newest classification first). */
export async function listHfsAssets(): Promise<AssetExtensionRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${EXTENSION_COLUMNS} FROM assets
    WHERE hfs_status IS NOT NULL
    ORDER BY hfs_classified_at DESC, code
  `);
  return rows.rows as unknown as AssetExtensionRow[];
}

/** The tenant's investment-property fleet (the IAS 40 board — the IP
 * board probe 0250 §4's own listing). */
export async function listIpAssets(): Promise<AssetExtensionRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${EXTENSION_COLUMNS} FROM assets
    WHERE is_investment_property
    ORDER BY code
  `);
  return rows.rows as unknown as AssetExtensionRow[];
}

/**
 * THE CLASSIFICATION ACT's guarded move (NULL → HELD_FOR_SALE, the
 * live-register floor in the WHERE: a DISPOSED/WRITTEN_OFF asset never
 * classifies — INV-023's terminal states; the service surfaces the
 * typed ladder refusal when no row comes back).
 */
export async function classifyAssetHfs(input: {
  assetId: string;
  criteria: HfsCriteria;
  costsToSell: string;
}): Promise<AssetExtensionRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE assets SET
      hfs_status = 'HELD_FOR_SALE',
      hfs_criteria = ${JSON.stringify(input.criteria)}::jsonb,
      hfs_costs_to_sell = ${input.costsToSell},
      hfs_classified_at = now(),
      hfs_remeasured_at = NULL,
      updated_at = now(), version = version + 1
    WHERE id = ${input.assetId}
      AND hfs_status IS NULL
      AND status IN ('ACTIVE', 'FULLY_DEPRECIATED')
    RETURNING ${EXTENSION_COLUMNS}
  `);
  return (rows.rows as unknown as AssetExtensionRow[])[0];
}

/** THE REMEASUREMENT STAMP (the write-down/reversal posting acts' own
 * record on the row — hfs_remeasured_at; the guarded WHERE keeps the
 * ladder). */
export async function touchAssetHfsRemeasured(assetId: string): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE assets SET hfs_remeasured_at = now(), updated_at = now(), version = version + 1
    WHERE id = ${assetId} AND hfs_status = 'HELD_FOR_SALE'
  `);
}

/** The remeasurement act's costs-to-sell refresh (selling costs change
 * with the market — the FVLCTS input's own companion column). */
export async function updateAssetHfsCostsToSell(
  assetId: string,
  costsToSell: string,
): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE assets SET hfs_costs_to_sell = ${costsToSell}, updated_at = now(), version = version + 1
    WHERE id = ${assetId} AND hfs_status = 'HELD_FOR_SALE'
  `);
}

/**
 * THE DECLASSIFICATION ACT's guarded move (HELD_FOR_SALE → WITHDRAWN —
 * the criteria failed, the asset returns to held-and-used; the
 * WITHDRAWN terminal never re-classifies through this store by
 * construction — the WHERE clause is the ladder's own floor).
 */
export async function declassifyAssetHfs(assetId: string): Promise<AssetExtensionRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE assets SET
      hfs_status = 'WITHDRAWN',
      updated_at = now(), version = version + 1
    WHERE id = ${assetId} AND hfs_status = 'HELD_FOR_SALE'
    RETURNING ${EXTENSION_COLUMNS}
  `);
  return (rows.rows as unknown as AssetExtensionRow[])[0];
}

/**
 * THE IP ELECTION ACT's guarded move (not-yet-IP → the class flag +
 * the per-property model): a second election on an already-elected
 * property never reaches an UPDATE (the WHERE clause holds the floor —
 * the service surfaces the typed IAS 40.30 re-election refusal).
 */
export async function electAssetIpModel(input: {
  assetId: string;
  model: IpModel;
}): Promise<AssetExtensionRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE assets SET
      is_investment_property = true,
      ip_model = ${input.model},
      updated_at = now(), version = version + 1
    WHERE id = ${input.assetId} AND is_investment_property = false
    RETURNING ${EXTENSION_COLUMNS}
  `);
  return (rows.rows as unknown as AssetExtensionRow[])[0];
}

// ---------------------------------------------------------------------------
// The sanctioned read-only probes (the posting engine's OWN journals +
// the append-only audit trail — the trade.store nextLcFeeSequence
// precedent; keyed on the asset_hfs source keys, never a second posting
// ledger, never a write).
// ---------------------------------------------------------------------------

/**
 * THE BR-112 CAP PROBE: the remaining write-down balance — Σ (credits −
 * debits) on the HFS_VALUATION_ADJUSTMENT account over the asset's
 * asset_hfs-source journals (the write-downs credit the contra-asset,
 * the capped reversals debit it; the engine's own journals, "0.0000"
 * when nothing posted). The adjustment account id is the caller's own
 * findActivePurpose resolution (the posting legs themselves resolved
 * through the same purpose).
 */
export async function hfsNetWriteDown(
  assetId: string,
  adjustmentAccountId: string,
): Promise<string> {
  const rows = await tenantTx().execute<{ total: string }>(sql`
    SELECT COALESCE(SUM(CASE WHEN l.direction = 'CREDIT' THEN l.base_amount ELSE -l.base_amount END), 0)::text AS "total"
    FROM journal_entries e
    JOIN journal_lines l ON l.journal_entry_id = e.id AND l.tenant_id = e.tenant_id
    WHERE e.tenant_id = erp.current_tenant_id()
      AND e.source_type = 'asset_hfs' AND e.source_id = ${assetId}
      AND l.account_id = ${adjustmentAccountId}
  `);
  return (rows.rows as unknown as { total: string }[])[0]!.total;
}

/**
 * THE SEQ PROBE: the count of the asset's posted HFS acts (the
 * write-downs + the reversals) — the next act's own INV-013 seq (the
 * fee_{seq} house precedent; every act its own single-use source key).
 */
export async function countPostedHfsActs(assetId: string): Promise<number> {
  const rows = await tenantTx().execute<{ count: string }>(sql`
    SELECT COUNT(*)::text AS "count"
    FROM journal_entries
    WHERE tenant_id = erp.current_tenant_id()
      AND source_type = 'asset_hfs' AND source_id = ${assetId}
      AND (operation LIKE 'remeasure_%' OR operation LIKE 'reverse_%')
  `);
  return Number.parseInt((rows.rows as unknown as { count: string }[])[0]!.count, 10);
}

/**
 * THE RENTAL-INCOME PROBE (the IAS 40.75(d) disclosure pack's own leg):
 * Σ (credits − debits) on the RENTAL_INCOME purpose account's posted
 * lines over the disclosure window (credit-normal presentation — the
 * engine's own journals, never a second rental ledger). Returns the
 * mapped marker honestly: an unmapped purpose renders mapped=false +
 * zero (the fail-closed disclosure, never a guessed account).
 */
export async function rentalIncomeTotal(input: {
  fromDate: string;
  toDate: string;
}): Promise<{ mapped: boolean; total: string }> {
  const rows = await tenantTx().execute<{ mapped: boolean; total: string }>(sql`
    SELECT
      (a.id IS NOT NULL) AS mapped,
      COALESCE(SUM(
        CASE WHEN e.id IS NOT NULL THEN
          CASE WHEN l.direction = 'CREDIT' THEN l.base_amount ELSE -l.base_amount END
        ELSE 0 END), 0)::text AS "total"
    FROM account_purposes p
    LEFT JOIN accounts a ON a.id = p.account_id
    LEFT JOIN journal_lines l ON l.account_id = p.account_id
    LEFT JOIN journal_entries e ON e.id = l.journal_entry_id
      AND e.entry_date >= ${input.fromDate} AND e.entry_date <= ${input.toDate}
    WHERE p.purpose_key = 'RENTAL_INCOME' AND p.active_to IS NULL
    GROUP BY a.id
    LIMIT 1
  `);
  const row = (rows.rows as unknown as { mapped: boolean; total: string }[])[0];
  if (row === undefined) {
    return { mapped: false, total: "0.0000" };
  }
  return { mapped: row.mapped, total: row.total };
}

/** One transfers-in row (the audit trail's own election event — the
 * append-only history is the event source, never a second register). */
export interface IpTransferInRow {
  assetId: string;
  assetCode: string;
  assetName: string;
  model: string;
  at: string;
}

/**
 * THE TRANSFERS-IN PROBE (the IAS 40 disclosure pack's own leg): the
 * properties that entered the investment-property class inside the
 * window (the election act's own audit events — the only writer of the
 * class flag today; the append-only audit trail, read-only).
 */
export async function ipTransfersIn(input: {
  fromDate: string;
  toDate: string;
}): Promise<IpTransferInRow[]> {
  // W-289 REPAIR (the DB spec's L5/L7 Failed query): the append-only
  // audit trail's own timestamp column is `at` (0001 §audit_events —
  // there is NO created_at on that register; the LEFT JOIN's assets
  // alias was the parser's only nearby suggestion). The probe reads the
  // election events' own `at` — the fixture-window bounds ride the
  // same day-inclusive shape (>= fromDate · < toDate + 1 day), and the
  // code tiebreak keeps the order deterministic when two elections
  // share a timestamp.
  const rows = await tenantTx().execute(sql`
    SELECT e.entity_id AS "assetId", a.code AS "assetCode", a.name AS "assetName",
           (e.after ->> 'model') AS model, e.at::text AS "at"
    FROM audit_events e
    LEFT JOIN assets a ON a.id = e.entity_id
    WHERE e.tenant_id = erp.current_tenant_id()
      AND e.action = 'ifrs.ip_model_elected'
      AND e.at >= ${input.fromDate}::timestamptz
      AND e.at < (${input.toDate}::timestamptz + interval '1 day')
    ORDER BY e.at, a.code
  `);
  return rows.rows as unknown as IpTransferInRow[];
}
