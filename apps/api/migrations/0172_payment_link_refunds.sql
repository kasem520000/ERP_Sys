-- PHASE-056 (W-102 — T-07, dated 2026-12-06) ·
-- migration 0172 · THE PAYMENT-LINK REFUND SHAPE (the in-flight addition
-- law's own dated slot — the 0159/0170/0171 precedent; the 0162
-- constraint-re-expression class for the status ladder's own extension):
--
--   §1 the refund columns (additive, all nullable-or-defaulted — the
--      in-flight law's own shape):
--     · provider_payment_ref text NULL — THE PROVIDER'S PAYMENT ID (the
--       refund call's own join key: recorded at the paid event's
--       processing seam from the webhook envelope's data.payment_ref —
--       the provider's callback carrying the payment object's own id;
--       NULL until a paid event that carries one lands — the refund
--       rail refuses typed fail-closed when NULL, never a guess);
--     · refunded_at timestamptz NULL — the FULL-refund reflection (the
--       full remainder reached — the PAID ⇔ paid_at shape's own twin);
--     · refunded_amount numeric(20,4) NOT NULL DEFAULT 0 — the cumulative
--       refunded total (partial refunds accumulate; the never-over-refund
--       floor: 0 ≤ refunded_amount ≤ amount, and the full flip ⇔ the
--       amount reached).
--
--   §2 the status ladder's own re-expression (the 0162 class — the
--      constraint re-expressed, never the rows rewritten): the ladder
--      gains 'REFUNDED' — ISSUED → PAID → REFUNDED (the full-refund
--      terminal; a partial refund KEEPS the row PAID with the cumulative
--      refunded_amount — the payment is still part-settled, the fake
--      authority's own partial-refund semantics).
--
--   §3 the shape floors (the 0165 twin discipline):
--     · ck_payment_links_refunded_shape: ("status" = 'REFUNDED') =
--       ("refunded_at" IS NOT NULL) — the flip carries its stamp;
--     · ck_payment_links_refunded_bounds: "refunded_amount" >= 0 AND
--       "refunded_amount" <= "amount" — the never-over-refund floor at
--       the schema itself;
--     · ck_payment_links_refunded_full: "status" <> 'REFUNDED' OR
--       "refunded_amount" = "amount" — REFUNDED means the FULL remainder
--       reached (a partial refund never flips the row).
--
--   THE D-08 DISCLOSURE: the chain 171 → 172 · ZERO new tables (the
--   catalog stays 412; the Drizzle mirror gains the refund columns) ·
--   the drift 410 unchanged · ROUTE_PERMISSIONS 1,407 → 1,408 lands WITH
--   the service wave in the same increment (the refund request route —
--   billing.refunds.manage, the 0169 seeded key).

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. The refund columns (additive — the in-flight addition law's own shape).
--> statement-breakpoint
ALTER TABLE "payment_links"
  ADD COLUMN IF NOT EXISTS "provider_payment_ref" text,
  ADD COLUMN IF NOT EXISTS "refunded_at" timestamptz,
  ADD COLUMN IF NOT EXISTS "refunded_amount" numeric(20,4) NOT NULL DEFAULT 0;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. The status ladder's re-expression (the 0162 class): PAID → REFUNDED is
--    the full-refund terminal; partial refunds keep the row PAID. The
--    paid-shape floor's own re-expression (the wave's own honest catch,
--    caught by the wave's DB-spec run and fixed in the same increment): a
--    REFUNDED link KEEPS its paid_at — the refund is a POST-PAID
--    transition, the stamp its history, never un-stamped.
--> statement-breakpoint
ALTER TABLE "payment_links" DROP CONSTRAINT "ck_payment_links_status_values";

--> statement-breakpoint
ALTER TABLE "payment_links"
  ADD CONSTRAINT "ck_payment_links_status_values"
  CHECK ("status" IN ('ISSUED', 'PAID', 'EXPIRED', 'CANCELLED', 'REFUNDED'));

--> statement-breakpoint
ALTER TABLE "payment_links" DROP CONSTRAINT "ck_payment_links_paid_shape";

--> statement-breakpoint
ALTER TABLE "payment_links"
  ADD CONSTRAINT "ck_payment_links_paid_shape"
  CHECK (("status" IN ('PAID', 'REFUNDED')) = ("paid_at" IS NOT NULL));

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 3. The shape floors (the 0165 twin discipline).
--> statement-breakpoint
ALTER TABLE "payment_links"
  ADD CONSTRAINT "ck_payment_links_refunded_shape"
  CHECK (("status" = 'REFUNDED') = ("refunded_at" IS NOT NULL));

--> statement-breakpoint
ALTER TABLE "payment_links"
  ADD CONSTRAINT "ck_payment_links_refunded_bounds"
  CHECK ("refunded_amount" >= 0 AND "refunded_amount" <= "amount");

--> statement-breakpoint
ALTER TABLE "payment_links"
  ADD CONSTRAINT "ck_payment_links_refunded_full"
  CHECK ("status" <> 'REFUNDED' OR "refunded_amount" = "amount");

--> statement-breakpoint
ALTER TABLE "payment_links"
  ADD CONSTRAINT "ck_payment_links_payment_ref_shape"
  CHECK ("provider_payment_ref" IS NULL OR length("provider_payment_ref") BETWEEN 1 AND 128);

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 4. The cash-movement source vocabulary's extension (the 0162
--    constraint-re-expression class verbatim — the W-100 outbound
--    source_type extension's own twin): the refund's compensating cash
--    movement OUT carries its own provenance 'payment_link_refund' (the
--    settlement account's INV-019 substrate, distinguishable from the
--    receipt's own 'receipt' movement).
--> statement-breakpoint
ALTER TABLE "cash_movements" DROP CONSTRAINT "ck_cash_movements_source_shape";

--> statement-breakpoint
ALTER TABLE "cash_movements"
  ADD CONSTRAINT "ck_cash_movements_source_shape"
  CHECK ("source_type" IN ('receipt', 'payment', 'cash_transfer', 'expense', 'shift_variance', 'payment_link_refund'));

--> statement-breakpoint
COMMENT ON COLUMN "payment_links"."provider_payment_ref" IS 'PHASE-056 (W-102, T-07): the provider''s payment id — recorded at the paid event''s processing seam from the webhook envelope''s data.payment_ref; the refund call''s own join key (fail-closed typed when NULL — never a guess) / معرّف الدفع لدى المزوّد: يُسجَّل عند معالجة حدث الدفع من حملة النداء، ومفتاح ربط طلب الاسترداد';

--> statement-breakpoint
COMMENT ON COLUMN "payment_links"."refunded_at" IS 'PHASE-056 (W-102, T-07): the FULL-refund reflection — set exactly when the full remainder is reached (a partial refund keeps the row PAID) / تاريخ الاسترداد الكامل: يُثبَّت عند بلوغ كامل المتبقي (الاسترداد الجزئي يُبقي الرابط مدفوعًا)';

--> statement-breakpoint
COMMENT ON COLUMN "payment_links"."refunded_amount" IS 'PHASE-056 (W-102, T-07): the cumulative refunded total (partial refunds accumulate; 0 ≤ refunded_amount ≤ amount — the never-over-refund floor) / إجمالي المبالغ المستردة تراكميًا (تحدّه أرضية عدم تجاوز المبلغ)';

--> statement-breakpoint
COMMENT ON CONSTRAINT "ck_payment_links_refunded_shape" ON "payment_links" IS 'PHASE-056 (W-102, T-07): REFUNDED ⇔ refunded_at — the flip carries its stamp (the PAID ⇔ paid_at twin) / الاسترداد الكامل يقتضي طابعه الزمني';

--> statement-breakpoint
COMMENT ON CONSTRAINT "ck_payment_links_refunded_full" ON "payment_links" IS 'PHASE-056 (W-102, T-07): REFUNDED means the FULL remainder reached — a partial refund never flips the row / الحالة "مُسترد" تعني بلوغ كامل المتبقي، فلا يُقلب الرابط بالاسترداد الجزئي';

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 172)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
