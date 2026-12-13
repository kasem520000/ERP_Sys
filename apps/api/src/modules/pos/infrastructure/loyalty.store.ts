import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("loyalty access requires an ambient tenant scope");
  }
  return context.tx;
}

/**
 * PHASE-061 (W-194 — T-02; CR-31, the master plan's D-02/D-03 shapes):
 * the loyalty core store — the program register, the per-partner accounts,
 * and the APPEND-ONLY earn/redeem/expire/adjust ledger. All queries run
 * inside the tenant-context UoW (RLS via `erp.current_tenant_id()`); the
 * pos module owns ONLY these tables — the liability journals post through
 * the accounting module's PostingService seam (never a second posting
 * path).
 *
 * THE G-77 FOLD LAW: the per-account outstanding points are DERIVED from
 * the ledger (Σ EARN − Σ REDEEM − Σ EXPIRE − Σ ADJUST debits), never
 * stored copies (the INV-043 no-cached-copies law); the balance_after
 * stamps are the running evidence the golden suite probes.
 */

export interface LoyaltyProgramRow {
  id: string;
  name: string;
  nameAr: string | null;
  code: string;
  earnKind: "PER_AMOUNT" | "PER_ITEM";
  earnPointsPerUnit: string;
  earnUnitAmount: string;
  expiryDays: number | null;
  valuationRate: string;
  tiers: { name: string; thresholdPoints: number; discountPercent?: number }[] | null;
  isActive: boolean;
  note: string | null;
  noteAr: string | null;
}

const PROGRAM_COLUMNS = sql`p.id, p.name, p.name_ar AS "nameAr", p.code, p.earn_kind AS "earnKind",
  p.earn_points_per_unit::text AS "earnPointsPerUnit", p.earn_unit_amount::text AS "earnUnitAmount",
  p.expiry_days AS "expiryDays", p.valuation_rate::text AS "valuationRate",
  p.tiers AS "tiers", p.is_active AS "isActive", p.note, p.note_ar AS "noteAr"`;

export async function insertProgram(input: {
  name: string;
  nameAr: string | null;
  code: string;
  earnKind: "PER_AMOUNT" | "PER_ITEM";
  earnPointsPerUnit: string;
  earnUnitAmount: string;
  expiryDays: number | null;
  valuationRate: string;
  tiers: unknown;
  note: string | null;
  noteAr: string | null;
  createdBy: string | null;
}): Promise<LoyaltyProgramRow> {
  const id = generateUuidV7();
  await tenantTx().execute(sql`
    INSERT INTO loyalty_programs (id, tenant_id, name, name_ar, code, earn_kind,
                                  earn_points_per_unit, earn_unit_amount, expiry_days,
                                  valuation_rate, tiers, note, note_ar, created_by)
    VALUES (${id}, erp.current_tenant_id(), ${input.name}, ${input.nameAr}, ${input.code},
            ${input.earnKind}, ${input.earnPointsPerUnit}, ${input.earnUnitAmount},
            ${input.expiryDays}, ${input.valuationRate},
            ${JSON.stringify(input.tiers ?? [])}::jsonb, ${input.note}, ${input.noteAr},
            ${input.createdBy})
  `);
  return findProgramById(id) as Promise<LoyaltyProgramRow>;
}

export async function findProgramById(id: string): Promise<LoyaltyProgramRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${PROGRAM_COLUMNS} FROM loyalty_programs p WHERE p.id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as LoyaltyProgramRow[])[0];
}

export async function listPrograms(filter: { activeOnly?: boolean; limit: number }) {
  const activeClause = filter.activeOnly === true ? sql`AND p.is_active = true` : sql``;
  const rows = await tenantTx().execute(sql`
    SELECT ${PROGRAM_COLUMNS} FROM loyalty_programs p
    WHERE true ${activeClause}
    ORDER BY p.created_at DESC LIMIT ${filter.limit}
  `);
  return rows.rows as unknown as LoyaltyProgramRow[];
}

