-- PHASE-060 (W-180 — T-07, dated 2026-12-12) ·
-- migration 0208 · THE PRICE-RESOLUTION TRACE COLUMNS (D-08's own
-- letter: «The winner + the full trace (each layer's candidate + the
-- rejection reason) lands as the resolution breadcrumb on the priced
-- line (the quotes/orders surfaces gain the trace field — additive)») —
-- the ADDITIVE-ONLY law (the 0204 delivery-note precedent): two NULL
-- jsonb columns, the 0018 quotation/order line tables otherwise
-- untouched.
--
--   §1 quotation_lines.price_trace jsonb NULL — the resolution
--     breadcrumb at QUOTE time: [{layer, outcome, unitPrice, reason}]
--     (the AGREEMENT · CHANNEL_PRICE · CUSTOMER_LIST · TIER_LIST ·
--     BASE_PRICE ladder, D-08); frozen into the document at creation
--     (posted documents are immutable — the trace is the evidence the
--     price was resolved under the register state AT that moment).
--   §2 sales_order_lines.price_trace jsonb NULL — the same breadcrumb
--     at ORDER time.
--
--   THE D-01 DISCLOSURE: the chain 207 → 208 · ENTITY_CATALOG 465
--   UNCHANGED (TWO ADDITIVE COLUMNS on existing tables — never new
--   tables; the 0204 scheduling-columns precedent) · the permissions
--   drift 453 UNCHANGED (the 0206-seeded pricing.agreements key binds
--   its routes at THIS wave) · the Drizzle mirror gains the two
--   columns · ROUTE_PERMISSIONS 1,655 → 1,661 at THIS wave (the SIX
--   routes, the dated note at the ledger).
--
--   The resolution runs at QUOTE/ORDER time and is frozen into the
--   document (D-08: the precedence never silently changes a posted
--   invoice); the trace is the recomputation evidence the close-cycle
--   audits read.

--> statement-breakpoint
SET ROLE erp_migrate;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 1. quotation_lines.price_trace (D-08 — the quote-time breadcrumb).
--> statement-breakpoint
ALTER TABLE "quotation_lines"
  ADD COLUMN IF NOT EXISTS "price_trace" jsonb;

--> statement-breakpoint
-- ---------------------------------------------------------------------------
-- 2. sales_order_lines.price_trace (D-08 — the order-time breadcrumb).
--> statement-breakpoint
ALTER TABLE "sales_order_lines"
  ADD COLUMN IF NOT EXISTS "price_trace" jsonb;

--> statement-breakpoint
-- The trace probe: the tenant's traced lines by document.
CREATE INDEX IF NOT EXISTS ix_quotation_lines_tenant_trace
  ON "quotation_lines" ("tenant_id") WHERE "price_trace" IS NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ix_sales_order_lines_tenant_trace
  ON "sales_order_lines" ("tenant_id") WHERE "price_trace" IS NOT NULL;

--> statement-breakpoint
RESET ROLE;

--> statement-breakpoint
-- Schema-state marker for /health/ready (mirrors the migration manifest).
INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', 208)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, at = now();
