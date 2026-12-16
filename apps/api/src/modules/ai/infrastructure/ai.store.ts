/**
 * PHASE-064 (W-250 — T-03) — the AI family's store: the ONLY
 * reader/writer of the four registers (the stores-before pattern; every
 * query rides the ambient tenant UoW — RLS preserved by construction).
 */
import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { requireTenantContext } from "../../../infra/db/tenant-context";

export interface AiSettingsRow {
  readonly id: string;
  readonly tenant_id: string;
  readonly opt_in: boolean;
  readonly provider_id: string;
  readonly provider_config: Record<string, unknown>;
  readonly monthly_cost_cap: string;
  readonly alert_threshold_pct: string;
  readonly cost_currency: string;
  readonly note: string | null;
  readonly note_ar: string | null;
  readonly created_at: string;
  readonly updated_at: string;
  readonly version: number;
}

export interface InsertInteractionInput {
  readonly actorUserId: string | null;
  readonly feature: string;
  readonly providerId: string;
  readonly model: string;
  readonly promptTokens: number | null;
  readonly completionTokens: number | null;
  readonly toolCalls: unknown;
  readonly outcome: Record<string, unknown>;
  readonly disposition: string;
  readonly durationMs: number | null;
}

export interface InsertCostInput {
  readonly interactionId: string | null;
  readonly feature: string;
  readonly providerId: string;
  readonly model: string;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly costAmount: string;
  readonly currencyCode: string;
  readonly periodStart: string;
}

function tenantTx() {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("ai store access requires an ambient tenant scope");
  }
  return context.tx;
}

export async function readSettings(): Promise<AiSettingsRow | null> {
  const rows = (await tenantTx().execute(
    sql`SELECT * FROM ai_settings WHERE tenant_id = ${requireTenantContext().tenantId} LIMIT 1`,
  )) as unknown as { rows: AiSettingsRow[] };
  return rows.rows[0] ?? null;
}

/** The fail-closed DEFAULT (a tenant with NO row is OFF by construction —
 * INV-045's own floor; the service resolves this shape when the row is
 * absent, never inventing an opt-in). */
export const DEFAULT_SETTINGS_SHAPE: Omit<AiSettingsRow, "id" | "tenant_id" | "created_at" | "updated_at" | "version"> = Object.freeze({
  opt_in: false,
  provider_id: "scripted",
  provider_config: {},
  monthly_cost_cap: "0",
  alert_threshold_pct: "80.00",
  cost_currency: "USD",
  note: null,
  note_ar: null,
});

export async function upsertSettings(input: {
  readonly optIn: boolean;
  readonly providerId: string;
  readonly providerConfig: Record<string, unknown>;
  readonly monthlyCostCap: string;
  readonly alertThresholdPct: string;
  readonly costCurrency: string;
  readonly note: string | null;
  readonly noteAr: string | null;
}): Promise<AiSettingsRow> {
  const tenantId = requireTenantContext().tenantId;
  const rows = (await tenantTx().execute(sql`
    INSERT INTO ai_settings (id, tenant_id, opt_in, provider_id, provider_config,
        monthly_cost_cap, alert_threshold_pct, cost_currency, note, note_ar)
    VALUES (${generateUuidV7()}, ${tenantId}, ${input.optIn}, ${input.providerId},
            ${JSON.stringify(input.providerConfig)}::jsonb, ${input.monthlyCostCap},
            ${input.alertThresholdPct}, ${input.costCurrency}, ${input.note}, ${input.noteAr})
    ON CONFLICT (tenant_id) DO UPDATE SET
      opt_in = EXCLUDED.opt_in,
      provider_id = EXCLUDED.provider_id,
      provider_config = EXCLUDED.provider_config,
      monthly_cost_cap = EXCLUDED.monthly_cost_cap,
      alert_threshold_pct = EXCLUDED.alert_threshold_pct,
      cost_currency = EXCLUDED.cost_currency,
      note = EXCLUDED.note,
      note_ar = EXCLUDED.note_ar,
      updated_at = now(),
      version = ai_settings.version + 1
    RETURNING *
  `)) as unknown as { rows: AiSettingsRow[] };
  return rows.rows[0]!;
}

export async function insertInteraction(
  input: InsertInteractionInput,
): Promise<string> {
  const tenantId = requireTenantContext().tenantId;
  const rows = (await tenantTx().execute(sql`
    INSERT INTO ai_interactions (id, tenant_id, actor_user_id, feature, provider_id,
        model, prompt_tokens, completion_tokens, tool_calls, outcome, disposition, duration_ms)
    VALUES (${generateUuidV7()}, ${tenantId}, ${input.actorUserId}, ${input.feature}, ${input.providerId},
            ${input.model}, ${input.promptTokens}, ${input.completionTokens},
            ${JSON.stringify(input.toolCalls ?? [])}::jsonb,
            ${JSON.stringify(input.outcome ?? {})}::jsonb,
            ${input.disposition}, ${input.durationMs})
    RETURNING id
  `)) as unknown as { rows: { id: string }[] };
  return rows.rows[0]!.id;
}