export async function updateProgram(
  id: string,
  patch: {
    name?: string;
    nameAr?: string | null;
    expiryDays?: number | null;
    valuationRate?: string;
    tiers?: unknown;
    isActive?: boolean;
    note?: string | null;
    noteAr?: string | null;
  },
): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE loyalty_programs SET
      name = COALESCE(${patch.name ?? null}, name),
      name_ar = COALESCE(${patch.nameAr ?? null}, name_ar),
      expiry_days = COALESCE(${patch.expiryDays ?? null}, expiry_days),
      valuation_rate = COALESCE(${patch.valuationRate ?? null}, valuation_rate),
      tiers = COALESCE(${patch.tiers === undefined ? null : sql`${JSON.stringify(patch.tiers)}::jsonb`}, tiers),
      is_active = COALESCE(${patch.isActive ?? null}, is_active),
      note = COALESCE(${patch.note ?? null}, note),
      note_ar = COALESCE(${patch.noteAr ?? null}, note_ar),
      updated_at = now(),
      version = version + 1
    WHERE id = ${id}
  `);
}

export interface LoyaltyAccountRow {
  id: string;
  programId: string;
  partnerId: string;
  enrolledAt: string;
  status: "ACTIVE" | "SUSPENDED";
  note: string | null;
}

const ACCOUNT_COLUMNS = sql`a.id, a.program_id AS "programId", a.partner_id AS "partnerId",
  a.enrolled_at AS "enrolledAt", a.status, a.note`;

export async function insertAccount(input: {
  programId: string;
  partnerId: string;
  enrolledBy: string | null;
  note: string | null;
}): Promise<LoyaltyAccountRow> {
  const id = generateUuidV7();
  await tenantTx().execute(sql`
    INSERT INTO loyalty_accounts (id, tenant_id, program_id, partner_id, enrolled_by, note)
    VALUES (${id}, erp.current_tenant_id(), ${input.programId}, ${input.partnerId},
            ${input.enrolledBy}, ${input.note})
  `);
  return findAccountById(id) as Promise<LoyaltyAccountRow>;
}

export async function findAccountById(id: string): Promise<LoyaltyAccountRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${ACCOUNT_COLUMNS} FROM loyalty_accounts a WHERE a.id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as LoyaltyAccountRow[])[0];
}

export async function findActiveAccount(
  programId: string,
  partnerId: string,
): Promise<LoyaltyAccountRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${ACCOUNT_COLUMNS} FROM loyalty_accounts a
    WHERE a.program_id = ${programId} AND a.partner_id = ${partnerId}
      AND a.status = 'ACTIVE'
    ORDER BY a.enrolled_at DESC LIMIT 1
  `);
  return (rows.rows as unknown as LoyaltyAccountRow[])[0];
}

/** The any-status account probe (the SUSPENDED typed refusal needs it —
 * the earn/redeem paths find the account FIRST, then refuse on the
 * status; the active-only probe would silently return not-enrolled). */
export async function findAccountByProgramPartner(
  programId: string,
  partnerId: string,
): Promise<LoyaltyAccountRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${ACCOUNT_COLUMNS} FROM loyalty_accounts a
    WHERE a.program_id = ${programId} AND a.partner_id = ${partnerId}
    ORDER BY a.enrolled_at DESC LIMIT 1
  `);
  return (rows.rows as unknown as LoyaltyAccountRow[])[0];
}

export async function listAccounts(filter: { partnerId?: string; limit: number }) {
  const partnerClause =
    filter.partnerId === undefined ? sql`` : sql`AND a.partner_id = ${filter.partnerId}`;
  const rows = await tenantTx().execute(sql`
    SELECT ${ACCOUNT_COLUMNS}, p.name AS "programName",
      COALESCE((SELECT sum(l.points)
                 FROM loyalty_transactions l
                WHERE l.tenant_id = a.tenant_id AND l.account_id = a.id
                  AND l.kind IN ('EARN'))::int, 0)
        - COALESCE((SELECT sum(l.points)
                 FROM loyalty_transactions l
                WHERE l.tenant_id = a.tenant_id AND l.account_id = a.id
                  AND l.kind IN ('REDEEM', 'EXPIRE', 'ADJUST'))::int, 0) AS "outstandingPoints"
    FROM loyalty_accounts a
    JOIN loyalty_programs p ON p.id = a.program_id AND p.tenant_id = a.tenant_id
    WHERE a.status = 'ACTIVE' ${partnerClause}
    ORDER BY a.enrolled_at DESC LIMIT ${filter.limit}
  `);
  return rows.rows as unknown as (LoyaltyAccountRow & {
    programName: string;
    outstandingPoints: number;
  })[];
}

export async function updateAccountStatus(
  id: string,
  status: "ACTIVE" | "SUSPENDED",
): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE loyalty_accounts SET status = ${status}, updated_at = now(), version = version + 1
    WHERE id = ${id}
  `);
}

