import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("gift-card access requires an ambient tenant scope");
  }
  return context.tx;
}

/**
 * PHASE-061 (W-196 — T-04; CR-31, the master plan's D-04/D-05 shapes):
 * the gift-card core store — the per-tenant card register + the
 * APPEND-ONLY ISSUE/TOP_UP/REDEEM/EXPIRE/VOID/REVERSAL ledger
 * (INV-044's own evidence register). All queries run inside the
 * tenant-context UoW (RLS via `erp.current_tenant_id()`); the pos module
 * owns ONLY these tables — the liability journals post through the
 * accounting module's PostingService seam (never a second posting path).
 *
 * INV-044's FLOORS, layered: (1) the SERVICE floor — every redemption
 * rides `lockCard` (SELECT … FOR UPDATE inside the sale's UoW) and the
 * in-memory bound check; (2) the DB CHECK `ck_gift_cards_balance_floor`
 * (balance >= 0) — the floor of last resort; (3) the offline-sync
 * over-spend AUTO-REVERSES server-side (the REVERSAL row + the companion
 * journal, the D-04 letter). The balance can NEVER go below zero on ANY
 * path.
 */

export interface GiftCardRow {
  id: string;
  code: string;
  name: string | null;
  nameAr: string | null;
  initialAmount: string;
  balance: string;
  currencyCode: string;
  expiresOn: string | null;
  status: "ACTIVE" | "EXPIRED" | "VOID";
  activatedAt: string | null;
  partnerId: string | null;
  note: string | null;
  noteAr: string | null;
}

const CARD_COLUMNS = sql`c.id, c.code, c.name, c.name_ar AS "nameAr",
  c.initial_amount::text AS "initialAmount", c.balance::text AS balance,
  c.currency_code AS "currencyCode", c.expires_on::text AS "expiresOn", c.status,
  c.activated_at::text AS "activatedAt", c.partner_id AS "partnerId", c.note, c.note_ar AS "noteAr"`;

export async function insertCard(input: {
  code: string;
  name: string | null;
  nameAr: string | null;
  initialAmount: string;
  currencyCode: string;
  expiresOn: string | null;
  partnerId: string | null;
  note: string | null;
  noteAr: string | null;
  createdBy: string | null;
}): Promise<GiftCardRow> {
  const id = generateUuidV7();
  await tenantTx().execute(sql`
    INSERT INTO gift_cards (id, tenant_id, code, name, name_ar, initial_amount,
                            balance, currency_code, expires_on, activated_at,
                            activated_by, partner_id, note, note_ar, created_by)
    VALUES (${id}, erp.current_tenant_id(), ${input.code}, ${input.name}, ${input.nameAr},
            ${input.initialAmount}, ${input.initialAmount}, ${input.currencyCode},
            ${input.expiresOn}, now(), ${input.createdBy}, ${input.partnerId},
            ${input.note}, ${input.noteAr}, ${input.createdBy})
  `);
  return findCardById(id) as Promise<GiftCardRow>;
}

export async function findCardById(id: string): Promise<GiftCardRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${CARD_COLUMNS} FROM gift_cards c WHERE c.id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as GiftCardRow[])[0];
}

/** The checkout probe: the card by its human code (status-scoped — a VOID
 * or EXPIRED card is invisible at the counter, never a silent partial). */
export async function findActiveCardByCode(code: string): Promise<GiftCardRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${CARD_COLUMNS} FROM gift_cards c
    WHERE c.code = ${code} AND c.status = 'ACTIVE' LIMIT 1
  `);
  return (rows.rows as unknown as GiftCardRow[])[0];
}

/** The any-status probe (the typed refusals need it — the A7-class
 * honesty: find first, refuse on the status second, never a silent
 * not-found for a VOID/EXPIRED code). */
export async function findCardByCode(code: string): Promise<GiftCardRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${CARD_COLUMNS} FROM gift_cards c WHERE c.code = ${code} LIMIT 1
  `);
  return (rows.rows as unknown as GiftCardRow[])[0];
}

export async function listCards(filter: { status?: "ACTIVE" | "EXPIRED" | "VOID"; limit: number }) {
  const statusClause =
    filter.status === undefined ? sql`` : sql`AND c.status = ${filter.status}`;
  const rows = await tenantTx().execute(sql`
    SELECT ${CARD_COLUMNS} FROM gift_cards c
    WHERE true ${statusClause}
    ORDER BY c.created_at DESC LIMIT ${filter.limit}
  `);
  return rows.rows as unknown as GiftCardRow[];
}

/**
 * THE INV-044 PRIMARY FLOOR (the service floor): the SELECT … FOR UPDATE
 * lock inside the ambient UoW — every redemption path locks the card row
 * FIRST; a concurrent redemption serializes on the row and re-reads the
 * committed balance. The DB CHECK `ck_gift_cards_balance_floor` stands as
 * the floor of last resort behind it.
 */
export async function lockCard(id: string): Promise<GiftCardRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${CARD_COLUMNS} FROM gift_cards c WHERE c.id = ${id} LIMIT 1 FOR UPDATE
  `);
  return (rows.rows as unknown as GiftCardRow[])[0];
}

export async function updateCardBalance(id: string, balance: string): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE gift_cards SET balance = ${balance}, updated_at = now(), version = version + 1
    WHERE id = ${id}
  `);
}