export async function insertCost(input: InsertCostInput): Promise<void> {
  const tenantId = requireTenantContext().tenantId;
  await tenantTx().execute(sql`
    INSERT INTO ai_cost_ledgers (id, tenant_id, ai_interaction_id, feature, provider_id,
        model, input_tokens, output_tokens, cost_amount, currency_code, period_start)
    VALUES (${generateUuidV7()}, ${tenantId}, ${input.interactionId}, ${input.feature}, ${input.providerId},
            ${input.model}, ${input.inputTokens}, ${input.outputTokens},
            ${input.costAmount}, ${input.currencyCode}, ${input.periodStart})
  `);
}

/** The month-to-date spend (the hard-stop's own source — the current
 * period's rows; INV-045 clause (4)). */
export async function monthToDateSpend(periodStart: string): Promise<string> {
  const tenantId = requireTenantContext().tenantId;
  const rows = (await tenantTx().execute(sql`
    SELECT COALESCE(sum(cost_amount), 0)::text AS spent
      FROM ai_cost_ledgers
     WHERE tenant_id = ${tenantId} AND period_start = ${periodStart}
  `)) as unknown as { rows: { spent: string }[] };
  return rows.rows[0]?.spent ?? "0";
}

export async function listInteractions(filter: {
  readonly limit: number;
  readonly offset: number;
}): Promise<{ rows: Record<string, unknown>[]; total: number }> {
  const tenantId = requireTenantContext().tenantId;
  const rows = (await tenantTx().execute(sql`
    SELECT * FROM ai_interactions WHERE tenant_id = ${tenantId}
     ORDER BY created_at DESC LIMIT ${filter.limit} OFFSET ${filter.offset}
  `)) as unknown as { rows: Record<string, unknown>[] };
  const total = (await tenantTx().execute(sql`
    SELECT count(*)::int AS n FROM ai_interactions WHERE tenant_id = ${tenantId}
  `)) as unknown as { rows: { n: number }[] };
  return { rows: rows.rows, total: total.rows[0]?.n ?? 0 };
}

export async function listCostLedger(filter: {
  readonly periodStart?: string;
  readonly limit: number;
  readonly offset: number;
}): Promise<{ rows: Record<string, unknown>[]; total: number }> {
  const tenantId = requireTenantContext().tenantId;
  const periodClause =
    filter.periodStart === undefined
      ? sql`TRUE`
      : sql`period_start = ${filter.periodStart}`;
  const rows = (await tenantTx().execute(sql`
    SELECT * FROM ai_cost_ledgers
     WHERE tenant_id = ${tenantId} AND ${periodClause}
     ORDER BY created_at DESC LIMIT ${filter.limit} OFFSET ${filter.offset}
  `)) as unknown as { rows: Record<string, unknown>[] };
  const total = (await tenantTx().execute(sql`
    SELECT count(*)::int AS n FROM ai_cost_ledgers
     WHERE tenant_id = ${tenantId} AND ${periodClause}
  `)) as unknown as { rows: { n: number }[] };
  return { rows: rows.rows, total: total.rows[0]?.n ?? 0 };
}

// ---------------------------------------------------------------------------
// PHASE-064 (W-253 — T-06, dated 2026-12-17): the staged-suggestions
// register (D-05 THE STAGING LAW — the OCR draft stages HERE, never a
// write; the review-pair law: only pending rows transition) + the
// OCR partner-match probe (the supplier candidates the deterministic
// fuzzy match scores — a READ-ONLY partners probe, the purchasing
// store's own cross-module partner-read precedent: findSupplierById +
// suppliersWithApActivity query partners from the purchasing store).
// ---------------------------------------------------------------------------

export interface AiSuggestionRow {
  readonly id: string;
  readonly tenant_id: string;
  readonly created_at: string;
  readonly updated_at: string;
  readonly version: number;
  readonly type: string;
  readonly payload: Record<string, unknown>;
  readonly status: string;
  readonly confidence: string | null;
  readonly target_entity_type: string | null;
  readonly target_entity_id: string | null;
  readonly ai_interaction_id: string | null;
  readonly source: string;
  readonly reviewed_by: string | null;
  readonly reviewed_at: string | null;
  readonly review_note: string | null;
}

