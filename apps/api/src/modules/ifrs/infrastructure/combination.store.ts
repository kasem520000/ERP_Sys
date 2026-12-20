/**
 * PHASE-067 (W-303 — T-02, CR-43, L2-06/IFRS 3) — the combination store:
 * the ONLY reader/writer of the 0260 business_combinations register + the
 * 0260 ppa_allocations append-only worksheet ledger (the stores-before
 * pattern; every query rides the ambient tenant UoW — RLS preserved by
 * construction, the related-party.store precedent verbatim).
 *
 * THE SANCTIONED READ-ONLY PROBE (the islamic-finance store's cross-module
 * read law): the parties' existence probe reads the 034 machinery's OWN
 * group_entities register — the acquirer/acquiree are its members via the
 * composite (id, tenant_id) FKs; the probe is read-only, never a second
 * group register.
 *
 * THE D-03 REGISTER + LEDGER LAWS at the store floor:
 * - the combination register carries RETIRED as a terminal UPDATE — this
 *   store exposes NO delete function by construction; every status move
 *   is a guarded UPDATE (the WHERE clause is the ladder's own floor);
 * - the PPA ledger is APPEND-ONLY — INSERT + SELECT only, NO update
 *   function, NO delete function (the 0260 grants floor: UPDATE/DELETE
 *   grant-denied outright); corrections are REVERSAL rows referencing
 *   the negated line, never edits;
 * - the net identifiable assets are a SUM over the ledger (foldPpaTotals
 *   — SQL's own SUM over the live ORIGINAL lines), never a mutated
 *   column.
 */
import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("ifrs combination store access requires an ambient tenant scope");
  }
  return context.tx;
}

/** The register's status ladder (0260 §1's CHECK vocabulary; COMPLETED is
 * the W-304 posting engine's own flip, RETIRED the terminal). */
export type CombinationStatus = "DRAFT" | "APPROVED" | "COMPLETED" | "RETIRED";

/** The IFRS 3.32 contingent-consideration classification ladder (the
 * equity class NEVER remeasured after acquisition — the liability class
 * remeasures at W-305; 0260 §1's CHECK vocabulary). */
export type ContingentClass = "LIABILITY" | "EQUITY";

/** The goodwill-method election (0260 §1's CHECK vocabulary — PARTIAL is
 * consistent with the 066 register, D-07/D-10). */
export type GoodwillMethod = "PARTIAL" | "FULL";

/** The worksheet line's closed type vocabulary (0260 §2's CHECK). */
export type PpaAllocationType = "ASSET" | "LIABILITY";

/** The worksheet line's kind (0260 §2's CHECK: an ORIGINAL is a fact; a
 * correction is a REVERSAL row referencing the line it negates). */
export type PpaLineKind = "ORIGINAL" | "REVERSAL";

/** One combination header row (the register's own projection — every
 * amount a canonical numeric string, never a JS float). */
