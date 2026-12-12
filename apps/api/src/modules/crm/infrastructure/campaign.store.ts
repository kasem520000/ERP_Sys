import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * Campaign store (PHASE-060 T-04; migration 0201 — the master plan's
 * D-04 shape): the ONLY writer of the crm-owned `campaigns`,
 * `campaign_members` and `campaign_costs` tables. Every statement runs in
 * the caller's ambient tenant UoW (INV-018). The rows never post a
 * journal — the costs are a documented MEMO register (the honest
 * boundary: the marketing cost accrual is NOT auto-posted; the ROI
 * computation reads this register + the attributed posted-invoice
 * revenue).
 *
 * THE ATTRIBUTION WINDOW (D-04's own letter): the attributed revenue =
 * Σ total_net of the POSTED invoices whose customer_id ∈ (the campaign's
 * PARTNER members ∪ the partners converted from the campaign's LEAD
 * members) with the invoice_date inside [starts_on, ends_on + 30 days].
 * The 30-day tail is the documented attribution window (SALES_AND_CRM.md
 * §campaigns lands at the docs wave; the ROI computation's own tests pin
 * the window verbatim).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("crm access requires an ambient tenant scope");
  }
  return context.tx;
}

// -- campaigns (D-04 — the register) ----------------------------------------

export interface CampaignRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  name: string;
  nameAr: string | null;
  status: "DRAFT" | "ACTIVE" | "COMPLETED" | "CANCELLED";
  startsOn: string | null;
  endsOn: string | null;
  channelId: string | null;
  note: string | null;
  noteAr: string | null;
}

const CAMPAIGN_COLUMNS = sql`id, created_at::text AS "createdAt", updated_at::text AS "updatedAt",
  created_by AS "createdBy", name, name_ar AS "nameAr", status, starts_on::text AS "startsOn",
  ends_on::text AS "endsOn", channel_id AS "channelId", note, note_ar AS "noteAr"`;

export interface CampaignInsert {
  name: string;
  nameAr: string | null;
  startsOn: string | null;
  endsOn: string | null;
  channelId: string | null;
  note: string | null;
  noteAr: string | null;
  actorId: string | null;
}

export async function insertCampaign(input: CampaignInsert): Promise<CampaignRow> {
  const tx = tenantTx();
  const id = generateUuidV7();
  await tx.execute(sql`
    INSERT INTO campaigns (id, tenant_id, created_by, name, name_ar, status, starts_on,
                           ends_on, channel_id, note, note_ar)
    VALUES (${id}, erp.current_tenant_id(), ${input.actorId}, ${input.name}, ${input.nameAr},
            'DRAFT', ${input.startsOn}, ${input.endsOn}, ${input.channelId}, ${input.note},
            ${input.noteAr})
  `);
  return (await findCampaignById(id))!;
}

export async function findCampaignById(id: string): Promise<CampaignRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${CAMPAIGN_COLUMNS} FROM campaigns WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as CampaignRow[])[0];
}

export async function listCampaigns(filter: { status?: string; limit: number }): Promise<CampaignRow[]> {
  const where = filter.status === undefined ? sql`` : sql`WHERE status = ${filter.status}`;
  const rows = await tenantTx().execute(sql`
    SELECT ${CAMPAIGN_COLUMNS} FROM campaigns ${where}
    ORDER BY created_at DESC LIMIT ${filter.limit}
  `);
  return rows.rows as unknown as CampaignRow[];
}

export interface CampaignPatch {
  name?: string;
  nameAr?: string | null;
  status?: "DRAFT" | "ACTIVE" | "COMPLETED" | "CANCELLED";
  startsOn?: string | null;
  endsOn?: string | null;
  channelId?: string | null;
  note?: string | null;
  noteAr?: string | null;
}

