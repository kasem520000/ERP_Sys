import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ensureTestDb, seedTenants, superuserClient, appClient } from "../test-db";
import { closeDb } from "../../infra/db/client";
import { FeedbackService } from "../../modules/growth/application/feedback-service";
import { AuditService } from "../../modules/audit/application/audit.service";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";

/**
 * PHASE-065 (W-279 — T-12, D-19) · `feedback.db.spec` — THE
 * FEATURE-REQUEST VOTING BOARD over real PostgreSQL (the campaigns
 * harness class): the public lane (the 0247 definer functions) + the
 * moderation queue (the platform console's own lane):
 *
 * - L1 THE BOARD ARMS: seeded rows across ALL SIX statuses → the board
 *   renders EXACTLY the visible four (OPEN · PLANNED · IN_PROGRESS ·
 *   SHIPPED) — a HIDDEN or DECLINED row NEVER renders; the vote-rank
 *   order with the stable created-at tiebreak;
 * - L2 THE SUBMIT ACT (the REAL service): one OPEN row that renders on
 *   the board immediately, carrying the edge-hashed fingerprint;
 * - L3 THE VOTE LAW (D-19): a fresh vote increments the maintained
 *   aggregate; the SAME fingerprint's re-vote is the identical no-op
 *   (the 0238 uq pair); a DIFFERENT fingerprint votes (the count rides
 *   to 2); the vote ledger carries exactly one row per (request,
 *   fingerprint);
 * - L4 THE A7 NO-ORACLE: voting an unknown id, a HIDDEN id, and a
 *   DECLINED id all return the IDENTICAL 0 — no existence oracle;
 * - L5 THE MODERATION LANE (the REAL service): the OPEN → PLANNED
 *   transition (audited on the platform ledger
 *   platform.feedback.transitioned — the actor NULL, the system-path
 *   class, the audit row's actor FK being a real USER) + the illegal
 *   move's typed refusal + the HIDDEN spam hide removing the row from
 *   the public board at once;
 * - L6 THE RLS LAW: the raw app-role pool reads ZERO rows off both
 *   base tables while the definer board read serves the visible rows.
 */

/** The W-279 probe id block (disjoint from every standing probe
 * series — the campaigns 66340000 + the changelog 66350000 class). */
const P = (slot: string, serial: string): string =>
  `66360000-${slot}-4000-8000-${serial.padStart(12, "0")}`;

const SEEDS = [
  { id: P("0100", "1"), title: "OPEN with three votes", status: "OPEN", votes: 3 },
  { id: P("0100", "2"), title: "PLANNED with five votes", status: "PLANNED", votes: 5 },
  { id: P("0100", "3"), title: "IN_PROGRESS", status: "IN_PROGRESS", votes: 1 },
  { id: P("0100", "4"), title: "SHIPPED", status: "SHIPPED", votes: 2 },
  { id: P("0100", "5"), title: "the hidden spam", status: "HIDDEN", votes: 0 },
  { id: P("0100", "6"), title: "the declined", status: "DECLINED", votes: 0 },
] as const;

const FINGERPRINT_A = "a".repeat(64);
const FINGERPRINT_B = "b".repeat(64);

const service = new FeedbackService(new AuditService(new DrizzleAuditStore()));

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  await seedTenants(su);
  for (const seed of SEEDS) {
    await su.query(
      `INSERT INTO feature_requests (id, title, body, status, vote_count)
       VALUES ($1, $2, 'The seeded body', $3, $4)
       ON CONFLICT (id) DO NOTHING`,
      [seed.id, seed.title, seed.status, seed.votes],
    );
  }
  await su.end();
});

afterAll(async () => {
  await closeDb();
});

interface BoardRow {
  readonly id: string;
  readonly title: string;
  readonly status: string;
  readonly voteCount: number;
}