export interface InsertSuggestionInput {
  readonly type: string;
  readonly payload: Record<string, unknown>;
  readonly status: string;
  readonly confidence: number | null;
  readonly targetEntityType: string | null;
  readonly targetEntityId: string | null;
  readonly aiInteractionId: string | null;
  readonly source: string;
}

export async function insertSuggestion(input: InsertSuggestionInput): Promise<AiSuggestionRow> {
  const tenantId = requireTenantContext().tenantId;
  const rows = (await tenantTx().execute(sql`
    INSERT INTO ai_suggestions (id, tenant_id, type, payload, status, confidence,
        target_entity_type, target_entity_id, ai_interaction_id, source)
    VALUES (${generateUuidV7()}, ${tenantId}, ${input.type},
            ${JSON.stringify(input.payload)}::jsonb, ${input.status}, ${input.confidence},
            ${input.targetEntityType}, ${input.targetEntityId}, ${input.aiInteractionId},
            ${input.source})
    RETURNING *
  `)) as unknown as { rows: AiSuggestionRow[] };
  return rows.rows[0]!;
}

/** The two-way provenance link: the staged row carries the interaction
 * id it was extracted under (the interaction's own outcome already
 * carries the suggestion id — both directions auditable). */
export async function attachSuggestionInteraction(
  id: string,
  aiInteractionId: string,
): Promise<void> {
  const tenantId = requireTenantContext().tenantId;
  await tenantTx().execute(sql`
    UPDATE ai_suggestions SET ai_interaction_id = ${aiInteractionId}, updated_at = now(),
                             version = version + 1
     WHERE id = ${id} AND tenant_id = ${tenantId}
  `);
}

/** The review board's queue probe (the ix_ai_suggestions_tenant_type_status
 * index's own axis — the OA-06 budget row P3). */
export async function listSuggestions(filter: {
  readonly status?: string;
  readonly type?: string;
  readonly limit: number;
}): Promise<{ rows: AiSuggestionRow[]; total: number }> {
  const tenantId = requireTenantContext().tenantId;
  const statusClause = filter.status === undefined ? sql`TRUE` : sql`status = ${filter.status}`;
  const typeClause = filter.type === undefined ? sql`TRUE` : sql`type = ${filter.type}`;
  const rows = (await tenantTx().execute(sql`
    SELECT * FROM ai_suggestions
     WHERE tenant_id = ${tenantId} AND ${statusClause} AND ${typeClause}
     ORDER BY created_at DESC LIMIT ${filter.limit}
  `)) as unknown as { rows: AiSuggestionRow[] };
  const total = (await tenantTx().execute(sql`
    SELECT count(*)::int AS n FROM ai_suggestions
     WHERE tenant_id = ${tenantId} AND ${statusClause} AND ${typeClause}
  `)) as unknown as { rows: { n: number }[] };
  return { rows: rows.rows, total: total.rows[0]?.n ?? 0 };
}

export async function getSuggestion(id: string): Promise<AiSuggestionRow | undefined> {
  const tenantId = requireTenantContext().tenantId;
  const rows = (await tenantTx().execute(sql`
    SELECT * FROM ai_suggestions WHERE tenant_id = ${tenantId} AND id = ${id} LIMIT 1
  `)) as unknown as { rows: AiSuggestionRow[] };
  return rows.rows[0];
}

/** THE REVIEW-PAIR LAW (D-05 + INV-045 clause (1)): an UPDATE of
 * status/reviewed_by/reviewed_at/review_note ONLY, guarded — only
 * 'pending' rows transition to accepted/rejected/dismissed. Returns
 * undefined when the row is not pending (or absent) — the caller
 * throws the typed refusal. */
export async function reviewSuggestion(
  id: string,
  input: {
    readonly status: "accepted" | "rejected" | "dismissed";
    readonly reviewedBy: string;
    readonly note: string | null;
  },
): Promise<AiSuggestionRow | undefined> {
  const tenantId = requireTenantContext().tenantId;
  const rows = (await tenantTx().execute(sql`
    UPDATE ai_suggestions SET status = ${input.status}, reviewed_by = ${input.reviewedBy},
                              reviewed_at = now(), review_note = ${input.note},
                              updated_at = now(), version = version + 1
     WHERE id = ${id} AND tenant_id = ${tenantId} AND status = 'pending'
    RETURNING *
  `)) as unknown as { rows: AiSuggestionRow[] };
  return rows.rows[0];
}

// ---------------------------------------------------------------------------
// PHASE-064 (W-256 — T-08, dated 2026-12-18): THE GL CLASSIFICATION
// SUGGESTER'S READS (D-06 THE DETERMINISTIC SUBSTRATE — the tenant's OWN
// posting history + the recorded suggestion ledger; both READ-ONLY
// probes riding the ambient tenant UoW, the OCR partner-probe's own
// cross-module read precedent extended to the accounting tables).
// ---------------------------------------------------------------------------

