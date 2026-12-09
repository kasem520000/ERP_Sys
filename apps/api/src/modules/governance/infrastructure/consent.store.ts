import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { requireTenantContext, type TenantDb } from "../../../infra/db/tenant-context";

/**
 * PHASE-058 (W-141 — T-09, CR-28/G-02, dated 2026-12-09): THE CONSENT
 * STORE — the ONLY writer of `consent_records` (0183's own register, the
 * W-133 foundation). Every statement runs in the caller's ambient tenant
 * UoW (the stores-before pattern; the dsr.store's own class).
 *
 * THE HONEST TERMINAL: this register has NO delete (the 0183 grants
 * block — SELECT/INSERT/UPDATE only). A withdrawn consent is FROZEN
 * EVIDENCE, never a deleted row; a re-grant REPLACES its own record (the
 * idempotent upsert — the (tenant, contact, purpose, channel) unique's
 * own law) and the append-only audit ledger carries the history (the
 * consent.granted/consent.withdrawn events — the row is the CURRENT
 * state, the ledger is the evidence trail).
 *
 * THE SUPPRESSION PROBE (D-12): the read the 041 outbox performs at the
 * enqueue seam — the partner's contact resolved BY THE RECIPIENT ADDRESS
 * (the email for EMAIL, the phone for WHATSAPP/SMS), the consent row for
 * the declared purpose + channel; a WITHDRAWN row suppresses, a granted
 * or ABSENT row never does (the ADDITIVE law: absent consent rows never
 * widen an existing behavior).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("consent record access requires an ambient tenant scope");
  }
  return context.tx;
}

/** The register row. */
export interface ConsentRow {
  readonly id: string;
  readonly partnerContactId: string;
  readonly partnerId: string | null;
  readonly contactName: string | null;
  readonly contactEmail: string | null;
  readonly contactPhone: string | null;
  readonly purpose: string;
  readonly channel: "EMAIL" | "WHATSAPP" | "SMS";
  readonly grantedAt: string;
  readonly withdrawnAt: string | null;
  readonly evidenceSource: string | null;
  readonly notes: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly version: number;
}

const CONSENT_COLUMNS = sql`c.id, c.partner_contact_id AS "partnerContactId",
  pc.partner_id AS "partnerId", pc.name AS "contactName",
  pc.email AS "contactEmail", pc.phone AS "contactPhone",
  c.purpose, c.channel, c.granted_at AS "grantedAt",
  c.withdrawn_at AS "withdrawnAt", c.evidence_source AS "evidenceSource",
  c.notes, c.created_at AS "createdAt", c.updated_at AS "updatedAt", c.version`;

const FROM = sql`FROM consent_records c
  JOIN partner_contacts pc ON pc.id = c.partner_contact_id AND pc.tenant_id = c.tenant_id`;

export interface GrantConsentInput {
  readonly partnerContactId: string;
  readonly purpose: string;
  readonly channel: "EMAIL" | "WHATSAPP" | "SMS";
  readonly evidenceSource: string;
  readonly notes: string | null;
  readonly grantedBy: string | null;
}

/**
 * THE GRANT UPSERT (the idempotent replace — the 0183 law): the
 * (tenant, contact, purpose, channel) row REPLACES its own record (a
 * fresh granted_at, the withdrawal cleared) — the row is the CURRENT
 * state; the append-only audit ledger carries the history.
 */
export async function upsertGrant(
  tx: TenantDb,
  input: GrantConsentInput,
): Promise<string> {
  const id = generateUuidV7();
  const result = await tx.execute<{ id: string }>(sql`
    INSERT INTO consent_records (id, tenant_id, created_by, partner_contact_id,
      purpose, channel, granted_at, evidence_source, notes)
    VALUES (${id}, ${requireTenantContext().tenantId}, ${input.grantedBy},
      ${input.partnerContactId}, ${input.purpose}, ${input.channel}, now(),
      ${input.evidenceSource}, ${input.notes})
    ON CONFLICT (tenant_id, partner_contact_id, purpose, channel)
    DO UPDATE SET granted_at = now(), withdrawn_at = NULL,
      evidence_source = EXCLUDED.evidence_source, notes = EXCLUDED.notes,
      updated_at = now(), version = consent_records.version + 1,
      updated_by = EXCLUDED.created_by
    RETURNING id
  `);
  return result.rows[0]!.id;
}

