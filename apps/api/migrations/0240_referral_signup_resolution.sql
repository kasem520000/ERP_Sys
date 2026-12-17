-- PHASE-065 (W-269 — T-02, dated 2026-12-17) ·
-- migration 0240 · THE REFERRAL SIGNUP RESOLUTION + THE REWARD-CREDIT
-- PAYMENT CHANNEL (the in-flight addition law's own dated slot — the
-- 0170 precedent verbatim: the W-268 foundation declared FOUR slots
-- 0236–0239; this resolution slot is W-269's own addition, ZERO table
-- delta, the chain 239 → 240; the 0235 honest-catch disclosure style):
--
--   §1 erp.referral_code_by_code(p_code): the pre-GUC signup resolution
--     — the register DTO's own projection (the 0170 payment_link_by_token
--     + 0159 api_key_by_hash patterns, verbatim). The anonymous signup
--     presents the referrer's PUBLIC code (0236's GLOBALLY unique
--     uq_referral_codes_code is the match floor); the platform resolves
--     it to the referrer's tenant BEFORE any tenant GUC can exist (RLS
--     cannot serve the resolution: the referrer's tenant is the
--     resolution's OUTPUT, never its input — referral_codes is
--     tenant-scoped via apply_tenant_policy, so no platform UoW ever
--     reads it). Unenumerable (only the exact-code match reads a row);
--     the ACTIVE floor lives AT the function (a RETIRED code never
--     resolves — the 0198 show_publicly class: unknown and retired
--     render identically at the service's typed not-found); the
--     redemption-cap arithmetic stays in the service (the typed
--     exhausted refusal).
--
--     THE OWNERSHIP LAW (the 0159/0170 record, verbatim): FORCE RLS
--     applies even to the table owner, so erp_migrate-owned functions
--     would read zero rows — the projection is owned by the dedicated
--     BYPASSRLS definer role (erp_definer, NOLOGIN — the 0003 §2.7
--     role), with EXECUTE granted to erp_app ONLY (never PUBLIC), and
--     everything else revoked. The 0236 grants block already carried
--     SELECT on referral_codes + reward_credits TO erp_definer (the
--     0233 precedent's forward grant) — this slot's function is its
--     first growth consumer.
--
--   §2 the reward-credit payment channel (TWO additive CHECK
--     re-expressions, the 0162/0170/0035 precedent class — a constraint
--     re-expression, never a history rewrite; the existing vocabulary is
--     unchanged, the new members append):
--     (a) subscription_invoices' closed paid_via vocabulary (0021's CHECK)
--     gains 'reward_credit' — D-07's own letter ("the application rides
--     the EXISTING billing seam … paidVia 'REWARD_CREDIT' + paidReference
--     = the ledger row"); the stored member is the lowercase channel
--     shape of the existing members, the work-order's 'REWARD_CREDIT'
--     bound to the actual column's own convention, disclosed.
--     (b) billing_events' closed type vocabulary (0021's CHECK, last
--     re-expressed at 0035) gains 'reward_credit.applied' — the
--     application row's own append-only trail member (the D-07 application
--     log lands in the EXISTING billing trail; the L4 DB catch caught the
--     closed vocabulary refusing the new member — the repair rides THIS
--     same slot, the same-increment discipline).
--
--   THE D-02 DISCLOSURE: the chain 239 → 240 · ZERO table delta
--   (ENTITY_CATALOG stays 504; the Drizzle mirror unchanged — the
--   projection is a function, the channel a CHECK; neither is a table)
--   · the drift 483 unchanged (no keys) · ROUTE_PERMISSIONS
--   1,792 → 1,793 (+1 — the tenant referral read) lands WITH the
--   service wave in the same increment (this migration's own code face
--   — routes-land-with-the-service honored).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The pre-GUC referral-code resolution (the 0170 pattern; the signup
--    attribution act's own lookup anchor — the OA-06 budget row P1).
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.referral_code_by_code(p_code text)
RETURNS TABLE (
  "id" uuid,
  "tenant_id" uuid,
  "code" varchar,
  "status" text,
  "max_redemptions" integer,
  "redemption_count" integer
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, erp
AS $$
  SELECT rc."id", rc."tenant_id", rc."code", rc."status",
         rc."max_redemptions", rc."redemption_count"
  FROM referral_codes rc
  WHERE rc."code" = p_code
    AND rc."status" = 'ACTIVE'
$$;

--> statement-breakpoint
ALTER FUNCTION erp.referral_code_by_code(text) OWNER TO erp_definer;

--> statement-breakpoint
REVOKE ALL ON FUNCTION erp.referral_code_by_code(text) FROM PUBLIC;

--> statement-breakpoint
GRANT EXECUTE ON FUNCTION erp.referral_code_by_code(text) TO erp_app;

--> statement-breakpoint
COMMENT ON FUNCTION erp.referral_code_by_code(text) IS 'PHASE-065 (W-269, T-02, D-08): the pre-GUC referral-code signup resolution — the exact-code SECURITY DEFINER projection (the 0170 payment_link_by_token precedent: unenumerable, one globally-unique code resolves to exactly one ACTIVE row; the retired/unknown render identically at the service; the redemption-cap floors at the service) / حل رمز الإحالة قبل سياق المستأجر: مطابقة الرمز الفريد بالضبط — صف واحد لكل رمز نشط، والسقف يُفحص في الخدمة';

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The reward-credit payment channel (D-07 — the application rides
--    the EXISTING settlement path; only the paid_via member appends).
--> statement-breakpoint
ALTER TABLE "subscription_invoices" DROP CONSTRAINT "ck_subscription_invoices_paid_via_values";

--> statement-breakpoint
ALTER TABLE "subscription_invoices" ADD CONSTRAINT "ck_subscription_invoices_paid_via_values" CHECK (
  "paid_via" IS NULL
  OR "paid_via" IN ('provider_webhook', 'manual_recorded', 'reward_credit')
);

--> statement-breakpoint
-- 2b. The billing_events application-row member (the 0035 vocabulary +
--     'reward_credit.applied' — the D-07 application log's own trail).
--> statement-breakpoint
ALTER TABLE "billing_events" DROP CONSTRAINT IF EXISTS ck_billing_events_type_values;

--> statement-breakpoint
ALTER TABLE "billing_events" ADD CONSTRAINT ck_billing_events_type_values
  CHECK ("type" IN (
    'trial.started', 'trial.expired',
    'checkout.created', 'checkout.completed', 'checkout.expired',
    'payment.succeeded', 'payment.failed',
    'manual_payment.recorded',
    'payment.refunded',
    'dunning.warned',
    'grace.entered',
    'suspension.executed',
    'subscription.restored',
    'plan.change.requested', 'plan.changed', 'downgrade.blocked',
    'limit.warning',
    'reward_credit.applied'
  ));

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 240)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
