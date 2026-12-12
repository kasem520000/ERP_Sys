import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { getDb, type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * Portal store (PHASE-060 W-186 — T-13; migration 0205 §1 — the master
 * plan's D-14 shape): the ONLY writer of the `portal_accounts` register —
 * the contact-scoped customer-portal logins (the P-05/038 sealed-token
 * plane: SHA-256 + salt, never plaintext, the ONE-TIME reveal at invite
 * time; NEVER a staff session, NEVER identity-inheritance).
 *
 * THE CREDENTIAL SHAPE (the one-index-read law): the revealed credential
 * is "{salt}.{secret}" — the salt rides IN the presented value, so the
 * login hashes FIRST (sha256(salt + "." + secret)) and probes BY the
 * hash through the 0211 definer projection (the UNIQUE token_hash index
 * — the scoped plane's ONE index read per portal session; the 0058
 * agency-callback class). The per-row token_salt column mirrors the
 * embedded salt for audit + rotation bookkeeping.
 *
 * THE STATUS LADDER (the 0205 CHECK floors): INVITED → ACTIVE →
 * SUSPENDED, with the documented re-activation (SUSPENDED → ACTIVE at
 * the console). No path ever re-enters INVITED — a fresh credential is
 * a ROTATION (a new salt+secret pair, the reveal shown once), never a
 * status move. The first successful login flips INVITED → ACTIVE and
 * stamps last_login_at + login_count (the ladder's own meaning).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("sales access requires an ambient tenant scope");
  }
  return context.tx;
}

export type PortalAccountStatus = "INVITED" | "ACTIVE" | "SUSPENDED";

export interface PortalAccountRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  partnerId: string;
  contactId: string | null;
  displayName: string;
  email: string | null;
  status: PortalAccountStatus;
  locale: "ar" | "en";
  lastLoginAt: string | null;
  loginCount: number;
  tokenRevealedAt: string | null;
  note: string | null;
  noteAr: string | null;
}

/** The 0211 definer probe's resolution (the pre-GUC login plane — the
 * pg driver's own snake_case column shape, the agency-callback class). */
export interface PortalLoginResolution {
  tenant_id: string;
  account_id: string;
  partner_id: string;
  contact_id: string | null;
  display_name: string;
  email: string | null;
  account_status: PortalAccountStatus;
  account_locale: "ar" | "en";
}

const COLUMNS = sql`id, created_at::text AS "createdAt", updated_at::text AS "updatedAt",
  created_by AS "createdBy", partner_id AS "partnerId", contact_id AS "contactId",
  display_name AS "displayName", email, status, locale,
  last_login_at::text AS "lastLoginAt", login_count AS "loginCount",
  token_revealed_at::text AS "tokenRevealedAt", note, note_ar AS "noteAr"`;

const SELECT_BY_ID = (id: string) => sql`
  SELECT ${COLUMNS} FROM portal_accounts WHERE id = ${id} LIMIT 1`;

export async function insertAccount(input: {
  partnerId: string;
  contactId: string | null;
  displayName: string;
  email: string | null;
  tokenHash: string;
  tokenSalt: string;
  locale: "ar" | "en";
  note: string | null;
  noteAr: string | null;
  actorId: string | null;
}): Promise<PortalAccountRow> {
  const tx = tenantTx();
  const id = generateUuidV7();
  await tx.execute(sql`
    INSERT INTO portal_accounts (id, tenant_id, created_by, partner_id, contact_id,
                                display_name, email, token_hash, token_salt,
                                token_revealed_at, status, locale, note, note_ar)
    VALUES (${id}, erp.current_tenant_id(), ${input.actorId}, ${input.partnerId},
            ${input.contactId}, ${input.displayName}, ${input.email},
            ${input.tokenHash}, ${input.tokenSalt}, now(), 'INVITED',
            ${input.locale}, ${input.note}, ${input.noteAr})
  `);
  return findAccountById(id).then((row) => row!);
}

export async function findAccountById(id: string): Promise<PortalAccountRow | undefined> {
  const rows = await tenantTx().execute(SELECT_BY_ID(id));
  return (rows.rows as unknown as PortalAccountRow[])[0];
}

