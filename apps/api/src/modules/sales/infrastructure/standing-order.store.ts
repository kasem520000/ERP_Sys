import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * PHASE-068 (W-326 — T-08, CR-44): the customer standing-order register's
 * own read/write plane — raw SQL through Drizzle's `sql` templates over
 * the ambient tenant transaction (the recurring-invoice.store /
 * collaboration.store precedents), over the W-319 0268 §3 register:
 *
 * - `standing_orders` (§3 — the customer-side `blanket_orders` mirror:
 *   the order template + the cycle + the validity window + the
 *   max-commitment cap + **the `released_amount` accumulator + the
 *   `next_release_date`/`last_release_period_key` per-period cursor —
 *   THE REGISTER'S OWN BINDING** [the release ledger itself NOT a second
 *   register: the generated sales orders ARE the releases, the fences
 *   §8 law]; the over-release typed rejection is the writer's own act,
 *   never a silent cap).
 *
 * **THE GUARDED RELEASE CLAIM is the over-release race floor** (the
 * blanket `releaseBlanketCommitment` mirror — the conditional UPDATE in
 * ONE statement): the claim advances the accumulator + the cursor + the
 * period stamp together, guarded by the ACTIVE status, the expected
 * cursor, the period-key distinctness (the idempotent-per-period-key
 * floor), and the remaining commitment — a lost race matches NOTHING
 * and the caller surfaces the graceful skip or the typed over-release
 * rejection (zero residue: the per-period SAVEPOINT discarded the
 * draft).
 *
 * RLS confines every statement (A1–A10; the W-319 teeth already cover
 * the register).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("standing order access requires an ambient tenant scope");
  }
  return context.tx;
}

/** One standing-order row — the register's own shape (the 0268 §3
 * columns; `lines` rides as the jsonb payload the release passes to the
 * standard order authoring). */
export interface StandingOrderRow {
  id: string;
  standingNo: string;
  customerId: string;
  title: string;
  titleAr: string | null;
  cycle: string;
  validFrom: string;
  validTo: string;
  nextReleaseDate: string;
  lastReleasePeriodKey: string | null;
  maxCommitmentAmount: string;
  releasedAmount: string;
  priceLocked: boolean;
  lines: unknown;
  currencyCode: string;
  status: string;
}

const STANDING_COLUMNS = sql`id, standing_no AS "standingNo", customer_id AS "customerId",
  title, title_ar AS "titleAr", cycle, valid_from AS "validFrom", valid_to AS "validTo",
  next_release_date AS "nextReleaseDate", last_release_period_key AS "lastReleasePeriodKey",
  max_commitment_amount::text AS "maxCommitmentAmount", released_amount::text AS "releasedAmount",
  price_locked AS "priceLocked", lines, currency_code AS "currencyCode", status`;

/** **THE AUTHORING INSERT** — the register lands DRAFT (the ladder:
 * DRAFT → ACTIVE at the activate gate; PAUSED the pause; CLOSED/RETIRED
 * the terminals — UPDATEs, never deletes, D-03). */
export async function insertStandingOrder(input: {
  actorId: string | null;
  standingNo: string;
  customerId: string;
  title: string;
  titleAr: string | null;
  cycle: string;
  validFrom: string;
  validTo: string;
  nextReleaseDate: string;
  maxCommitmentAmount: string;
  priceLocked: boolean;
  lines: unknown;
  currencyCode: string;
}): Promise<StandingOrderRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO standing_orders (id, tenant_id, created_by, standing_no, customer_id, title, title_ar,
                                 cycle, valid_from, valid_to, next_release_date,
                                 max_commitment_amount, price_locked, lines, currency_code, status)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.actorId}, ${input.standingNo},
            ${input.customerId}, ${input.title}, ${input.titleAr}, ${input.cycle},
            ${input.validFrom}, ${input.validTo}, ${input.nextReleaseDate},
            ${input.maxCommitmentAmount}, ${input.priceLocked},
            ${JSON.stringify(input.lines)}::jsonb, ${input.currencyCode}, 'DRAFT')
    RETURNING ${STANDING_COLUMNS}
  `);
  return (rows.rows as unknown as StandingOrderRow[])[0]!;
}

export async function findStandingOrderById(id: string): Promise<StandingOrderRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${STANDING_COLUMNS} FROM standing_orders WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as StandingOrderRow[])[0];
}

/** The register board (the commitment-cap console walk — the status +
 * customer filters riding the register's own vocabulary, the
 * `ix_standing_orders_tenant_customer` probe's own plane). */
export async function listStandingOrders(filter: {
  status?: string;
  customerId?: string;
}): Promise<StandingOrderRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${STANDING_COLUMNS} FROM standing_orders
    WHERE (${filter.status ?? null}::text IS NULL OR status = ${filter.status ?? null})
      AND (${filter.customerId ?? null}::uuid IS NULL OR customer_id = ${filter.customerId ?? null})
    ORDER BY next_release_date, title
  `);
  return rows.rows as unknown as StandingOrderRow[];
}

/** **THE GUARDED LADDER TRANSITION** — the terminal/stop states are
 * UPDATEs, never deletes (D-03); the guard `status = from` makes the
 * transition idempotent-shaped (a raced sibling's flip surfaces as the
 * typed status refusal, never a double move). */
