-- PHASE-055 (W-88 — T-08, dated 2026-12-05) ·
-- migration 0162 · THE WEBHOOK CONSTRAINT SHAPE FIX (the 2201B law
-- applied to 0157's own two latent violations): PostgreSQL regex
-- repetition counts cap at 255 — the documented house law (the 0140
-- travel-requests precedent's own comment: «the 500-bound rides
-- length() with the no-newline class, never an invalid {1,500}
-- repetition»). 0157's `ck_webhook_endpoints_url_shape` carried
-- `{4,500}` and `ck_webhook_endpoints_secret_shapes` carried
-- `{16,1024}` on the ciphertext arm — BOTH bounds exceed the 255 cap.
--
--   THE LATENT CLASS, disclosed: the DDL itself SUCCEEDS (PG compiles
--   a CHECK's regex lazily — at EVALUATION time, never at CREATE time),
--   so the chain-from-zero runs green while the constraint is a loaded
--   refusal — the FIRST webhook_endpoints INSERT (W-88's engine wave,
--   the register's first writer) surfaced it: «invalid regular
--   expression: invalid repetition count(s)». The honest fix is THIS
--   dated slot, never a 0157 edit (the journal's append-only law).
--
--   THE FIX (both constraints rebuilt in the 2201B shape): the bounded
--   repetition becomes the open-ended `{n,}` + char_length() carries
--   the upper bound — the same shape 0140 set. The iv/tag arms
--   (`{16,64}` — within the cap) keep their original letters.
--
--   THE DISCLOSURE: zero table delta (the catalog stays 405); the
--   drift 401 = 401 unchanged; the chain 161 → 162.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The URL shape floor (the transport floor — https only, the class
--    part ≥ 4 chars, the whole ≤ 500 via char_length; the 2201B shape).
--> statement-breakpoint
ALTER TABLE "webhook_endpoints" DROP CONSTRAINT IF EXISTS ck_webhook_endpoints_url_shape;

--> statement-breakpoint
ALTER TABLE "webhook_endpoints" ADD CONSTRAINT ck_webhook_endpoints_url_shape
  CHECK (
    "url" ~ '^https://[A-Za-z0-9._~:/?#\[\]@!$&''()*+,;=%-]{4,}$'
    AND char_length("url") BETWEEN 12 AND 500
  );

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The sealed-secret shape floors (the AES-256-GCM envelope's own
--    triple — base64url bodies; the ciphertext's 1024 bound rides
--    char_length, never the invalid {16,1024} repetition).
--> statement-breakpoint
ALTER TABLE "webhook_endpoints" DROP CONSTRAINT IF EXISTS ck_webhook_endpoints_secret_shapes;

--> statement-breakpoint
ALTER TABLE "webhook_endpoints" ADD CONSTRAINT ck_webhook_endpoints_secret_shapes
  CHECK (
    ("secret_ciphertext" ~ '^[A-Za-z0-9_-]{16,}$' AND char_length("secret_ciphertext") <= 1024)
    AND "secret_iv" ~ '^[A-Za-z0-9_-]{16,64}$'
    AND "secret_tag" ~ '^[A-Za-z0-9_-]{16,64}$'
  );

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 162)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