export async function patchCampaign(id: string, patch: CampaignPatch): Promise<void> {
  const sets: ReturnType<typeof sql>[] = [sql`updated_at = now(), version = version + 1`];
  if (patch.name !== undefined) sets.push(sql`name = ${patch.name}`);
  if (patch.nameAr !== undefined) sets.push(sql`name_ar = ${patch.nameAr}`);
  if (patch.status !== undefined) sets.push(sql`status = ${patch.status}`);
  if (patch.startsOn !== undefined) sets.push(sql`starts_on = ${patch.startsOn}`);
  if (patch.endsOn !== undefined) sets.push(sql`ends_on = ${patch.endsOn}`);
  if (patch.channelId !== undefined) sets.push(sql`channel_id = ${patch.channelId}`);
  if (patch.note !== undefined) sets.push(sql`note = ${patch.note}`);
  if (patch.noteAr !== undefined) sets.push(sql`note_ar = ${patch.noteAr}`);
  await tenantTx().execute(sql`
    UPDATE campaigns SET ${sql.join(sets, sql`, `)} WHERE id = ${id}
  `);
}

// -- members (D-04 — the LEAD|PARTNER attribution register) -------------------

export interface CampaignMemberRow {
  id: string;
  createdAt: string;
  campaignId: string;
  memberType: "LEAD" | "PARTNER";
  leadId: string | null;
  partnerId: string | null;
  joinedAt: string;
  note: string | null;
}

export async function insertCampaignMember(input: {
  campaignId: string;
  memberType: "LEAD" | "PARTNER";
  leadId: string | null;
  partnerId: string | null;
  note: string | null;
}): Promise<CampaignMemberRow> {
  const tx = tenantTx();
  const id = generateUuidV7();
  await tx.execute(sql`
    INSERT INTO campaign_members (id, tenant_id, campaign_id, member_type, lead_id,
                                  partner_id, note)
    VALUES (${id}, erp.current_tenant_id(), ${input.campaignId}, ${input.memberType},
            ${input.leadId}, ${input.partnerId}, ${input.note})
  `);
  const rows = await tx.execute(sql`
    SELECT id, created_at::text AS "createdAt", campaign_id AS "campaignId",
           member_type AS "memberType", lead_id AS "leadId", partner_id AS "partnerId",
           joined_at::text AS "joinedAt", note
    FROM campaign_members WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as CampaignMemberRow[])[0]!;
}

export async function listCampaignMembers(campaignId: string): Promise<CampaignMemberRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT id, created_at::text AS "createdAt", campaign_id AS "campaignId",
           member_type AS "memberType", lead_id AS "leadId", partner_id AS "partnerId",
           joined_at::text AS "joinedAt", note
    FROM campaign_members WHERE campaign_id = ${campaignId}
    ORDER BY joined_at
  `);
  return rows.rows as unknown as CampaignMemberRow[];
}

export async function deleteCampaignMember(id: string): Promise<void> {
  await tenantTx().execute(sql`
    DELETE FROM campaign_members WHERE id = ${id}
  `);
}

// -- costs (D-04 — the memo register) ----------------------------------------

export interface CampaignCostRow {
  id: string;
  createdAt: string;
  campaignId: string;
  incurredOn: string;
  amount: string;
  currencyCode: string;
  category: string | null;
  note: string | null;
  noteAr: string | null;
}

export async function insertCampaignCost(input: {
  campaignId: string;
  incurredOn: string;
  amount: string;
  currencyCode: string;
  category: string | null;
  note: string | null;
  noteAr: string | null;
}): Promise<CampaignCostRow> {
  const tx = tenantTx();
  const id = generateUuidV7();
  await tx.execute(sql`
    INSERT INTO campaign_costs (id, tenant_id, campaign_id, incurred_on, amount,
                                currency_code, category, note, note_ar)
    VALUES (${id}, erp.current_tenant_id(), ${input.campaignId}, ${input.incurredOn},
            ${input.amount}, ${input.currencyCode}, ${input.category}, ${input.note},
            ${input.noteAr})
  `);
  return (await findCampaignCostById(id))!;
}