export type LoyaltyLedgerKind = "EARN" | "REDEEM" | "EXPIRE" | "ADJUST";
export type LoyaltySourceType = "POS_SALE" | "INVOICE" | "SWEEP" | "ADMIN";

export interface LoyaltyLedgerRow {
  id: string;
  accountId: string;
  programId: string;
  partnerId: string;
  kind: LoyaltyLedgerKind;
  points: number;
  balanceAfter: number;
  sourceType: LoyaltySourceType;
  sourceId: string | null;
  valuation: string | null;
  earnedOn: string | null;
  expiresOn: string | null;
  sweepBatchId: string | null;
  note: string | null;
  createdAt: string;
}

const LEDGER_COLUMNS = sql`l.id, l.account_id AS "accountId", l.program_id AS "programId",
  l.partner_id AS "partnerId", l.kind, l.points, l.balance_after AS "balanceAfter",
  l.source_type AS "sourceType", l.source_id AS "sourceId", l.valuation::text AS "valuation",
  l.earned_on AS "earnedOn", l.expires_on AS "expiresOn", l.sweep_batch_id AS "sweepBatchId",
  l.note, l.created_at AS "createdAt"`;

export async function insertLedgerRow(input: {
  accountId: string;
  programId: string;
  partnerId: string;
  kind: LoyaltyLedgerKind;
  points: number;
  balanceAfter: number;
  sourceType: LoyaltySourceType;
  sourceId: string | null;
  valuation: string | null;
  earnedOn: string | null;
  expiresOn: string | null;
  sweepBatchId: string | null;
  note: string | null;
  createdBy: string | null;
}): Promise<LoyaltyLedgerRow> {
  const id = generateUuidV7();
  await tenantTx().execute(sql`
    INSERT INTO loyalty_transactions (id, tenant_id, account_id, program_id, partner_id,
                                      kind, points, balance_after, source_type, source_id,
                                      valuation, earned_on, expires_on, sweep_batch_id,
                                      note, created_by)
    VALUES (${id}, erp.current_tenant_id(), ${input.accountId}, ${input.programId},
            ${input.partnerId}, ${input.kind}, ${input.points}, ${input.balanceAfter},
            ${input.sourceType}, ${input.sourceId}, ${input.valuation}, ${input.earnedOn},
            ${input.expiresOn}, ${input.sweepBatchId}, ${input.note}, ${input.createdBy})
  `);
  return findLedgerRowById(id) as Promise<LoyaltyLedgerRow>;
}

export async function findLedgerRowById(id: string): Promise<LoyaltyLedgerRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${LEDGER_COLUMNS} FROM loyalty_transactions l WHERE l.id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as LoyaltyLedgerRow[])[0];
}

