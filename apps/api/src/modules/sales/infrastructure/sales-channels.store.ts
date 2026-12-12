import { sql } from "drizzle-orm";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * Sales-channels store (PHASE-060; migration 0203 §3 — D-10's governed
 * registry): at W-180 this carries THE ONE READ the resolution engine's
 * channel-price layer needs (findChannelById — the per-channel price-list
 * link). The registry's full CRUD + the migration-off-free-text law land
 * with the channel wave (W-182, T-09); the writer functions join there.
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

/** The channel registry read (the engine's channel-price layer + the
 * W-182 console's own reads ride this seam). */
export async function findChannelById(id: string): Promise<SalesChannelRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT id, created_at::text AS "createdAt", updated_at::text AS "updatedAt",
      created_by AS "createdBy", code, name, name_ar AS "nameAr",
      price_list_id AS "priceListId", is_active AS "isActive", note, note_ar AS "noteAr"
    FROM sales_channels WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as SalesChannelRow[])[0];
}
