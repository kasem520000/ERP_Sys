-- PHASE-065 (W-274 — T-07, dated 2026-12-18) ·
-- migration 0243 · THE GROWTH REVENUE FOLDS (the in-flight addition
-- law's own dated slot — the 0198/0240/0241/0242 precedent verbatim: the
-- W-268 foundation declared FOUR slots 0236–0239; this fold slot is
-- W-274's own addition, ZERO TABLE DELTA — functions only — the chain
-- 242 → 243; the ENTITY_CATALOG stays 504, the Drizzle mirror stays
-- unchanged — a function is not a table; the permissions drift 483
-- UNCHANGED — no keys; the master plan's D-04 platform-aggregate law +
-- D-15 the MRR reconciliation + the wave ledger's W-274 row):
--
--   §1 erp.growth_mrr_fold(p_month date) — THE MRR/ARR FOLD (D-04): the
--     cross-tenant monthly-recurring-revenue fold over
--     subscription_invoices (the billing register's own rows: status
--     PAID+OPEN, the invoice period covering the month — period_start
--     <= month_end AND period_end >= month_start) rides a SECURITY
--     DEFINER projection, NEVER a policy widening on a tenant table,
--     and GUARDS ITSELF IN-BODY on erp.platform_scope_active() — the
--     function REFUSES to run outside a platform-scope transaction
--     (the 0198/0241 definer-projection guard class).
--
--     THE MRR NORMALIZATION READING (disclosed here, the function's own
--     COMMENT carries it): an invoice's monthly share = amount ÷
--     month_count where month_count = GREATEST(1, ROUND((period_end −
--     period_start + 1) ÷ 30)) — the billing engine's own 30-day-month
--     arithmetic (the checkout issues periods of periodMonths × 30
--     days, periodMonths 1..12). The engine's own shapes divide
--     EXACTLY: a monthly invoice (30-31 days) counts its FULL amount
--     in each month it covers; an ANNUAL invoice (360-366 days) counts
--     amount ÷ 12 amortized per covered month. Calendar-month-aligned
--     periods (28-31 days) normalize to month_count 1; an odd-length
--     period normalizes to the NEAREST 30-day multiple (the disclosed
--     reading — never a fabricated proration calendar). MRR = Σ the
--     monthly shares; ARR = MRR × 12 (the annualized run rate, a
--     derived figure); active_tenants = the DISTINCT tenants with
--     covering invoices.
--
--     THE SINGLE-CURRENCY ASSUMPTION (the 0241 reading, verbatim
--     class): the fold sums every covering invoice regardless of
--     currency_code and returns the MAX-MRR currency group's code as
--     the row's currency (then the lowest code for a stable pick) —
--     the PLACEHOLDER billing reality is single-currency; §3's
--     reconciliation is the guard that CATCHES a genuinely
--     mixed-currency month (the tie refuses — never a silently
--     crossed sum presented as one MRR).
--
--   §2 erp.growth_churn_cohorts_fold(p_from date, p_to date) — THE
--     CHURN + COHORTS FOLD: ONE shared table, TWO row shapes (the
--     service splits them by cohort_month IS NULL): the MONTH rows
--     (month, active_at_start, churned_tenants, retained_mrr NULL) and
--     the COHORT rows (cohort_month = the tenants' created_at month,
--     active_tenants = the cohort's tenant count, churned NULL,
--     retained_mrr = the cohort's tenants' monthly invoice shares at
--     the window's ANCHOR month — p_to's month, "what the cohort still
--     bills monthly at the window's end").
--
--     THE CHURN DEFINITION READING (disclosed, the function's COMMENT
--     carries it): a tenant is CHURNED in month M when its CURRENT
--     subscription (the 0241 current bind — latest by created_at)
--     carries status IN ('SUSPENDED','CANCELLED') — the register's own
--     status ladder; SUSPENDED counts as churned for the dashboard
--     (the honest simple bind — a suspended tenant is not paying).
--     The dating rides the row's own updated_at (the last
--     status-transition stamp — the only dating a current-state
--     register carries; there is NO status-history table). ACTIVE AT
--     START = the tenants whose current subscription covers the
--     month's start AND had not yet churned by then (status live OR
--     the churn stamp at/after the month's start — the current-state
--     reconstruction's own best). A cancel_at_period_end=true row that
--     has not yet transitioned STAYS in the active base until the
--     ladder flips (the intent is not yet the act — no speculative
--     churn). The churn RATE is the caller's derived figure (churned ÷
--     active_at_start — the queries service's Decimal division, 4dp;
--     a zero base renders the honest 0.0000, never a division
--     error).
--
--   §3 erp.growth_revenue_reconcile(p_month date) — THE D-15 MRR
--     RECONCILIATION: (invoice_sum, fold_mrr, tie). fold_mrr = §1's
--     fold output; invoice_sum = the RAW LINE-BY-LINE read over the
--     same covering subscription_invoices OF THE MONTH'S DOMINANT
--     CURRENCY GROUP (the per-invoice monthly shares summed — the
--     acceptance #5 "reconciles line-by-line to the subscription
--     invoices" letter); tie = exact equality. THE TEETH: the fold
--     sums EVERY covering invoice (all currencies, the 0241 class)
--     while the raw read sums the one dominant currency — the two
--     agree EXACTLY iff the month's covering corpus is single-currency
--     (the PLACEHOLDER billing reality); a MIXED-currency month (the
--     drift fixture) breaks the tie — and the tie is the caller's
--     block-on-fail `growth.mrr-tie` assertion's own input (the run
--     refuses to present a crossed-currency sum as one reconciled
--     MRR). Any drift is the assertion's own input — never a silent
--     figure.
--
--     THE OWNERSHIP LAW (the 0240 §1 record, verbatim): FORCE RLS
--     applies even to the table owner, so erp_migrate-owned functions
--     would read zero rows — all three functions are owned by the
--     dedicated BYPASSRLS definer role (erp_definer, NOLOGIN — the
--     0003 §2.7 role), with EXECUTE granted to erp_app ONLY (never
--     PUBLIC), and everything else revoked. The cross-tenant reads
--     (subscription_invoices · subscriptions · tenants) ride the
--     definer functions ONLY (D-04) — every one of those tables
--     already carries its SELECT grant to erp_definer (0006/0021 —
--     the forward-grant discipline; this slot adds NO table grant).
--
--     THE OA-06 BUDGET ROWS (the 0241 disclosure class): all three
--     folds are bounded windowed aggregates over the billing +
--     subscription registers — never a per-tenant app loop (D-04's
--     own letter); the windowed scans ride the standing indexes
--     (ix_subscription_invoices_tenant for the register's own
--     per-tenant arms · ix_subscriptions_tenant_status for the churn
--     ladder's reads) with the fleet folds' seq-scan window disclosed
--     at the corpus sizes the platform console reads (the migrated
--     head's own corpus; the EXPLAIN evidence is the foundation
--     spec's standing class).
--
--   Ops surfaces only — NO journal contact, NO ledger (the ID_LEDGER's
--   065 row claims NONE — لا كتابة خارجها); statements never postings.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The platform-guarded MRR/ARR fold (D-04 + the disclosed 30-day
--    month-count normalization; the dominant-currency single-group pick —
--    the 0241 class).
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.growth_mrr_fold(
  p_month date
)
RETURNS TABLE (
  "month" date,
  "mrr" numeric,
  "arr" numeric,
  "active_tenants" bigint,
  "currency" text
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, erp
AS $$
BEGIN
  -- THE D-04 PLATFORM-AGGREGATE LAW: the cross-tenant fold REFUSES to
  -- run outside a platform-scope transaction — the definer projection
  -- exists for the platform plane's own folds (the revenue dashboard),
  -- never as an RLS bypass a tenant session could invoke.
  IF NOT erp.platform_scope_active() THEN
    RAISE EXCEPTION
      'growth_mrr_fold requires the platform scope (erp.platform_scope_active) — the D-04 platform-aggregate law: a cross-tenant fold never runs outside a platform-scope transaction / يتطلب طي الإيراد الشهري نطاق المنصة: لا يجري أي تجميع عبر المستأجرين خارج معاملة نطاق المنصة'
      USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  WITH bounds AS (
    SELECT date_trunc('month', p_month)::date AS month_start,
           (date_trunc('month', p_month) + interval '1 month - 1 day')::date AS month_end
  ),
  covering AS (
    SELECT si.tenant_id AS tenant_id,
           si.currency_code AS currency_code,
           si.amount AS amount,
           -- THE MRR NORMALIZATION: the monthly share = amount ÷ the
           -- 30-day month count (the engine's own period arithmetic;
           -- calendar-aligned months normalize to 1, annual to 12 —
           -- the disclosed reading at the migration header).
           si.amount / GREATEST(1, ROUND(((si.period_end - si.period_start + 1)::numeric / 30))) AS share
    FROM subscription_invoices si, bounds b
    WHERE si.status IN ('PAID', 'OPEN')
      AND si.period_start <= b.month_end
      AND si.period_end >= b.month_start
  )
  SELECT b.month_start,
         round(COALESCE(t.mrr, 0::numeric), 4),
         round(COALESCE(t.mrr, 0::numeric) * 12, 4),
         COALESCE(t.active_tenants, 0::bigint),
         dom.currency::text
  FROM bounds b
  LEFT JOIN (
    SELECT SUM(c.share) AS mrr,
           COUNT(DISTINCT c.tenant_id)::bigint AS active_tenants
    FROM covering c
  ) t ON true
  LEFT JOIN LATERAL (
    -- THE SINGLE-CURRENCY ASSUMPTION (the 0241 reading): the dominant
    -- currency group (max MRR, then the lowest code for a stable pick);
    -- the empty month renders the honest NULL currency — §3's tie is
    -- the guard that catches a genuinely mixed-currency month.
    SELECT c.currency_code AS currency
    FROM covering c
    GROUP BY c.currency_code
    ORDER BY SUM(c.share) DESC, c.currency_code ASC
    LIMIT 1
  ) dom ON true;
END;
$$;

--> statement-breakpoint
ALTER FUNCTION erp.growth_mrr_fold(date) OWNER TO erp_definer;

--> statement-breakpoint
REVOKE ALL ON FUNCTION erp.growth_mrr_fold(date) FROM PUBLIC;

--> statement-breakpoint
GRANT EXECUTE ON FUNCTION erp.growth_mrr_fold(date) TO erp_app;

--> statement-breakpoint
COMMENT ON FUNCTION erp.growth_mrr_fold(date) IS 'PHASE-065 (W-274, T-07, D-04/D-15): the platform-guarded MRR/ARR fold — the SECURITY DEFINER aggregate over the subscription_invoices covering the month (PAID/OPEN; guarded in-body on erp.platform_scope_active — the function refuses outside a platform-scope transaction; never a policy widening). THE MRR NORMALIZATION: an invoice''s monthly share = amount ÷ GREATEST(1, ROUND((period_end − period_start + 1) ÷ 30)) — the engine''s own 30-day-month arithmetic: monthly invoices count their full amount, ANNUAL invoices count amount ÷ 12 amortized, odd lengths normalize to the nearest 30-day multiple (disclosed). ARR = MRR × 12; active_tenants = the distinct tenants with covering invoices; currency = the max-MRR currency group (the 0241 single-currency assumption — growth_revenue_reconcile is the guard) / طي الإيراد الشهري والسنوي على فواتير الاشتراك الشاملة للشهر مع حراسة نطاق المنصة داخل الدالة، وتطبيع الحصة الشهرية على قسمة الثلاثين يوماً، والعملة المهيمنة موثقة';

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The platform-guarded churn + cohorts fold (the shared table's two
--    row shapes; the churn reading disclosed at the migration header —
--    the current-state ladder's own stamps, never a fabricated history).
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.growth_churn_cohorts_fold(
  p_from date,
  p_to date
)
RETURNS TABLE (
  "month" date,
  "cohort_month" date,
  "active_tenants" bigint,
  "churned_tenants" bigint,
  "retained_mrr" numeric
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, erp
AS $$
BEGIN
  -- THE D-04 PLATFORM-AGGREGATE LAW (the same in-body refusal).
  IF NOT erp.platform_scope_active() THEN
    RAISE EXCEPTION
      'growth_churn_cohorts_fold requires the platform scope (erp.platform_scope_active) — the D-04 platform-aggregate law: a cross-tenant fold never runs outside a platform-scope transaction / يتطلب طي التسرّب والفوجات نطاق المنصة: لا يجري أي تجميع عبر المستأجرين خارج معاملة نطاق المنصة'
      USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  WITH bounds AS (
    SELECT date_trunc('month', p_from)::date AS m0,
           date_trunc('month', p_to)::date AS m1
  ),
  months AS (
    SELECT generate_series(b.m0, b.m1, interval '1 month')::date AS m
    FROM bounds b
  ),
  -- The CURRENT subscription per tenant (the 0241 current bind —
  -- latest non-cancelled-by-created_at is the register's own read;
  -- here the latest row WHATEVER its status, the churn ladder needs
  -- the suspended/cancelled rows too).
  current_subs AS (
    SELECT DISTINCT ON (s.tenant_id) s.*
    FROM subscriptions s
    ORDER BY s.tenant_id, s.created_at DESC
  ),
  month_rows AS (
    SELECT m.m AS the_month,
           COUNT(DISTINCT a.tenant_id)::bigint AS active_at_start,
           COUNT(DISTINCT ch.tenant_id)::bigint AS churned
    FROM months m
    LEFT JOIN current_subs a
      ON a.period_start <= m.m
     AND a.period_end >= m.m
     AND (a.status NOT IN ('SUSPENDED', 'CANCELLED') OR a.updated_at >= m.m)
    LEFT JOIN current_subs ch
      ON ch.status IN ('SUSPENDED', 'CANCELLED')
     AND ch.updated_at >= m.m
     AND ch.updated_at < (m.m + interval '1 month')
    GROUP BY m.m
  ),
  covering_anchor AS (
    -- The window's ANCHOR month (p_to's month): the cohort retained-MRR
    -- fold over the same monthly-share normalization §1 rides (the
    -- engine's own 30-day arithmetic — never a second computation).
    SELECT si.tenant_id AS tenant_id,
           si.amount / GREATEST(1, ROUND(((si.period_end - si.period_start + 1)::numeric / 30))) AS share
    FROM subscription_invoices si, bounds b
    WHERE si.status IN ('PAID', 'OPEN')
      AND si.period_start <= (b.m1 + interval '1 month - 1 day')::date
      AND si.period_end >= b.m1
  ),
  cohort_rows AS (
    SELECT date_trunc('month', t.created_at)::date AS the_cohort,
           COUNT(DISTINCT t.id)::bigint AS tenants,
           COALESCE(round(SUM(ca.share), 4), 0::numeric) AS retained
    FROM bounds b
    JOIN tenants t
      ON t.created_at >= b.m0
     AND t.created_at < (b.m1 + interval '1 month')
    LEFT JOIN covering_anchor ca ON ca.tenant_id = t.id
    GROUP BY date_trunc('month', t.created_at)::date
  )
  SELECT mr.the_month,
         NULL::date,
         mr.active_at_start,
         mr.churned,
         NULL::numeric
  FROM month_rows mr
  UNION ALL
  SELECT NULL::date,
         cr.the_cohort,
         cr.tenants,
         NULL::bigint,
         cr.retained
  FROM cohort_rows cr
  ORDER BY 1 NULLS LAST, 2;
END;
$$;

--> statement-breakpoint
ALTER FUNCTION erp.growth_churn_cohorts_fold(date, date) OWNER TO erp_definer;

--> statement-breakpoint
REVOKE ALL ON FUNCTION erp.growth_churn_cohorts_fold(date, date) FROM PUBLIC;

--> statement-breakpoint
GRANT EXECUTE ON FUNCTION erp.growth_churn_cohorts_fold(date, date) TO erp_app;

--> statement-breakpoint
COMMENT ON FUNCTION erp.growth_churn_cohorts_fold(date, date) IS 'PHASE-065 (W-274, T-07, D-04): the platform-guarded churn + cohorts fold over the subscriptions ladder — MONTH rows (month, active_at_start, churned_tenants): churned = the current subscription''s status IN (SUSPENDED, CANCELLED) — SUSPENDED counts as churned for the dashboard — dated by the row''s own updated_at (the last status-transition stamp; NO status-history table exists — the current-state register''s own dating, disclosed); active_at_start = covering the month''s start and not yet churned then (live ladder OR the churn stamp at/after the month''s start); cancel_at_period_end stays in the active base until the ladder flips (the intent is not the act); COHORT rows (cohort_month = the tenants'' created_at month, tenants, retained_mrr = the cohort''s monthly invoice shares at the window''s anchor month — the same 30-day normalization growth_mrr_fold rides). The churn RATE is the caller''s derived Decimal figure, never computed here / طي التسرّب والفوجات على سجل الاشتراكات: السلم الحالي بتاريخ آخر تحويل، وفوجات الاشتراك بعملة الشهر الأخير من النافذة، والنسبة حساب الطالب';

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. THE D-15 MRR RECONCILIATION — the raw line-by-line read (the
--    dominant currency group) vs the fold's aggregate; the tie is the
--    block-on-fail assertion's own input.
--> statement-breakpoint
CREATE OR REPLACE FUNCTION erp.growth_revenue_reconcile(
  p_month date
)
RETURNS TABLE (
  "invoice_sum" numeric,
  "fold_mrr" numeric,
  "tie" boolean
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, erp
AS $$
DECLARE
  v_fold_mrr numeric;
  v_currency text;
BEGIN
  -- THE D-04 PLATFORM-AGGREGATE LAW (the same in-body refusal).
  IF NOT erp.platform_scope_active() THEN
    RAISE EXCEPTION
      'growth_revenue_reconcile requires the platform scope (erp.platform_scope_active) — the D-04 platform-aggregate law: a cross-tenant fold never runs outside a platform-scope transaction / يتطلب تسوية الإيراد الشهري نطاق المنصة: لا يجري أي تجميع عبر المستأجرين خارج معاملة نطاق المنصة'
      USING ERRCODE = '42501';
  END IF;
  -- The fold's own figures (the aggregate path — §1, the same guard).
  SELECT f.mrr, f.currency INTO v_fold_mrr, v_currency
  FROM erp.growth_mrr_fold(p_month) f;
  -- THE RAW LINE-BY-LINE READ (the acceptance #5 letter): every covering
  -- invoice of the month's DOMINANT currency group, each carrying its
  -- own monthly share — a sum across unlike currencies is meaningless;
  -- the tie enforces the single-currency reality the fold's own COMMENT
  -- documents (the 0241 class), and a genuinely mixed-currency month
  -- breaks it — the drift the block-on-fail exists to catch.
  RETURN QUERY
  WITH bounds AS (
    SELECT date_trunc('month', p_month)::date AS month_start,
           (date_trunc('month', p_month) + interval '1 month - 1 day')::date AS month_end
  ),
  covering AS (
    SELECT si.currency_code AS currency_code,
           si.amount / GREATEST(1, ROUND(((si.period_end - si.period_start + 1)::numeric / 30))) AS share
    FROM subscription_invoices si, bounds b
    WHERE si.status IN ('PAID', 'OPEN')
      AND si.period_start <= b.month_end
      AND si.period_end >= b.month_start
  )
  SELECT raw.invoice_sum,
         v_fold_mrr,
         (raw.invoice_sum = v_fold_mrr)
  FROM (
    SELECT round(COALESCE(SUM(c.share), 0::numeric), 4) AS invoice_sum
    FROM covering c
    WHERE c.currency_code = v_currency
  ) raw;
END;
$$;

--> statement-breakpoint
ALTER FUNCTION erp.growth_revenue_reconcile(date) OWNER TO erp_definer;

--> statement-breakpoint
REVOKE ALL ON FUNCTION erp.growth_revenue_reconcile(date) FROM PUBLIC;

--> statement-breakpoint
GRANT EXECUTE ON FUNCTION erp.growth_revenue_reconcile(date) TO erp_app;

--> statement-breakpoint
COMMENT ON FUNCTION erp.growth_revenue_reconcile(date) IS 'PHASE-065 (W-274, T-07, D-15): THE MRR RECONCILIATION — invoice_sum = the raw line-by-line monthly-share sum over the covering subscription_invoices OF the month''s dominant currency (the acceptance-#5 "reconciles line-by-line" letter); fold_mrr = growth_mrr_fold''s aggregate (every covering invoice, the 0241 single-currency class); tie = exact equality. The tie holds iff the month''s covering corpus is single-dominant-currency — a MIXED-currency month breaks it, and the tie is the caller''s block-on-fail growth.mrr-tie assertion''s own input (the dashboard refuses to present a crossed-currency sum as one reconciled MRR; any drift is the assertion''s input, never a silent figure) / تسوية الإيراد الشهري: مجموع الصفوف الخام بعملة الشهر المهيمنة مقابل طي المحرك، والتطابق شرط قبول العرض — أي انحراف مدخل تأكيد الحجب';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 243)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