/** One posting-history line (journal_lines ⋈ journal_entries — the
 * deterministic scorer's own input shape). Only POSTED entries feed
 * the history (a REVERSED entry's lines are not the tenant's standing
 * pattern). */
export interface PostingHistoryLine {
  readonly accountId: string;
  readonly partnerId: string | null;
  readonly itemId: string | null;
  readonly memo: string | null;
  readonly memoAr: string | null;
  readonly entryDate: string;
}

/** The tenant's recent posting history — the last `limit` journal
 * lines of POSTED entries, newest first (the classification arms'
 * own read; ~500 lines is the suggester's working window). */
export async function listPostingHistory(limit: number): Promise<PostingHistoryLine[]> {
  const tenantId = requireTenantContext().tenantId;
  const rows = (await tenantTx().execute(sql`
    SELECT jl.account_id AS "accountId", jl.partner_id AS "partnerId", jl.item_id AS "itemId",
           jl.memo AS "memo", jl.memo_ar AS "memoAr", je.entry_date AS "entryDate"
      FROM journal_lines jl
      JOIN journal_entries je ON je.id = jl.journal_entry_id AND je.tenant_id = jl.tenant_id
     WHERE jl.tenant_id = ${tenantId} AND je.status = 'POSTED'
     ORDER BY je.entry_date DESC, je.posted_at DESC, jl.journal_entry_id DESC, jl.line_no DESC
     LIMIT ${limit}
  `)) as unknown as { rows: PostingHistoryLine[] };
  return rows.rows;
}

/** The recorded reviews the LEARNING LOOP reads (D-06: the ledger IS
 * the loop — the accepted AND rejected rows of a suggestion type; the
 * pending/dismissed rows carry no learning signal, the dismiss is the
 * no-op act). */
export async function listReviewedSuggestions(
  type: string,
  limit: number,
): Promise<AiSuggestionRow[]> {
  const tenantId = requireTenantContext().tenantId;
  const rows = (await tenantTx().execute(sql`
    SELECT * FROM ai_suggestions
     WHERE tenant_id = ${tenantId} AND type = ${type} AND status IN ('accepted', 'rejected')
     ORDER BY reviewed_at DESC, created_at DESC
     LIMIT ${limit}
  `)) as unknown as { rows: AiSuggestionRow[] };
  return rows.rows;
}

/** PHASE-064 (W-257 — T-09, dated 2026-12-18): THE ACCEPT-SITE RECORD —
 * a suggestion row CREATED AS REVIEWED (status accepted, the review
 * pair landing together: reviewed_by + reviewed_at + review_note). The
 * bank-match suggestions are EPHEMERAL PER READ (computed on demand,
 * never staged pending — the disclosed reading at the service header);
 * the accepting act executes the EXISTING flow and records its
 * completed disposition HERE. The 0233 review-pair CHECK holds by
 * construction (both members set together). */
export async function recordReviewedSuggestion(input: {
  readonly type: string;
  readonly payload: Record<string, unknown>;
  readonly status: "accepted" | "rejected";
  readonly confidence: number | null;
  readonly targetEntityType: string | null;
  readonly targetEntityId: string | null;
  readonly reviewedBy: string;
  readonly reviewNote: string | null;
  readonly source: string;
}): Promise<AiSuggestionRow> {
  const tenantId = requireTenantContext().tenantId;
  const rows = (await tenantTx().execute(sql`
    INSERT INTO ai_suggestions (id, tenant_id, type, payload, status, confidence,
        target_entity_type, target_entity_id, ai_interaction_id, source,
        reviewed_by, reviewed_at, review_note)
    VALUES (${generateUuidV7()}, ${tenantId}, ${input.type},
            ${JSON.stringify(input.payload)}::jsonb, ${input.status}, ${input.confidence},
            ${input.targetEntityType}, ${input.targetEntityId}, NULL, ${input.source},
            ${input.reviewedBy}, now(), ${input.reviewNote})
    RETURNING *
  `)) as unknown as { rows: AiSuggestionRow[] };
  return rows.rows[0]!;
}

/** The OCR partner-match probe (D-05: PROPOSES only — the user
 * disposes): the tenant's ACTIVE suppliers (kind SUPPLIER or BOTH),
 * code-ordered (the deterministic scoring's own stable order). */
export async function listSupplierCandidates(limit: number): Promise<
  readonly {
    readonly id: string;
    readonly code: string;
    readonly name: string;
    readonly nameAr: string | null;
    readonly taxNumber: string | null;
  }[]