export async function listAccountLedger(
  accountId: string,
  limit: number,
): Promise<LoyaltyLedgerRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${LEDGER_COLUMNS} FROM loyalty_transactions l
    WHERE l.account_id = ${accountId}
    ORDER BY l.created_at DESC, l.id DESC LIMIT ${limit}
  `);
  return rows.rows as unknown as LoyaltyLedgerRow[];
}

/** The G-77 fold's own read: the per-kind sums over an account's ledger. */
export async function accountFold(accountId: string): Promise<{
  earned: number;
  redeemed: number;
  expired: number;
  adjusted: number;
  outstanding: number;
}> {
  const rows = await tenantTx().execute(sql`
    SELECT
      COALESCE(sum(l.points) FILTER (WHERE l.kind = 'EARN'), 0)::int AS earned,
      COALESCE(sum(l.points) FILTER (WHERE l.kind = 'REDEEM'), 0)::int AS redeemed,
      COALESCE(sum(l.points) FILTER (WHERE l.kind = 'EXPIRE'), 0)::int AS expired,
      COALESCE(sum(l.points) FILTER (WHERE l.kind = 'ADJUST'), 0)::int AS adjusted
    FROM loyalty_transactions l WHERE l.account_id = ${accountId}
  `);
  const row = (rows.rows as unknown as { earned: number; redeemed: number; expired: number; adjusted: number }[])[0];
  const earned = row?.earned ?? 0;
  const redeemed = row?.redeemed ?? 0;
  const expired = row?.expired ?? 0;
  const adjusted = row?.adjusted ?? 0;
  return { earned, redeemed, expired, adjusted, outstanding: earned - redeemed - expired - adjusted };
}

/** The lock probe for the redeem path (the SELECT … FOR UPDATE bound — the
 * primary floor against concurrent redemptions overdrawing an account). */
export async function lockAccountLedgerTail(
  accountId: string,
): Promise<{ lastBalance: number } | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT l.balance_after AS "lastBalance" FROM loyalty_transactions l
    WHERE l.account_id = ${accountId}
    ORDER BY l.created_at DESC, l.id DESC LIMIT 1
    FOR UPDATE
  `);
  return (rows.rows as unknown as { lastBalance: number }[])[0];
}

// ---------------------------------------------------------------------------
// PHASE-061 (W-195 — T-03; the sweep + tiers reads): the expiry-sweep
// workset + the FIFO walk input + the partner tier-display read. THE CLOCK
// LAW (the owner's standing order, the 051 trade-sweep letter): every date
// derives from the DATABASE'S OWN clock — `databaseToday()` is the only
// asOf source the sweep ever reads; NO Date.now()+delta anywhere in the
// sweep's path.
//
// THE HONEST CATCH (the W-194 handoff hook withdrawn): the W-194 draft's
// `listUnexpiredEarns` scan listed EARN rows with their FULL points — it
// could never know a lot's remaining points after FIFO consumption or a
// prior partial expire. The walk-based reads below replace it (the scan
// narrows the workset; `listAccountLedgerAsc` feeds the algebra); the
// superseded hook is REMOVED this increment, never left as dead code.
// ---------------------------------------------------------------------------

/** The tenant's OWN today per the DATABASE clock (the derived step — the
 * sweep's asOf never rides the JS wall clock). */
export async function databaseToday(): Promise<string> {
  const rows = await tenantTx().execute(sql`SELECT CURRENT_DATE::text AS today`);
  return (rows.rows as unknown as { today: string }[])[0]!.today;
}

/**
 * The sweep's per-tenant workset (the expiring-earns scan): the DISTINCT
 * accounts owning at least one EARN lot whose expiry has passed as of the
 * sweep date. An account with zero un-swept expired lots never enters the
 * walk (the idempotent re-run's own floor: fully-expired lots re-derive
 * remaining 0 inside the walk and post nothing, but the scan keeps the
 * re-run's workset empty once every lot is settled).
 */
export async function listExpiringAccountIds(asOf: string): Promise<string[]> {
  const rows = await tenantTx().execute(sql`
    SELECT DISTINCT l.account_id AS "accountId"
    FROM loyalty_transactions l
    WHERE l.kind = 'EARN' AND l.expires_on IS NOT NULL AND l.expires_on <= ${asOf}
    ORDER BY 1
  `);
  return (rows.rows as unknown as { accountId: string }[]).map((row) => row.accountId);
}

