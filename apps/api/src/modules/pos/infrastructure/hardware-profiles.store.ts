/**
 * PHASE-061 (W-202 — T-11/T-12, D-11): THE HARDWARE PROFILE STORE — the
 * ONLY writer of `pos_hardware_profiles` (the 0214 register, W-193's
 * own migration — the table pre-dates this wave; this store + the CRUD
 * surface land here). Every statement runs in the caller's ambient
 * tenant UoW (the stores-before-pattern); the 0214 RLS grants enforce
 * the tenant isolation, and the ACTIVE uniqueness
 * (`uq_pos_hardware_profiles_active` on terminal × kind × serial path)
 * is the store's own honest backstop — the service surfaces the
 * collision typed (409), never a silent second row.
 *
 * THE SOFT-ACTIVE LAW (D-11: "the soft active flag"): deactivation is an
 * UPDATE (is_active = false) — the row is frozen evidence (the register
 * keeps the retired hardware's history), NEVER a DELETE (the 0214
 * grants block's own class — the api-tokens revoke law verbatim).
 */
import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { requireTenantContext, type TenantDb } from "../../../infra/db/tenant-context";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("hardware profile access requires an ambient tenant scope");
  }
  return context.tx;
}

export type HardwareDeviceKind = "PRINTER" | "DRAWER" | "DISPLAY" | "SCALE" | "LABEL";
export type HardwareConnectionKind = "WEBUSB" | "WEBSERIAL" | "BRIDGE";

export interface PosHardwareProfileRow {
  readonly id: string;
  readonly terminalId: string;
  readonly deviceKind: HardwareDeviceKind;
  readonly connection: HardwareConnectionKind;
  readonly vendorId: number | null;
  readonly productId: number | null;
  readonly serialPath: string | null;
  readonly label: string;
  readonly labelAr: string | null;
  readonly overrides: Record<string, unknown>;
  readonly isActive: boolean;
  readonly lastTestedAt: string | null;
  readonly lastTestResult: string | null;
  readonly note: string | null;
  readonly noteAr: string | null;
  readonly createdBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

const PROFILE_COLUMNS = sql`id, terminal_id AS "terminalId", device_kind AS "deviceKind",
  connection, vendor_id AS "vendorId", product_id AS "productId",
  serial_path AS "serialPath", label, label_ar AS "labelAr", overrides,
  is_active AS "isActive", last_tested_at AS "lastTestedAt",
  last_test_result AS "lastTestResult", note, note_ar AS "noteAr",
  created_by AS "createdBy", created_at AS "createdAt", updated_at AS "updatedAt"`;

export interface InsertProfileInput {
  readonly terminalId: string;
  readonly deviceKind: HardwareDeviceKind;
  readonly connection: HardwareConnectionKind;
  readonly vendorId: number | null;
  readonly productId: number | null;
  readonly serialPath: string | null;
  readonly label: string;
  readonly labelAr: string | null;
  readonly overrides: Record<string, unknown>;
  readonly note: string | null;
  readonly noteAr: string | null;
  readonly createdBy: string | null;
}

/** Insert a profile row — the ACTIVE uniqueness is the uq backstop's own
 * catch (the service maps the constraint violation to the typed 409). */
export async function insertProfile(input: InsertProfileInput): Promise<string> {
  const id = generateUuidV7();
  await tenantTx().execute(sql`
    INSERT INTO "pos_hardware_profiles" ("id", "tenant_id", "created_by", "terminal_id",
      "device_kind", "connection", "vendor_id", "product_id", "serial_path", "label", "label_ar",
      "overrides", "is_active", "note", "note_ar")
    VALUES (${id}, ${requireTenantContext().tenantId}, ${input.createdBy}, ${input.terminalId},
      ${input.deviceKind}, ${input.connection}, ${input.vendorId}, ${input.productId},
      ${input.serialPath}, ${input.label}, ${input.labelAr},
      ${JSON.stringify(input.overrides)}::jsonb, true, ${input.note}, ${input.noteAr})
  `);
  return id;
}

export async function findProfileById(id: string): Promise<PosHardwareProfileRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${PROFILE_COLUMNS} FROM "pos_hardware_profiles" WHERE "id" = ${id}
  `);
  return (rows.rows as unknown as PosHardwareProfileRow[])[0];
}

/** The register (newest first), optionally narrowed to one terminal. */
export async function listProfiles(
  terminalId: string | null,
  limit: number,
): Promise<readonly PosHardwareProfileRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${PROFILE_COLUMNS} FROM "pos_hardware_profiles"
    ${terminalId === null ? sql`` : sql`WHERE "terminal_id" = ${terminalId}`}
    ORDER BY "is_active" DESC, "created_at" DESC LIMIT ${limit}
  `);
  return rows.rows as unknown as PosHardwareProfileRow[];
}

export interface UpdateProfileInput {
  readonly connection?: HardwareConnectionKind;
  readonly vendorId?: number | null;
  readonly productId?: number | null;
  readonly serialPath?: string | null;
  readonly label?: string;
  readonly labelAr?: string | null;
  readonly overrides?: Record<string, unknown>;
  readonly isActive?: boolean;
  readonly note?: string | null;
  readonly noteAr?: string | null;
}

/** Update a profile — the soft-active flip rides the SAME path (an
 * UPDATE, never a DELETE); the ACTIVE uniqueness backstop holds here
 * too (a re-activation colliding with a live twin refuses typed). */
export async function updateProfile(id: string, input: UpdateProfileInput): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE "pos_hardware_profiles" SET
      "connection" = COALESCE(${input.connection ?? null}, "connection"),
      "vendor_id" = ${input.vendorId === undefined ? sql`"vendor_id"` : input.vendorId},
      "product_id" = ${input.productId === undefined ? sql`"product_id"` : input.productId},
      "serial_path" = ${input.serialPath === undefined ? sql`"serial_path"` : input.serialPath},
      "label" = COALESCE(${input.label ?? null}, "label"),
      "label_ar" = ${input.labelAr === undefined ? sql`"label_ar"` : input.labelAr},
      "overrides" = ${input.overrides === undefined ? sql`"overrides"` : sql`${JSON.stringify(input.overrides)}::jsonb`},
      "is_active" = COALESCE(${input.isActive === undefined ? null : input.isActive}, "is_active"),
      "note" = ${input.note === undefined ? sql`"note"` : input.note},
      "note_ar" = ${input.noteAr === undefined ? sql`"note_ar"` : input.noteAr},
      "updated_at" = now(), "version" = "version" + 1
    WHERE "id" = ${id}
  `);
}

/** The test-ack stamp (the panel's test action reports the W-200
 * service's ack back to the row — the register keeps the physical
 * evidence trail). */
export async function stampTestResult(id: string, result: string): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE "pos_hardware_profiles" SET
      "last_tested_at" = now(), "last_test_result" = ${result},
      "updated_at" = now(), "version" = "version" + 1
    WHERE "id" = ${id}
  `);
}