describe("PHASE-065 W-279 — the public feedback board (the 0247 definer lane)", () => {
  it("L1: renders EXACTLY the visible four statuses in the vote-rank order — the hidden and declined rows never render", async () => {
    const board = await service.board(50);
    const ids = board.map((row) => row.id);
    for (const seed of SEEDS.slice(0, 4)) {
      expect(ids).toContain(seed.id);
    }
    expect(ids).not.toContain(SEEDS[4].id);
    expect(ids).not.toContain(SEEDS[5].id);
    // The vote-rank order: the five-vote PLANNED row first, the
    // three-vote OPEN row second (the stable created-at tiebreak).
    const visible = board.filter((row: BoardRow) => SEEDS.slice(0, 4).some((s) => s.id === row.id));
    expect(visible.map((row) => row.id)).toEqual([SEEDS[1].id, SEEDS[0].id, SEEDS[3].id, SEEDS[2].id]);
  });

  it("L2: the submit act creates one OPEN row that renders on the board (the fingerprint hashed, never an identity)", async () => {
    const id = await service.submit({
      title: "A fresh request",
      body: "The body of the fresh request",
      category: "reporting",
      fingerprint: FINGERPRINT_A,
    });
    expect(id).not.toBe("");
    const board = await service.board(100);
    const row = board.find((candidate) => candidate.id === id);
    expect(row?.status).toBe("OPEN");
    expect((row as { category?: string } | undefined)?.category).toBe("reporting");
  });
});

describe("PHASE-065 W-279 — the vote law (D-19 — the fingerprint dedupe)", () => {
  it("L3: a fresh vote increments the maintained aggregate; the same fingerprint's re-vote is the no-op; a different fingerprint votes", async () => {
    const target = SEEDS[0].id; // three votes
    const afterFirst = await service.vote(target, FINGERPRINT_A);
    expect(afterFirst).toBe(4);
    // The re-vote: the identical no-op (the uq pair's own law).
    const afterRevote = await service.vote(target, FINGERPRINT_A);
    expect(afterRevote).toBe(4);
    // A different fingerprint votes (the count rides to 5).
    const afterSecond = await service.vote(target, FINGERPRINT_B);
    expect(afterSecond).toBe(5);

    // The vote ledger carries exactly two rows for the target.
    const su = await superuserClient();
    const ledger = await su.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM feature_request_votes WHERE feature_request_id = $1`,
      [target],
    );
    await su.end();
    expect(ledger.rows[0]?.n).toBe(2);
  });

  it("L4: the A7 no-oracle — the unknown, hidden, and declined ids render the IDENTICAL 0", async () => {
    const unknown = await service.vote(P("0900", "1"), FINGERPRINT_A);
    const hidden = await service.vote(SEEDS[4].id, FINGERPRINT_A);
    const declined = await service.vote(SEEDS[5].id, FINGERPRINT_A);
    expect(unknown).toBe(0);
    expect(hidden).toBe(0);
    expect(declined).toBe(0);
  });
});

describe("PHASE-065 W-279 — the moderation lane (the platform console)", () => {
  it("L5: the OPEN → PLANNED transition is audited; the illegal move refuses typed; the HIDDEN hide removes the row from the public board", async () => {
    // The illegal move first (OPEN → SHIPPED skips the ladder).
    await expect(service.transition(null, SEEDS[0].id, "SHIPPED")).rejects.toThrow(
      "cannot transition",
    );

    // The legal transition, audited.
    const updated = await service.transition(null, SEEDS[0].id, "PLANNED");
    expect(updated.status).toBe("PLANNED");

    const su = await superuserClient();
    const trail = await su.query<{ action: string }>(
      `SELECT action FROM audit_events
       WHERE entity_type = 'feature_request' AND entity_id = $1
       ORDER BY at`,
      [SEEDS[0].id],
    );
    await su.end();
    expect(trail.rows.map((row) => row.action)).toContain("platform.feedback.transitioned");

    // The spam hide: the row leaves the public board at once.
    await service.transition(null, SEEDS[0].id, "HIDDEN");
    const board = await service.board(100);
    expect(board.map((row) => row.id)).not.toContain(SEEDS[0].id);

    // HIDDEN is terminal (the spam hide never revives).
    await expect(service.transition(null, SEEDS[0].id, "OPEN")).rejects.toThrow(
      "cannot transition",
    );
  });

  it("L6: the RLS law — the raw app-role pool reads ZERO rows off both base tables while the definer board read serves the visible rows", async () => {
    const app = await appClient();
    const requests = await app.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM feature_requests",
    );
    expect(requests.rows[0]?.n).toBe(0);
    const votes = await app.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM feature_request_votes",
    );
    expect(votes.rows[0]?.n).toBe(0);
    const board = await app.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM erp.public_feature_requests(100)",
    );
    expect(board.rows[0]?.n).toBeGreaterThanOrEqual(4);
    await app.end();
  });
});