export interface CombinationRow {
  id: string;
  code: string;
  acquirerEntityId: string;
  acquireeEntityId: string;
  acquisitionDate: string;
  description: string;
  cashConsideration: string;
  equityConsideration: string;
  otherConsideration: string;
  contingentConsiderationFv: string;
  contingentClass: ContingentClass | null;
  contingentEvidence: string | null;
  currencyCode: string;
  nciPercentageAtAcquisition: string | null;
  goodwillMethod: GoodwillMethod | null;
  sourceEvidence: string;
  approvedBy: string | null;
  approvedAt: string | null;
  /** The D-07 posting links (the W-304 engine's own writes — populated,
   * never re-shaped by this wave). */
  journalId: string | null;
  goodwillRecordId: string | null;
  status: CombinationStatus;
  createdBy: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** The alias-free column fragment (the W-287 lesson: the INSERT/UPDATE
 * RETURNING clauses carry NO table alias — the SELECTs keep their own
 * aliases where they need one). */
const COMBINATION_COLUMNS = sql`id, code,
  acquirer_entity_id AS "acquirerEntityId", acquiree_entity_id AS "acquireeEntityId",
  acquisition_date::text AS "acquisitionDate", description,
  cash_consideration::text AS "cashConsideration",
  equity_consideration::text AS "equityConsideration",
  other_consideration::text AS "otherConsideration",
  contingent_consideration_fv::text AS "contingentConsiderationFv",
  contingent_class AS "contingentClass", contingent_evidence AS "contingentEvidence",
  currency_code AS "currencyCode",
  nci_percentage_at_acquisition::text AS "nciPercentageAtAcquisition",
  goodwill_method AS "goodwillMethod", source_evidence AS "sourceEvidence",
  approved_by AS "approvedBy", approved_at::text AS "approvedAt",
  journal_id AS "journalId", goodwill_record_id AS "goodwillRecordId",
  status, created_by AS "createdBy", version,
  created_at::text AS "createdAt", updated_at::text AS "updatedAt"`;

export interface InsertCombinationInput {
  code: string;
  acquirerEntityId: string;
  acquireeEntityId: string;
  acquisitionDate: string;
  description: string;
  cashConsideration: string;
  equityConsideration: string;
  otherConsideration: string;
  contingentConsiderationFv: string;
  contingentClass: ContingentClass | null;
  contingentEvidence: string | null;
  currencyCode: string;
  nciPercentageAtAcquisition: string | null;
  goodwillMethod: GoodwillMethod | null;
  sourceEvidence: string;
  createdBy: string | null;
}

/** Inserts the register row as DRAFT under the ambient tenant GUC (the
 * authoring act's own shape — the SoD approval is a DIFFERENT actor's
 * act on a DIFFERENT key, never the insert's). */
export async function insertCombination(
  input: InsertCombinationInput,
): Promise<CombinationRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO business_combinations (
      id, tenant_id, created_by, code, acquirer_entity_id, acquiree_entity_id,
      acquisition_date, description, cash_consideration, equity_consideration,
      other_consideration, contingent_consideration_fv, contingent_class,
      contingent_evidence, currency_code, nci_percentage_at_acquisition,
      goodwill_method, source_evidence, status
    ) VALUES (
      ${generateUuidV7()}, erp.current_tenant_id(), ${input.createdBy}, ${input.code},
      ${input.acquirerEntityId}, ${input.acquireeEntityId}, ${input.acquisitionDate},
      ${input.description}, ${input.cashConsideration}, ${input.equityConsideration},
      ${input.otherConsideration}, ${input.contingentConsiderationFv}, ${input.contingentClass},
      ${input.contingentEvidence}, ${input.currencyCode}, ${input.nciPercentageAtAcquisition},
      ${input.goodwillMethod}, ${input.sourceEvidence}, 'DRAFT'
    )
    RETURNING ${COMBINATION_COLUMNS}
  `);
  return (rows.rows as unknown as CombinationRow[])[0]!;
}

/** The exact-code lookup (the create act's uq pre-check — the honest
 * conflict typed at the service, never the 23505 surfaced raw). */
export async function findCombinationByCode(
  code: string,
): Promise<CombinationRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${COMBINATION_COLUMNS} FROM business_combinations WHERE code = ${code} LIMIT 1
  `);
  return (rows.rows as unknown as CombinationRow[])[0];
}

export async function findCombinationById(
  id: string,
): Promise<CombinationRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${COMBINATION_COLUMNS} FROM business_combinations WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as CombinationRow[])[0];
}

/** The tenant's own combination board (the console listing + the
 * approval watch list, newest first; the status filter a parameterized
 * fragment — never a string splice). */
export async function listCombinations(filter: {
  status?: CombinationStatus;
}): Promise<CombinationRow[]> {
  const whereClause =
    filter.status === undefined ? sql`` : sql` WHERE status = ${filter.status}`;
  const rows = await tenantTx().execute(sql`
    SELECT ${COMBINATION_COLUMNS} FROM business_combinations${whereClause}
    ORDER BY created_at DESC
  `);
  return rows.rows as unknown as CombinationRow[];
}

