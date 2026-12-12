import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * Sales-channels store (PHASE-060; migration 0203 §3 — D-10's governed
 * registry): at W-180 this carries THE ONE READ the resolution engine's
 * channel-price layer needs (findChannelById — the per-channel price-list
 * link; the read seam kept verbatim below). The registry's full CRUD
 * lands at W-182 (T-09, 0209): the writers + the code probe — the
 * migration-off-free-text law's own store (NEW documents bind the
 * registry by id; existing documents keep their historical text
 * verbatim).
 *
 * THE LAWS THE STORE CARRIES: code is the registry key — UNIQUE per
 * tenant (the 0203 uq_sales_channels_tenant_code floor), IMMUTABLE
 * after create (the update never touches it); the registry rows are
 * LIVING configuration (the update rewrites with the version + 1
 * stamp — the W-181 rules precedent; the priced/agreement HISTORY
 * lives in the frozen registers + document traces, never here); the
 * lifecycle is the single is_active flag (the no-op flips refuse at
 * the service layer).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("sales access requires an ambient tenant scope");
  }
  return context.tx;
}

export interface SalesChannelRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  code: string;
  name: string;
  nameAr: string | null;
  priceListId: string | null;
  isActive: boolean;
  note: string | null;
  noteAr: string | null;
}

const COLUMNS = sql`id, created_at::text AS "createdAt", updated_at::text AS "updatedAt",
  created_by AS "createdBy", code, name, name_ar AS "nameAr",
  price_list_id AS "priceListId", is_active AS "isActive", note, note_ar AS "noteAr"`;

/** The registry write (W-182): is_active defaults true at the 0203 floor —
 * the INSERT stamps no status arm; the created row re-reads below. */
export async function insertChannel(input: {
  code: string;
  name: string;
  nameAr: string | null;
  priceListId: string | null;
  note: string | null;
  noteAr: string | null;
  actorId: string | null;
}): Promise<SalesChannelRow> {
  const tx = tenantTx();
  const id = generateUuidV7();
  await tx.execute(sql`
    INSERT INTO sales_channels (id, tenant_id, created_by, code, name, name_ar,
                                price_list_id, note, note_ar)
    VALUES (${id}, erp.current_tenant_id(), ${input.actorId}, ${input.code},
            ${input.name}, ${input.nameAr}, ${input.priceListId},
            ${input.note}, ${input.noteAr})
  `);
  return (await findChannelById(id))!;
}

/** The channel registry read (the engine's channel-price layer + the
 * W-182 console's own reads ride this seam — the W-180 read kept
 * verbatim, now through the shared projection). */
export async function findChannelById(id: string): Promise<SalesChannelRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${COLUMNS} FROM sales_channels WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as SalesChannelRow[])[0];
}

/** The registry-key probe (the duplicate-code 422's own read — code
 * UNIQUE per tenant, the 0203 floor). */
export async function findChannelByCode(code: string): Promise<SalesChannelRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${COLUMNS} FROM sales_channels WHERE code = ${code} LIMIT 1
  `);
  return (rows.rows as unknown as SalesChannelRow[])[0];
}

export async function listChannels(filter: {
  activeOnly?: boolean;
  limit: number;
}): Promise<SalesChannelRow[]> {
  const activeWhere = filter.activeOnly === true ? sql`AND is_active` : sql``;
  const rows = await tenantTx().execute(sql`
    SELECT ${COLUMNS} FROM sales_channels
    WHERE true ${activeWhere}
    ORDER BY code LIMIT ${filter.limit}
  `);
  return rows.rows as unknown as SalesChannelRow[];
}

/** The configuration update (the W-181 living-register precedent — the
 * version + 1 stamp): the full shape MINUS code — the registry key is
 * IMMUTABLE after create (D-10: the bound documents' id axis never
 * moves under them). */
export async function updateChannel(
  id: string,
  input: {
    name: string;
    nameAr: string | null;
    priceListId: string | null;
    note: string | null;
    noteAr: string | null;
  },
): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE sales_channels
    SET updated_at = now(), version = version + 1,
        name = ${input.name}, name_ar = ${input.nameAr},
        price_list_id = ${input.priceListId}, note = ${input.note}, note_ar = ${input.noteAr}
    WHERE id = ${id}
  `);
}

/** The lifecycle flag flip (is_active — the register's only state; the
 * deactivated channel refuses NEW document bindings at the service). */
export async function flipChannelActive(id: string, isActive: boolean): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE sales_channels
    SET updated_at = now(), version = version + 1, is_active = ${isActive}
    WHERE id = ${id}
  `);
}
