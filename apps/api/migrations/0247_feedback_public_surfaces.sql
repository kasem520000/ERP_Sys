-- PHASE-065 (W-279 — T-12, D-19 THE VOTE LAW, dated 2026-12-18) ·
-- migration 0247 · THE FEEDBACK BOARD'S PUBLIC SURFACES (the in-flight
-- slot precedent class — 0240/0241/0242/0243/0244/0246: ZERO TABLES,
-- functions only): the 0238 feature_requests + feature_request_votes
-- registers' public lane — the definer projections the 0238 header
-- itself deferred («landing as their OWN dated in-flight slot WITH the
-- T-12 public-surfaces wave», the W-268 authoring note's own letter).
--
-- THE LAW (D-19): the votes dedupe by FINGERPRINT (the SHA-256 of
-- IP + UA + day, hashed at the edge — no raw PII ever stored), ONE
-- vote per request per fingerprint (the 0238 uq pair); the vote_count
-- is the maintained aggregate (updated inside the vote transaction,
-- rendered by the projection at read — never a client-side count).
-- The public board renders ONLY the visible statuses (OPEN · PLANNED ·
-- IN_PROGRESS · SHIPPED) — a HIDDEN or DECLINED row NEVER renders (the
-- moderation queue's own floor); the unknown/hidden/declined vote
-- renders the IDENTICAL no-op result (no existence oracle, A7 parity).
--
-- THE WRITE PLANE: the public submit + the public vote are SECURITY
-- DEFINER functions (the 0006 seed_platform_tenant write precedent —
-- the ONLY public write path onto the platform-scoped registers, the
-- RLS monopoly untouched); the MODERATION transitions ride the
-- platform console's own GUC lane (no function needed — the store's
-- withPlatformScope updates). Every input floor re-proven IN-FUNCTION
-- (belt + braces with the service seam).
--
-- THE DISCLOSURE: the chain 246 → 247 · ZERO tables (ENTITY_CATALOG
-- stays 504) · THREE functions · the permissions drift 483 UNCHANGED
-- (the growth.feedback.moderate key was seeded at 0239) ·
-- ROUTE_PERMISSIONS 1,815 → 1,818 (the moderation queue's family) +
-- PUBLIC_ROUTES 36 → 39 (the feature-requests trio — the D-17 five
-- COMPLETE).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The public board read (the visible statuses ONLY — the moderation
--    queue's own floor; the vote-rank order, the stable tiebreak).
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.public_feature_requests(p_limit integer)
RETURNS TABLE (
  "id" uuid,
  "title" varchar,
  "body" varchar,
  "category" varchar,
  "status" varchar,
  "voteCount" integer,
  "createdAt" timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, erp
AS $$
  SELECT f."id", f."title", f."body", f."category", f."status",
         f."vote_count", f."created_at"
  FROM feature_requests f
  WHERE f."status" IN ('OPEN', 'PLANNED', 'IN_PROGRESS', 'SHIPPED')
  ORDER BY f."vote_count" DESC, f."created_at"
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100)
$$;

--> statement-breakpoint
ALTER FUNCTION erp.public_feature_requests(integer) OWNER TO erp_definer;

--> statement-breakpoint
REVOKE ALL ON FUNCTION erp.public_feature_requests(integer) FROM PUBLIC;

--> statement-breakpoint
GRANT EXECUTE ON FUNCTION erp.public_feature_requests(integer) TO erp_app;

--> statement-breakpoint
COMMENT ON FUNCTION erp.public_feature_requests(integer) IS 'PHASE-065 (0247, W-279 — D-19): the public feedback board read — the visible statuses only (OPEN/PLANNED/IN_PROGRESS/SHIPPED; a HIDDEN or DECLINED row never renders), the vote-rank order with the stable tiebreak, the limit clamped in-function 1..100 / قراءة لوحة الاقتراحات العامة: الحالات المرئية فقط — المخفية والمرفوضة لا تُعرض أبدًا';

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The public submit act (one OPEN row; the caps re-proven in-body —
--    the service seam validates first, the function is the second belt).
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.public_feature_request_submit(
  p_title text,
  p_body text,
  p_category text,
  p_fingerprint text
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, erp
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF p_title IS NULL OR btrim(p_title) = '' OR length(p_title) > 140
     OR p_body IS NULL OR btrim(p_body) = '' OR length(p_body) > 2000
     OR (p_category IS NOT NULL AND (btrim(p_category) = '' OR length(p_category) > 30))
     OR p_fingerprint IS NULL OR length(p_fingerprint) <> 64
  THEN
    RAISE EXCEPTION 'invalid feedback submission shape'
      USING ERRCODE = 'check_violation';
  END IF;
  INSERT INTO feature_requests (id, title, body, category, submitter_fingerprint)
  VALUES (gen_random_uuid(), p_title, p_body, p_category, p_fingerprint)
  RETURNING id INTO v_id;
  RETURN v_id;
END
$$;

--> statement-breakpoint
ALTER FUNCTION erp.public_feature_request_submit(text, text, text, text) OWNER TO erp_definer;

--> statement-breakpoint
REVOKE ALL ON FUNCTION erp.public_feature_request_submit(text, text, text, text) FROM PUBLIC;

--> statement-breakpoint
GRANT EXECUTE ON FUNCTION erp.public_feature_request_submit(text, text, text, text) TO erp_app;

--> statement-breakpoint
COMMENT ON FUNCTION erp.public_feature_request_submit(text, text, text, text) IS 'PHASE-065 (0247, W-279 — D-19): the public feature-request submit — one OPEN row with the edge-hashed submitter fingerprint; the caps re-proven in-body (the service seam validates first, the function is the second belt) / تقديم اقتراح عام: صف حالة واحدة مفتوحة ببصمة مجزأة عند الحد — الحدود مُثبتة داخل الدالة أيضًا';

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. The public vote act (the fingerprint dedupe + the maintained
--    aggregate + the A7 no-oracle: the unknown/hidden/declined id
--    renders the IDENTICAL no-op result).
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.public_feature_request_vote(
  p_request_id uuid,
  p_fingerprint text
)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, erp
AS $$
DECLARE
  v_count integer := 0;
  v_inserted boolean;
BEGIN
  IF p_fingerprint IS NULL OR length(p_fingerprint) <> 64 THEN
    RETURN 0;
  END IF;
  -- The A7 parity FIRST: a vote on an unknown, HIDDEN, or DECLINED row
  -- renders the identical no-op (zero) — never an existence oracle.
  SELECT count(*) INTO v_count
  FROM feature_requests f
  WHERE f.id = p_request_id
    AND f.status IN ('OPEN', 'PLANNED', 'IN_PROGRESS', 'SHIPPED');
  IF v_count = 0 THEN
    RETURN 0;
  END IF;
  INSERT INTO feature_request_votes (id, feature_request_id, voter_fingerprint)
  VALUES (gen_random_uuid(), p_request_id, p_fingerprint)
  ON CONFLICT ("feature_request_id", "voter_fingerprint") DO NOTHING;
  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  IF v_inserted THEN
    UPDATE feature_requests
    SET vote_count = vote_count + 1, updated_at = now()
    WHERE id = p_request_id
    RETURNING vote_count INTO v_count;
  ELSE
    SELECT vote_count INTO v_count
    FROM feature_requests WHERE id = p_request_id;
  END IF;
  RETURN v_count;
END
$$;

--> statement-breakpoint
ALTER FUNCTION erp.public_feature_request_vote(uuid, text) OWNER TO erp_definer;

--> statement-breakpoint
REVOKE ALL ON FUNCTION erp.public_feature_request_vote(uuid, text) FROM PUBLIC;

--> statement-breakpoint
GRANT EXECUTE ON FUNCTION erp.public_feature_request_vote(uuid, text) TO erp_app;

--> statement-breakpoint
COMMENT ON FUNCTION erp.public_feature_request_vote(uuid, text) IS 'PHASE-065 (0247, W-279 — D-19): the public vote act — ONE vote per request per edge-hashed fingerprint (the 0238 uq pair), the maintained vote_count aggregate updated inside the vote transaction, the unknown/hidden/declined id the IDENTICAL no-op (no existence oracle) / التصويت العام: صوت واحد لكل اقتراح لكل بصمة، والعدّاد المُصان داخل معاملة التصويت، والمجهول/المخفي/المرفوض لا يكشف شيئًا';

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. THE DEFINER'S WRITE GRANTS (the 0238 grants block gave erp_definer
--    SELECT only — the read-projection floor; THIS wave's two write
--    functions need the narrow write legs, granted HERE in the SAME
--    slot that ships the functions that need them):
--    feature_requests INSERT (the submit act) + UPDATE (the vote
--    transaction's own aggregate increment — the ONLY update path the
--    public plane carries); feature_request_votes INSERT (the append-
--    only vote ledger — never UPDATE, never DELETE).
--> statement-breakpoint
GRANT INSERT, UPDATE ON "feature_requests" TO erp_definer;

--> statement-breakpoint
GRANT INSERT ON "feature_request_votes" TO erp_definer;

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 247)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