/** The console list (the partner axis; never the hashes). */
export async function listAccounts(filter: {
  partnerId?: string;
  limit: number;
}): Promise<PortalAccountRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${COLUMNS} FROM portal_accounts
    WHERE (${filter.partnerId ?? null}::uuid IS NULL OR partner_id = ${filter.partnerId ?? null})
    ORDER BY created_at DESC LIMIT ${filter.limit}
  `);
  return rows.rows as unknown as PortalAccountRow[];
}

export async function updateAccountStatus(
  id: string,
  status: PortalAccountStatus,
): Promise<PortalAccountRow | undefined> {
  const tx = tenantTx();
  await tx.execute(sql`
    UPDATE portal_accounts SET status = ${status}, updated_at = now(),
                               version = version + 1
    WHERE id = ${id}
  `);
  return findAccountById(id);
}

export async function updateAccountLocale(
  id: string,
  locale: "ar" | "en",
): Promise<PortalAccountRow | undefined> {
  const tx = tenantTx();
  await tx.execute(sql`
    UPDATE portal_accounts SET locale = ${locale}, updated_at = now(),
                               version = version + 1
    WHERE id = ${id}
  `);
  return findAccountById(id);
}

/**
 * THE ROTATION (a fresh credential — never a status move): a new salt +
 * secret pair replaces the sealed pair; the reveal is shown ONCE at the
 * rotation response (token_revealed_at re-stamped; the old credential
 * dies at the UPDATE — the UNIQUE hash index keeps the register
 * one-credential-per-account).
 */
export async function rotateAccountToken(input: {
  id: string;
  tokenHash: string;
  tokenSalt: string;
}): Promise<PortalAccountRow | undefined> {
  const tx = tenantTx();
  await tx.execute(sql`
    UPDATE portal_accounts SET token_hash = ${input.tokenHash},
                               token_salt = ${input.tokenSalt},
                               token_revealed_at = now(),
                               updated_at = now(), version = version + 1
    WHERE id = ${input.id}
  `);
  return findAccountById(input.id);
}

/**
 * THE LOGIN PROBE (the 0211 SECURITY DEFINER projection — the 0058
 * agency-callback class): resolves (token-hash) → the account row's
 * identity tuple CROSS-TENANT, before any tenant GUC can exist. The
 * projection never returns SUSPENDED rows — the shape-uniform refusal
 * (unknown token and suspended account render the IDENTICAL typed
 * error at the service; no oracle).
 */
export async function resolveAccountByTokenHash(
  tokenHash: string,
): Promise<PortalLoginResolution | undefined> {
  const db = getDb();
  const rows = await db.execute(sql`
    SELECT * FROM erp.portal_resolve_account(${tokenHash})
  `);
  return (rows.rows as unknown as PortalLoginResolution[])[0];
}

/**
 * THE FIRST-LOGIN FLIP (INVITED → ACTIVE) + the login stamps — runs INSIDE
 * the resolved tenant scope, AFTER the probe (the probe resolves; the
 * tenant scope re-validates the SAME account under RLS — the 038
 * re-validation discipline).
 */
export async function markAccountLogin(accountId: string): Promise<void> {
  const tx = tenantTx();
  await tx.execute(sql`
    UPDATE portal_accounts
    SET status = CASE WHEN status = 'INVITED' THEN 'ACTIVE' ELSE status END,
        last_login_at = now(), login_count = login_count + 1,
        updated_at = now(), version = version + 1
    WHERE id = ${accountId}
  `);
}

/**
 * THE SESSION RESOLUTION (the per-request re-read — the revocation floor):
 * the stateless session token carries ONLY the account pointer; this
 * probe re-reads the account row by PK cross-tenant (the 0211 projection)
 * so a suspended account refuses at EVERY subsequent request — the
 * register IS the revocation list; the token carries none.
 */
export async function resolveSessionAccount(
  accountId: string,
): Promise<PortalLoginResolution | undefined> {
  const db = getDb();
  const rows = await db.execute(sql`
    SELECT * FROM erp.portal_resolve_session_account(${accountId}::uuid)
  `);
  return (rows.rows as unknown as PortalLoginResolution[])[0];
}

/** The per-(tenant, partner, email) uniqueness probe (the 0205 UNIQUE). */
export async function findAccountByPartnerEmail(
  partnerId: string,
  email: string,
): Promise<PortalAccountRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${COLUMNS} FROM portal_accounts
    WHERE partner_id = ${partnerId} AND email = ${email}
    LIMIT 1
  `);
  return (rows.rows as unknown as PortalAccountRow[])[0];
}

/** The partner_contacts probe (the invite's contact-ownership floor): a
 * sales-owned READ-ONLY probe into the partners-owned register (the
 * PHASE-019 service-billing probes' class — existence + ownership only). */
export async function findContactPartnerId(
  contactId: string,
): Promise<string | undefined> {
  const rows = await tenantTx().execute<{ partnerId: string }>(sql`
    SELECT partner_id AS "partnerId" FROM partner_contacts WHERE id = ${contactId} LIMIT 1
  `);
  return (rows.rows as unknown as { partnerId: string }[])[0]?.partnerId;
}

/** The partner's payment-links read (the 056 rows — RENDERED, never
 * generated from the portal): a sales-owned read-only probe joining the
 * payments register to the customer's own invoices (the PHASE-019
 * service-billing probes' class — cross-module READS only, never
 * writes; the payment_links table itself is untouched). */
export interface PortalPaymentLinkRow {
  id: string;
  linkNo: string;
  invoiceId: string;
  invoiceNo: string | null;
  amount: string;
  currencyCode: string;
  status: string;
  providerId: string;
  url: string;
  expiresAt: string;
  createdAt: string;
}

export async function listPaymentLinksForPartner(
  partnerId: string,
  limit: number,
): Promise<PortalPaymentLinkRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT l.id, l.link_no AS "linkNo", l.invoice_id AS "invoiceId",
           i.invoice_no AS "invoiceNo", l.amount::text AS "amount",
           l.currency_code AS "currencyCode", l.status,
           l.provider_id AS "providerId", l.url,
           l.expires_at::text AS "expiresAt", l.created_at::text AS "createdAt"
    FROM payment_links l
    JOIN sales_invoices i ON i.id = l.invoice_id
    WHERE i.customer_id = ${partnerId}
    ORDER BY l.created_at DESC LIMIT ${limit}
  `);
  return rows.rows as unknown as PortalPaymentLinkRow[];
}
