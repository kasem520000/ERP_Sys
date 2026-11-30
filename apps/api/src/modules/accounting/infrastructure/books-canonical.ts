import { sql } from "drizzle-orm";

import { requireTenantContext } from "../../../infra/db/tenant-context";
import type { TenantDb } from "../../../infra/db/client";

/**
 * PHASE-053 (W-58 — item 17/R-02/D-14, the ruling (د)) — THE CANONICAL
 * BOOKS SET: the `accounting_books` register's two rows (IFRS the
 * default + ZAKAT the alternate), materialized for NEW tenants at the
 * provisioning site (the 0141 §1b seed's existing-tenant sweep is the
 * same canonical source — one source, both paths; the
 * statutory-canonical precedent's own shape, never an ad hoc SQL
 * copy). Idempotent per (tenant, code) — byte-stable on re-run.
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("canonical books materialization requires an ambient tenant scope");
  }
  return context.tx;
}

export async function materializeCanonicalBooks(): Promise<void> {
  await tenantTx().execute(sql`
    INSERT INTO accounting_books
      (id, tenant_id, code, name, name_ar, is_default, status)
    VALUES
      (gen_random_uuid(), erp.current_tenant_id(), 'IFRS',
       'IFRS (default base)', 'الأساس الدولي (الافتراضي)', true, 'ACTIVE'),
      (gen_random_uuid(), erp.current_tenant_id(), 'ZAKAT',
       'Zakat base (reconciling entries)', 'أساس الزكاة (قيود التسوية)', false, 'ACTIVE')
    ON CONFLICT ("tenant_id", "code") DO NOTHING
  `);
}