> {
  const tenantId = requireTenantContext().tenantId;
  const rows = (await tenantTx().execute(sql`
    SELECT id, code, name, name_ar AS "nameAr", tax_number AS "taxNumber"
      FROM partners
     WHERE tenant_id = ${tenantId} AND kind IN ('SUPPLIER', 'BOTH')
       AND status = 'ACTIVE' AND deleted_at IS NULL
     ORDER BY code ASC
     LIMIT ${limit}
  `)) as unknown as {
    rows: { id: string; code: string; name: string; nameAr: string | null; taxNumber: string | null }[];
  };
  return rows.rows;
}

// ---------------------------------------------------------------------------
// PHASE-064 (W-258 — T-10, dated 2026-12-18): THE SMART REORDER
// RECOMMENDATIONS' READS (D-06 — the 043 engine's own output + the
// tenant's item/warehouse display context; READ-ONLY probes riding the
// ambient tenant UoW, the cross-module read precedent the OCR
// partner-probe and the classification posting-history established).
// ---------------------------------------------------------------------------

/** The item display context (the recommendation payload's own
 * enrichment — the panel renders the payload verbatim, no second
 * join). */
export async function listReorderItems(
  itemIds: readonly string[],
): Promise<readonly { id: string; sku: string; name: string; nameAr: string | null }[]> {
  if (itemIds.length === 0) {
    return [];
  }
  const tenantId = requireTenantContext().tenantId;
  const rows = (await tenantTx().execute(sql`
    SELECT id, sku, name, name_ar AS "nameAr" FROM items
     WHERE tenant_id = ${tenantId}
       AND id IN (${sql.join(
         itemIds.map((id) => sql`${id}`),
         sql`, `,
       )})
  `)) as unknown as { rows: { id: string; sku: string; name: string; nameAr: string | null }[] };
  return rows.rows;
}

/** The warehouse display context (the same shape the engine's own
 * suggestions board renders). */
export async function listReorderWarehouses(
  warehouseIds: readonly string[],
): Promise<readonly { id: string; code: string; name: string }[]> {
  if (warehouseIds.length === 0) {
    return [];
  }
  const tenantId = requireTenantContext().tenantId;
  const rows = (await tenantTx().execute(sql`
    SELECT id, code, name FROM warehouses
     WHERE tenant_id = ${tenantId}
       AND id IN (${sql.join(
         warehouseIds.map((id) => sql`${id}`),
         sql`, `,
       )})
  `)) as unknown as { rows: { id: string; code: string; name: string }[] };
  return rows.rows;
}

/**
 * THE DEDUPE SET: the MRP suggestion ids that already carry a
 * reorder_recommendation row — read across ALL statuses (ONE
 * ai_suggestions row per MRP suggestion, EVER — a re-generate is a
 * no-op, never a duplicate; a NEW run's new ids stage naturally). The
 * payload's own mrpSuggestion.id projection is the anchor.
 */
export async function listStagedReorderMrpIds(): Promise<readonly string[]> {
  const tenantId = requireTenantContext().tenantId;
  const rows = (await tenantTx().execute(sql`
    SELECT DISTINCT payload->'mrpSuggestion'->>'id' AS "mrpSuggestionId"
      FROM ai_suggestions
     WHERE tenant_id = ${tenantId} AND type = 'reorder_recommendation'
  `)) as unknown as { rows: { mrpSuggestionId: string | null }[] };
  return rows.rows
    .map((row) => row.mrpSuggestionId)
    .filter((id): id is string => id !== null);
}

// ---------------------------------------------------------------------------
// PHASE-064 (W-259 — T-11, dated 2026-12-18): THE CASH-FLOW PREDICTION'S
// SETTLEMENT-HISTORY READS (D-06 — the tenant's OWN payment behavior:
// the fully-settled dated invoices' (settlement date − due date) delay
// samples; READ-ONLY probes riding the ambient tenant UoW, the
// arOpenItemsAsOf/apOpenItemsAsOf reads' own join shapes — never a
// parallel computation path).
// ---------------------------------------------------------------------------

/** The AR settlement-delay samples: the tenant's fully-settled posted
 * sales invoices with a due date — the delay = (the latest posted
 * receipt/payment allocation's value date − the due date), whole
 * days (negative = EARLY). The most recent `limit` settled invoices;
 * a note-settled item without a dated cash allocation skips (a
 * settlement date that does not exist is not a delay sample). */
