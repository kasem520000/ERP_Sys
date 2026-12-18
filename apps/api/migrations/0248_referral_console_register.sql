-- PHASE-065 (W-281 — T-14, dated 2026-12-18) ·
-- migration 0248 · THE REFERRALS CONSOLE REGISTER (the in-flight
-- addition law's own dated slot — the 0198/0240/0241/0242/0243/0244/
-- 0245/0246/0247 precedent verbatim: ZERO TABLES, functions only,
-- the chain 247 → 248; the ENTITY_CATALOG stays 504, the Drizzle
-- mirror stays unchanged — a function is not a table; the permissions
-- drift 483 UNCHANGED — no keys; the W-269 referral engine's own
-- deferred console wave lands here: the referral-service header's own
-- letter «the console routes ride their own console waves»):
--
--   §1 erp.platform_referral_register(p_limit integer) — THE
--     PLATFORM-GUARDED CROSS-TENANT REGISTER READ (D-04: the
--     referral_codes + reward_credits registers are TENANT-SCOPED by
--     the 0236 RLS law, so the console's cross-tenant board NEVER
--     rides a policy widening and NEVER an app-level tenant iteration
--     — it rides a SECURITY DEFINER projection, GUARDED IN-BODY on
--     erp.platform_scope_active() [the 0198/0241/0243/0244
--     definer-projection guard class]: the function REFUSES to run
--     outside a platform-scope transaction, so a tenant session can
--     never invoke it as an RLS bypass). THE VISIBLE COLUMNS: the code
--     row's own register shape (id · the referrer tenantId · the code
--     · the label · the ACTIVE/RETIRED status · maxRedemptions ·
--     redemptionCount · createdAt) + THE REFERRER'S CREDIT SUM —
--     COALESCE(SUM(reward_credits.amount), 0) over the referrer
--     tenant's OWN append-only ledger (grants positive, applications
--     negative — the D-07 SUM fold, never a mutated balance column;
--     a tenant with no ledger row renders the honest '0.0000'... the
--     canonical numeric string, never a JS float). THE ORDER: the
--     created_at DESC register order with the id tiebreak (the stable
--     ordering law — every console board's own floor). THE LIMIT:
--     clamped in-function 1..100 with the 50 default (the 0247
--     board's own belt — the service seam validates first, the
--     function is the second belt).
--
--   §2 NO DEFINER WRITE (disclosed — the D-04 per-operation reading):
--     the console's generate act is a PER-TENANT act, not a
--     cross-tenant aggregate — the W-269 service's own generateCode
--     already enters the target tenant's plane through
--     withPlatformScope + withTenantOnTx (the registration service's
--     cross-plane pattern, D-04's own letter: «the withTenantOnTx
--     loop is for per-tenant acts like delivery, never for
--     dashboards»), so the insert rides the tenant GUC on the
--     platform UoW and RLS admits it BY CONSTRUCTION — no definer
--     write function, no write grant, this slot touches NO row-write
--     path at all (the 0247 public-acts precedent class does not
--     apply: that seam had NO usable tenant lane, this one has one).
--
--   Ops surfaces only — NO journal contact, NO ledger, NO goldens
--   (the ID_LEDGER's 065 row claims NONE — لا كتابة خارجها); the
--   register read is a board, never an entitlement or billing input.
--
-- THE DISCLOSURE: the chain 247 → 248 · ZERO tables (ENTITY_CATALOG
-- stays 504) · ONE function · the permissions drift 483 UNCHANGED
-- (the growth.referrals.manage key was seeded at 0239 — verified at
-- this wave's gate) · ROUTE_PERMISSIONS 1,820 → 1,822 (+2 — the
-- referrals console's family: the register read + the generate act,
-- both on the 0239-seeded key, zero new keys).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The platform-guarded cross-tenant register read (D-04 + the
--    in-function limit belt + the stable order).
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.platform_referral_register(p_limit integer)
RETURNS TABLE (
  "id" uuid,
  "tenantId" uuid,
  "code" varchar,
  "label" varchar,
  "status" varchar,
  "maxRedemptions" integer,
  "redemptionCount" integer,
  "creditBalance" text,
  "createdAt" timestamptz
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, erp
AS $$
BEGIN
  -- THE D-04 PLATFORM-AGGREGATE LAW: the cross-tenant register read
  -- REFUSES to run outside a platform-scope transaction — the definer
  -- projection exists for the platform console's own board (the
  -- referrals register), never as an RLS bypass a tenant session
  -- could invoke.
  IF NOT erp.platform_scope_active() THEN
    RAISE EXCEPTION
      'platform_referral_register requires the platform scope (erp.platform_scope_active) — the D-04 platform-aggregate law: a cross-tenant register read never runs outside a platform-scope transaction / تتطلب قراءة سجل الإحالات نطاق المنصة: لا تجري أي قراءة عبر المستأجرين خارج معاملة نطاق المنصة'
      USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT c.id,
           c.tenant_id,
           c.code,
           c.label,
           c.status,
           c.max_redemptions,
           c.redemption_count,
           COALESCE(b.balance, 0)::text,
           c.created_at
    FROM referral_codes c
    LEFT JOIN (
      -- THE REFERRER'S CREDIT SUM (the D-07 fold): grants positive,
      -- applications negative, the SUM over the tenant's own ledger —
      -- never a mutated balance column.
      SELECT rc.tenant_id AS tenant_id, SUM(rc.amount) AS balance
      FROM reward_credits rc
      GROUP BY rc.tenant_id
    ) b ON b.tenant_id = c.tenant_id
    ORDER BY c.created_at DESC, c.id
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100);
END;
$$;

--> statement-breakpoint
ALTER FUNCTION erp.platform_referral_register(integer) OWNER TO erp_definer;

--> statement-breakpoint
REVOKE ALL ON FUNCTION erp.platform_referral_register(integer) FROM PUBLIC;

--> statement-breakpoint
GRANT EXECUTE ON FUNCTION erp.platform_referral_register(integer) TO erp_app;

--> statement-breakpoint
COMMENT ON FUNCTION erp.platform_referral_register(integer) IS 'PHASE-065 (0248, W-281 — D-04): the platform-guarded referrals console register read — every code row across tenants with the referrer''s own credit SUM (the D-07 fold: grants positive, applications negative), the created_at DESC order with the id tiebreak, the limit clamped in-function 1..100 / default 50; guarded in-body on erp.platform_scope_active (the function refuses outside a platform-scope transaction; never a policy widening) / قراءة سجل الإحالات للوحة المنصة: كل رمز عبر المستأجرين مع مجموع أرصدة المُحيل، بترتيب الإنشاء تنازليًا وحد قراءة من ١ إلى ١٠٠، مع حراسة نطاق المنصة داخل الدالة';

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. NO DEFINER WRITE, NO TABLE GRANT (the §2 disclosure, verbatim):
--    the generate act enters the target tenant's plane through the
--    W-269 service's own withTenantOnTx lane (RLS admits the insert
--    by construction); erp_definer's standing SELECT on both registers
--    (the 0236 forward-grant discipline) serves this slot's read —
--    this slot adds ZERO grants.
--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 248)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
