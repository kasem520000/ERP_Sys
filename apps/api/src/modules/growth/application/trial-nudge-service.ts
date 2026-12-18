/**
 * PHASE-065 (W-280 — T-13, D-20 THE CONVERSION LAW, CR-35/DF-47, dated
 * 2026-12-18) — THE TRIAL-EXPIRY NUDGE SERVICE: the scheduled
 * trial→paid-conversion guidance lane, delivered through the 062/041
 * substrates ONLY (never a second notification engine — the campaign
 * delivery pattern, D-16's own law, extended to the frozen mark
 * registry).
 *
 * THE FROZEN REGISTRY LAW (the tips registry's own class): the four
 * bilingual marks are declared HERE — T-7 · T-3 · T-1 · T+0 — each with
 * its {ar,en} title + body one-liner about the trial ending and the
 * upgrade path. A new mark is a DATED EDIT at this file (never a
 * configuration flip, never a free-text row); the registry is the
 * single source the sweep reads, never a mutable register.
 *
 * THE DAY-GRANULAR WINDOW LAW (the acceptance's own arithmetic): for a
 * trial whose trial_ends_at is D whole UTC calendar days away from the
 * sweep's `now` (the end date's day number minus the sweep day's), the
 * mark resolution is the pure function `trialNudgeMarkFor`:
 *
 *   D == 0            → T+0 (the day trial_ends_at lands on — the last
 *                        day of the trial; the most urgent mark)
 *   D ∈ {1, 2}        → T-1 (tomorrow or the day after — the [now+0d,
 *                        now+2d] band: a missed sweep day still catches
 *                        the mark, the per-mark dedupe keeps it ONE row)
 *   D ∈ {3, 4}        → T-3 (the [now+2d, now+4d] band; at D == 2 the
 *                        MORE URGENT T-1 wins — the bands are evaluated
 *                        most-urgent-first, disclosed)
 *   D ∈ {6, 7, 8}     → T-7 (the [now+6d, now+8d] band)
 *   anything else     → no mark (the in-between days D ∈ {5, 9+} and
 *                        the already-landed D < 0 days carry no mark —
 *                        the billing daily pass owns the post-trial
 *                        grace transition, never the nudge lane)
 *
 * THE DELIVERY (the campaign-service pattern verbatim, the per-tenant
 * shape): for each matching trial tenant — through withTenantOnTx on
 * its own withPlatformScope commit (the ISOLATION LAW: one tenant's
 * failure never kills the batch) — the owner users are enumerated (the
 * growth store's readTenantOwnerUsers — every ACTIVE owner membership's
 * user) and per owner:
 * - the IN-APP leg — the InboxService row under the 'growth' category
 *   (migration 0245's own member), dedupe-keyed
 *   `growth-trial-nudge:{mark}:{tenantId}:{userId}` — THE IDEMPOTENCE
 *   MECHANISM, STRUCTURAL: uq_notifications_dedupe on (tenant_id,
 *   dedupe_key) + the insert's own ON CONFLICT DO NOTHING, so a re-run
 *   NEVER double-delivers;
 * - the EMAIL leg — the 041 outbox enqueue with source_type 'NUDGE'
 *   (already in the ck_outbound_messages_source_type catalog — migration
 *   0064's own member): source_id carries the TENANT uuid (the uuid
 *   column's own law — the digest-nudge precedent binds source_id to
 *   the nudge's subject entity; this nudge is ABOUT the tenant's
 *   trial), the composite (mark, tenant) key `trial-nudge:{mark}:{tenantId}`
 *   rides the correlation_id, and the probe reads the pair
 *   (source_type, correlation_id, recipient) inside the same UoW — the
 *   campaign email leg's own idempotence shape.
 * - the per-user channel preferences ride the 062 substrate's own law:
 *   in-app off → no row for that user; email off → no enqueue.
 *
 * ADVISORY ONLY — the tips class: a nudge is guidance, never a gate
 * (never an entitlement input, never a billing input, never a workflow
 * trigger), so NO audit row is written (the quota run-now precedent);
 * the evidence is the delivered rows themselves + the childLogger
 * record (the sweep's own counts land in the log line).
 */
import { Injectable } from "@nestjs/common";

import { withPlatformScope, withTenantOnTx } from "../../../infra/db/tenant-context";
import { childLogger } from "../../../infra/observability/logger";
import { InboxService } from "../../notifications/application/inbox-service";
import { OutboxService } from "../../communication/application/outbox/outbox-service";
import { ProviderConfigService } from "../../communication/application/provider-config.service";
import * as store from "../infrastructure/growth.store";

const log = childLogger({ module: "growth-trial-nudges" });

const DAY_MS = 24 * 60 * 60 * 1000;

// -------------------------------------------------------------------------
// THE DELIVERY SUBSTRATE (the campaign-service's own plain-instantiation
// precedent: the InboxService is ambient-context based, the OutboxService
// takes the plain ProviderConfigService; NEVER a Nest module edge).

