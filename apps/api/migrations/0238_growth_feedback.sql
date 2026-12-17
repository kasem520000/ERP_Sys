-- PHASE-065 (W-268 — T-01, CR-35, dated 2026-12-17) ·
-- migration 0238 · THE GROWTH FEEDBACK SLOT (the master plan's D-01
-- shape + D-03/D-19 floors; the 0233 table-migration precedent): the
-- TWO public feedback tables of the Growth Platform & Customer Success
-- family (CR-35 — the feature-request voting board; DF-36…DF-50,
-- TB-26…TB-30):
--
--   §1 feature_requests (PLATFORM-SCOPED + public reads via the later
--     projection): the public product-feedback board — the bilingual
--     title/body pair, the status ladder (OPEN → PLANNED →
--     IN_PROGRESS → SHIPPED | DECLINED | HIDDEN), and the maintained
--     vote_count aggregate (updated in the vote transaction,
--     reconciled by the definer projection at read — D-19).
--   §2 feature_request_votes (PLATFORM-SCOPED, APPEND-ONLY): the
--     fingerprint-deduped vote ledger — ONE vote per request per
--     voter fingerprint (the unique pair; the SHA-256 of IP + UA +
--     day hashed at the edge — no raw PII stored, D-19); INSERT +
--     SELECT only (a vote is a fact — the 0233 ai_interactions
--     class).
--
--   THE D-01 DISCLOSURE: the chain 237 → 238 · ENTITY_CATALOG 502 →
--   504 (TWO tables this slot) · the permissions drift 477 UNCHANGED
--   this slot (the SIX growth keys land in 0239 — the grants ALWAYS
--   last, the 0215/0228/0231/0234 precedent) · ROUTE_PERMISSIONS
--   1,792 UNCHANGED (keys-seed-first — the 0169 §3 precedent: zero
--   routes before the service waves).
--
--   THE PUBLIC-PROJECTION DISCLOSURE (the 0198 precedent, re-pinned):
--   the public submit/vote/list ride SECURITY DEFINER functions
--   (published-only, the kb_articles public_feed precedent)
--   + the rate limiter + the honeypot at the edge, landing as their
--   OWN dated in-flight slot WITH the T-12 public-surfaces wave
--   (W-278) — never here, never a policy widening (D-17's law: every
--   input-accepting public route rate-limited + honeypotted, every
--   read uniform-shaped — no existence oracles).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. feature_requests (D-19 — the public feedback board register; the
--    moderation queue's own substrate under growth.feedback.moderate).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "feature_requests" (
  "id" uuid NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "title" varchar(140) NOT NULL,
  "body" varchar(2000) NOT NULL,
  "category" varchar(30),
  "status" varchar(20) NOT NULL DEFAULT 'OPEN',
  "submitter_fingerprint" varchar(64),
  "vote_count" integer NOT NULL DEFAULT 0,
  CONSTRAINT pk_feature_requests PRIMARY KEY ("id"),
  CONSTRAINT ck_feature_requests_status_values
    CHECK ("status" IN ('OPEN', 'PLANNED', 'IN_PROGRESS', 'SHIPPED', 'DECLINED', 'HIDDEN')),
  CONSTRAINT ck_feature_requests_vote_floor
    CHECK ("vote_count" >= 0)
);

--> statement-breakpoint
-- The public board's ranking probe (the live board by status + vote
-- rank — the board's own hot path; the OA-06 budget row for the
-- board fold).
CREATE INDEX IF NOT EXISTS ix_feature_requests_board
  ON "feature_requests" ("status", "vote_count" DESC);

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. feature_request_votes (D-19 — the append-only fingerprint-deduped
--    vote ledger: ONE vote per request per fingerprint, the uq pair
--    law; no raw PII — the fingerprint is hashed at the edge).
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "feature_request_votes" (
  "id" uuid NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "version" integer NOT NULL DEFAULT 1,
  "feature_request_id" uuid NOT NULL REFERENCES "feature_requests" ("id") ON DELETE CASCADE,
  "voter_fingerprint" varchar(64) NOT NULL,
  CONSTRAINT pk_feature_request_votes PRIMARY KEY ("id")
);

--> statement-breakpoint
-- THE ONE-VOTE-PER-FINGERPRINT LAW (the unique pair — a fingerprint
-- votes once per request; the dedupe anchor the vote transaction
-- rides).
CREATE UNIQUE INDEX IF NOT EXISTS uq_feature_request_votes_pair
  ON "feature_request_votes" ("feature_request_id", "voter_fingerprint");

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. RLS — the D-03 split (the 0193 §6 precedent): both registers are
--    PLATFORM-SCOPED (the platform GUC the ONLY policy axis — the
--    public reads ride the definer projections landing at the T-12
--    wave, never a tenant GUC, never a policy widening).
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'feature_requests',
    'feature_request_votes'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS platform_scope_only ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY platform_scope_only ON public.%I TO erp_app, erp_readonly '
        || 'USING (erp.platform_scope_active()) WITH CHECK (erp.platform_scope_active())', t);
  END LOOP;
END $$;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. Grants — the standing house discipline (the 0193/0233 shape):
--    feature_requests S/I/U (the moderation ladder is an UPDATE — the
--    HIDDEN/DECLINED terminals never a DELETE); feature_request_votes
--    INSERT + SELECT ONLY (the append-only vote ledger); read to
--    erp_readonly + erp_definer (the 0200 §3 shape).
--> statement-breakpoint
REVOKE ALL ON "feature_requests", "feature_request_votes" FROM erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "feature_requests" TO erp_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON "feature_request_votes" TO erp_app;
--> statement-breakpoint
GRANT SELECT ON "feature_requests", "feature_request_votes" TO erp_readonly;
--> statement-breakpoint
GRANT SELECT ON "feature_requests", "feature_request_votes" TO erp_definer;

--> statement-breakpoint
COMMENT ON TABLE "feature_requests" IS 'PHASE-065 (W-268, T-01, D-19; CR-35): the public feature-request board — the bilingual title/body pair, the OPEN → SHIPPED/DECLINED/HIDDEN ladder, and the maintained vote_count aggregate reconciled by the public projection at read / لوحة طلبات الميزات العامة: العنوان والنص وسلم الحالات وعدّاد التصويت المُصالَح عند القراءة';
--> statement-breakpoint
COMMENT ON TABLE "feature_request_votes" IS 'PHASE-065 (W-268, T-01, D-19; CR-35): the append-only fingerprint-deduped vote ledger — ONE vote per request per fingerprint (the unique pair law); the fingerprint is hashed at the edge, no raw PII stored / سجل التصويت الملحق فقط: صوت واحد لكل بصمة لكل طلب، والبصمة مشفرة الحواف بلا بيانات شخصية خام';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 238)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