export interface UpdateCombinationInput {
  acquisitionDate?: string;
  description?: string;
  cashConsideration?: string;
  equityConsideration?: string;
  otherConsideration?: string;
  contingentConsiderationFv?: string;
  contingentClass?: ContingentClass | null;
  contingentEvidence?: string | null;
  currencyCode?: string;
  nciPercentageAtAcquisition?: string | null;
  goodwillMethod?: GoodwillMethod | null;
  sourceEvidence?: string;
}

/**
 * The DRAFT-only header edit (the authoring plane's own shape: an
 * APPROVED row's facts are frozen — corrections are new combinations;
 * the guarded WHERE clause holds the ladder). undefined = leave the
 * column as-is; null = clear it (the explicit-undefined law).
 */
export async function updateCombination(
  id: string,
  input: UpdateCombinationInput,
): Promise<CombinationRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE business_combinations SET
      acquisition_date = ${input.acquisitionDate === undefined ? sql`acquisition_date` : input.acquisitionDate},
      description = ${input.description === undefined ? sql`description` : input.description},
      cash_consideration = ${input.cashConsideration === undefined ? sql`cash_consideration` : input.cashConsideration},
      equity_consideration = ${input.equityConsideration === undefined ? sql`equity_consideration` : input.equityConsideration},
      other_consideration = ${input.otherConsideration === undefined ? sql`other_consideration` : input.otherConsideration},
      contingent_consideration_fv = ${input.contingentConsiderationFv === undefined ? sql`contingent_consideration_fv` : input.contingentConsiderationFv},
      contingent_class = ${input.contingentClass === undefined ? sql`contingent_class` : input.contingentClass},
      contingent_evidence = ${input.contingentEvidence === undefined ? sql`contingent_evidence` : input.contingentEvidence},
      currency_code = ${input.currencyCode === undefined ? sql`currency_code` : input.currencyCode},
      nci_percentage_at_acquisition = ${input.nciPercentageAtAcquisition === undefined ? sql`nci_percentage_at_acquisition` : input.nciPercentageAtAcquisition},
      goodwill_method = ${input.goodwillMethod === undefined ? sql`goodwill_method` : input.goodwillMethod},
      source_evidence = ${input.sourceEvidence === undefined ? sql`source_evidence` : input.sourceEvidence},
      updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'DRAFT'
    RETURNING ${COMBINATION_COLUMNS}
  `);
  return (rows.rows as unknown as CombinationRow[])[0];
}

/**
 * THE APPROVAL ACT's guarded move (DRAFT → APPROVED — the SoD service
 * floor runs BEFORE this statement: the author never reaches it; the
 * approval pair approved_by ⇔ approved_at lands atomically with the
 * move [0260 §1's own CHECK]; a concurrent race falls to this WHERE as
 * the final belt — no row comes back, the typed ladder verdict).
 */
export async function approveCombination(
  id: string,
  approverId: string,
): Promise<CombinationRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE business_combinations SET
      status = 'APPROVED', approved_by = ${approverId}, approved_at = now(),
      updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'DRAFT'
    RETURNING ${COMBINATION_COLUMNS}
  `);
  return (rows.rows as unknown as CombinationRow[])[0];
}

/** The terminal move (DRAFT/APPROVED → RETIRED — the D-03 register law:
 * the terminal is an UPDATE, never a delete; a retired combination
 * never re-enters the ladder; COMPLETED rows never retire — the posted
 * facts ride the engine's own class). */
