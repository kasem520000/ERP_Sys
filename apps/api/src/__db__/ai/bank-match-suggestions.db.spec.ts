import { beforeAll, describe, expect, it } from "vitest";

import { ensureTestDb, superuserClient } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { AuditService } from "../../modules/audit/application/audit.service";
import { BankRecService } from "../../modules/treasury/application/bank-rec-service";
import * as treasuryStore from "../../modules/treasury/infrastructure/treasury.store";
import {
  MovementAlreadyMatchedError,
  TreasuryDocumentStateError,
} from "../../modules/treasury/domain/treasury-errors";
import {
  BANK_MATCH_SUGGESTION_TYPE,
  BankMatchService,
} from "../../modules/ai/application/bank-match-service";

/**
 * PHASE-064 (W-257 — T-09) · `bank-match-suggestions.db.spec` — THE
 * BANK-MATCH FUZZY SUGGESTIONS over the REAL services + the REAL data
 * (D-06 THE DETERMINISTIC SUBSTRATE; the phase doc §2 item 3's second
 * arm + acceptance #6):
 *
 * - (i) THE EPHEMERAL READ: the seeded statement (4 lines) × the
 *   account's unmatched movements (5) → the scored pairings — the
 *   golden line's two pairings (the date+reference+memo winner first,
 *   the weaker text-overlap one above the 0.3 floor), the OUT line's
 *   exact pairing, the amount-gated line's NONE, and NOTHING staged
 *   (no bank_match row exists — the read computes, never writes).
 * - (ii) THE ACCEPT EXECUTES THE EXISTING FLOW: the accept runs the
 *   REAL BankRecService.manualMatch (the line's matched_movement_id
 *   set, match_mode MANUAL, matched_by the acting user — the existing
 *   audit row "treasury.bank_statement_line_matched" lands under the
 *   human) + ONE ai_suggestions row of type bank_match recorded AT
 *   THE ACCEPT SITE (status accepted, created-as-reviewed, reviewed_by
 *   the user, target the statement line, the confidence the pairing's
 *   own score) + NO pending row ever staged (the ephemeral law) + NO
 *   ai_interactions/cost rows (the D-06 proof).
 * - (iii) THE DETERMINISTIC LOOP: after the recorded acceptance, a
 *   NEW same-memo movement outranks the date-closer-but-different-text
 *   one for the same-shape line — the recorded accepted
 *   (line-pattern → movement-pattern) pair boosts the similar pairing
 *   (+0.1) and CHANGES THE RANKING (the ledger read IS the loop).
 * - (iv) THE TYPED REFUSALS RIDE THE EXISTING FLOW: an amount-mismatch
 *   accept and a double-match accept both refuse with the manualMatch
 *   flow's OWN typed errors (the existing floors stand — no second
 *   engine, no bypass), and no record lands on a refused accept.
 *
 * The fixture tenant: a FRESH 6408 id block (the W-256 6407 precedent)
 * — a BANK cash account over a postable GL account, an IMPORTED
 * statement with 4 lines, and 5 cash movements on the account (the
 * statement + the lines + the movements seeded through the treasury
 * STORE's own writers — the fixture acts; the flow under test is the
 * accept, which runs the REAL BankRecService).
 */

const TENANT_BM = "64080000-0000-4000-8000-000000000001";
const BM_ACTOR = "64080000-0000-4000-8000-000000000064";
const BM_GL_ACCOUNT = "64080000-0000-4000-8000-0000000000e1";
const BM_CASH_ACCOUNT = "64080000-0000-4000-8000-0000000000c1";

const GOLDEN_LINE_TEXT = "client deposit إيداع عميل";
const GOLDEN_MOVEMENT_MEMO = "bank receipt REF-1 إيداع عميل";

const audit = new AuditService(new DrizzleAuditStore());
const bankRec = new BankRecService(audit);
const bankMatch = new BankMatchService(bankRec);

