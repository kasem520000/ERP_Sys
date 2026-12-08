-- PHASE-058 (W-136 — T-04, dated 2026-12-08) ·
-- migration 0190 · THE SCIM-ACTOR AUDIT FLOOR (the in-flight addition
-- law: a mid-wave DDL need lands as its OWN dated slot, never an edit
-- to a shipped slot — the journal's append-only law; the 0164
-- key-actor precedent VERBATIM).
--
--   The W-136 SCIM plane's own honest catch, surfaced by this wave's DB
--   spec: the provisioning audit trails carry the TOKEN's identity
--   («the actor = the SCIM TOKEN — the audit trails carry the
--   credential's identity, never a fabricated user» — D-05's own
--   letter), but the 0164 resolution routes every non-user uuid onto
--   actor_api_key_id (the api_keys composite FK) — a scim_tokens uuid
--   violates that FK and the write 500s. The floor, exactly as 0164
--   built it for the api-key class:
--
--   actor_id stays the USER axis (the users FK holds).
--   actor_api_key_id stays the KEY axis (the api_keys composite FK).
--   actor_scim_token_id is the SCIM TOKEN axis (the composite FK to
--   scim_tokens(id, tenant_id) — the token rides its own tenant).
--   The resolution lives in the store's ONE append statement (a user
--   uuid rides actor_id; a scim-token uuid rides actor_scim_token_id;
--   anything else keeps riding actor_api_key_id so the FK still
--   refuses garbage — the floor never silently drops an actor).
--
--   ZERO table delta (an ALTER, not a CREATE — ENTITY_CATALOG stays
--   437; the catalog counts TABLES). ZERO permission delta (the drift
--   stays 431 = 431). The chain 189 → 190.
--
--   Identity surfaces only — NO journal contact, NO ledger (the ID_LEDGER's
--   058 row carries NONE — لا كتابة خارجها).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The scim-token-actor column + its composite FK (the scim_tokens own
--    unique (id, tenant_id); NULL tenant_id (platform-scope rows) never
--    fires a composite FK, the SQL standard's own NULL-no-op law).
--> statement-breakpoint
ALTER TABLE "audit_events"
  ADD COLUMN IF NOT EXISTS "actor_scim_token_id" uuid;

--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_audit_events_actor_scim_token'
  ) THEN
    ALTER TABLE "audit_events"
      ADD CONSTRAINT fk_audit_events_actor_scim_token
        FOREIGN KEY ("actor_scim_token_id", "tenant_id")
        REFERENCES "scim_tokens" ("id", "tenant_id") ON DELETE RESTRICT;
  END IF;
END
$$;

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 190)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
