import { beforeAll, describe, expect, it } from "vitest";
import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, superuserClient } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { AuditService } from "../../modules/audit/application/audit.service";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import {
  ClassificationService,
  CLASSIFICATION_SUGGESTION_TYPE,
} from "../../modules/ai/application/classification-service";
import * as aiStore from "../../modules/ai/infrastructure/ai.store";

/**
 * PHASE-064 (W-256 — T-08) · `classification-suggester.db.spec` — THE
 * GL CLASSIFICATION SUGGESTER over the REAL services + the REAL data
 * (D-06 THE DETERMINISTIC SUBSTRATE; the phase doc §2 item 3 + acceptance
 * #6 + INV-045 clause (1)):
 *
 * - (i) THE GOLDEN PARTNER PATTERN: the seeded posting history (partner
 *   A posts 3 of its 4 lines to account X — the entries minted through
 *   the REAL PostingService, the GL world's only writer) → the
 *   suggestion for a NEW partner-A line proposes X at 0.75, arm
 *   "partner" → the STAGED ai_suggestions row (type gl_account,
 *   status pending, the score confidence, the payload = the proposal +
 *   the target + the arm, source "api") + THE D-06 PROOF: NO
 *   ai_interactions row and NO ai_cost_ledgers row (the deterministic
 *   scoring is not a model call — the staged suggestion itself is the
 *   record) + NO journal entry created (the suggester never writes a
 *   financial record).
 * - (ii) THE ACCEPT LOOP: the resolve flips the row accepted
 *   (reviewed_by + reviewed_at together — the review-pair law) → a NEW
 *   suggestion for the same partner BOOSTS through the recorded ledger
 *   (0.75 + 0.25 = 1.0 — the recorded sequence IS the loop, acceptance
 *   #6).
 * - (iii) THE ACCEPTED-LOOP ARM: a partner with NO posting history
 *   (partner B) whose recorded accepted disposition proposes on its
 *   own — the arm "accepted-loop" at 0.85 (the loop base 0.6 + the
 *   accepted weight).
 * - (iv) THE REJECTION PATH: a rejected (partner → account) row
 *   PENALIZES the next ranking (0.75 − 0.25 = 0.5) — the recorded
 *   sequence drives the ranking down as well as up.
 * - (v) THE NO-PROPOSAL CASE + THE QUEUE: a partner with no history
 *   and no loop proposes NOTHING (nothing staged, never a guess) and
 *   the board's queue read lists the staged rows by type/status.
 *
 * The fixture tenant: a FRESH 6407 id block (the W-253 6405 precedent)
 * — two SUPPLIER partners, three postable accounts (the two expense
 * targets + the cash counter-line), the fiscal year + 12 OPEN periods,
 * and the 4 seeded partner-A entries through the REAL PostingService.
 * NO ai_settings row is needed — the deterministic substrate makes no
 * model call (disclosed: the opt-in/cap floors gate the BILLABLE
 * surfaces; this suggester has nothing to spend).
 */

const TENANT_CLS = "64070000-0000-4000-8000-000000000001";
const CLS_ACTOR = "64070000-0000-4000-8000-000000000064";
const PARTNER_A = "64070000-0000-4000-8000-0000000000a1";
const PARTNER_B = "64070000-0000-4000-8000-0000000000a2";
const PARTNER_C = "64070000-0000-4000-8000-0000000000a3";
const ACCOUNT_X = "64070000-0000-4000-8000-0000000000e1";
const ACCOUNT_Y = "64070000-0000-4000-8000-0000000000e2";
const ACCOUNT_CASH = "64070000-0000-4000-8000-0000000000e3";

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());
const classification = new ClassificationService();

/** One seeded posting-history entry through the REAL PostingService:
 * the partner-stamped DEBIT line to `accountId` (the classification
 * surface's own shape — the expense line the pattern learns from) +
 * the cash counter-line. */
