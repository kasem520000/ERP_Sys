-- PHASE-056 (W-100 — T-05, dated 2026-12-06) ·
-- migration 0170 · THE PAYMENT-LINK PUBLIC RESOLUTION + THE DELIVERY
-- SOURCE TYPE (the in-flight addition law's own dated slot — the 0159
-- precedent verbatim: the W-97 foundation declared FIVE slots 0165–0169;
-- this resolution slot is W-100's own addition, ZERO table delta, the
-- chain 169 → 170):
--
--   §1 erp.payment_link_by_token(p_token): the pre-GUC payer resolution —
--     the hosted-checkout redirect's own projection (the 0038/0058
--     portal-token pattern + the 0159 api_key_by_hash pattern, verbatim).
--     The payer presents the 64-hex link token (0165's GLOBALLY unique
--     secret — never a guessable sequence, the 055 show-once discipline's
--     own class); the platform resolves it to the link's tenant + the
--     provider's hosted URL BEFORE any tenant GUC can exist (RLS cannot
--     serve the resolution: the tenant is the resolution's OUTPUT, never
--     its input). Unenumerable (only the exact-token match reads a row —
--     the uq_payment_links_token unique index is the match floor); the
--     status/expiry/cancellation floors live in the service (the typed
--     refusals, never an existence oracle: an unknown token and a foreign
--     tenant's token render identically).
--
--     THE OWNERSHIP LAW (the 0159 record, verbatim): FORCE RLS applies
--     even to the table owner, so erp_migrate-owned functions would read
--     zero rows — the projection is owned by the dedicated BYPASSRLS
--     definer role (erp_definer, NOLOGIN — the 0003 §2.7 role), with
--     EXECUTE granted to erp_app ONLY (never PUBLIC), and everything
--     else revoked.
--
--   §2 the outbound source-type extension: outbound_messages' closed
--     source_type vocabulary (0064's CHECK) gains 'PAYMENT_LINK' — the
--     delivery-evidence seam D-09 names ("the delivery evidence rides
--     the hub's own outbox"): every payment-link send through the 041
--     channels carries source_type = 'PAYMENT_LINK' + source_id = the
--     link's id, so the link row's own last_delivery_channel record and
--     the outbox ledger row join one-to-one (the W-110 console's own
--     read). The CHECK is re-expressed ADDITIVELY (the 0162 precedent
--     class — a constraint re-expression, never a history rewrite: the
--     existing vocabulary is unchanged, the new id appends).
--
--   THE D-02 DISCLOSURE: the chain 169 → 170 · ZERO table delta
--   (ENTITY_CATALOG stays 412; the Drizzle mirror unchanged — the
--   projection is a function, the source-type a CHECK; neither is a
--   table) · the drift 410 unchanged (no keys) · ROUTE_PERMISSIONS
--   1,402 → 1,407 + PUBLIC_ROUTES 16 → 17 land WITH the service wave in
--   the same increment (this migration's own code face — keys-seed-first
--   carried, routes-land-with-the-service honored).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The pre-GUC payment-link resolution (the 0159 api_key_by_hash
--    pattern; the 0038/0058 portal-token discipline).
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.payment_link_by_token(p_token text)
RETURNS TABLE (
  "tenant_id" uuid,
  "link_id" uuid,
  "invoice_id" uuid,
  "status" text,
  "expires_at" timestamptz,
  "url" text,
  "amount" numeric(20,4),
  "currency_code" char(3)
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, erp
AS $$
  SELECT l."tenant_id", l."id", l."invoice_id", l."status",
         l."expires_at", l."url", l."amount", l."currency_code"
  FROM payment_links l
  WHERE l."link_token" = p_token
$$;

--> statement-breakpoint
ALTER FUNCTION erp.payment_link_by_token(text) OWNER TO erp_definer;

--> statement-breakpoint
REVOKE ALL ON FUNCTION erp.payment_link_by_token(text) FROM PUBLIC;

--> statement-breakpoint
GRANT EXECUTE ON FUNCTION erp.payment_link_by_token(text) TO erp_app;

--> statement-breakpoint
COMMENT ON FUNCTION erp.payment_link_by_token(text) IS 'PHASE-056 (W-100, T-05): the pre-GUC payment-link token resolution — the exact-token SECURITY DEFINER projection (the 0159 api_key_by_hash precedent: unenumerable, one globally-unique token resolves to exactly one row; the status/expiry/cancellation floors at the service) / حل رمز رابط الدفع قبل سياق المستأجر: مطابقة الرمز الفريد بالضبط — صف واحد لكل رمز، والفحوص في الخدمة';

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The outbox delivery-evidence source type (the D-09 seam).
--> statement-breakpoint
ALTER TABLE "outbound_messages" DROP CONSTRAINT "ck_outbound_messages_source_type";

--> statement-breakpoint
ALTER TABLE "outbound_messages" ADD CONSTRAINT "ck_outbound_messages_source_type" CHECK (
  "source_type" IS NULL
  OR "source_type" IN ('DUNNING_LETTER', 'DIGEST', 'NUDGE', 'MANUAL', 'CALENDAR', 'NOTIFICATION', 'PAYMENT_LINK')
);

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 170)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