export async function listArSettlementDelays(
  limit: number,
): Promise<readonly number[]> {
  const tenantId = requireTenantContext().tenantId;
  const rows = (await tenantTx().execute(sql`
    SELECT (sett.settled_on - i.due_date)::int AS "delayDays"
      FROM partner_subledger_entries s
      JOIN journal_lines l ON l.id = s.journal_line_id
      JOIN sales_invoices i ON i.posted_journal_id = s.journal_entry_id
       AND i.due_date IS NOT NULL
      JOIN LATERAL (
        SELECT MAX(COALESCE(r.value_date, p.value_date)) AS settled_on
          FROM treasury_allocations a
          LEFT JOIN receipts r ON r.id = a.receipt_id AND r.status = 'POSTED'
          LEFT JOIN payments p ON p.id = a.payment_id AND p.status = 'POSTED'
         WHERE a.open_item_id = s.id
           AND (a.receipt_id IS NOT NULL OR a.payment_id IS NOT NULL)
      ) sett ON sett.settled_on IS NOT NULL
     WHERE s.tenant_id = ${tenantId}
       AND s.direction = 'DEBIT'
       AND l.account_id = (SELECT account_id FROM account_purposes
                           WHERE purpose_key = 'AR_CONTROL' AND active_to IS NULL LIMIT 1)
       AND s.amount <= (
         SELECT COALESCE(SUM(a2.amount), 0) FROM treasury_allocations a2
          WHERE a2.open_item_id = s.id
            AND ((a2.receipt_id IS NOT NULL AND EXISTS (SELECT 1 FROM receipts r2
                     WHERE r2.id = a2.receipt_id AND r2.status = 'POSTED'))
              OR (a2.payment_id IS NOT NULL AND EXISTS (SELECT 1 FROM payments p2
                     WHERE p2.id = a2.payment_id AND p2.status = 'POSTED'))
              OR a2.note_id IS NOT NULL))
     ORDER BY s.entry_date DESC, s.id DESC
     LIMIT ${limit}
  `)) as unknown as { rows: { delayDays: number }[] };
  return rows.rows.map((row) => row.delayDays);
}

/** The AP settlement-delay samples: the same shape on the supplier
 * side — the fully-settled posted supplier invoices with a due date
 * (the delay the TENANT itself pays with, its own payment behavior). */
export async function listApSettlementDelays(
  limit: number,
): Promise<readonly number[]> {
  const tenantId = requireTenantContext().tenantId;
  const rows = (await tenantTx().execute(sql`
    SELECT (sett.settled_on - i.due_date)::int AS "delayDays"
      FROM partner_subledger_entries s
      JOIN journal_lines l ON l.id = s.journal_line_id
      JOIN supplier_invoices i ON i.posted_journal_id = s.journal_entry_id
       AND i.due_date IS NOT NULL
      JOIN LATERAL (
        SELECT MAX(COALESCE(r.value_date, p.value_date)) AS settled_on
          FROM treasury_allocations a
          LEFT JOIN receipts r ON r.id = a.receipt_id AND r.status = 'POSTED'
          LEFT JOIN payments p ON p.id = a.payment_id AND p.status = 'POSTED'
         WHERE a.open_item_id = s.id
           AND (a.receipt_id IS NOT NULL OR a.payment_id IS NOT NULL)
      ) sett ON sett.settled_on IS NOT NULL
     WHERE s.tenant_id = ${tenantId}
       AND s.direction = 'CREDIT'
       AND l.account_id = (SELECT account_id FROM account_purposes
                           WHERE purpose_key = 'AP_CONTROL' AND active_to IS NULL LIMIT 1)
       AND s.amount <= (
         SELECT COALESCE(SUM(a2.amount), 0) FROM treasury_allocations a2
          WHERE a2.open_item_id = s.id
            AND ((a2.receipt_id IS NOT NULL AND EXISTS (SELECT 1 FROM receipts r2
                     WHERE r2.id = a2.receipt_id AND r2.status = 'POSTED'))
              OR (a2.payment_id IS NOT NULL AND EXISTS (SELECT 1 FROM payments p2
                     WHERE p2.id = a2.payment_id AND p2.status = 'POSTED'))
              OR a2.note_id IS NOT NULL))
     ORDER BY s.entry_date DESC, s.id DESC
     LIMIT ${limit}
  `)) as unknown as { rows: { delayDays: number }[] };
  return rows.rows.map((row) => row.delayDays);
}

// ---------------------------------------------------------------------------
// PHASE-064 (W-260 — T-12, dated 2026-12-18): THE ANOMALY DETECTION'S
// HISTORY READ (D-06 — the tenant's recent POSTED journal lines with
// the amounts; the posting-history read's own join shape widened with
// the amount column — never a parallel computation path).
// ---------------------------------------------------------------------------

/** One posted journal line as the anomaly kernel reads it (the
 * account, the partner, the amount, the entry date — the outlier
 * scoring's own input shape). */