export async function findCampaignCostById(id: string): Promise<CampaignCostRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT id, created_at::text AS "createdAt", campaign_id AS "campaignId",
           incurred_on::text AS "incurredOn", amount::text AS "amount",
           currency_code AS "currencyCode", category, note, note_ar AS "noteAr"
    FROM campaign_costs WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as CampaignCostRow[])[0];
}

export async function listCampaignCosts(campaignId: string): Promise<CampaignCostRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT id, created_at::text AS "createdAt", campaign_id AS "campaignId",
           incurred_on::text AS "incurredOn", amount::text AS "amount",
           currency_code AS "currencyCode", category, note, note_ar AS "noteAr"
    FROM campaign_costs WHERE campaign_id = ${campaignId}
    ORDER BY incurred_on, created_at
  `);
  return rows.rows as unknown as CampaignCostRow[];
}

export async function deleteCampaignCost(id: string): Promise<void> {
  await tenantTx().execute(sql`
    DELETE FROM campaign_costs WHERE id = ${id}
  `);
}

// -- the ROI computation (D-04 — the attribution window law) -----------------

export interface CampaignRoiRow {
  campaignId: string;
  memberCount: number;
  attributedRevenue: string;
  totalCost: string;
  /** ROI ×100 — attributed revenue ÷ Σ costs (NULL when the costs are 0 —
   * the honest division guard, never an Infinity). */
  roiPercent: string | null;
  attributedInvoiceCount: number;
}

/**
 * The campaign's ROI: the attributed revenue (the POSTED invoices whose
 * customer is a member partner OR a lead-converted partner, dated inside
 * [starts_on, ends_on + 30 days]) versus Σ costs. The lead-conversion
 * attribution joins through the LEAD members' converted partners
 * (leads.partner_id — the provenance link the shipped lead plane carries).
 */
export async function campaignRoi(campaignId: string): Promise<CampaignRoiRow> {
  const rows = await tenantTx().execute(sql`
    WITH members AS (
      SELECT member_type, lead_id, partner_id FROM campaign_members
      WHERE campaign_id = ${campaignId}
    ),
    attributed_partners AS (
      SELECT partner_id FROM members WHERE member_type = 'PARTNER' AND partner_id IS NOT NULL
      UNION
      SELECT l.partner_id FROM members m JOIN leads l ON l.id = m.lead_id
      WHERE m.member_type = 'LEAD' AND l.partner_id IS NOT NULL
    ),
    revenue AS (
      SELECT COALESCE(sum(i.total_net), 0)::text AS "attributedRevenue",
             count(*)::int AS "attributedInvoiceCount"
      FROM sales_invoices i
      WHERE i.status = 'POSTED'
        AND i.customer_id IN (SELECT partner_id FROM attributed_partners)
        AND i.invoice_date >= COALESCE((SELECT starts_on FROM campaigns WHERE id = ${campaignId}), '1900-01-01')
        AND i.invoice_date <= COALESCE((SELECT ends_on + 30 FROM campaigns WHERE id = ${campaignId}), '2100-12-31')
    ),
    costs AS (
      SELECT COALESCE(sum(amount), 0)::text AS "totalCost" FROM campaign_costs
      WHERE campaign_id = ${campaignId}
    ),
    member_count AS (
      SELECT count(*)::int AS n FROM members
    )
    SELECT ${campaignId}::text AS "campaignId", mc.n AS "memberCount",
           r."attributedRevenue", c."totalCost",
           CASE WHEN c."totalCost"::numeric > 0
                THEN round(((r."attributedRevenue"::numeric - c."totalCost"::numeric)
                       / c."totalCost"::numeric) * 100, 2)::text
           END AS "roiPercent",
           r."attributedInvoiceCount"
    FROM revenue r, costs c, member_count mc
  `);
  return (rows.rows as unknown as CampaignRoiRow[])[0]!;
}