export async function findConsentById(id: string): Promise<ConsentRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${CONSENT_COLUMNS} ${FROM} WHERE c.id = ${id}
  `);
  return (rows.rows as unknown as ConsentRow[])[0];
}

/**
 * THE WITHDRAWAL write (the idempotent terminal — an already-withdrawn
 * row never re-stamps; the frozen-evidence law: withdrawn_at rides the
 * row, never a delete).
 */
export async function markWithdrawn(id: string, actorId: string | null): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE consent_records SET
      withdrawn_at = now(), updated_at = now(), version = version + 1,
      updated_by = ${actorId}
    WHERE id = ${id} AND withdrawn_at IS NULL
  `);
}

export async function listConsents(filter?: {
  readonly partnerContactId?: string;
  readonly purpose?: string;
  readonly channel?: ConsentRow["channel"];
}): Promise<readonly ConsentRow[]> {
  // The conditional-fragment shape (the dsr.store's listRequests class):
  // a `TRUE` clause per absent filter — never an untyped null param.
  const contactClause =
    filter?.partnerContactId === undefined
      ? sql`TRUE`
      : sql`c.partner_contact_id = ${filter.partnerContactId}`;
  const purposeClause =
    filter?.purpose === undefined ? sql`TRUE` : sql`c.purpose = ${filter.purpose}`;
  const channelClause =
    filter?.channel === undefined ? sql`TRUE` : sql`c.channel = ${filter.channel}`;
  const rows = await tenantTx().execute(sql`
    SELECT ${CONSENT_COLUMNS} ${FROM}
    WHERE ${contactClause} AND ${purposeClause} AND ${channelClause}
    ORDER BY pc.name, c.purpose, c.channel
  `);
  return rows.rows as unknown as ConsentRow[];
}

/** The contact-existence probe (the grant's A7 floor rides it). */
export async function contactExists(contactId: string): Promise<boolean> {
  const rows = await tenantTx().execute<{ exists: boolean }>(sql`
    SELECT EXISTS (
      SELECT 1 FROM partner_contacts
      WHERE tenant_id = ${requireTenantContext().tenantId} AND id = ${contactId}
    ) AS exists
  `);
  return rows.rows[0]?.exists === true;
}

/**
 * THE SUPPRESSION PROBE (D-12): does a WITHDRAWN consent row suppress the
 * send? The partner's contact resolves BY THE RECIPIENT ADDRESS (the
 * email for EMAIL — case-insensitive; the phone for WHATSAPP/SMS); the
 * declared purpose + channel pin the matrix cell. A granted or ABSENT
 * row never suppresses (the ADDITIVE law — the register's only power
 * over the existing send behavior is the explicit withdrawal).
 */
export async function withdrawalSuppresses(input: {
  readonly channel: "EMAIL" | "WHATSAPP" | "SMS";
  readonly recipient: string;
  readonly partnerId: string;
  readonly purpose: string;
}): Promise<boolean> {
  const rows = await tenantTx().execute<{ suppressed: boolean }>(sql`
    SELECT EXISTS (
      SELECT 1
      FROM consent_records cr
      JOIN partner_contacts pc
        ON pc.id = cr.partner_contact_id AND pc.tenant_id = cr.tenant_id
      WHERE cr.tenant_id = ${requireTenantContext().tenantId}
        AND pc.partner_id = ${input.partnerId}
        AND CASE WHEN ${input.channel} = 'EMAIL'
                 THEN lower(pc.email) = lower(${input.recipient})
                 ELSE pc.phone = ${input.recipient} END
        AND cr.purpose = ${input.purpose}
        AND cr.channel = ${input.channel}
        AND cr.withdrawn_at IS NOT NULL
    ) AS suppressed
  `);
  return rows.rows[0]?.suppressed === true;
}
