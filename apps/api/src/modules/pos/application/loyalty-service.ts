import { Inject, Injectable } from "@nestjs/common";
import { Decimal } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import { PostingService } from "../../accounting/application/posting-service";
import type { JournalLineSpec, JournalSpec } from "../../accounting/domain/posting-engine/journal-spec";
import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import { InboxService } from "../../notifications/application/inbox-service";
import * as store from "../infrastructure/loyalty.store";
import type { LoyaltyAccountRow, LoyaltyLedgerRow, LoyaltyProgramRow } from "../infrastructure/loyalty.store";
import {
  LoyaltyAccountExistsError,
  LoyaltyAccountNotFoundError,
  LoyaltyAccountSuspendedError,
  LoyaltyEarnInvalidError,
  LoyaltyProgramInvalidError,
  LoyaltyProgramNotFoundError,
  LoyaltyRedeemInsufficientError,
} from "../domain/loyalty-errors";

/** The program's tier-ladder member (the 0212 tiers jsonb shape). */
export interface LoyaltyTier {
  name: string;
  thresholdPoints: number;
  discountPercent?: number;
}

/**
 * THE DERIVED TIER (W-195 — T-03; the INV-043 no-cached-copies law): the
 * tier is a PURE function of the program's ladder re-read at every earn
 * over the account's LIFETIME earned points (Σ EARN rows — the monotonically
 * growing metric; redemptions and expiries never de-tier) — NEVER a stored
 * copy on the account. The highest threshold the lifetime has reached
 * wins; an empty ladder (or a lifetime below every threshold) derives
 * null — no tier.
 */
export function deriveTier(
  tiers: readonly LoyaltyTier[] | null | undefined,
  lifetimeEarned: number,
): LoyaltyTier | null {
  if (tiers === null || tiers === undefined || tiers.length === 0) return null;
  let current: LoyaltyTier | null = null;
  for (const tier of tiers) {
    if (tier.thresholdPoints <= lifetimeEarned &&
        (current === null || tier.thresholdPoints > current.thresholdPoints)) {
      current = tier;
    }
  }
  return current;
}

/** The next rung above the lifetime (the display's own "points to next
 * tier" read) — the lowest threshold the lifetime has NOT reached. */
export function nextTier(
  tiers: readonly LoyaltyTier[] | null | undefined,
  lifetimeEarned: number,
): LoyaltyTier | null {
  if (tiers === null || tiers === undefined || tiers.length === 0) return null;
  let next: LoyaltyTier | null = null;
  for (const tier of tiers) {
    if (tier.thresholdPoints > lifetimeEarned &&
        (next === null || tier.thresholdPoints < next.thresholdPoints)) {
      next = tier;
    }
  }
  return next;
}

/**
 * Loyalty service (PHASE-061 T-02; migration 0212 — the master plan's
 * D-02/D-03 letters + **golden G-77**): the loyalty core's engine — the
 * program register (per-tenant earn rules + the tier ladder + the expiry
 * policy + the valuation rate), the per-partner accounts (exactly-one
 * ACTIVE per (program, partner)), and the earn/redeem engine over the
 * APPEND-ONLY ledger.
 *
 * THE JOURNALS (D-03 — the 0207 commission-pair precedent; the posting
 * engine is NEVER touched, the engine CALLS the standing PostingService
 * seam):
 *
 * - AT EARN (the POS checkout + the sales-invoice post hook call
 *   `earnForSale`): DR LOYALTY_EXPENSE · CR LOYALTY_POINTS_LIABILITY at
 *   round₄(points × the program's valuation rate) — source
 *   `loyalty:{ledgerRowId}:earn`, INV-013 idempotent, entryDate = the
 *   sale date. THE DOCUMENTED RATE POLICY the acceptance #3 reads: the
 *   points liability is valued at the program's rate at EARN time and
 *   never re-valued (the rate stamps the ledger row's valuation).
 * - AT REDEEM (`redeem` — the tender-side integration wires the G-02
 *   settlement leg at the gift-card wave; the engine's own redemption
 *   posts the liability release): DR LOYALTY_POINTS_LIABILITY at the
 *   redeemed valuation (the ledger row's own stamp) — source
 *   `loyalty:{ledgerRowId}:redeem`.
 * - AT EXPIRE (the W-195 sweep): DR LOYALTY_POINTS_LIABILITY · CR
 *   LOYALTY_EXPENSE at the expired valuation — the expense un-booked.
 *
 * **G-77: per account, earned = redeemed + expired + adjusted +
 * outstanding at every sweep** — the per-account ledger equation the
 * golden suite proves on a mixed fixture (the store's `accountFold` is
 * the ONE derivation; the balance_after stamps are the running evidence;
 * the GL shadow: the LOYALTY_POINTS_LIABILITY balance = Σ outstanding
 * points × the valuation stamps EXACTLY, kept tied by construction —
 * every earn/redeem/expire journal posts at the SAME valuation as its
 * ledger row).
 */