const statementIds: string[] = [];
const lineIds: string[] = [];
const movementIds: string[] = [];

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'AI Bank-Match (test)', 'مطابقة البنك الذكية (فحص)', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_BM],
  );
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, 'ai-bm-a@testerp.local', 'AI Bank-Match A', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [BM_ACTOR],
  );
  // The postable GL account + the BANK cash account over it (the rec
  // board's own substrate).
  await su.query(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable)
     VALUES ($1, $2, '1121', 'Bank (bm probe)', 'البنك (فحص)', 'ASSET', true)
     ON CONFLICT (id) DO NOTHING`,
    [BM_GL_ACCOUNT, TENANT_BM],
  );
  await su.query(
    `INSERT INTO cash_accounts (id, tenant_id, name, name_ar, type, account_id, currency_code)
     VALUES ($1, $2, 'Bank Current (bm probe)', 'الحساب الجاري (فحص)', 'BANK', $3, 'SAR')
     ON CONFLICT (id) DO NOTHING`,
    [BM_CASH_ACCOUNT, TENANT_BM, BM_GL_ACCOUNT],
  );
  await su.end();

  await withTenant(TENANT_BM, async () => {
    // THE STATEMENT (the store's own writer — the fixture act): 4 lines.
    // The file_hash carries the DDL's own shape (a 64-char hex —
    // ck_bank_statements_hash_shape), deterministic for the fixture.
    const statement = await treasuryStore.insertStatement({
      cashAccountId: BM_CASH_ACCOUNT,
      periodStart: "2026-02-01",
      periodEnd: "2026-02-28",
      fileName: "bm-statement.csv",
      fileHash: "640864086408640864086408640864086408640864086408640864086408aaaa",
      adapterId: "generic-csv",
      openingBalance: null,
      closingBalance: null,
      lineCount: 4,
      createdBy: BM_ACTOR,
    });
    statementIds.push(statement.id);
    // L1: the golden line (+500, the reference + the bilingual text).
    // L2: the OUT line (−120.50). L3: the amount-gated line (+999).
    // L4: the same-shape golden line at a different date (the loop's
    // target after L1 matches).
    const lines: readonly [number, string, string, string, string | null, string | null][] = [
      [1, "2026-02-15", "500.0000", "REF-1", "REF-1", GOLDEN_LINE_TEXT],
      [2, "2026-02-16", "-120.5000", "REF-2", "REF-2", "bank charges"],
      [3, "2026-02-17", "999.0000", "REF-9", "REF-9", "unmatched"],
      [4, "2026-02-18", "500.0000", "REF-1", "REF-1", GOLDEN_LINE_TEXT],
    ];
    for (const [lineNo, lineDate, amount, _key, reference, description] of lines) {
      await treasuryStore.insertStatementLine({
        bankStatementId: statement.id,
        lineNo,
        lineDate,
        amount,
        reference,
        description,
      });
    }
    const stored = await treasuryStore.listStatementLines(statement.id);
    lineIds.push(...stored.map((line) => line.id));

    // THE MOVEMENTS (the store's own append-only writer — the fixture
    // act): the golden IN, the weaker IN, the amount-gated IN, the OUT,
    // and the far-dated IN (outside every line's ±7-day window). The
    // source ids carry the uuid shape (the DDL's own column law).
    const movements = [
      { direction: "IN" as const, amount: "500.0000", valueDate: "2026-02-15", memo: GOLDEN_MOVEMENT_MEMO, memoAr: null as string | null, sourceId: "64080000-0000-4000-8000-000000000011" },
      { direction: "IN" as const, amount: "500.0000", valueDate: "2026-02-18", memo: "client deposit other", memoAr: null as string | null, sourceId: "64080000-0000-4000-8000-000000000012" },
      { direction: "IN" as const, amount: "10.0000", valueDate: "2026-02-15", memo: "small receipt", memoAr: null as string | null, sourceId: "64080000-0000-4000-8000-000000000013" },
      { direction: "OUT" as const, amount: "120.5000", valueDate: "2026-02-16", memo: "bank charges", memoAr: null as string | null, sourceId: "64080000-0000-4000-8000-000000000014" },
      { direction: "IN" as const, amount: "500.0000", valueDate: "2026-03-02", memo: "late receipt", memoAr: null as string | null, sourceId: "64080000-0000-4000-8000-000000000015" },
    ];
    for (const movement of movements) {
      const row = await treasuryStore.insertCashMovement({
        cashAccountId: BM_CASH_ACCOUNT,
        direction: movement.direction,
        amount: movement.amount,
        currencyCode: "SAR",
        exchangeRate: "1",
        baseAmount: movement.amount,
        sourceType: "receipt",
        sourceId: movement.sourceId,
        valueDate: movement.valueDate,
        memo: movement.memo,
        memoAr: movement.memoAr,
      });
      movementIds.push(row.id);
    }
  });
});

describe("PHASE-064 W-257 — the bank-match fuzzy suggestions over the REAL services + the REAL data", () => {
  it("(i) THE EPHEMERAL READ: the scored pairings (the golden winner first, the weaker text-overlap second, the OUT pairing, the amount-gated NONE) — NOTHING staged", async () => {
    const result = await withTenant(TENANT_BM, () =>
      bankMatch.suggestionsForStatement(statementIds[0]!),
    );
    expect(result.statementId).toBe(statementIds[0]);
    const byLine = new Map<string, { movementId: string; score: number }[]>();
    for (const suggestion of result.suggestions) {
      const list = byLine.get(suggestion.lineId) ?? [];
      list.push({ movementId: suggestion.movementId, score: suggestion.score });
      byLine.set(suggestion.lineId, list);
    }
    // L1 (+500, 02-15): the golden pairing M1 first (0.4 date + 0.3×(2/6)
    // reference + 0.3×(2/8) description = 0.575), the weaker M2 second
    // (3 days + the description overlap only ≈ 0.3486) — the top-3 per
    // line, the 0.3 floor already dropped nothing else.
    const l1 = byLine.get(lineIds[0]!) ?? [];
    expect(l1).toHaveLength(2);
    expect(l1[0]?.movementId).toBe(movementIds[0]);
    expect(l1[0]?.score).toBeCloseTo(0.575, 9);
    expect(l1[1]?.movementId).toBe(movementIds[1]);
    expect(l1[1]?.score).toBeCloseTo(0.4 * (4 / 7) + 0.3 * (2 / 5), 9);
    // L2 (−120.50): the OUT pairing M4 (same date + the identical memo).
    const l2 = byLine.get(lineIds[1]!) ?? [];
    expect(l2).toHaveLength(1);
    expect(l2[0]?.movementId).toBe(movementIds[3]);
    expect(l2[0]?.score).toBeCloseTo(0.7, 9);
    // L3 (+999): the amount gate excludes EVERY movement — no pairing.
    expect(byLine.get(lineIds[2]!) ?? []).toHaveLength(0);
    // L4 (the same shape at 02-18): M2 (same date, the description
    // overlap) above M1 (3 days + the reference/description overlaps).
    const l4 = byLine.get(lineIds[3]!) ?? [];
    expect(l4).toHaveLength(2);
    expect(l4[0]?.movementId).toBe(movementIds[1]);
    expect(l4[0]?.score).toBeCloseTo(0.52, 9);
    expect(l4[1]?.movementId).toBe(movementIds[0]);
    expect(l4[1]?.score).toBeCloseTo(0.4 * (4 / 7) + 0.175, 9);
    // THE EPHEMERAL LAW: the read staged NOTHING.
    const su = await superuserClient();
    const staged = await su.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM ai_suggestions WHERE tenant_id = $1 AND type = $2`,
      [TENANT_BM, BANK_MATCH_SUGGESTION_TYPE],
    );
    expect(staged.rows[0]?.n).toBe("0");
    await su.end();
  });

  it("(ii) THE ACCEPT EXECUTES THE EXISTING FLOW: the REAL manualMatch (matched_movement_id + MANUAL + the human's matched_by + the existing audit row) + ONE created-as-accepted record + the D-06 proof", async () => {
    const accepted = await withTenant(TENANT_BM, () =>
      bankMatch.accept({
        actorId: BM_ACTOR,
        lineId: lineIds[0]!,
        movementId: movementIds[0]!,
      }),
    );
    expect(accepted.matched).toBe(true);

    const su = await superuserClient();
    // THE EXISTING FLOW'S OWN WRITE: the line matched, mode MANUAL, the
    // human's stamp (matched_by + matched_at together).
    const line = await su.query<{
      matched_movement_id: string | null;
      match_mode: string | null;
      matched_by: string | null;
      matched_at: string | null;
    }>(
      `SELECT matched_movement_id, match_mode, matched_by, matched_at
         FROM bank_statement_lines WHERE id = $1`,
      [lineIds[0]!],
    );
    expect(line.rows[0]?.matched_movement_id).toBe(movementIds[0]);
    expect(line.rows[0]?.match_mode).toBe("MANUAL");
    expect(line.rows[0]?.matched_by).toBe(BM_ACTOR);
    expect(line.rows[0]?.matched_at).not.toBeNull();
    // THE EXISTING AUDIT ROW (manualMatch's own act under the human).
    const audited = await su.query<{ action: string; actor_id: string | null }>(
      `SELECT action, actor_id FROM audit_events
        WHERE tenant_id = $1 AND action = 'treasury.bank_statement_line_matched'
        ORDER BY at DESC LIMIT 1`,
      [TENANT_BM],
    );
    expect(audited.rows[0]?.action).toBe("treasury.bank_statement_line_matched");
    expect(audited.rows[0]?.actor_id).toBe(BM_ACTOR);
    // THE ACCEPT-SITE RECORD: ONE row, created-as-accepted (the review
    // pair together), the confidence the pairing's own score, target
    // the statement line, source bank_rec.
    const record = await su.query<{
      type: string;
      status: string;
      confidence: string | null;
      target_entity_type: string | null;
      target_entity_id: string | null;
      source: string;
      reviewed_by: string | null;
      reviewed_at: string | null;
      review_note: string | null;
      ai_interaction_id: string | null;
      payload: { line: { amount: string }; movement: { id: string }; score: number };
    }>(
      `SELECT * FROM ai_suggestions WHERE tenant_id = $1 AND type = $2`,
      [TENANT_BM, BANK_MATCH_SUGGESTION_TYPE],
    );
    expect(record.rows).toHaveLength(1);
    const row = record.rows[0]!;
    expect(row.status).toBe("accepted");
    expect(row.reviewed_by).toBe(BM_ACTOR);
    expect(row.reviewed_at).not.toBeNull();
    expect(row.review_note).toBe(movementIds[0]);
    expect(row.target_entity_type).toBe("bank_statement_line");
    expect(row.target_entity_id).toBe(lineIds[0]);
    expect(row.source).toBe("bank_rec");
    expect(row.confidence).toBe("0.5750");
    expect(row.payload.line.amount).toBe("500.0000");
    expect(row.payload.movement.id).toBe(movementIds[0]);
    expect(row.payload.score).toBeCloseTo(0.575, 9);
    // NO pending row ever staged (the ephemeral reading — the completed
    // disposition is the record).
    const pending = await su.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM ai_suggestions WHERE tenant_id = $1 AND type = $2 AND status = 'pending'`,
      [TENANT_BM, BANK_MATCH_SUGGESTION_TYPE],
    );
    expect(pending.rows[0]?.n).toBe("0");
    // THE D-06 PROOF: no interaction row, no cost row (the deterministic
    // scoring is not a model call).
    expect(row.ai_interaction_id).toBeNull();
    const interactions = await su.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM ai_interactions WHERE tenant_id = $1`,
      [TENANT_BM],
    );
    expect(interactions.rows[0]?.n).toBe("0");
    const costs = await su.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM ai_cost_ledgers WHERE tenant_id = $1`,
      [TENANT_BM],
    );
    expect(costs.rows[0]?.n).toBe("0");
    await su.end();
  });

  it("(iii) THE DETERMINISTIC LOOP: the recorded acceptance BOOSTS a similar future pairing and changes the ranking", async () => {
    // A NEW movement with the SAME memo as the accepted one (M1), one
    // day from the same-shape line L4 (02-18).
    await withTenant(TENANT_BM, async () => {
      await treasuryStore.insertCashMovement({
        cashAccountId: BM_CASH_ACCOUNT,
        direction: "IN",
        amount: "500.0000",
        currencyCode: "SAR",
        exchangeRate: "1",
        baseAmount: "500.0000",
        sourceType: "receipt",
        sourceId: "64080000-0000-4000-8000-000000000016",
        valueDate: "2026-02-19",
        memo: GOLDEN_MOVEMENT_MEMO,
        memoAr: null,
      });
    });
    const result = await withTenant(TENANT_BM, () =>
      bankMatch.suggestionsForStatement(statementIds[0]!),
    );
    const l4 = result.suggestions.filter((suggestion) => suggestion.lineId === lineIds[3]);
    // The matched M1 is NO LONGER in the unmatched set (the existing
    // flow's own exclusion); M2 (same date, 02-18) scored 0.52 WITHOUT
    // the loop; the new M6's base is 0.4×(6/7) + 0.175 ≈ 0.5179 — the
    // recorded accepted pattern (the identical line text + the
    // identical movement memo) boosts it +0.1 to ≈ 0.6179 and it
    // OUTRANKS M2: the recorded ledger changed the ranking.
    expect(l4.map((suggestion) => suggestion.movementId)).not.toContain(movementIds[0]);
    expect(l4).toHaveLength(2);
    expect(l4[0]?.movementDate).toBe("2026-02-19");
    expect(l4[0]?.score).toBeCloseTo(0.4 * (6 / 7) + 0.175 + 0.1, 9);
    expect(l4[1]?.movementId).toBe(movementIds[1]);
    expect(l4[1]?.score).toBeCloseTo(0.52, 9);
  });

  it("(iv) THE TYPED REFUSALS RIDE THE EXISTING FLOW: the amount mismatch + the double match refuse with manualMatch's OWN errors; no record lands on a refused accept", async () => {
    // The amount mismatch: L3 (+999) vs M2 (+500) — the existing flow's
    // own refusal (BR-022 no tolerance).
    await expect(
      withTenant(TENANT_BM, () =>
        bankMatch.accept({
          actorId: BM_ACTOR,
          lineId: lineIds[2]!,
          movementId: movementIds[1]!,
        }),
      ),
    ).rejects.toBeInstanceOf(TreasuryDocumentStateError);
    // The double match: L4 vs M1 (already matched to L1).
    await expect(
      withTenant(TENANT_BM, () =>
        bankMatch.accept({
          actorId: BM_ACTOR,
          lineId: lineIds[3]!,
          movementId: movementIds[0]!,
        }),
      ),
    ).rejects.toBeInstanceOf(MovementAlreadyMatchedError);
    // NO record landed on a refused accept (the record follows the
    // completed flow only).
    const su = await superuserClient();
    const records = await su.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM ai_suggestions WHERE tenant_id = $1 AND type = $2`,
      [TENANT_BM, BANK_MATCH_SUGGESTION_TYPE],
    );
    expect(records.rows[0]?.n).toBe("1");
    // And L3 stays unmatched (the refused accept wrote nothing).
    const line3 = await su.query<{ matched_movement_id: string | null }>(
      `SELECT matched_movement_id FROM bank_statement_lines WHERE id = $1`,
      [lineIds[2]!],
    );
    expect(line3.rows[0]?.matched_movement_id).toBeNull();
    await su.end();
  });
});
