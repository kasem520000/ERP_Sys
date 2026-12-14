/**
 * PHASE-062 (W-222 — T-14, D-13): THE LOCALE PACKS STORE — the ONLY
 * writer of `locale_packs` (the 0225 register): the pluggable
 * additional-locale data plane (H-23). Every statement runs in the
 * caller's ambient tenant UoW; the 0225 RLS grants enforce the tenant
 * isolation; exactly ONE row per (tenant, code)
 * (uq_locale_packs_tenant_code) — the installs are upserts on that
 * natural key; the uninstall is a DELETE of DATA (never history —
 * the 0225 grants' own letter).
 *
 * THE RENDER PROBE (P7 — the 0225 EXPLAIN budget row): the enabled
 * packs' read narrows on (tenant_id, is_enabled) — the
 * ix_locale_packs_tenant_enabled index — and carries the messages
 * jsonb the web's render ladder layers over the EN base (D-13).
 */
import { sql } from "drizzle-orm";

import { requireTenantContext, type TenantDb } from "../../../infra/db/tenant-context";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("locale packs access requires an ambient tenant scope");
  }
  return context.tx;
}

export interface LocalePackRow {
  /** Drizzle's execute<T extends Record<string, unknown>> constraint. */
  [column: string]: unknown;
  readonly id: string;
  readonly code: string;
  readonly name: Record<string, unknown>;
  readonly direction: string;
  readonly messages: Record<string, unknown>;
  readonly packVersion: number;
  readonly isEnabled: boolean;
  readonly note: string | null;
  readonly installedBy: string | null;
  readonly updatedAt: string;
}

const SELECT_COLUMNS = sql`id, code, name, direction, messages,
  pack_version AS "packVersion", is_enabled AS "isEnabled", note,
  installed_by AS "installedBy", updated_at AS "updatedAt"`;

/** The tenant's installed packs — the management list (enabled and
 * disabled together; the settings surface renders the register). */
export async function listForTenant(tenantId: string): Promise<readonly LocalePackRow[]> {
  const rows = await tenantTx().execute<LocalePackRow>(sql`
    SELECT ${SELECT_COLUMNS} FROM locale_packs
    WHERE tenant_id = ${tenantId}
    ORDER BY code ASC`);
  return rows.rows;
}

/** The tenant's ENABLED packs — the render probe (the web seam's one
 * scan; the P7 index's own read). */
export async function listEnabledForTenant(tenantId: string): Promise<readonly LocalePackRow[]> {
  const rows = await tenantTx().execute<LocalePackRow>(sql`
    SELECT ${SELECT_COLUMNS} FROM locale_packs
    WHERE tenant_id = ${tenantId} AND is_enabled = true
    ORDER BY code ASC`);
  return rows.rows;
}

export interface InstallLocalePackInput {
  readonly tenantId: string;
  readonly installedBy: string | null;
  readonly code: string;
  readonly name: Record<string, unknown>;
  readonly direction: "ltr" | "rtl";
  readonly messages: Record<string, unknown>;
  readonly packVersion: number;
  readonly note: string | null;
}

/** The install-from-data upsert: ON CONFLICT (tenant_id, code) — the
 * same pack code re-installed UPDATES the payload in place (the
 * row's version bumps; the pack's own pack_version is the payload's
 * declared version — D-13's install = a row upload). */
export async function upsertForTenant(input: InstallLocalePackInput): Promise<LocalePackRow> {
  const rows = await tenantTx().execute<LocalePackRow>(sql`
    INSERT INTO locale_packs (id, tenant_id, installed_by, code, name, direction,
      messages, pack_version, is_enabled, note)
    VALUES (gen_random_uuid(), ${input.tenantId}, ${input.installedBy}, ${input.code},
      ${JSON.stringify(input.name)}::jsonb, ${input.direction},
      ${JSON.stringify(input.messages)}::jsonb, ${input.packVersion}, true, ${input.note})
    ON CONFLICT (tenant_id, code) DO UPDATE SET
      installed_by = EXCLUDED.installed_by,
      name = EXCLUDED.name,
      direction = EXCLUDED.direction,
      messages = EXCLUDED.messages,
      pack_version = EXCLUDED.pack_version,
      is_enabled = true,
      note = EXCLUDED.note,
      updated_at = now(),
      version = locale_packs.version + 1
    RETURNING ${SELECT_COLUMNS}`);
  const row = rows.rows[0];
  if (row === undefined) {
    throw new Error("locale pack upsert returned no row");
  }
  return row;
}

/** The metadata update — the enable/disable acts and the note (the
 * DATA updates ride the install upsert on the same code; disclosed
 * at the service seam). A provided note of NULL CLEARS the note (the
 * noteProvided flag distinguishes "clear" from "not provided" — the
 * COALESCE trap's own honest answer). Returns null when the id is
 * unknown or foreign (the A7-parity shape — no existence
 * disclosure). */
export async function updateForTenant(
  tenantId: string,
  id: string,
  patch: {
    readonly isEnabled?: boolean;
    readonly noteProvided: boolean;
    readonly note?: string | null;
  },
): Promise<LocalePackRow | null> {
  const enabled = patch.isEnabled ?? null;
  const note = patch.noteProvided ? patch.note ?? null : null;
  const rows = await tenantTx().execute<LocalePackRow>(sql`
    UPDATE locale_packs
    SET is_enabled = CASE WHEN ${enabled} IS NULL THEN is_enabled ELSE ${enabled} END,
      note = CASE WHEN ${patch.noteProvided} THEN ${note} ELSE note END,
      updated_at = now(),
      version = locale_packs.version + 1
    WHERE tenant_id = ${tenantId} AND id = ${id}
    RETURNING ${SELECT_COLUMNS}`);
  return rows.rows[0] ?? null;
}

/** The uninstall — a DELETE of DATA (the 0225 grants' own letter:
 * a pack is installable data, its removal is not history). Returns
 * the removed row, or null when unknown/foreign (the A7 shape). */
export async function deleteForTenant(tenantId: string, id: string): Promise<LocalePackRow | null> {
  const rows = await tenantTx().execute<LocalePackRow>(sql`
    DELETE FROM locale_packs
    WHERE tenant_id = ${tenantId} AND id = ${id}
    RETURNING ${SELECT_COLUMNS}`);
  return rows.rows[0] ?? null;
}