@Injectable()
export class LoyaltyService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    // PHASE-061 (W-199 — the honest DI repair): the EXPLICIT @Inject — the
    // esbuild/tsx plane never emits design:paramtypes, so a bare param in a
    // 3-slot constructor is a HOLE in the dense dependency array (the
    // AppModule boot's hard failure self-caught at this wave; the standing
    // explicit-injection discipline restored — never a second bare param).
    @Inject(PostingService) private readonly posting: PostingService,
    // PHASE-061 (W-195 — T-03): the tier-flip inbox leg (the crm family —
    // the customer-retention plane; the notifications union's own member,
    // no new migration slot exists this wave — the honest category reuse
    // disclosed at the spec + the commit).
    @Inject(InboxService) private readonly inbox: InboxService,
  ) {}

  /**
   * THE TIER FLIP STAMP (W-195 — the plan's "the tier flip stamps the
   * account + the notification"): evaluated at EVERY earn-shaped ledger
   * row (earnForSale + the UP adjust) — the ladder re-read from the
   * program, the lifetime derived from the fold, and the flip (the
   * derived tier crossing a threshold between the pre-earn and the
   * post-earn lifetime) lands as the APPEND-ONLY evidence pair: the
   * `pos.loyalty_tier_flipped` audit event (the register's own stamp —
   * from/to/lifetime) + the deduped `crm` inbox row (once per account
   * per tier — `uq_notifications_dedupe` is the structural convergence;
   * re-earns under the same tier never re-fire). The account row itself
   * is NEVER stamped with a tier copy (the INV-043 law).
   */
  private async stampTierFlip(input: {
    program: LoyaltyProgramRow;
    accountId: string;
    partnerId: string;
    lifetimeBefore: number;
    lifetimeAfter: number;
    actorId: string | null;
  }): Promise<void> {
    const before = deriveTier(input.program.tiers, input.lifetimeBefore);
    const after = deriveTier(input.program.tiers, input.lifetimeAfter);
    if (before === null && after === null) return;
    if (before !== null && after !== null && before.name === after.name) return;
    await this.audit.record({
      action: "pos.loyalty_tier_flipped",
      entityType: "loyalty_account",
      entityId: input.accountId,
      actorId: input.actorId ?? undefined,
      after: {
        programId: input.program.id,
        partnerId: input.partnerId,
        fromTier: before?.name ?? null,
        toTier: after?.name ?? null,
        lifetimeEarned: input.lifetimeAfter,
      },
    });
    if (after === null) return; // a ladder edit flipped the account down —
    // the audit row IS the stamp; no notification for a downgrade (the
    // honest boundary — only REACHED rungs notify).
    const recorded = await this.inbox.record({
      category: "crm",
      severity: "info",
      title: {
        ar: `مستوى ولاء جديد: ${after.name}`,
        en: `Loyalty tier reached: ${after.name}`,
      },
      body: {
        ar: `بلغ العميل عتبة مستوى «${after.name}» في برنامج ${input.program.name} (${input.lifetimeAfter} نقطة مدى الحياة).`,
        en: `A customer reached the "${after.name}" tier on program ${input.program.name} (${input.lifetimeAfter} lifetime points).`,
      },
      actionUrl: `/pos/loyalty?partnerId=${input.partnerId}`,
      dedupeKey: `loyalty:tier:${input.accountId}:${after.name}`,
    });
    void recorded; // the dedupe's { inserted: false } on re-reach is the
    // structural convergence — callers treat it as success (D-09's law)
  }

  // -- the program register ---------------------------------------------------

  async createProgram(input: {
    name: string;
    nameAr: string | null;
    code: string;
    earnKind: "PER_AMOUNT" | "PER_ITEM";
    earnPointsPerUnit: string;
    earnUnitAmount: string;
    expiryDays: number | null;
    valuationRate: string;
    tiers: { name: string; thresholdPoints: number; discountPercent?: number }[];
    note: string | null;
    noteAr: string | null;
    actorId: string | null;
  }): Promise<LoyaltyProgramRow> {
    if (input.name.length < 1 || input.name.length > 200) {
      throw new LoyaltyProgramInvalidError("program name must be 1–200 characters");
    }
    if (input.code.length < 1 || input.code.length > 60) {
      throw new LoyaltyProgramInvalidError("program code must be 1–60 characters");
    }
    if (new Decimal(input.earnPointsPerUnit).comparedTo(0) <= 0) {
      throw new LoyaltyProgramInvalidError("earn points per unit must be > 0");
    }
    if (input.earnKind === "PER_AMOUNT" && new Decimal(input.earnUnitAmount).comparedTo(0) <= 0) {
      throw new LoyaltyProgramInvalidError("PER_AMOUNT programs need a positive earn unit amount");
    }
    if (new Decimal(input.valuationRate).comparedTo(0) < 0) {
      throw new LoyaltyProgramInvalidError("valuation rate must be ≥ 0");
    }
    if (input.expiryDays !== null && input.expiryDays <= 0) {
      throw new LoyaltyProgramInvalidError("expiry days must be > 0 when set");
    }
    for (const tier of input.tiers) {
      if (tier.thresholdPoints < 0) {
        throw new LoyaltyProgramInvalidError("tier thresholds must be ≥ 0");
      }
    }
    const row = await store.insertProgram({
      name: input.name,
      nameAr: input.nameAr,
      code: input.code,
      earnKind: input.earnKind,
      earnPointsPerUnit: input.earnPointsPerUnit,
      earnUnitAmount: input.earnKind === "PER_AMOUNT" ? input.earnUnitAmount : "1",
      expiryDays: input.expiryDays,
      valuationRate: input.valuationRate,
      tiers: input.tiers,
      note: input.note,
      noteAr: input.noteAr,
      createdBy: input.actorId,
    });
    await this.audit.record({
      action: "pos.loyalty_program_created",
      entityType: "loyalty_program",
      entityId: row.id,
      actorId: input.actorId ?? undefined,
      after: { code: row.code, name: row.name, earnKind: row.earnKind, expiryDays: row.expiryDays },
    });
    return row;
  }

  async findProgram(id: string): Promise<LoyaltyProgramRow> {
    const row = await store.findProgramById(id);
    if (row === undefined) throw new LoyaltyProgramNotFoundError(id);
    return row;
  }

  async listPrograms(filter: { activeOnly?: boolean; limit: number }) {
    return store.listPrograms(filter);
  }

  // -- the accounts -------------------------------------------------------------

  /** Enroll a partner on a program (exactly-one-ACTIVE — the 0201
   * campaign_members NULLS NOT DISTINCT floor surfaces as the typed
   * duplicate here; the walk-in customer MAY enroll like any partner). */
  async enroll(input: {
    programId: string;
    partnerId: string;
    actorId: string | null;
    note: string | null;
  }): Promise<LoyaltyAccountRow> {
    const program = await this.findProgram(input.programId);
    if (!program.isActive) {
      throw new LoyaltyProgramInvalidError(`program ${program.code} is inactive — enrollment refused`);
    }
    const existing = await store.findActiveAccount(program.id, input.partnerId);
    if (existing !== undefined) {
      throw new LoyaltyAccountExistsError(program.id, input.partnerId);
    }
    const row = await store.insertAccount({
      programId: program.id,
      partnerId: input.partnerId,
      enrolledBy: input.actorId,
      note: input.note,
    });
    await this.audit.record({
      action: "pos.loyalty_enrolled",
      entityType: "loyalty_account",
      entityId: row.id,
      actorId: input.actorId ?? undefined,
      after: { programId: program.id, partnerId: input.partnerId },
    });
    return row;
  }

  async findAccount(id: string) {
    const account = await store.findAccountById(id);
    if (account === undefined) throw new LoyaltyAccountNotFoundError(id);
    const fold = await store.accountFold(id);
    return { account, fold };
  }

  async listAccounts(filter: { partnerId?: string; limit: number }) {
    return store.listAccounts(filter);
  }

  async setAccountStatus(id: string, status: "ACTIVE" | "SUSPENDED", actorId: string | null) {
    const account = await store.findAccountById(id);
    if (account === undefined) throw new LoyaltyAccountNotFoundError(id);
    await store.updateAccountStatus(id, status);
    await this.audit.record({
      action: "pos.loyalty_account_status_changed",
      entityType: "loyalty_account",
      entityId: id,
      actorId: actorId ?? undefined,
      after: { status },
    });
  }

  async accountLedger(accountId: string, limit: number): Promise<LoyaltyLedgerRow[]> {
    const account = await store.findAccountById(accountId);
    if (account === undefined) throw new LoyaltyAccountNotFoundError(accountId);
    return store.listAccountLedger(accountId, limit);
  }

  // -- the earn/redeem engine (G-77's own site) -----------------------------------

  /**
   * THE EARN (the POS checkout + the sales-invoice post hook call this INSIDE
   * the sale's UoW — the earn rides the sale, never a second transaction):
   * the points derive from the program's rule over the document's qualifying
   * amount (PER_AMOUNT: floor(totalNet / earnUnitAmount) × pointsPerUnit) or
   * item count (PER_ITEM: Σ floor(line qty) × pointsPerUnit), the ledger row
   * lands with the balance_after stamp, and the liability journal posts
   * through the standing seam at the documented valuation rate.
   */
  async earnForSale(input: {
    programId: string;
    partnerId: string;
    sourceType: "POS_SALE" | "INVOICE";
    sourceId: string;
    saleDate: string;
    totalNet: string;
    lineQtys: readonly string[];
    actorId: string | null;
    /** PHASE-061 (W-196): the checkout passes true — a small sale that
     * derives ZERO points is the honest NO-OP (nothing earned, no ledger
     * row, the sale stands), never a typed refusal; the seed path keeps
     * the refusal (a document that earns nothing by an authoring error
     * must be caught, the W-194 letter). */
    allowZeroDerivation?: boolean;
  }): Promise<{ ledger: LoyaltyLedgerRow; journalEntryId: string } | null> {
    const program = await store.findProgramById(input.programId);
    if (program === undefined || !program.isActive) return null;
    // The any-status probe (the honest catch at this wave's first run: the
    // active-only lookup silently rendered a SUSPENDED enrollment as
    // not-enrolled — null — instead of the typed suspended refusal the
    // A7-class honesty demands; find first, refuse on the status second).
    const account = await store.findAccountByProgramPartner(program.id, input.partnerId);
    if (account === undefined) return null;
    if (account.status !== "ACTIVE") {
      throw new LoyaltyAccountSuspendedError(account.id);
    }

    let points: number;
    if (program.earnKind === "PER_AMOUNT") {
      const units = new Decimal(input.totalNet).div(new Decimal(program.earnUnitAmount));
      points = units.floor().mul(new Decimal(program.earnPointsPerUnit)).toDecimalPlaces(0).toNumber();
    } else {
      let total = new Decimal(0);
      for (const qty of input.lineQtys) {
        total = total.plus(new Decimal(qty).floor().mul(new Decimal(program.earnPointsPerUnit)));
      }
      points = total.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
    }
    if (points <= 0) {
      if (input.allowZeroDerivation === true) {
        return null; // the checkout's honest no-op — a sale too small to earn
      }
      throw new LoyaltyEarnInvalidError("the earn rule derives 0 points for this document");
    }

    const fold = await store.accountFold(account.id);
    const balanceAfter = fold.outstanding + points;
    const valuation = new Decimal(points).mul(new Decimal(program.valuationRate)).toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
    const earnedOn = input.saleDate;
    const expiresOn =
      program.expiryDays === null
        ? null
        : new Date(`${input.saleDate}T00:00:00Z`).getTime() + program.expiryDays * 86_400_000 > 0
          ? new Date(new Date(`${input.saleDate}T00:00:00Z`).getTime() + program.expiryDays * 86_400_000)
              .toISOString()
              .slice(0, 10)
          : null;

    const ledger = await store.insertLedgerRow({
      accountId: account.id,
      programId: program.id,
      partnerId: input.partnerId,
      kind: "EARN",
      points,
      balanceAfter,
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      valuation,
      earnedOn,
      expiresOn,
      sweepBatchId: null,
      note: null,
      createdBy: input.actorId,
    });

    // The liability journal (D-03): DR LOYALTY_EXPENSE · CR
    // LOYALTY_POINTS_LIABILITY at the ledger row's own valuation stamp —
    // the GL shadow tie to G-77 by construction.
    const currency = await ownTenantBaseCurrency();
    const lines: JournalLineSpec[] = [
      {
        purpose: "LOYALTY_EXPENSE",
        direction: "DEBIT",
        amount: valuation,
        memo: {
          en: `Loyalty earn — ${points} points (program ${program.code})`,
          ar: `كسب ولاء — ${points} نقطة (برنامج ${program.code})`,
        },
      },
      {
        purpose: "LOYALTY_POINTS_LIABILITY",
        direction: "CREDIT",
        amount: valuation,
        memo: {
          en: `Loyalty points liability — ${points} points`,
          ar: `التزامات نقاط الولاء — ${points} نقطة`,
        },
      },
    ];
    const spec: JournalSpec = {
      source: { docType: "loyalty", docId: ledger.id, operation: "earn" },
      entryDate: input.saleDate,
      description: {
        en: `Loyalty earn — ${program.code} — ${points} points (doc ${input.sourceId})`,
        ar: `كسب ولاء — ${program.code} — ${points} نقطة`,
      },
      currency,
      lines,
    };
    const result = await this.posting.post(spec, { postedBy: input.actorId });

    await this.audit.record({
      action: "pos.loyalty_earned",
      entityType: "loyalty_transaction",
      entityId: ledger.id,
      actorId: input.actorId ?? undefined,
      after: {
        programId: program.id,
        accountId: account.id,
        points,
        balanceAfter,
        valuation,
        sourceType: input.sourceType,
        sourceId: input.sourceId,
        journalEntryId: result.journalEntryId,
      },
    });

    // W-195 — T-03: the thresholds re-read at EVERY earn; the flip (if the
    // lifetime crossed a rung) stamps the audit register + the inbox row.
    await this.stampTierFlip({
      program,
      accountId: account.id,
      partnerId: input.partnerId,
      lifetimeBefore: fold.earned,
      lifetimeAfter: fold.earned + points,
      actorId: input.actorId,
    });
    return { ledger, journalEntryId: result.journalEntryId };
  }

  /**
   * THE CHECKOUT REDEMPTION VARIANT (W-196 — the pos-channel tender leg):
   * the ledger row ONLY — the GL liability release rides the sale's OWN
   * settlement journal (the G-02 split debits LOYALTY_POINTS_LIABILITY for
   * the LOYALTY tender leg), so posting the standalone redemption pair
   * here would DOUBLE-COUNT the liability release. The W-194 `redeem`
   * (with its own balanced pair) stays the non-checkout engine's own act;
   * this variant exists for the sale UoW — zero double-count by
   * construction. The same floors apply: the lock, the typed bound, the
   * balance_after stamp, the 0212 REDEEM shape (POS_SALE + the invoice).
   *
   * PHASE-061 (W-204 — T-14, D-13): THE OFFLINE OVER-REDEEM
   * AUTO-REVERSAL — the loyalty class mirrors INV-044's gift-card three
   * floors on the points side (D-13's own letter): (1) THE ONLINE BOUND —
   * a tender beyond the outstanding points refuses the WHOLE sale typed —
   * LoyaltyRedeemInsufficientError rides the ROLLBACK BOUNDARY (zero
   * ledger residue); (2) THE OFFLINE IN-BOUNDS — the pushed offline
   * sale's loyalty leg validates under the same tail lock and posts
   * atomically (the sale + the bounded REDEEM row in ONE transaction, the
   * GL leg on the settlement journal); (3) THE OFFLINE OVER-REDEEM
   * AUTO-REVERSAL — the receipt stands (the customer left with goods),
   * the account NEVER goes negative: the bounded REDEEM burns only the
   * points the account truly held, and the companion journal (DR
   * AR_CONTROL · CR LOYALTY_POINTS_LIABILITY) flips the GL excess back
   * OUT — the settlement journal debited the liability for the full
   * tender; the companion credits the uncovered excess back so the
   * liability stays tied to Σ outstanding points × the program rate
   * (G-77's shadow, kept exact by construction), the excess landing on
   * the partner as the tenant's honest receivable. The
   * `POS_SALE_LOYALTY_OVERREDEEM` audit event records the loss; the
   * caller stamps the sale's tender leg `reversed: true` (the receipt's
   * own evidence).
   */
  async redeemLedgerRowOnly(input: {
    accountId: string;
    points: number;
    sourceId: string;
    saleDate: string;
    actorId: string | null;
    /** PHASE-061 (W-204 — T-14, D-13): the tender's money — the GL
     * release the sale's settlement journal booked for this leg (the
     * companion journal flips the UNCOVERED excess back out). */
    amount: string;
    /** PHASE-061 (W-204 — T-14, D-13): the LOYALTY leg's position in the
     * sale's FULL tender array — the leg suffix in the zero-burn
     * companion's posting-source OPERATION (a burn of 0 posts NO REDEEM
     * row to name, so the invoice names the site and the leg position
     * keeps the INV-013 key unique per zero-burn leg). */
    tenderIndex: number;
    /** PHASE-061 (W-204 — T-14, D-13): the OFFLINE bound (default false —
     * the checkout's offlineRedemptionPolicy; the online refusal is the
     * same floor). */
    offline?: boolean;
  }): Promise<{
    ledger: LoyaltyLedgerRow | null;
    overredeem: { burnedPoints: number; reversedAmount: string } | null;
  }> {
    if (!Number.isInteger(input.points) || input.points <= 0) {
      throw new LoyaltyEarnInvalidError("redeem points must be a positive integer");
    }
    const account = await store.findAccountById(input.accountId);
    if (account === undefined) throw new LoyaltyAccountNotFoundError(input.accountId);
    if (account.status !== "ACTIVE") throw new LoyaltyAccountSuspendedError(account.id);
    const program = await this.findProgram(account.programId);
    const tail = await store.lockAccountLedgerTail(account.id);
    const current = tail?.lastBalance ?? (await store.accountFold(account.id)).outstanding;
    if (current >= input.points) {
      // FLOOR 2 (in-bounds, both paths): the bounded REDEEM — the GL
      // release rides the sale's settlement journal (zero double-count).
      const balanceAfter = current - input.points;
      const valuation = new Decimal(input.points)
        .mul(new Decimal(program.valuationRate))
        .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
        .toFixed(4);
      const ledger = await store.insertLedgerRow({
        accountId: account.id,
        programId: program.id,
        partnerId: account.partnerId,
        kind: "REDEEM",
        points: input.points,
        balanceAfter,
        sourceType: "POS_SALE",
        sourceId: input.sourceId,
        valuation,
        earnedOn: null,
        expiresOn: null,
        sweepBatchId: null,
        note: null,
        createdBy: input.actorId,
      });
      await this.audit.record({
        action: "pos.loyalty_redeemed",
        entityType: "loyalty_transaction",
        entityId: ledger.id,
        actorId: input.actorId ?? undefined,
        after: {
          programId: program.id,
          accountId: account.id,
          points: input.points,
          balanceAfter,
          valuation,
          sourceType: "POS_SALE",
          sourceId: input.sourceId,
          journalEntryId: null, // the settlement journal carries the GL leg
        },
      });
      return { ledger, overredeem: null };
    }
    if (!input.offline) {
      // FLOOR 1 — the online bound: the typed refusal, the sale rolls back.
      throw new LoyaltyRedeemInsufficientError(current, input.points);
    }
    // FLOOR 3 — the offline over-redeem AUTO-REVERSAL (D-13): the sale
    // stands (the caller already posted it); the account NEVER goes
    // negative — the bounded REDEEM burns ONLY what the account held (a
    // zero-balance account posts NO REDEEM row at all; the companion
    // journal alone is the evidence), and the companion journal flips the
    // GL excess back out of the liability onto the partner as the
    // tenant's honest receivable.
    const burn = current;
    const coverage = new Decimal(burn)
      .mul(new Decimal(program.valuationRate))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
    const coverageValuation = coverage.toFixed(4);
    const ledger =
      burn > 0
        ? await store.insertLedgerRow({
            accountId: account.id,
            programId: program.id,
            partnerId: account.partnerId,
            kind: "REDEEM",
            points: burn,
            balanceAfter: 0,
            sourceType: "POS_SALE",
            sourceId: input.sourceId,
            valuation: coverageValuation,
            earnedOn: null,
            expiresOn: null,
            sweepBatchId: null,
            note: null,
            createdBy: input.actorId,
          })
        : null;
    const tenderAmount = new Decimal(input.amount).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
    const excess = tenderAmount.minus(coverage);
    if (excess.comparedTo(0) > 0) {
      // The companion journal: the excess leaves the liability (the GL
      // stays tied to Σ outstanding points × the program rate — G-77's
      // shadow) and lands on the partner as the tenant's receivable.
      // The posting source must be uuid-STORABLE — journal_entries
      // .source_id is a uuid column (migration 0011), and the INV-013
      // probe (`WHERE source_id = $2`) throws 22P02 on any non-uuid
      // docId BEFORE the entry can land. A bounded REDEEM row (burn > 0)
      // names the row itself (a ledger-row uuid); the zero-burn leg has
      // NO ledger row to name, so the sale's invoice names the site and
      // the OPERATION carries the leg discriminator — `_leg{n}` (the
      // column's own shape law `[a-z0-9_]` bars any richer suffix) —
      // unique per leg when one sale carries more than one zero-burn
      // loyalty tender; the (terminal, OFF-) replay pair + the inbox
      // dedupe hold the outer idempotency.
      const currency = await ownTenantBaseCurrency();
      const companion: JournalSpec = {
        source: {
          docType: "loyalty",
          docId: ledger?.id ?? input.sourceId,
          operation:
            ledger === null
              ? `overredeem_reversal_leg${input.tenderIndex}`
              : "overredeem_reversal",
        },
        entryDate: input.saleDate,
        description: {
          en: `POS loyalty over-redeem reversal — ${program.code} — ${excess.toFixed(4)} (the tenant's receivable)`,
          ar: `عكس تجاوز استبدال ولاء — ${program.code} — ${excess.toFixed(4)} (ذمّة المستأجر)`,
        },
        currency,
        lines: [
          {
            purpose: "AR_CONTROL",
            direction: "DEBIT",
            amount: excess.toFixed(4),
            partnerId: account.partnerId,
            memo: {
              en: `POS loyalty over-redeem — ${program.code} (doc ${input.sourceId})`,
              ar: `تجاوز استبدال ولاء نقاط البيع — ${program.code} (مستند ${input.sourceId})`,
            },
          },
          {
            purpose: "LOYALTY_POINTS_LIABILITY",
            direction: "CREDIT",
            amount: excess.toFixed(4),
            memo: {
              en: `Loyalty leg reversal — ${program.code} — the excess the account never held`,
              ar: `عكس سطر الولاء — ${program.code} — الزيادة التي لم يملكها الحساب`,
            },
          },
        ],
      };
      await this.posting.post(companion, { postedBy: input.actorId });
    }
    await this.audit.record({
      action: "POS_SALE_LOYALTY_OVERREDEEM",
      entityType: "loyalty_account",
      entityId: account.id,
      actorId: input.actorId ?? undefined,
      after: {
        accountId: account.id,
        programId: program.id,
        pointsTendered: input.points,
        pointsBurned: burn,
        excessPoints: input.points - burn,
        tenderAmount: tenderAmount.toFixed(4),
        coverageValuation,
        reversedAmount: excess.toFixed(4),
        sourceId: input.sourceId,
      },
    });
    // The degenerate under-claim (excess ≤ 0 — the tender's money below
    // the burn's own coverage): NO companion, NO stamp claim — the audit
    // event above is still the record.
    return {
      ledger,
      overredeem:
        excess.comparedTo(0) > 0
          ? { burnedPoints: burn, reversedAmount: excess.toFixed(4) }
          : null,
    };
  }

  /**
   * THE REDEEM (the checkout's tender-side call — the G-02 settlement leg
   * wiring lands with the gift-card wave; the engine's own redemption
   * validates the outstanding balance under the ledger lock (the
   * SELECT-FOR-UPDATE tail — the primary floor), appends the REDEEM row
   * with the valuation stamp, and posts the liability release through the
   * standing seam. G-77's floor: the redemption can NEVER overdraw the
   * account — the typed refusal, never a negative balance.
   */
  async redeem(input: {
    accountId: string;
    points: number;
    sourceType: "POS_SALE" | "INVOICE";
    sourceId: string;
    saleDate: string;
    actorId: string | null;
  }): Promise<{ ledger: LoyaltyLedgerRow; journalEntryId: string }> {
    if (!Number.isInteger(input.points) || input.points <= 0) {
      throw new LoyaltyEarnInvalidError("redeem points must be a positive integer");
    }
    const account = await store.findAccountById(input.accountId);
    if (account === undefined) throw new LoyaltyAccountNotFoundError(input.accountId);
    if (account.status !== "ACTIVE") throw new LoyaltyAccountSuspendedError(account.id);
    const program = await this.findProgram(account.programId);

    // The concurrent-redemption floor: the tail row is locked FOR UPDATE
    // inside the ambient UoW — the second concurrent redeem reads the
    // FIRST's balance_after and refuses typed.
    const tail = await store.lockAccountLedgerTail(account.id);
    const current = tail?.lastBalance ?? (await store.accountFold(account.id)).outstanding;
    if (current < input.points) {
      throw new LoyaltyRedeemInsufficientError(current, input.points);
    }
    const balanceAfter = current - input.points;
    const valuation = new Decimal(input.points)
      .mul(new Decimal(program.valuationRate))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);

    const ledger = await store.insertLedgerRow({
      accountId: account.id,
      programId: program.id,
      partnerId: account.partnerId,
      kind: "REDEEM",
      points: input.points,
      balanceAfter,
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      valuation,
      earnedOn: null,
      expiresOn: null,
      sweepBatchId: null,
      note: null,
      createdBy: input.actorId,
    });

    const currency = await ownTenantBaseCurrency();
    // THE BALANCED PAIR (the honest catch at this wave's first run: a lone
    // debit leg can never balance — the engine's own redemption posts the
    // liability release AGAINST the revenue side through the standing
    // SALES_DISCOUNTS purpose (the 0008 chart's 4120 — the retail loyalty
    // redemption is a revenue-side discount, the standard treatment).
    // THE CHECKOUT INTEGRATION (the gift-card wave's G-02 wiring) rides
    // the sale's OWN settlement journal instead — the sale's tender leg
    // debits the liability balanced by the sale's revenue credits, and
    // the checkout calls the ledgerRowOnly variant (never this standalone
    // journal — zero double-count by construction).
    const lines: JournalLineSpec[] = [
      {
        purpose: "LOYALTY_POINTS_LIABILITY",
        direction: "DEBIT",
        amount: valuation,
        memo: {
          en: `Loyalty redemption — ${input.points} points (program ${program.code})`,
          ar: `استبدال ولاء — ${input.points} نقطة (برنامج ${program.code})`,
        },
      },
      {
        purpose: "SALES_DISCOUNTS",
        direction: "CREDIT",
        amount: valuation,
        memo: {
          en: `Loyalty discount — ${input.points} points applied`,
          ar: `خصم ولاء — تطبيق ${input.points} نقطة`,
        },
      },
    ];
    const spec: JournalSpec = {
      source: { docType: "loyalty", docId: ledger.id, operation: "redeem" },
      entryDate: input.saleDate,
      description: {
        en: `Loyalty redemption — ${program.code} — ${input.points} points (doc ${input.sourceId})`,
        ar: `استبدال ولاء — ${program.code} — ${input.points} نقطة`,
      },
      currency,
      lines,
    };
    const result = await this.posting.post(spec, { postedBy: input.actorId });

    await this.audit.record({
      action: "pos.loyalty_redeemed",
      entityType: "loyalty_transaction",
      entityId: ledger.id,
      actorId: input.actorId ?? undefined,
      after: {
        programId: program.id,
        accountId: account.id,
        points: input.points,
        balanceAfter,
        valuation,
        sourceType: input.sourceType,
        sourceId: input.sourceId,
        journalEntryId: result.journalEntryId,
      },
    });
    return { ledger, journalEntryId: result.journalEntryId };
  }

  /**
   * THE ADJUST (the admin's manual correction — the typed, audited, and
   * bounded arm; an upward adjust appends a positive EARN-shaped row with
   * the ADMIN source, a downward adjust burns points the same way the
   * expiry does — both keep G-77's equation honest because the fold counts
   * them symmetrically).
   */
  async adjust(input: {
    accountId: string;
    points: number;
    reason: string;
    actorId: string | null;
  }): Promise<LoyaltyLedgerRow> {
    if (!Number.isInteger(input.points) || input.points === 0) {
      throw new LoyaltyEarnInvalidError("adjust points must be a non-zero integer");
    }
    const account = await store.findAccountById(input.accountId);
    if (account === undefined) throw new LoyaltyAccountNotFoundError(input.accountId);
    if (account.status !== "ACTIVE") throw new LoyaltyAccountSuspendedError(account.id);
    const program = await this.findProgram(account.programId);

    const tail = await store.lockAccountLedgerTail(account.id);
    const current = tail?.lastBalance ?? (await store.accountFold(account.id)).outstanding;
    if (input.points < 0 && current + input.points < 0) {
      throw new LoyaltyRedeemInsufficientError(current, -input.points);
    }
    const balanceAfter = current + input.points;
    const direction = input.points > 0 ? "EARN" : "ADJUST";
    // The tier flip reads the lifetime fold BEFORE the row lands (the
    // ladder re-read rides the same UoW — the UP adjust is an earn).
    const foldBefore = direction === "EARN" ? await store.accountFold(account.id) : null;
    const valuation = new Decimal(Math.abs(input.points))
      .mul(new Decimal(program.valuationRate))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    const today = new Date().toISOString().slice(0, 10);
    const ledger = await store.insertLedgerRow({
      accountId: account.id,
      programId: program.id,
      partnerId: account.partnerId,
      kind: direction,
      points: Math.abs(input.points),
      balanceAfter,
      sourceType: "ADMIN",
      sourceId: null,
      valuation,
      earnedOn: direction === "EARN" ? today : null,
      expiresOn: null,
      sweepBatchId: null,
      note: input.reason,
      createdBy: input.actorId,
    });

    // THE G-77 GL SHADOW stays tied (the honest catch at this wave's first
    // run: the first draft's adjust posted NO journal — the outstanding
    // moved while the liability GL stood still and the shadow tie broke at
    // the first manual correction): an UP-adjust posts the earn pair (DR
    // LOYALTY_EXPENSE · CR LOYALTY_POINTS_LIABILITY); a DOWN-adjust posts
    // the expense un-booking pair (DR LOYALTY_POINTS_LIABILITY · CR
    // LOYALTY_EXPENSE) — the same shape the expiry sweep rides (W-195).
    const currency = await ownTenantBaseCurrency();
    const lines: JournalLineSpec[] =
      direction === "EARN"
        ? [
            {
              purpose: "LOYALTY_EXPENSE",
              direction: "DEBIT",
              amount: valuation,
              memo: { en: `Loyalty adjustment — ${program.code}`, ar: `تسوية ولاء — ${program.code}` },
            },
            {
              purpose: "LOYALTY_POINTS_LIABILITY",
              direction: "CREDIT",
              amount: valuation,
              memo: { en: `Loyalty points liability — ${program.code}`, ar: `التزامات نقاط الولاء` },
            },
          ]
        : [
            {
              purpose: "LOYALTY_POINTS_LIABILITY",
              direction: "DEBIT",
              amount: valuation,
              memo: { en: `Loyalty correction — ${program.code}`, ar: `تصحيح ولاء — ${program.code}` },
            },
            {
              purpose: "LOYALTY_EXPENSE",
              direction: "CREDIT",
              amount: valuation,
              memo: { en: `Loyalty expense release — ${program.code}`, ar: `إلغاء مصروف الولاء` },
            },
          ];
    const spec: JournalSpec = {
      source: { docType: "loyalty", docId: ledger.id, operation: "adjust" },
      entryDate: today,
      description: {
        en: `Loyalty adjustment — ${program.code} — ${input.points > 0 ? "+" : ""}${input.points} (${input.reason})`,
        ar: `تسوية ولاء — ${program.code} — ${input.points}`,
      },
      currency,
      lines,
    };
    const result = await this.posting.post(spec, { postedBy: input.actorId });

    await this.audit.record({
      action: "pos.loyalty_adjusted",
      entityType: "loyalty_transaction",
      entityId: ledger.id,
      actorId: input.actorId ?? undefined,
      after: {
        accountId: account.id,
        points: input.points,
        balanceAfter,
        valuation,
        reason: input.reason,
        journalEntryId: result.journalEntryId,
      },
    });

    // W-195 — T-03: the UP adjust is an EARN-shaped row — the same tier
    // evaluation law (the DOWN adjust never de-tiers: the lifetime is
    // monotonic, the ADJUST axis is not the earned axis).
    if (foldBefore !== null) {
      await this.stampTierFlip({
        program,
        accountId: account.id,
        partnerId: account.partnerId,
        lifetimeBefore: foldBefore.earned,
        lifetimeAfter: foldBefore.earned + Math.abs(input.points),
        actorId: input.actorId,
      });
    }
    return ledger;
  }

  // -- the customer tier display (W-195 — T-03) ---------------------------------

  /**
   * The partners-console tier display read: the partner's every
   * enrollment with the DERIVED tier (the ladder re-read over the
   * lifetime fold), the next rung, and the outstanding points. An
   * unknown/foreign partner id derives an EMPTY list (the pos module
   * never probes the partners register — the honest empty, never a
   * cross-module read; the A7 law holds at the callers' own floors).
   */
  async partnerSummary(partnerId: string): Promise<
    (store.LoyaltyPartnerAccountSummaryRow & {
      tier: LoyaltyTier | null;
      nextTier: LoyaltyTier | null;
    })[]
  > {
    const rows = await store.partnerSummaryRows(partnerId);
    return rows.map((row) => ({
      ...row,
      tier: deriveTier(row.tiers, row.lifetimeEarned),
      nextTier: nextTier(row.tiers, row.lifetimeEarned),
    }));
  }
}
