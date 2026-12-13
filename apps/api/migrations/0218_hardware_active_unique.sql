-- PHASE-061 (W-202 — T-11/T-12, dated 2026-12-13) ·
-- migration 0218 · THE HARDWARE ACTIVE-UNIQUE REPAIR (the honest catch
-- of the W-202 register wave, self-caught at the wave's own DB spec and
-- repaired in the SAME increment — the W-199 DI-repair precedent's
-- class): the 0214 constraint `uq_pos_hardware_profiles_active` was
-- shipped as a FULL unique over (tenant, terminal, device_kind,
-- serial_path) while its own comment documents "exactly ONE ACTIVE
-- profile per (terminal, device_kind, serial_path) — a second ACTIVE
-- binding of the same device to the same station is a duplicate by
-- shape" (the 0214 §2 header, verbatim). The full-unique contradicts
-- the documented intent: it refuses the REPLACEMENT row after a
-- soft-deactivation (the register's own soft-active law — deactivation
-- is an UPDATE, the row stays as frozen evidence, the freed slot
-- accepts the replacement) and freezes the slot forever at ONE ROW.
--
--   §1 THE REPAIR: drop the mis-scoped CONSTRAINT and recreate the same
--     NAME as a PARTIAL UNIQUE INDEX scoped to the ACTIVE rows
--     (`WHERE is_active = true`, NULLS NOT DISTINCT carried verbatim —
--     the 0201 campaign_members precedent). The documented law now
--     holds exactly: one ACTIVE binding per station slot; inactive
--     rows co-exist as history (the soft-active law).
--
--   THE SLOT DISCLOSURE (the 0216 fifth-slot class): ZERO new tables
--   (the catalog 472 UNCHANGED), ZERO RLS rows (the 0215 policies on
--   pos_hardware_profiles stand verbatim — the table's own grants
--   untouched), ZERO grants changes — ONE constraint dropped, ONE
--   partial unique index created. The chain 217 → 218, the
--   migrations.ts pin + the journal + the migration spec's copy
--   extended in the same increment (the W-134 mirror class).

ALTER TABLE "pos_hardware_profiles" DROP CONSTRAINT "uq_pos_hardware_profiles_active";
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_pos_hardware_profiles_active"
  ON "pos_hardware_profiles" ("tenant_id", "terminal_id", "device_kind", "serial_path")
  NULLS NOT DISTINCT
  WHERE ("is_active" = true);
--> statement-breakpoint
COMMENT ON INDEX "uq_pos_hardware_profiles_active" IS 'PHASE-061 (W-202, T-11/T-12): the ACTIVE-unique repair — the 0214 full unique contradicted its own documented law ("exactly ONE ACTIVE per station slot"); the partial index restores the soft-active contract (one ACTIVE binding per terminal × kind × serial path; inactive rows co-exist as frozen history) / إصلاح قيد التفرد النشط: فهرس جزئي يضبط ملفاً نشطاً واحداً لكل محطة ونوع ومسار، وتبقى الصفوف المعطلة سجلاً محفوظاً';

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 218)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