export async function retireCombination(
  id: string,
): Promise<CombinationRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE business_combinations SET
      status = 'RETIRED', updated_at = now(), version = version + 1
    WHERE id = ${id} AND status IN ('DRAFT', 'APPROVED')
    RETURNING ${COMBINATION_COLUMNS}
  `);
  return (rows.rows as unknown as CombinationRow[])[0];
}

/**
 * **THE W-304 POSTING ENGINE'S OWN FLIP** (APPROVED → COMPLETED — the
 * ladder's engine move): the guarded UPDATE lands the engine's journal
 * + goodwill-record links atomically with the status (the D-07 landing
 * zone populated, never re-shaped); the WHERE clause holds the ladder
 * (only an APPROVED row completes — a concurrent move falls to this
 * guard as the final belt, no row comes back, the caller surfaces the
 * honest ladder verdict); COMPLETED rows never re-enter (the engine's
 * idempotence law — the re-post refusal is the SERVICE's own typed
 * floor BEFORE this statement ever fires).
 */
export async function completeCombination(
  id: string,
  journalId: string,
  goodwillRecordId: string | null,
): Promise<CombinationRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE business_combinations SET
      status = 'COMPLETED', journal_id = ${journalId},
      goodwill_record_id = ${goodwillRecordId},
      updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'APPROVED'
    RETURNING ${COMBINATION_COLUMNS}
  `);
  return (rows.rows as unknown as CombinationRow[])[0];
}

// ---------------------------------------------------------------------------
// THE PARTIES' EXISTENCE PROBE (the sanctioned read-only cross-module
// read — the 034 machinery's OWN group_entities register; never a second
// group register, never a platform read).
// ---------------------------------------------------------------------------

/** True when the id is a group entity of THIS tenant (the acquirer and
 * the acquiree are the consolidation machinery's own members — the
 * composite FK's own reading surfaced typed at the service, A7 parity
 * for the foreign arm). */
export async function groupEntityExists(entityId: string): Promise<boolean> {
  const rows = await tenantTx().execute<{ exists: boolean }>(sql`
    SELECT EXISTS (SELECT 1 FROM group_entities WHERE id = ${entityId}) AS exists
  `);
  return (rows.rows as unknown as { exists: boolean }[])[0]!.exists;
}

/** The W-304 posting engine's parties' probe: one group-entity row (the
 * 034 machinery's own membership shape — the group + the member tenant +
 * the status), read-only, for the acquisition-time consolidation entry's
 * own derivation (the sanctioned cross-module read law, the same class
 * as groupEntityExists above — never a second group register). */
export interface GroupEntityRef {
  id: string;
  groupId: string;
  memberTenantId: string;
  ownershipPercent: string;
  status: string;
}

export async function findGroupEntityById(
  entityId: string,
): Promise<GroupEntityRef | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT id, group_id AS "groupId", member_tenant_id AS "memberTenantId",
      ownership_percent::text AS "ownershipPercent", status
    FROM group_entities WHERE id = ${entityId} LIMIT 1
  `);
  return (rows.rows as unknown as GroupEntityRef[])[0];
}

/** The W-304 posting engine's fiscal anchor: the tenant's OPEN REGULAR
 * fiscal period covering a date (the acquisition-time consolidation
 * entry's own fiscal_period_id — the 034 machinery's register shape
 * requires it; the read-only probe over the standing periods register,
 * REGULAR wins per the engine's own period-resolution law). */
export interface OpenPeriodRef {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  status: string;
}

export async function findOpenPeriodByDate(
  onDate: string,
): Promise<OpenPeriodRef | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT id, name, start_date::text AS "startDate", end_date::text AS "endDate", status
    FROM fiscal_periods
    WHERE start_date <= ${onDate}::date AND end_date >= ${onDate}::date
      AND kind = 'REGULAR' AND status = 'OPEN'
    ORDER BY start_date DESC
    LIMIT 1
  `);
  return (rows.rows as unknown as OpenPeriodRef[])[0];
}

// ---------------------------------------------------------------------------
// THE PPA ALLOCATION WORKSHEET LEDGER (D-03 — APPEND-ONLY: INSERT +
// SELECT only; corrections are REVERSAL rows, never edits).
// ---------------------------------------------------------------------------

/** One worksheet line row (the ledger's own projection — every amount a
 * canonical numeric string, never a JS float). */