/** The chronological ledger walk input (the FIFO algebra's own substrate):
 * the account's FULL ledger oldest-first — the walk consumes the rows in
 * exactly the order they were appended (the balance_after stamps' own
 * order; the id tiebreak is the same one the tail lock reads). */
export async function listAccountLedgerAsc(accountId: string): Promise<LoyaltyLedgerRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${LEDGER_COLUMNS} FROM loyalty_transactions l
    WHERE l.account_id = ${accountId}
    ORDER BY l.created_at ASC, l.id ASC
  `);
  return rows.rows as unknown as LoyaltyLedgerRow[];
}

export interface LoyaltyPartnerAccountSummaryRow {
  accountId: string;
  programId: string;
  programCode: string;
  programName: string;
  programNameAr: string | null;
  status: "ACTIVE" | "SUSPENDED";
  enrolledAt: string;
  valuationRate: string;
  tiers: { name: string; thresholdPoints: number; discountPercent?: number }[] | null;
  lifetimeEarned: number;
  redeemed: number;
  expired: number;
  adjusted: number;
  outstanding: number;
}

/** The partner's tier-display read (the customer tier display — the
 * partners-console surface): every enrollment (any program) with the
 * per-kind folds (lifetime earned = the tier ladder's own metric) + the
 * program's tiers jsonb — the DERIVED tier itself is computed by the
 * service's pure `deriveTier` (never a stored copy; the INV-043 law). */
export async function partnerSummaryRows(partnerId: string): Promise<LoyaltyPartnerAccountSummaryRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT a.id AS "accountId", a.program_id AS "programId", p.code AS "programCode",
           p.name AS "programName", p.name_ar AS "programNameAr", a.status,
           a.enrolled_at::text AS "enrolledAt", p.valuation_rate::text AS "valuationRate",
           p.tiers AS "tiers",
           COALESCE(sum(l.points) FILTER (WHERE l.kind = 'EARN'), 0)::int AS "lifetimeEarned",
           COALESCE(sum(l.points) FILTER (WHERE l.kind = 'REDEEM'), 0)::int AS "redeemed",
           COALESCE(sum(l.points) FILTER (WHERE l.kind = 'EXPIRE'), 0)::int AS "expired",
           COALESCE(sum(l.points) FILTER (WHERE l.kind = 'ADJUST'), 0)::int AS "adjusted"
    FROM loyalty_accounts a
    JOIN loyalty_programs p ON p.id = a.program_id AND p.tenant_id = a.tenant_id
    LEFT JOIN loyalty_transactions l ON l.account_id = a.id AND l.tenant_id = a.tenant_id
    WHERE a.partner_id = ${partnerId}
    GROUP BY a.id, a.program_id, p.code, p.name, p.name_ar, a.status, a.enrolled_at,
             p.valuation_rate, p.tiers
    ORDER BY a.enrolled_at ASC
  `);
  const list = rows.rows as unknown as LoyaltyPartnerAccountSummaryRow[];
  for (const row of list) {
    row.outstanding = row.lifetimeEarned - row.redeemed - row.expired - row.adjusted;
  }
  return list;
}

/**
 * PHASE-061 (W-196 — T-04): the checkout earn hook's workset — the
 * partner's ACTIVE enrollments on ACTIVE programs (the per-program
 * decomposition: a customer in two programs earns on both, each by its
 * own rule — the W-194 S1's own proven shape). The walk-in customer
 * (POS-WALKIN) has no enrollments and the hook is a no-op — the honest
 * skip, never a silent error.
 */
export async function listActiveEnrollmentsForPartner(partnerId: string): Promise<
  { accountId: string; programId: string }[]
> {
  const rows = await tenantTx().execute(sql`
    SELECT a.id AS "accountId", a.program_id AS "programId"
    FROM loyalty_accounts a
    JOIN loyalty_programs p ON p.id = a.program_id AND p.tenant_id = a.tenant_id
    WHERE a.partner_id = ${partnerId} AND a.status = 'ACTIVE' AND p.is_active = true
    ORDER BY a.enrolled_at ASC
  `);
  return rows.rows as unknown as { accountId: string; programId: string }[];
}
