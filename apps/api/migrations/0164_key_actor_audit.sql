-- PHASE-055 (W-92 — T-12, dated 2026-12-05) ·
-- migration 0164 · THE KEY-ACTOR AUDIT FLOOR (the wave's own honest
-- catch, surfaced by the CRM recipe's tested lead-intake arm — the
-- FIRST public-plane audited WRITE ever exercised): the W-84 synthetic
-- key-principal sets userId = the KEY's id («the audit trails on the
-- public plane carry the KEY, never a user»), but audit_events.actor_id
-- FKs users(id) — every audited public-plane write violated the FK and
-- 500'd. The floor: audit_events gains its OWN key-actor axis.
--
--   actor_id stays the USER axis (the FK holds — a user actor rides it).
--   actor_api_key_id is the KEY axis (the composite FK — the key rides
--   its own tenant): a key-principal write's trail names the KEY.
--   The resolution lives in the store's ONE append statement (a user
--   uuid rides actor_id; a key uuid rides actor_api_key_id; anything
--   else keeps riding actor_api_key_id so the FK still refuses garbage).
--
--   ZERO table delta (the catalog stays 405 — an ALTER, not a CREATE).
--   ZERO permission delta (the drift stays 402 = 402).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The key-actor column + its composite FK (the api_keys own unique
--    (id, tenant_id) — the fk_leads_partner composite precedent; NULL
--    tenant_id (platform-scope rows) never fires a composite FK, the
--    SQL standard's own NULL-no-op law).
--> statement-breakpoint
ALTER TABLE "audit_events"
  ADD COLUMN IF NOT EXISTS "actor_api_key_id" uuid;

--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_audit_events_actor_key'
  ) THEN
    ALTER TABLE "audit_events"
      ADD CONSTRAINT fk_audit_events_actor_key
        FOREIGN KEY ("actor_api_key_id", "tenant_id")
        REFERENCES "api_keys" ("id", "tenant_id") ON DELETE RESTRICT;
  END IF;
END
$$;

--> statement-breakpoint
-- The console's per-key trail walk (the 0036 actor-index twin).
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_audit_events_tenant_key_actor_at
  ON "audit_events" ("tenant_id", "actor_api_key_id", "at" DESC);

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 164)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