export interface AnomalyHistoryRow {
  readonly accountId: string;
  readonly partnerId: string | null;
  readonly amount: string;
  readonly entryDate: string;
}

/** The tenant's recent POSTED journal lines (newest first — the
 * caller slices its own evaluation/baseline windows). */
export async function listAnomalyHistory(
  limit: number,
): Promise<readonly AnomalyHistoryRow[]> {
  const tenantId = requireTenantContext().tenantId;
  const rows = (await tenantTx().execute(sql`
    SELECT jl.account_id AS "accountId", jl.partner_id AS "partnerId",
           jl.amount::text AS amount, je.entry_date AS "entryDate"
      FROM journal_lines jl
      JOIN journal_entries je ON je.id = jl.journal_entry_id AND je.tenant_id = jl.tenant_id
     WHERE jl.tenant_id = ${tenantId} AND je.status = 'POSTED'
     ORDER BY je.entry_date DESC, je.posted_at DESC, jl.journal_entry_id DESC, jl.line_no DESC
     LIMIT ${limit}
  `)) as unknown as { rows: AnomalyHistoryRow[] };
  return rows.rows;
}

// ---------------------------------------------------------------------------
// PHASE-064 (W-261 — T-13, D-08): THE PP-16 SOURCE-DOCUMENT FACT READS —
// the entry's own sourceType/sourceId resolved to the doc's OWN fields
// (read-only, the tables' own columns; every member a column's own
// value — the ground-truth block the narration composes from; the
// supported closed set mirrors NARRATION_SOURCE_TYPES).
// ---------------------------------------------------------------------------

/** The sales-invoice source facts (the AR doc's own columns + the
 * customer's own name). */
export interface SalesInvoiceSourceRow {
  readonly invoiceNo: string | null;
  readonly invoiceDate: string;
  readonly dueDate: string;
  readonly status: string;
  readonly currencyCode: string;
  readonly totalNet: string;
  readonly totalTax: string;
  readonly totalGross: string;
  readonly customerName: string;
  readonly customerNameAr: string | null;
}

export async function readSalesInvoiceSource(
  id: string,
): Promise<SalesInvoiceSourceRow | undefined> {
  const tenantId = requireTenantContext().tenantId;
  const rows = (await tenantTx().execute(sql`
    SELECT si.invoice_no AS "invoiceNo", si.invoice_date::text AS "invoiceDate",
           si.due_date::text AS "dueDate", si.status, si.currency_code AS "currencyCode",
           si.total_net::text AS "totalNet", si.total_tax::text AS "totalTax",
           si.total_gross::text AS "totalGross",
           p.name AS "customerName", p.name_ar AS "customerNameAr"
      FROM sales_invoices si
      JOIN partners p ON p.id = si.customer_id AND p.tenant_id = si.tenant_id
     WHERE si.tenant_id = ${tenantId} AND si.id = ${id}
     LIMIT 1
  `)) as unknown as { rows: SalesInvoiceSourceRow[] };
  return rows.rows[0];
}

/** The supplier-invoice source facts (the AP doc's own columns + the
 * supplier's own name). */
export interface SupplierInvoiceSourceRow {
  readonly invoiceNo: string;
  readonly invoiceDate: string;
  readonly dueDate: string;
  readonly status: string;
  readonly currencyCode: string;
  readonly totalNet: string;
  readonly totalTax: string;
  readonly totalGross: string;
  readonly supplierName: string;
  readonly supplierNameAr: string | null;
}

export async function readSupplierInvoiceSource(
  id: string,
): Promise<SupplierInvoiceSourceRow | undefined> {
  const tenantId = requireTenantContext().tenantId;
  const rows = (await tenantTx().execute(sql`
    SELECT si.invoice_no AS "invoiceNo", si.invoice_date::text AS "invoiceDate",
           si.due_date::text AS "dueDate", si.status, si.currency_code AS "currencyCode",
           si.total_net::text AS "totalNet", si.total_tax::text AS "totalTax",
           si.total_gross::text AS "totalGross",
           p.name AS "supplierName", p.name_ar AS "supplierNameAr"
      FROM supplier_invoices si
      JOIN partners p ON p.id = si.supplier_id AND p.tenant_id = si.tenant_id
     WHERE si.tenant_id = ${tenantId} AND si.id = ${id}
     LIMIT 1
  `)) as unknown as { rows: SupplierInvoiceSourceRow[] };
  return rows.rows[0];
}

/** The receipt source facts (the treasury inflow doc's own columns +
 * the partner's own name). */
export interface ReceiptSourceRow {
  readonly receiptNo: string | null;
  readonly valueDate: string;
  readonly method: string;
  readonly status: string;
  readonly currencyCode: string;
  readonly amount: string;
  readonly payerName: string | null;
  readonly partnerName: string;
  readonly partnerNameAr: string | null;
  readonly description: string | null;
}