/** @internal the in-app leg's shared substrate instance. */
const inbox = new InboxService();

/** @internal the email leg's shared substrate instance. */
const outbox = new OutboxService(new ProviderConfigService(), new InboxService());

// -------------------------------------------------------------------------
// THE FROZEN REGISTRY (four bilingual marks — the registry law above).

/** The closed mark vocabulary (the stable ids the dedupe keys carry). */
export type TrialNudgeMark = "T-7" | "T-3" | "T-1" | "T+0";

/** One frozen registry member (the mark + its bilingual one-liners). */
export interface TrialNudgeDefinition {
  readonly mark: TrialNudgeMark;
  readonly title: { readonly ar: string; readonly en: string };
  readonly body: { readonly ar: string; readonly en: string };
}

/**
 * THE FROZEN TRIAL-NUDGE REGISTRY (FOUR members — the evaluation order
 * IS the array: most-urgent first; every member carries BOTH locales of
 * its one-liners about the trial ending + the upgrade path).
 */
export const TRIAL_NUDGE_REGISTRY: readonly TrialNudgeDefinition[] = [
  {
    mark: "T+0",
    title: {
      ar: "تجربتك تنتهي اليوم",
      en: "Your trial ends today",
    },
    body: {
      ar: "اليوم آخر أيام التجربة المجانية — فعّل خطتك اليوم من صفحة الفواتير والاشتراك لتستمر بلا انقطاع.",
      en: "Today is the last day of your free trial — activate your plan from the billing page and keep working without interruption.",
    },
  },
  {
    mark: "T-1",
    title: {
      ar: "يوم واحد يفصلك عن نهاية التجربة",
      en: "One day left in your trial",
    },
    body: {
      ar: "تبقى يوم واحد على انتهاء التجربة — راجع الخطط واختر ما يناسب عملك قبل نهاية الغد.",
      en: "One day left in your trial — review the plans and pick the one that fits your business before tomorrow ends.",
    },
  },
  {
    mark: "T-3",
    title: {
      ar: "ثلاثة أيام على انتهاء التجربة",
      en: "Three days left in your trial",
    },
    body: {
      ar: "تبقى ثلاثة أيام على انتهاء التجربة المجانية — هذه فرصة جيدة لمقارنة الخطط واختيار الأنسب قبل الموعد.",
      en: "Three days left in your free trial — a good moment to compare the plans and choose yours before the deadline.",
    },
  },
  {
    mark: "T-7",
    title: {
      ar: "أسبوع واحد على انتهاء التجربة",
      en: "One week left in your trial",
    },
    body: {
      ar: "تبقى سبعة أيام على انتهاء التجربة — تعرّف على فروق الخطط وجهّز قرارك مبكرًا من صفحة الفواتير والاشتراك.",
      en: "Seven days left in your trial — explore the plan differences and prepare your decision early on the billing page.",
    },
  },
];

/** The registry's own lookup (the closed vocabulary's resolution). */
export function trialNudgeDefinitionFor(
  mark: TrialNudgeMark,
): TrialNudgeDefinition {
  const found = TRIAL_NUDGE_REGISTRY.find((member) => member.mark === mark);
  if (found === undefined) {
    // The closed registry's own guard — unreachable by the type system;
    // the honest loud failure, never a fabricated member.
    throw new Error(`the frozen trial-nudge registry carries no mark '${mark}'`);
  }
  return found;
}

/**
 * THE DAY-GRANULAR MARK RESOLUTION (the pure window function — the spec's
 * own pin): D = whole UTC calendar days from the sweep's `now` to the
 * trial's end DATE; the bands resolve most-urgent-first (T+0 → T-1 →
 * T-3 → T-7 — the overlap at D == 2 resolves to the more urgent T-1,
 * disclosed at the service head). Returns null for the in-between days
 * (D ∈ {5, 9+}) and the already-landed days (D < 0) — the billing daily
 * pass owns the post-trial transition, never the nudge lane.
 */
export function trialNudgeMarkFor(trialEndsAt: string, now: Date): TrialNudgeMark | null {
  const endMs = Date.parse(trialEndsAt);
  if (Number.isNaN(endMs)) {
    return null;
  }
  // Whole UTC day numbers: integer floor division of integer
  // millisecond timestamps via the house bitwise pattern (ADR-0009
  // bans Math.floor; the quotient is an epoch-day count ≈ 20,850 — far
  // inside the 2^31 safe range, the attendance minutesFromMs
  // precedent — never a rounded measurement).
  const endDay = (endMs / DAY_MS) | 0;
  const nowDay = (now.getTime() / DAY_MS) | 0;
  const days = endDay - nowDay;
  if (days === 0) return "T+0";
  if (days >= 1 && days <= 2) return "T-1";
  if (days >= 3 && days <= 4) return "T-3";
  if (days >= 6 && days <= 8) return "T-7";
  return null;
}