export async function patchStandingOrderStatus(
  id: string,
  from: string,
  to: string,
): Promise<StandingOrderRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE standing_orders
    SET status = ${to}, version = version + 1, updated_at = now()
    WHERE id = ${id} AND status = ${from}
    RETURNING ${STANDING_COLUMNS}
  `);
  return (rows.rows as unknown as StandingOrderRow[])[0];
}

/** **THE GUARDED RELEASE CLAIM — the over-release race floor itself**
 * (the blanket `releaseBlanketCommitment` mirror, on the register's own
 * row — the release ledger is NOT a second register, the generated
 * order IS the release): the accumulator + the cursor + the period
 * stamp advance in ONE conditional statement, guarded by the ACTIVE
 * status, the expected cursor (a raced sibling's advance loses), the
 * period-key distinctness (**the idempotent-per-period-key floor** —
 * the register's `last_release_period_key` is the period's own record),
 * and the remaining commitment (released + the new order's amount ≤
 * max). Returns undefined when the guard rejected: the concurrent
 * double-fire's loser or the raced cap — the caller rolls back its
 * draft with the per-period SAVEPOINT and surfaces the graceful skip
 * or the typed over-release rejection. */
export async function claimStandingRelease(input: {
  standingOrderId: string;
  expectedNextReleaseDate: string;
  periodKey: string;
  advancedNextReleaseDate: string;
  amount: string;
}): Promise<StandingOrderRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE standing_orders SET
      released_amount = released_amount + ${input.amount},
      next_release_date = ${input.advancedNextReleaseDate},
      last_release_period_key = ${input.periodKey},
      version = version + 1, updated_at = now()
    WHERE id = ${input.standingOrderId}
      AND status = 'ACTIVE'
      AND next_release_date = ${input.expectedNextReleaseDate}
      AND (last_release_period_key IS NULL OR last_release_period_key IS DISTINCT FROM ${input.periodKey})
      AND released_amount + ${input.amount} <= max_commitment_amount
    RETURNING ${STANDING_COLUMNS}
  `);
  return (rows.rows as unknown as StandingOrderRow[])[0];
}

/** **THE REPLAY'S CURSOR ADVANCE** — a period whose release already
 * stands (the rewound-cursor view — exactly the racing sibling's
 * committed shape) advances the cursor past the covered period WITHOUT
 * touching the accumulator (the period is already accounted; the
 * catch-up tail resumes). */
export async function claimStandingReplayAdvance(input: {
  standingOrderId: string;
  expectedNextReleaseDate: string;
  periodKey: string;
  advancedNextReleaseDate: string;
}): Promise<StandingOrderRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE standing_orders SET
      next_release_date = ${input.advancedNextReleaseDate},
      version = version + 1, updated_at = now()
    WHERE id = ${input.standingOrderId}
      AND status = 'ACTIVE'
      AND next_release_date = ${input.expectedNextReleaseDate}
      AND last_release_period_key = ${input.periodKey}
    RETURNING ${STANDING_COLUMNS}
  `);
  return (rows.rows as unknown as StandingOrderRow[])[0];
}

/** The tenant's MAIN warehouse probe (the standing release's own stock
 * point — the generated sales order needs the document's warehouse; the
 * recurring store's `findMainBranch` twin). */
export async function findMainWarehouse(): Promise<{ id: string; code: string } | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT id, code FROM warehouses
    WHERE is_active = true AND type = 'STANDARD'
    ORDER BY created_at, id
    LIMIT 1
  `);
  return (rows.rows as unknown as { id: string; code: string }[])[0];
}

/** **THE DUE-BOARD SCAN (the two arms — the W-325 due-scan law)**: the
 * ACTIVE standing orders due at `asOf` (the cursor within the validity
 * window) **+ the standing-cursor arm** — an ACTIVE order whose
 * `last_release_period_key` is the asOf's OWN cycle period stays in the
 * sweep even after the cursor advanced past it, so the replayed sweep
 * surfaces the graceful duplicate skip naming the released commitment
 * (never the silent empty sweep — the W-324 already-generated lesson,
 * carried on the register's own cursor binding). The period key is
 * computed per-order in SQL — the same CASE the W-325 due scan binds
 * (the recurring-cycle domain's own law, mirrored statement for
 * statement). */
export async function listDueStandingOrders(asOf: string): Promise<StandingOrderRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${STANDING_COLUMNS} FROM standing_orders s
    WHERE s.status = 'ACTIVE'
      AND (
        (s.next_release_date <= ${asOf} AND s.next_release_date <= s.valid_to)
        OR s.last_release_period_key = CASE s.cycle
          WHEN 'DAILY' THEN to_char(${asOf}::date, 'YYYY-MM-DD')
          WHEN 'WEEKLY' THEN to_char(${asOf}::date, 'IYYY-"W"IW')
          WHEN 'MONTHLY' THEN to_char(${asOf}::date, 'YYYY-MM')
          WHEN 'QUARTERLY' THEN to_char(${asOf}::date, 'YYYY-"Q"Q')
          WHEN 'YEARLY' THEN to_char(${asOf}::date, 'YYYY')
        END
      )
    ORDER BY s.next_release_date, s.title
  `);
  return rows.rows as unknown as StandingOrderRow[];
}