export interface PpaAllocationRow {
  id: string;
  combinationId: string;
  lineKind: PpaLineKind;
  reversesLineId: string | null;
  assetLiabilityType: PpaAllocationType;
  description: string;
  carryingAmount: string;
  fairValue: string;
  sourceEvidence: string;
  createdBy: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

const PPA_COLUMNS = sql`id, combination_id AS "combinationId",
  line_kind AS "lineKind", reverses_line_id AS "reversesLineId",
  asset_liability_type AS "assetLiabilityType", description,
  carrying_amount::text AS "carryingAmount", fair_value::text AS "fairValue",
  source_evidence AS "sourceEvidence", created_by AS "createdBy", version,
  created_at::text AS "createdAt", updated_at::text AS "updatedAt"`;

export interface InsertPpaLineInput {
  combinationId: string;
  lineKind: PpaLineKind;
  reversesLineId: string | null;
  assetLiabilityType: PpaAllocationType;
  description: string;
  carryingAmount: string;
  fairValue: string;
  sourceEvidence: string;
  createdBy: string | null;
}

/** Appends a worksheet line (an ORIGINAL fact or a REVERSAL correction —
 * INSERT only, the append-only floor; the ledger's own kind + reversal
 * shape laws live at the service seam, 0260 §2's CHECKs the final
 * belt). */
export async function insertPpaLine(
  input: InsertPpaLineInput,
): Promise<PpaAllocationRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO ppa_allocations (
      id, tenant_id, created_by, combination_id, line_kind, reverses_line_id,
      asset_liability_type, description, carrying_amount, fair_value, source_evidence
    ) VALUES (
      ${generateUuidV7()}, erp.current_tenant_id(), ${input.createdBy},
      ${input.combinationId}, ${input.lineKind}, ${input.reversesLineId},
      ${input.assetLiabilityType}, ${input.description}, ${input.carryingAmount},
      ${input.fairValue}, ${input.sourceEvidence}
    )
    RETURNING ${PPA_COLUMNS}
  `);
  return (rows.rows as unknown as PpaAllocationRow[])[0]!;
}

export async function findPpaLineById(
  id: string,
): Promise<PpaAllocationRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${PPA_COLUMNS} FROM ppa_allocations WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as PpaAllocationRow[])[0];
}

/** The combination's own ledger, time-ordered (the worksheet read's own
 * listing — the correction model's chain reads in creation order). */
export async function listPpaLines(
  combinationId: string,
): Promise<PpaAllocationRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${PPA_COLUMNS} FROM ppa_allocations
    WHERE combination_id = ${combinationId}
    ORDER BY created_at, id
  `);
  return rows.rows as unknown as PpaAllocationRow[];
}

/**
 * THE WORKSHEET LISTING (the D-05 REQUIRES_VERIFICATION flag derived in
 * the ledger's own read — never a JS-side date parse): a line is
 * flagged when its fair value is not yet covered by an approval act —
 * the combination carries no approval yet (every line floats while
 * DRAFT) or the line was appended AFTER the approval (the measurement-
 * period arm — the approver never saw it). The flag is the worksheet
 * surface's own posture marker (the payroll statutory REQUIRES_
 * VERIFICATION vocabulary class); the schema floor keeps the evidence
 * NOT NULL — the flag never replaces the citation, it surfaces the
 * unverified remainder.
 */
export async function listPpaLinesWithVerification(
  combinationId: string,
): Promise<(PpaAllocationRow & { requiresVerification: boolean })[]> {
  const rows = await tenantTx().execute(sql`
    SELECT p.id, p.combination_id AS "combinationId", p.line_kind AS "lineKind",
      p.reverses_line_id AS "reversesLineId", p.asset_liability_type AS "assetLiabilityType",
      p.description, p.carrying_amount::text AS "carryingAmount",
      p.fair_value::text AS "fairValue", p.source_evidence AS "sourceEvidence",
      p.created_by AS "createdBy", p.version,
      p.created_at::text AS "createdAt", p.updated_at::text AS "updatedAt",
      (c.approved_at IS NULL OR p.created_at > c.approved_at) AS "requiresVerification"
    FROM ppa_allocations p
    JOIN business_combinations c
      ON c.id = p.combination_id AND c.tenant_id = p.tenant_id
    WHERE p.combination_id = ${combinationId}
    ORDER BY p.created_at, p.id
  `);
  return rows.rows as unknown as (PpaAllocationRow & { requiresVerification: boolean })[];
}