async function seedPartnerLine(input: {
  partnerId: string;
  accountId: string;
  amount: string;
  entryDate: string;
  memo?: string;
}): Promise<void> {
  await posting.post(
    {
      source: { docType: "journal_entry", docId: generateUuidV7(), operation: "post" },
      entryDate: input.entryDate,
      description: { en: "seeded classification history", ar: "سجل تصنيف مزروع" },
      currency: "SAR",
      lines: [
        {
          accountId: input.accountId,
          direction: "DEBIT",
          amount: input.amount,
          partnerId: input.partnerId,
          memo: input.memo === undefined ? undefined : { en: input.memo },
        },
        { accountId: ACCOUNT_CASH, direction: "CREDIT", amount: input.amount },
      ],
    },
    { postedBy: CLS_ACTOR },
  );
}

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'AI Classification (test)', 'التصنيف الذكي (فحص)', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_CLS],
  );
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, 'ai-cls-a@testerp.local', 'AI Classification A', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [CLS_ACTOR],
  );
  // The two SUPPLIER partners the posting history stamps + the history-less
  // partner the accepted-loop arm proposes for.
  for (const [id, code, nameEn, nameAr] of [
    [PARTNER_A, "CLS-A", "Classification Partner A", "شريك التصنيف أ"],
    [PARTNER_B, "CLS-B", "Classification Partner B", "شريك التصنيف ب"],
    [PARTNER_C, "CLS-C", "Classification Partner C", "شريك التصنيف ج"],
  ] as const) {
    await su.query(
      `INSERT INTO partners (id, tenant_id, kind, code, name, name_ar)
       VALUES ($1, $2, 'SUPPLIER', $3, $4, $5) ON CONFLICT (id) DO NOTHING`,
      [id, TENANT_CLS, code, nameEn, nameAr],
    );
  }
  // The postable accounts: the two expense targets + the cash counter-line.
  await su.query(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable) VALUES
       ($1, $2, '5101', 'Supplies Expense (cls probe)', 'مصروف التوريدات (فحص)', 'EXPENSE', true),
       ($3, $2, '5102', 'Rent Expense (cls probe)', 'مصروف الإيجار (فحص)', 'EXPENSE', true),
       ($4, $2, '1110', 'Cash (cls probe)', 'النقد (فحص)', 'ASSET', true)
     ON CONFLICT (id) DO NOTHING`,
    [ACCOUNT_X, TENANT_CLS, ACCOUNT_Y, ACCOUNT_CASH],
  );
  const fiscalYearId = generateUuidV7();
  await su.query(
    `INSERT INTO fiscal_years (id, tenant_id, name, start_date, end_date)
     VALUES ($1, $2, 'FY2026 (cls probe)', '2026-01-01', '2026-12-31')
     ON CONFLICT (id) DO NOTHING`,
    [fiscalYearId, TENANT_CLS],
  );
  for (let month = 1; month <= 12; month += 1) {
    const start = new Date(Date.UTC(2026, month - 1, 1)).toISOString().slice(0, 10);
    const end = new Date(Date.UTC(2026, month, 0)).toISOString().slice(0, 10);
    await su.query(
      `INSERT INTO fiscal_periods (id, tenant_id, fiscal_year_id, name, kind, start_date, end_date, status)
       VALUES ($1, $2, $3, $4, 'REGULAR', $5, $6, 'OPEN')`,
      [generateUuidV7(), TENANT_CLS, fiscalYearId, `2026-${String(month).padStart(2, "0")}`, start, end],
    );
  }
  await su.end();
  // THE SEEDING through the REAL PostingService (the GL world's only
  // writer): partner A posts 3 of its 4 lines to account X (the golden
  // pattern — 0.75) and 1 line to account Y.
  await withTenant(TENANT_CLS, async () => {
    await seedPartnerLine({ partnerId: PARTNER_A, accountId: ACCOUNT_X, amount: "100", entryDate: "2026-03-02", memo: "supplies purchase" });
    await seedPartnerLine({ partnerId: PARTNER_A, accountId: ACCOUNT_X, amount: "120", entryDate: "2026-03-05", memo: "supplies purchase" });
    await seedPartnerLine({ partnerId: PARTNER_A, accountId: ACCOUNT_X, amount: "140", entryDate: "2026-03-08", memo: "office supplies" });
    await seedPartnerLine({ partnerId: PARTNER_A, accountId: ACCOUNT_Y, amount: "160", entryDate: "2026-03-11", memo: "rent" });
  });
});

describe("PHASE-064 W-256 — the GL classification suggester over the REAL services + the REAL data", () => {
  it("(i) THE GOLDEN PARTNER PATTERN: partner A proposes account X at 0.75 (arm partner) + the D-06 proof (NO interaction, NO cost row, NO journal write)", async () => {
    const suBefore = await superuserClient();
    const journalsBefore = await suBefore.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM journal_entries WHERE tenant_id = $1`,
      [TENANT_CLS],
    );
    const journalsBeforeCount = journalsBefore.rows[0]?.n;
    await suBefore.end();

    const result = await withTenant(TENANT_CLS, () =>
      classification.suggest({
        actorId: CLS_ACTOR,
        target: { partnerId: PARTNER_A },
      }),
    );
    expect(result.proposal).toEqual({ accountId: ACCOUNT_X, score: 0.75, arm: "partner" });
    expect(result.suggestionId).not.toBeNull();
    const suggestionId = result.suggestionId!;

    const su = await superuserClient();
    const suggestion = await su.query<{
      type: string;
      status: string;
      confidence: string;
      source: string;
      ai_interaction_id: string | null;
      target_entity_type: string | null;
      payload: {
        proposal: { accountId: string; score: number };
        target: { partnerId: string };
        arm: string;
      };
    }>(`SELECT * FROM ai_suggestions WHERE tenant_id = $1 AND id = $2`, [TENANT_CLS, suggestionId]);
    const row = suggestion.rows[0];
    expect(row?.type).toBe(CLASSIFICATION_SUGGESTION_TYPE);
    expect(row?.status).toBe("pending");
    expect(row?.confidence).toBe("0.7500");
    expect(row?.source).toBe("api");
    expect(row?.payload.proposal).toEqual({ accountId: ACCOUNT_X, score: 0.75 });
    expect(row?.payload.target.partnerId).toBe(PARTNER_A);
    expect(row?.payload.arm).toBe("partner");
    expect(row?.target_entity_type).toBeNull();
    // THE D-06 PROOF (the deterministic substrate): NO interaction row and
    // NO cost row — a deterministic scoring over the tenant's own rows is
    // not a model call.
    expect(row?.ai_interaction_id).toBeNull();
    const interactions = await su.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM ai_interactions WHERE tenant_id = $1`,
      [TENANT_CLS],
    );
    expect(interactions.rows[0]?.n).toBe("0");
    const costs = await su.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM ai_cost_ledgers WHERE tenant_id = $1`,
      [TENANT_CLS],
    );
    expect(costs.rows[0]?.n).toBe("0");
    // INV-045 clause (1): the suggest + the staged row wrote NO journal
    // entry (the seeded history stands at its own count).
    const journalsAfter = await su.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM journal_entries WHERE tenant_id = $1`,
      [TENANT_CLS],
    );
    expect(journalsAfter.rows[0]?.n).toBe(journalsBeforeCount);
    await su.end();
  });

  it("(ii) THE ACCEPT LOOP: the resolve flips accepted (the review pair) → a NEW suggestion for partner A BOOSTS through the recorded ledger (0.75 + 0.25 = 1.0)", async () => {
    const first = await withTenant(TENANT_CLS, async () => {
      const staged = await classification.suggest({
        actorId: CLS_ACTOR,
        target: { partnerId: PARTNER_A },
      });
      await classification.resolve({
        suggestionId: staged.suggestionId!,
        status: "accepted",
        actorId: CLS_ACTOR,
        note: "النمط صحيح",
      });
      return staged;
    });
    const su = await superuserClient();
    const accepted = await su.query<{
      status: string;
      reviewed_by: string | null;
      reviewed_at: string | null;
      review_note: string | null;
    }>(`SELECT status, reviewed_by, reviewed_at, review_note FROM ai_suggestions WHERE tenant_id = $1 AND id = $2`, [
      TENANT_CLS,
      first.suggestionId!,
    ]);
    // THE REVIEW PAIR (the 0233 CHECK's own law): the reviewer + the
    // moment land TOGETHER.
    expect(accepted.rows[0]?.status).toBe("accepted");
    expect(accepted.rows[0]?.reviewed_by).toBe(CLS_ACTOR);
    expect(accepted.rows[0]?.reviewed_at).not.toBeNull();
    expect(accepted.rows[0]?.review_note).toBe("النمط صحيح");
    await su.end();

    // A NEW suggestion for the SAME partner: the recorded accept BOOSTS
    // the same (partner → account) pattern — the ledger read IS the loop.
    const boosted = await withTenant(TENANT_CLS, () =>
      classification.suggest({
        actorId: CLS_ACTOR,
        target: { partnerId: PARTNER_A },
      }),
    );
    expect(boosted.proposal).toEqual({ accountId: ACCOUNT_X, score: 1, arm: "partner" });
  });

  it("(iii) THE ACCEPTED-LOOP ARM: a history-less partner's recorded disposition proposes on its own (arm accepted-loop at 0.85)", async () => {
    // The fixture act: partner B (NO posting history) carries one
    // recorded accepted (B → account Y) row — staged + reviewed through
    // the real store paths.
    await withTenant(TENANT_CLS, async () => {
      const staged = await aiStore.insertSuggestion({
        type: CLASSIFICATION_SUGGESTION_TYPE,
        payload: {
          proposal: { accountId: ACCOUNT_Y, score: 0.5 },
          target: { partnerId: PARTNER_B },
          arm: "partner",
        },
        status: "pending",
        confidence: 0.5,
        targetEntityType: null,
        targetEntityId: null,
        aiInteractionId: null,
        source: "api",
      });
      await aiStore.reviewSuggestion(staged.id, {
        status: "accepted",
        reviewedBy: CLS_ACTOR,
        note: null,
      });
    });
    const proposal = await withTenant(TENANT_CLS, () =>
      classification.suggest({
        actorId: CLS_ACTOR,
        target: { partnerId: PARTNER_B },
      }),
    );
    // The recorded human disposition proposes ON ITS OWN: the loop base
    // 0.6 + the accepted weight 0.25 = 0.85, arm "accepted-loop".
    expect(proposal.proposal?.accountId).toBe(ACCOUNT_Y);
    expect(proposal.proposal?.arm).toBe("accepted-loop");
    expect(proposal.proposal?.score).toBeGreaterThanOrEqual(0.85 - 1e-9);
    expect(proposal.proposal?.score).toBeLessThanOrEqual(0.85 + 1e-9);
  });

  it("(iv) THE REJECTION PATH: a rejected (partner → account) row PENALIZES the next ranking (0.75 + 0.25 − 0.5 = 0.5)", async () => {
    let stagedId = "";
    await withTenant(TENANT_CLS, async () => {
      // The loop currently carries ONE accepted (A → X) row from (ii)
      // (+0.25). Stage + reject TWO (A → X) rows so the net loop weight on
      // X is 1 − 2 = −1: the next ranking = 0.75 − 0.25 = 0.5 — the
      // PENALTY arithmetic in isolation of the boost.
      const first = await classification.suggest({ actorId: CLS_ACTOR, target: { partnerId: PARTNER_A } });
      await classification.resolve({ suggestionId: first.suggestionId!, status: "rejected", actorId: CLS_ACTOR });
      const second = await classification.suggest({ actorId: CLS_ACTOR, target: { partnerId: PARTNER_A } });
      await classification.resolve({ suggestionId: second.suggestionId!, status: "rejected", actorId: CLS_ACTOR });
      stagedId = second.suggestionId!;
    });
    expect(stagedId).not.toBeNull();
    const su = await superuserClient();
    const rejected = await su.query<{ status: string; reviewed_by: string | null }>(
      `SELECT status, reviewed_by FROM ai_suggestions WHERE tenant_id = $1 AND id = $2`,
      [TENANT_CLS, stagedId!],
    );
    expect(rejected.rows[0]?.status).toBe("rejected");
    expect(rejected.rows[0]?.reviewed_by).toBe(CLS_ACTOR);
    await su.end();
    // The next ranking for partner A: the history 0.75 + the ONE accepted
    // (from ii) − the TWO rejected = 0.75 + 0.25 − 0.5 = 0.5 — the
    // recorded sequence drives the ranking DOWN.
    const penalized = await withTenant(TENANT_CLS, () =>
      classification.suggest({ actorId: CLS_ACTOR, target: { partnerId: PARTNER_A } }),
    );
    expect(penalized.proposal?.accountId).toBe(ACCOUNT_X);
    expect(penalized.proposal?.score).toBeGreaterThanOrEqual(0.5 - 1e-9);
    expect(penalized.proposal?.score).toBeLessThanOrEqual(0.5 + 1e-9);
  });

  it("(v) THE NO-PROPOSAL CASE + THE QUEUE: a history-less, loop-less partner proposes NOTHING (never a guess); the board's queue lists the staged rows", async () => {
    const su0 = await superuserClient();
    const before = await su0.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM ai_suggestions WHERE tenant_id = $1 AND type = $2`,
      [TENANT_CLS, CLASSIFICATION_SUGGESTION_TYPE],
    );
    const beforeCount = before.rows[0]?.n;
    await su0.end();

    const empty = await withTenant(TENANT_CLS, () =>
      classification.suggest({ actorId: CLS_ACTOR, target: { partnerId: PARTNER_C } }),
    );
    expect(empty.suggestionId).toBeNull();
    expect(empty.proposal).toBeNull();

    const su = await superuserClient();
    const after = await su.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM ai_suggestions WHERE tenant_id = $1 AND type = $2`,
      [TENANT_CLS, CLASSIFICATION_SUGGESTION_TYPE],
    );
    expect(after.rows[0]?.n).toBe(beforeCount);
    await su.end();

    // The board's queue read (the GET route's own read — W-263's board
    // consumes it).
    await withTenant(TENANT_CLS, async () => {
      const queue = await classification.queue({ type: CLASSIFICATION_SUGGESTION_TYPE, status: "pending" });
      expect(queue.total).toBeGreaterThanOrEqual(1);
      expect(queue.rows.every((row) => row.type === CLASSIFICATION_SUGGESTION_TYPE && row.status === "pending")).toBe(true);
    });
  });
});