export async function voidCard(id: string): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE gift_cards SET status = 'VOID', updated_at = now(), version = version + 1
    WHERE id = ${id}
  `);
}

export type GiftCardLedgerKind = "ISSUE" | "TOP_UP" | "REDEEM" | "EXPIRE" | "VOID" | "REVERSAL";
export type GiftCardSourceType = "POS_SALE" | "SWEEP" | "ADMIN";

export interface GiftCardLedgerRow {
  id: string;
  cardId: string;
  kind: GiftCardLedgerKind;
  amount: string;
  balanceAfter: string;
  sourceType: GiftCardSourceType;
  sourceId: string | null;
  reversedTransactionId: string | null;
  reversalReason: string | null;
  sweepBatchId: string | null;
  note: string | null;
  createdAt: string;
}

const GC_LEDGER_COLUMNS = sql`g.id, g.card_id AS "cardId", g.kind, g.amount::text AS amount,
  g.balance_after::text AS "balanceAfter", g.source_type AS "sourceType", g.source_id AS "sourceId",
  g.reversed_transaction_id AS "reversedTransactionId", g.reversal_reason AS "reversalReason",
  g.sweep_batch_id AS "sweepBatchId", g.note, g.created_at AS "createdAt"`;

export async function insertGiftCardLedgerRow(input: {
  cardId: string;
  kind: GiftCardLedgerKind;
  amount: string;
  balanceAfter: string;
  sourceType: GiftCardSourceType;
  sourceId: string | null;
  reversedTransactionId: string | null;
  reversalReason: string | null;
  sweepBatchId: string | null;
  note: string | null;
  createdBy: string | null;
}): Promise<GiftCardLedgerRow> {
  const id = generateUuidV7();
  await tenantTx().execute(sql`
    INSERT INTO gift_card_transactions (id, tenant_id, card_id, kind, amount,
                                         balance_after, source_type, source_id,
                                         reversed_transaction_id, reversal_reason,
                                         sweep_batch_id, note, created_by)
    VALUES (${id}, erp.current_tenant_id(), ${input.cardId}, ${input.kind}, ${input.amount},
            ${input.balanceAfter}, ${input.sourceType}, ${input.sourceId},
            ${input.reversedTransactionId}, ${input.reversalReason},
            ${input.sweepBatchId}, ${input.note}, ${input.createdBy})
  `);
  return findGiftCardLedgerRowById(id) as Promise<GiftCardLedgerRow>;
}

export async function findGiftCardLedgerRowById(id: string): Promise<GiftCardLedgerRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${GC_LEDGER_COLUMNS} FROM gift_card_transactions g WHERE g.id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as GiftCardLedgerRow[])[0];
}

export async function listCardLedger(cardId: string, limit: number): Promise<GiftCardLedgerRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${GC_LEDGER_COLUMNS} FROM gift_card_transactions g
    WHERE g.card_id = ${cardId}
    ORDER BY g.created_at ASC, g.id ASC LIMIT ${limit}
  `);
  return rows.rows as unknown as GiftCardLedgerRow[];
}

/** The G-78 roll's per-card fold (W-197's own read): Σ the outstanding
 * card balances per tenant — the register's ONE derivation. */
export async function outstandingCardsTotal(): Promise<{ cards: number; balance: string }> {
  const rows = await tenantTx().execute(sql`
    SELECT count(*)::int AS cards, COALESCE(SUM(balance), 0)::text AS balance
    FROM gift_cards WHERE status = 'ACTIVE'
  `);
  const row = (rows.rows as unknown as { cards: number; balance: string }[])[0];
  return { cards: row?.cards ?? 0, balance: row?.balance ?? "0" };
}

// -- PHASE-061 (W-197 — T-05): the expiry sweep's own reads/writes ------------

/**
 * THE EXPIRY SWEEP'S WORKSET (W-197): the ACTIVE cards whose own expiry
 * stamp has passed — the sweep decides the burn below (a LOADED card
 * posts its EXPIRE row + the breakage journal; a ZERO-BALANCE card only
 * flips its register status — no ledger row: the 0213 amount floor).
 * Ordered by (expires_on, id) — the deterministic burn order. Bounded
 * (the bounded-jobs law, the hr precedent's 500). The AUTHORITATIVE
 * balance is the LOCKED re-read below — a racing checkout redemption
 * serializes on the row lock (the INV-044 primary floor, the same lock
 * the redeem path holds).
 */
export async function listExpiringCardIds(asOf: string, limit: number): Promise<string[]> {
  const rows = await tenantTx().execute(sql`
    SELECT c.id
    FROM gift_cards c
    WHERE c.status = 'ACTIVE' AND c.expires_on IS NOT NULL AND c.expires_on <= ${asOf}
    ORDER BY c.expires_on ASC, c.id ASC
    LIMIT ${limit}
  `);
  return (rows.rows as unknown as { id: string }[]).map((row) => row.id);
}

/**
 * THE REGISTER FLIP (the ACTIVE → EXPIRED transition — the sweep's own
 * act, the W-196 void precedent's shape): the card's lifecycle ends at
 * its expiry; the CHECK floors stand behind it (a VOID card never flips,
 * the status union is closed).
 */
export async function expireCard(id: string): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE gift_cards SET status = 'EXPIRED', updated_at = now(), version = version + 1
    WHERE id = ${id}
  `);
}