/** The reversal-by-target lookup (the never-double-reversal floor's own
 * probe: a line with an existing REVERSAL row is already negated). */
export async function findReversalForLine(
  lineId: string,
): Promise<PpaAllocationRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${PPA_COLUMNS} FROM ppa_allocations
    WHERE reverses_line_id = ${lineId} AND line_kind = 'REVERSAL'
    LIMIT 1
  `);
  return (rows.rows as unknown as PpaAllocationRow[])[0];
}

/** The net-assets fold's own shape (the SQL's own SUMs — canonical
 * numeric strings, never a JS float; the BR-114 completeness gate's own
 * source at W-304). originalCount = the ledger's every ORIGINAL row (a
 * fact once written); reversedCount = the negated ones; the SUMs ride
 * the LIVE ORIGINALs (originalCount − reversedCount). */
export interface PpaTotals {
  assetsFv: string;
  liabilitiesFv: string;
  netIdentifiableAssets: string;
  originalCount: number;
  reversedCount: number;
}

/**
 * THE NET-IDENTIFIABLE-ASSETS FOLD — a SUM over the ledger, never a
 * mutated column: the LIVE ORIGINAL lines (a reversed ORIGINAL is
 * negated by its REVERSAL row — the correction model's own fold),
 * assets positive / liabilities negative, the SQL's own SUMs at the
 * table's own 4dp (the OA-06 worksheet probe; the W-304 posting
 * engine consumes this same fold).
 */
export async function foldPpaTotals(combinationId: string): Promise<PpaTotals> {
  const rows = await tenantTx().execute<{
    assetsFv: string;
    liabilitiesFv: string;
    netIdentifiableAssets: string;
    originalCount: string;
    reversedCount: string;
  }>(sql`
    SELECT
      COALESCE(SUM(CASE WHEN a.asset_liability_type = 'ASSET' THEN a.fair_value ELSE 0 END), 0)::text AS "assetsFv",
      COALESCE(SUM(CASE WHEN a.asset_liability_type = 'LIABILITY' THEN a.fair_value ELSE 0 END), 0)::text AS "liabilitiesFv",
      COALESCE(SUM(CASE WHEN a.asset_liability_type = 'ASSET' THEN a.fair_value ELSE -a.fair_value END), 0)::text AS "netIdentifiableAssets",
      (SELECT COUNT(*) FROM ppa_allocations p
        WHERE p.combination_id = ${combinationId} AND p.line_kind = 'ORIGINAL')::text AS "originalCount",
      (SELECT COUNT(*) FROM ppa_allocations p
        WHERE p.combination_id = ${combinationId} AND p.line_kind = 'ORIGINAL'
          AND EXISTS (
            SELECT 1 FROM ppa_allocations rv
            WHERE rv.combination_id = p.combination_id
              AND rv.line_kind = 'REVERSAL' AND rv.reverses_line_id = p.id
          ))::text AS "reversedCount"
    FROM ppa_allocations a
    WHERE a.combination_id = ${combinationId} AND a.line_kind = 'ORIGINAL'
      AND NOT EXISTS (
        SELECT 1 FROM ppa_allocations rv
        WHERE rv.combination_id = a.combination_id
          AND rv.line_kind = 'REVERSAL' AND rv.reverses_line_id = a.id
      )
  `);
  const row = (rows.rows as unknown as {
    assetsFv: string;
    liabilitiesFv: string;
    netIdentifiableAssets: string;
    originalCount: string;
    reversedCount: string;
  }[])[0]!;
  return {
    assetsFv: row.assetsFv,
    liabilitiesFv: row.liabilitiesFv,
    netIdentifiableAssets: row.netIdentifiableAssets,
    originalCount: Number(row.originalCount),
    reversedCount: Number(row.reversedCount),
  };
}

// ---------------------------------------------------------------------------
// PHASE-067 (W-305 — T-04, CR-43, L2-06/IFRS 3) — THE CONTINGENT-
// CONSIDERATION SURFACE (the 0260 §1 contingent fields' own register read
// + the remeasurement-runs ledger). THE SANCTIONED READ-ONLY CROSS-MODULE
// PROBES (the grants.store precedent verbatim): the carrying fold + the
// runs read the posting engine's OWN journals keyed on the remeasurement
// source keys (source_type 'contingent_consideration' × the operation
// ladder 'remeasure_{seq}'), never a second posting ledger, never a
// write. The liability leg of each remeasurement journal is identified
// by the account carrying the CONTINGENT_CONSIDERATION purpose mapping
// AS OF the entry's own date (the account_purposes effective-dated
// register — robust to a tenant remapping the purpose mid-life).
// ---------------------------------------------------------------------------

/** One row of the contingent-consideration register board (the surface
 * over the 0260 §1 contingent fields — the initial recognition at the
 * acquisition-date fair value + the IFRS 3.32 class + the cited evidence
 * + the carrying fold + the runs count + the REQUIRES_VERIFICATION
 * posture [the PPA worksheet's own pattern: the fair value floats while
 * the combination carries no approval act — the approver never saw it]). */
export interface ContingentConsiderationBoardRow {
  combinationId: string;
  code: string;
  acquisitionDate: string;
  status: CombinationStatus;
  contingentClass: ContingentClass;
  currencyCode: string;
  acquisitionDateFv: string;
  contingentEvidence: string | null;
  /** The instrument's current carrying = the acquisition-date fair value
   * + Σ the posted remeasurement movements (the SQL's own fold over the
   * engine's OWN journals — never a mutated column). */
  currentCarrying: string;
  runCount: number;
  requiresVerification: boolean;
}

/** The remeasurement journal's LIABILITY-LEG IDENTIFIER (the AS-OF purpose
 * probe — the account carrying the CONTINGENT_CONSIDERATION purpose
 * mapping whose effective window covers the entry's own date). */
const CONTINGENT_LIABILITY_LEG = sql`EXISTS (
  SELECT 1 FROM account_purposes ap
  WHERE ap.tenant_id = e.tenant_id AND ap.account_id = l.account_id
    AND ap.purpose_key = 'CONTINGENT_CONSIDERATION'
    AND ap.active_from <= e.entry_date
    AND (ap.active_to IS NULL OR ap.active_to >= e.entry_date)
)`;

/** The signed liability-movement fold over the engine's OWN remeasurement
 * journals (CR the liability leg = the fair value up, DR = down; the
 * same fold every surface reads — never a second derivation). */
const CONTINGENT_MOVEMENT_FOLD = sql`COALESCE((
  SELECT SUM(CASE WHEN l.direction = 'CREDIT' THEN l.amount ELSE -l.amount END)
  FROM journal_entries e
  JOIN journal_lines l ON l.journal_entry_id = e.id AND l.tenant_id = e.tenant_id
  WHERE e.tenant_id = erp.current_tenant_id()
    AND e.source_type = 'contingent_consideration' AND e.source_id = c.id
    AND e.operation LIKE 'remeasure_%'
    AND ${CONTINGENT_LIABILITY_LEG}
), 0)`;

/** The remeasurement-runs count (the operation ladder's own height — the
 * next run's seq is this + 1, the grants release_{seq} pattern). */
const CONTINGENT_RUN_COUNT = sql`(SELECT COUNT(*)::int FROM journal_entries e
  WHERE e.tenant_id = erp.current_tenant_id()
    AND e.source_type = 'contingent_consideration' AND e.source_id = c.id
    AND e.operation LIKE 'remeasure_%')`;

/** THE REGISTER BOARD — every contingent consideration on the tenant's
 * own combinations (the nonzero acquisition-date fair values), newest
 * acquisition first, with the class + the evidence + the carrying fold
 * + the REQUIRES_VERIFICATION posture (the D-05 worksheet pattern at
 * the contingent plane: an unapproved combination's fair value floats —
 * the approver never saw it). */
export async function listContingentConsiderationBoard(): Promise<
  ContingentConsiderationBoardRow[]
> {
  const rows = await tenantTx().execute(sql`
    SELECT c.id AS "combinationId", c.code,
      c.acquisition_date::text AS "acquisitionDate", c.status,
      c.contingent_class AS "contingentClass", c.currency_code AS "currencyCode",
      c.contingent_consideration_fv::text AS "acquisitionDateFv",
      c.contingent_evidence AS "contingentEvidence",
      (c.contingent_consideration_fv + ${CONTINGENT_MOVEMENT_FOLD})::text AS "currentCarrying",
      ${CONTINGENT_RUN_COUNT} AS "runCount",
      (c.approved_at IS NULL) AS "requiresVerification"
    FROM business_combinations c
    WHERE c.contingent_consideration_fv > 0
    ORDER BY c.acquisition_date DESC, c.code
  `);
  return rows.rows as unknown as ContingentConsiderationBoardRow[];
}

/** The carrying fold's own shape (the remeasurement act's own source —
 * the SQL's own fold, never a JS float). */
export interface ContingentCarryingFold {
  acquisitionDateFv: string;
  currentCarrying: string;
  runCount: number;
}

/** THE CARRYING FOLD — the acquisition-date fair value + Σ the posted
 * remeasurement movements (the SQL's own fold over the engine's OWN
 * journals; the caller resolves the combination's existence first —
 * this fold never fabricates a row). */
export async function foldContingentCarrying(
  combinationId: string,
): Promise<ContingentCarryingFold> {
  const rows = await tenantTx().execute<{
    acquisitionDateFv: string;
    currentCarrying: string;
    runCount: number;
  }>(sql`
    SELECT c.contingent_consideration_fv::text AS "acquisitionDateFv",
      (c.contingent_consideration_fv + ${CONTINGENT_MOVEMENT_FOLD})::text AS "currentCarrying",
      ${CONTINGENT_RUN_COUNT} AS "runCount"
    FROM business_combinations c
    WHERE c.id = ${combinationId}
  `);
  return (rows.rows as unknown as ContingentCarryingFold[])[0]!;
}

/** One remeasurement-run row (the engine's OWN journal — the run ledger's
 * projection; the movement is the signed liability leg, the description
 * the run's own bilingual narrative carrying the cited evidence). */
export interface ContingentRemeasurementRunRow {
  entryId: string;
  entryNo: string | null;
  entryDate: string;
  /** The run's own operation (the remeasure_{seq} ladder — the INV-013
   * single-use key's own operation component). */
  operation: string;
  /** The signed liability movement (+ = the fair value up, − = down) —
   * the SQL's own fold, canonical at 4dp. */
  movement: string;
  description: string | null;
}

/** THE RUNS LEDGER — the combination's own remeasurement journals in run
 * order (the engine's OWN journals keyed on the source keys, read-only;
 * the append-only history the surface discloses). */
export async function listContingentRemeasurementRuns(
  combinationId: string,
): Promise<ContingentRemeasurementRunRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT e.id AS "entryId", e.entry_no AS "entryNo", e.entry_date::text AS "entryDate",
      e.operation, e.description,
      COALESCE(SUM(CASE WHEN l.direction = 'CREDIT' THEN l.amount ELSE -l.amount END), 0)::text AS "movement"
    FROM journal_entries e
    LEFT JOIN journal_lines l ON l.journal_entry_id = e.id AND l.tenant_id = e.tenant_id
      AND ${CONTINGENT_LIABILITY_LEG}
    WHERE e.tenant_id = erp.current_tenant_id()
      AND e.source_type = 'contingent_consideration' AND e.source_id = ${combinationId}
      AND e.operation LIKE 'remeasure_%'
    GROUP BY e.id, e.entry_no, e.entry_date, e.operation, e.description
    ORDER BY e.created_at, e.id
  `);
  return rows.rows as unknown as ContingentRemeasurementRunRow[];
}