/** The sweep's own bookkeeping (the daily pass's counts). */
export interface TrialNudgeSweepOutcome {
  /** The candidates read (the outer window's TRIAL subscriptions). */
  readonly candidates: number;
  /** The candidates a mark resolved for (the four bands' own slice). */
  readonly matched: number;
  /** The tenants a NEW inbox row landed for this pass. */
  readonly delivered: number;
  /** The tenants whose act failed (the isolation law's own count). */
  readonly failed: number;
}

@Injectable()
export class TrialNudgeService {
  /**
   * THE DAILY PASS: read the outer window's TRIAL candidates (the
   * platform lane), resolve each candidate's mark through the pure
   * window function, and deliver per tenant — the ISOLATION LAW: every
   * tenant's act is its OWN withPlatformScope commit, so one tenant's
   * failure NEVER kills the batch (the campaign sweep's discipline).
   * The `now` seam is the spec's clock lever.
   */
  async sweep(now: Date = new Date()): Promise<TrialNudgeSweepOutcome> {
    // THE OUTER BOUND: every trial whose end DATE is within
    // [today, today+8] — the four bands' union (the pure function
    // resolves the mark; the read carries the bound only). The day
    // number rides the house bitwise floor (the ADR-0009 Math.floor
    // ban — the pattern above).
    const nowDay = (now.getTime() / DAY_MS) | 0;
    const fromIso = new Date(nowDay * DAY_MS).toISOString();
    const toIso = new Date((nowDay + 9) * DAY_MS - 1).toISOString();
    const candidates = await withPlatformScope((tx) =>
      store.readTrialNudgeCandidates(tx, fromIso, toIso),
    );
    let matched = 0;
    let delivered = 0;
    let failed = 0;
    for (const candidate of candidates) {
      const mark = trialNudgeMarkFor(candidate.trialEndsAt, now);
      if (mark === null) {
        continue;
      }
      matched += 1;
      try {
        const landed = await this.deliverToTenant(candidate.tenantId, mark);
        if (landed) {
          delivered += 1;
        }
      } catch (error) {
        // THE ISOLATION LAW: the failed tenant's act rolled back on its
        // own; the batch continues (the standing sweep law).
        failed += 1;
        log.warn(
          { err: error, tenant_id: candidate.tenantId, mark },
          "trial nudge delivery failed for one tenant — the batch continues",
        );
      }
    }
    if (candidates.length > 0) {
      log.info(
        {
          action: "growth-trial-nudge-sweep",
          candidates: candidates.length,
          matched,
          delivered,
          failed,
        },
        "trial nudge sweep complete",
      );
    }
    return { candidates: candidates.length, matched, delivered, failed };
  }

  /**
   * ONE TENANT'S DELIVERY ACT (its own withPlatformScope commit — the
   * isolation law): the owner enumeration + both legs on the tenant's
   * own GUC (the campaign deliverToTenant shape verbatim). Returns
   * whether at least one NEW inbox row landed this pass.
   */
  private async deliverToTenant(tenantId: string, mark: TrialNudgeMark): Promise<boolean> {
    const definition = trialNudgeDefinitionFor(mark);
    // The email leg's composite evidence key (the correlation_id shape
    // disclosed at the service head).
    const emailKey = `trial-nudge:${mark}:${tenantId}`;
    return withPlatformScope(async (tx) =>
      withTenantOnTx(tenantId, tx, async () => {
        const owners = await store.readTenantOwnerUsers(tx);
        let landed = false;
        for (const owner of owners) {
          const prefs = await inbox.prefsFor(owner.userId, "growth");
          // (a) THE IN-APP LEG — the 062 InboxService row (the 'growth'
          // category; the last-day marks carry the warning severity).
          if (prefs.inApp) {
            const outcome = await inbox.record({
              category: "growth",
              severity: mark === "T-1" || mark === "T+0" ? "warning" : "info",
              title: definition.title,
              body: definition.body,
              actionLabel: { ar: "عرض الخطط", en: "View plans" },
              actionUrl: "/billing",
              dedupeKey: `growth-trial-nudge:${mark}:${tenantId}:${owner.userId}`,
              userId: owner.userId,
            });
            if (outcome.inserted) {
              landed = true;
            }
          }
          // (b) THE EMAIL LEG — the 041 outbox enqueue (the probe-guarded
          // idempotence; the recipient is the owner's own email).
          if (prefs.email && owner.email !== "") {
            const already = await store.trialNudgeEmailAlreadyEnqueued(tx, emailKey, owner.email);
            if (!already) {
              const locale: "ar" | "en" = owner.locale === "en" ? "en" : "ar";
              await outbox.enqueue({
                channel: "EMAIL",
                recipient: owner.email,
                locale,
                templateKey: "growth.trial_nudge",
                module: "growth",
                subject: definition.title[locale],
                body: definition.body[locale],
                recipientUserId: owner.userId,
                sourceType: "NUDGE",
                sourceId: tenantId,
                correlationId: emailKey,
              });
            }
          }
        }
        return landed;
      }),
    );
  }
}