export async function readReceiptSource(
  id: string,
): Promise<ReceiptSourceRow | undefined> {
  const tenantId = requireTenantContext().tenantId;
  const rows = (await tenantTx().execute(sql`
    SELECT r.receipt_no AS "receiptNo", r.value_date::text AS "valueDate",
           r.method, r.status, r.currency_code AS "currencyCode",
           r.amount::text AS amount, r.payer_name AS "payerName",
           p.name AS "partnerName", p.name_ar AS "partnerNameAr",
           r.description
      FROM receipts r
      JOIN partners p ON p.id = r.partner_id AND p.tenant_id = r.tenant_id
     WHERE r.tenant_id = ${tenantId} AND r.id = ${id}
     LIMIT 1
  `)) as unknown as { rows: ReceiptSourceRow[] };
  return rows.rows[0];
}

/** The payment source facts (the treasury outflow doc's own columns +
 * the partner's own name). */
export interface PaymentSourceRow {
  readonly paymentNo: string | null;
  readonly valueDate: string;
  readonly method: string;
  readonly status: string;
  readonly currencyCode: string;
  readonly amount: string;
  readonly payeeName: string | null;
  readonly partnerName: string;
  readonly partnerNameAr: string | null;
  readonly description: string | null;
}

export async function readPaymentSource(
  id: string,
): Promise<PaymentSourceRow | undefined> {
  const tenantId = requireTenantContext().tenantId;
  const rows = (await tenantTx().execute(sql`
    SELECT pay.payment_no AS "paymentNo", pay.value_date::text AS "valueDate",
           pay.method, pay.status, pay.currency_code AS "currencyCode",
           pay.amount::text AS amount, pay.payee_name AS "payeeName",
           p.name AS "partnerName", p.name_ar AS "partnerNameAr",
           pay.description
      FROM payments pay
      JOIN partners p ON p.id = pay.partner_id AND p.tenant_id = pay.tenant_id
     WHERE pay.tenant_id = ${tenantId} AND pay.id = ${id}
     LIMIT 1
  `)) as unknown as { rows: PaymentSourceRow[] };
  return rows.rows[0];
}

/** The cash-transfer source facts (the treasury transfer doc's own
 * columns + the two cash accounts' own codes/names). */
export interface CashTransferSourceRow {
  readonly transferNo: string | null;
  readonly valueDate: string;
  readonly status: string;
  readonly currencyCode: string;
  readonly amount: string;
  readonly feeAmount: string;
  readonly fromAccount: string;
  readonly toAccount: string;
  readonly description: string | null;
}

export async function readCashTransferSource(
  id: string,
): Promise<CashTransferSourceRow | undefined> {
  const tenantId = requireTenantContext().tenantId;
  const rows = (await tenantTx().execute(sql`
    SELECT ct.transfer_no AS "transferNo", ct.value_date::text AS "valueDate",
           ct.status, ct.currency_code AS "currencyCode",
           ct.amount::text AS amount, ct.fee_amount::text AS "feeAmount",
           (acc_from.code || ' — ' || acc_from.name) AS "fromAccount",
           (acc_to.code || ' — ' || acc_to.name) AS "toAccount",
           ct.description
      FROM cash_transfers ct
      JOIN cash_accounts acc_from ON acc_from.id = ct.from_account_id AND acc_from.tenant_id = ct.tenant_id
      JOIN cash_accounts acc_to ON acc_to.id = ct.to_account_id AND acc_to.tenant_id = ct.tenant_id
     WHERE ct.tenant_id = ${tenantId} AND ct.id = ${id}
     LIMIT 1
  `)) as unknown as { rows: CashTransferSourceRow[] };
  return rows.rows[0];
}

/** The manual-journal source facts (the entry's own document — the
 * manual journal's own columns; a manual entry IS its own source). */
export interface ManualJournalSourceRow {
  readonly status: string;
  readonly entryDate: string;
  readonly currencyCode: string;
  readonly reference: string | null;
  readonly description: string;
  readonly descriptionAr: string | null;
}

export async function readManualJournalSource(
  id: string,
): Promise<ManualJournalSourceRow | undefined> {
  const tenantId = requireTenantContext().tenantId;
  const rows = (await tenantTx().execute(sql`
    SELECT status, entry_date::text AS "entryDate", currency_code AS "currencyCode",
           reference, description, description_ar AS "descriptionAr"
      FROM manual_journals
     WHERE tenant_id = ${tenantId} AND id = ${id}
     LIMIT 1
  `)) as unknown as { rows: ManualJournalSourceRow[] };
  return rows.rows[0];
}
