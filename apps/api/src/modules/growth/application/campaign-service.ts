/**
 * PHASE-065 (W-276 — T-09, D-16 THE CAMPAIGN LAW, CR-35/DF-39, dated
 * 2026-12-18) — THE ANNOUNCEMENT CAMPAIGN SERVICE: the 0237
 * announcement_campaigns register's application service — the
 * platform-OPERATOR plane's authoring + the delivery engine.
 *
 * THE LADDER (0237's own CHECK, the published-shape law status IN
 * (ACTIVE, COMPLETED) ⇔ published_at IS NOT NULL):
 *
 *   DRAFT ──update──▶ DRAFT (the authoring plane: title/body/segment/
 *     channel/schedule, guarded by the store's status-matching UPDATE)
 *   DRAFT|SCHEDULED ──activate──▶ ACTIVE + published_at (the act's own
 *     stamp; a SCHEDULED campaign activates at its scheduled_at through
 *     the sweep, or early through the manual act)
 *   ACTIVE ──deliver──▶ (the delivery act; a fully-covered pass lands
 *     COMPLETED + completed_at — the delivery's own terminal, disclosed
 *     below) · ACTIVE ──retire──▶ RETIRED (the honest manual terminal;
 *     published_at KEPT — the evidence stands)
 *   COMPLETED ──deliver──▶ (the idempotent re-run: zero doubles; NEW
 *     matching tenants may still receive their first rows)
 *   RETIRED ── (terminal; every further act is the typed refusal)
 *
 * THE DELIVERY ACT (D-16's own letter — THE CAMPAIGN LAW): the delivery
 * rides the 062/041 substrates ONLY, never a second notification engine:
 * - the IN-APP leg — the InboxService (the 062 substrate) under the
 *   'growth' category (migration 0245's own member), one inbox row per
 *   OWNER user, dedupe-keyed `growth-campaign:{campaignId}:{userId}` —
 *   THE IDEMPOTENCE MECHANISM, STRUCTURAL: uq_notifications_dedupe on
 *   (tenant_id, dedupe_key) + the insert's own ON CONFLICT DO NOTHING,
 *   so a re-run NEVER double-delivers (the acceptance #6 floor);
 * - the EMAIL leg (channel IN_APP_EMAIL only) — the 041 outbox enqueue
 *   with (source_type, source_id) = ('GROWTH_CAMPAIGN', the campaign
 *   id) — the outbox row IS the campaign's email delivery evidence
 *   (the PAYMENT_LINK/CARRIER_SHIPMENT delivery-evidence seam class,
 *   migration 0245's own member); its idempotence is the
 *   campaignEmailAlreadyEnqueued probe inside the same per-tenant UoW +
 *   the outbox's own documented at-least-once law (a crash-mid-batch
 *   duplicate is the honest tradeoff, never a silent double by the
 *   normal pass);
 * - the per-user channel preferences ride the 062 substrate's own law:
 *   in-app off → no row for that user; email off → no send (an owner
 *   who turned the 'growth' category off is never spammed by a
 *   campaign).
 *
 * THE OWNER-USER ENUMERATION (the delivery's audience, disclosed): the
 * store's readTenantOwnerUsers read — EVERY ACTIVE owner membership's
 * user (id + email + locale), oldest membership first — the InboxService
 * .ownerTarget read's own vocabulary WITHOUT its LIMIT 1 (a tenant may
 * carry several owners; the campaign addresses them ALL, each owner's
 * row deduped per (campaign, user)).
 *
 * THE SEGMENT (the five arms, every arm optional — an empty segment
 * matches the whole ACTIVE fleet; the arms AND together):
 * - plans: the tenant's current subscription's plan.key;
 * - locales: the tenant's own general.default_locale setting;
 * - minUsageModules: the tenant's distinct usage modules over the
 *   30-day window (the W-273 module-breadth read, reused verbatim);
 * - featureKeys: the tenant's current plan's feature_keys;
 * - tenantKinds: the tenants.kind dim (STANDARD | SANDBOX).
 *
 * THE DELIVERY ISOLATION LAW (the W-273 sweep's own discipline, D-16's
 * per-tenant letter): the delivery iterates the ACTIVE fleet in bounded
 * keyset pages, and every tenant's act is its OWN withPlatformScope
 * commit — the matching reads + the inbox rows + the email enqueues +
 * the delivered_count increment land atomically per tenant, so one
 * tenant's failure NEVER kills the batch (the 25P02 aborted-transaction
 * class; the failure is counted + logged, the batch continues).
 *
 * THE COMPLETED TRANSITION (disclosed as this wave's own reading of the
 * 0237 ladder): after a delivery pass, when EVERY matching tenant of the
 * pass is covered (a row exists now — inserted this pass or already
 * delivered by a prior pass) and the register carries at least one
 * delivered tenant, the campaign lands COMPLETED + completed_at. The
 * D-20 trial-nudge class (W-280) authors per-mark scheduled campaigns,
 * so the one-shot completion reading serves it exactly: a campaign
 * delivers to the day's matching fleet, completes, and a later
 * per-tenant re-delivery (the manual act or a NEW campaign) is the
 * operator's own explicit choice.
 */
import { Injectable } from "@nestjs/common";
import { z } from "zod";

import { withPlatformScope, withTenantOnTx } from "../../../infra/db/tenant-context";
import type { TenantDb } from "../../../infra/db/client";
import { childLogger } from "../../../infra/observability/logger";
import { InboxService } from "../../notifications/application/inbox-service";
import { OutboxService } from "../../communication/application/outbox/outbox-service";
import { ProviderConfigService } from "../../communication/application/provider-config.service";
import * as store from "../infrastructure/growth.store";
import { CampaignContentInvalidError, CampaignNotFoundError, CampaignStatusInvalidError } from "../domain/growth-errors";
import {
  CAMPAIGN_BODY_MAX,
  CAMPAIGN_DELIVERY_BATCH_SIZE,
  CAMPAIGN_TITLE_MAX,
  CAMPAIGN_USAGE_WINDOW_DAYS,
} from "./growth-config";

const log = childLogger({ module: "growth-campaigns" });

const DAY_MS = 24 * 60 * 60 * 1000;

// -------------------------------------------------------------------------
// THE DELIVERY SUBSTRATE (the 062/041 plain-instantiation precedent —
// the pos-sale-service's own shape: the InboxService is ambient-context
// based (no ctor deps), the OutboxService takes the plain
// ProviderConfigService; NEVER a Nest module edge, the growth family's
// ONE-IMPORT law stands).

/** @internal the in-app leg's shared substrate instance (the
 * quota-seams precedent's module-level InboxService). */
const inbox = new InboxService();

/** @internal the email leg's shared substrate instance. */
const outbox = new OutboxService(new ProviderConfigService(), new InboxService());

// -------------------------------------------------------------------------
// THE AUTHORING ZOD FLOORS (the service's own validation — the typed
// CampaignContentInvalidError at every refusal, never a raw zod error
// at the wire, never a DB CHECK surfaced raw).

/** The bilingual pair: BOTH locales REQUIRED, each within its cap. */
const TITLE_SHAPE = z
  .object({
    ar: z.string().trim().min(1).max(CAMPAIGN_TITLE_MAX),
    en: z.string().trim().min(1).max(CAMPAIGN_TITLE_MAX),
  })
  .strict();

const BODY_SHAPE = z
  .object({
    ar: z.string().trim().min(1).max(CAMPAIGN_BODY_MAX),
    en: z.string().trim().min(1).max(CAMPAIGN_BODY_MAX),
  })
  .strict();

/**
 * THE SEGMENT SHAPE (the closed five arms, every arm optional — an
 * EMPTY segment matches the whole ACTIVE fleet; the arms AND together;
 * the jsonb column is only the storage floor, this is the authoring
 * floor).
 */
const SEGMENT_SHAPE = z
  .object({
    plans: z.array(z.string().min(1).max(30)).min(1).max(20).optional(),
    locales: z.array(z.enum(["ar", "en"])).min(1).max(2).optional(),
    minUsageModules: z.number().int().min(0).max(1000).optional(),
    featureKeys: z.array(z.string().min(1).max(80)).min(1).max(50).optional(),
    tenantKinds: z.array(z.enum(["STANDARD", "SANDBOX"])).min(1).max(2).optional(),
  })
  .strict();

/** The parsed bilingual pair (the canonical storage shape). */
function parseBilingual(
  value: unknown,
  shape: typeof TITLE_SHAPE | typeof BODY_SHAPE,
  what: string,
  cap: number,
): store.CampaignBilingualText {
  const parsed = shape.safeParse(value);
  if (!parsed.success) {
    throw new CampaignContentInvalidError(
      `the ${what} pair must carry BOTH locales in full (ar + en), each 1..${cap} chars`,
    );
  }
  return parsed.data;
}

function parseSegment(value: unknown): store.CampaignSegment {
  const parsed = SEGMENT_SHAPE.safeParse(value ?? {});
  if (!parsed.success) {
    throw new CampaignContentInvalidError(
      "the segment carries an unknown arm or an out-of-band value (the closed arms: plans · locales · minUsageModules · featureKeys · tenantKinds)",
    );
  }
  return parsed.data;
}

/** The create act's input (the console's POST body, service-typed). */
export interface CreateCampaignInput {
  kind: "ANNOUNCEMENT" | "TIP";
  title: unknown;
  body: unknown;
  segment?: unknown;
  channel: store.CampaignChannel;
  scheduledAt?: string | null;
  createdBy: string;
}

/** The authoring update's input (the DRAFT-plane patch). */
export interface UpdateCampaignInput {
  title?: unknown;
  body?: unknown;
  segment?: unknown;
  channel?: store.CampaignChannel;
  scheduledAt?: string | null;
}

/** One tenant's delivery verdict (the pass's own bookkeeping). */
export interface TenantDeliveryOutcome {
  readonly tenantId: string;
  /** A NEW delivery row landed this pass (the increment's own floor). */
  readonly delivered: boolean;
  /** A row exists NOW (inserted this pass, or already delivered by a
   * prior pass — the coverage floor the completion transition reads). */
  readonly covered: boolean;
}

/** The delivery act's outcome (the console's evidence). */
export interface CampaignDeliveryOutcome {
  readonly campaignId: string;
  /** The pass's matching tenants (the segment's own fleet slice). */
  readonly matched: number;
  /** The tenants a NEW row landed for this pass. */
  readonly delivered: number;
  /** The tenants whose act failed (the isolation law's own count). */
  readonly failed: number;
  /** The register row after the pass (the completed transition lands
   * here when the whole matching fleet is covered). */
  readonly campaign: store.CampaignRow;
}

/** The sweep's own bookkeeping (both lanes' counts). */
export interface CampaignSweepOutcome {
  readonly activated: number;
  readonly deliveredCampaigns: number;
  readonly failedCampaigns: number;
}

@Injectable()
export class CampaignService {
  // -------------------------------------------------------------------------
  // THE AUTHORING PLANE (the console's create + the DRAFT update).

  /**
   * THE CREATE ACT: the bilingual pair + the segment + the channel +
   * the optional schedule → the DRAFT (or SCHEDULED, when a schedule is
   * bound) row. published_at stays NULL by construction (the
   * published-shape CHECK's own DRAFT arm).
   */
  async create(input: CreateCampaignInput): Promise<store.CampaignRow> {
    const title = parseBilingual(input.title, TITLE_SHAPE, "title", CAMPAIGN_TITLE_MAX);
    const body = parseBilingual(input.body, BODY_SHAPE, "body", CAMPAIGN_BODY_MAX);
    const segment = parseSegment(input.segment);
    const scheduledAt =
      input.scheduledAt === undefined || input.scheduledAt === null
        ? null
        : parseSchedule(input.scheduledAt);
    const row = await withPlatformScope((tx) =>
      store.insertCampaign(tx, {
        kind: input.kind,
        title,
        body,
        segment,
        channel: input.channel,
        scheduledAt,
        createdBy: input.createdBy,
      }),
    );
    log.info(
      { campaign: row.id, kind: row.kind, status: row.status },
      "announcement campaign created",
    );
    return row;
  }

  /**
   * THE AUTHORING UPDATE (the DRAFT plane only): title/body/segment/
   * channel/schedule; a non-DRAFT row is the typed ladder refusal (the
   * store's guarded UPDATE returns undefined — a published campaign
   * never re-enters the authoring plane).
   */
  async update(
    campaignId: string,
    input: UpdateCampaignInput,
  ): Promise<store.CampaignRow> {
    return withPlatformScope(async (tx) => {
      const before = await store.findCampaignById(tx, campaignId);
      if (before === undefined) {
        throw new CampaignNotFoundError(campaignId);
      }
      if (before.status !== "DRAFT") {
        throw new CampaignStatusInvalidError(
          `only a DRAFT campaign is authorable (the row is ${before.status})`,
        );
      }
      const after = await store.updateCampaignDraft(tx, campaignId, {
        title:
          input.title === undefined
            ? undefined
            : parseBilingual(input.title, TITLE_SHAPE, "title", CAMPAIGN_TITLE_MAX),
        body:
          input.body === undefined
            ? undefined
            : parseBilingual(input.body, BODY_SHAPE, "body", CAMPAIGN_BODY_MAX),
        segment: input.segment === undefined ? undefined : parseSegment(input.segment),
        channel: input.channel,
        scheduledAt:
          input.scheduledAt === undefined
            ? undefined
            : input.scheduledAt === null
              ? null
              : parseSchedule(input.scheduledAt),
      });
      if (after === undefined) {
        // The row left the DRAFT plane between the probe and the patch
        // (a concurrent activate) — the honest typed ladder refusal.
        throw new CampaignStatusInvalidError(
          `only a DRAFT campaign is authorable (the row left DRAFT mid-act)`,
        );
      }
      return after;
    });
  }

  /** The console board (the status filter + the honest LIMIT). */
  async list(
    status?: store.CampaignStatus,
  ): Promise<readonly store.CampaignRow[]> {
    return withPlatformScope((tx) => store.listCampaigns(tx, status));
  }

  // -------------------------------------------------------------------------
  // THE STATUS TRANSITIONS (activate + retire — the manual acts; the
  // sweep's activation lane shares the activate writer).

  /**
   * THE ACTIVATE ACT: DRAFT/SCHEDULED → ACTIVE + published_at (the
   * published-shape CHECK's own required shape — the guarded UPDATE
   * lands the stamp exactly when the status lands ACTIVE; every other
   * row is the typed ladder refusal).
   */
  async activate(campaignId: string): Promise<store.CampaignRow> {
    const row = await withPlatformScope(async (tx) => {
      const before = await store.findCampaignById(tx, campaignId);
      if (before === undefined) {
        throw new CampaignNotFoundError(campaignId);
      }
      if (before.status !== "DRAFT" && before.status !== "SCHEDULED") {
        throw new CampaignStatusInvalidError(
          `activate moves DRAFT|SCHEDULED → ACTIVE (the row is ${before.status})`,
        );
      }
      const after = await store.activateCampaign(tx, campaignId);
      if (after === undefined) {
        throw new CampaignStatusInvalidError(
          "activate moves DRAFT|SCHEDULED → ACTIVE (the row left the plane mid-act)",
        );
      }
      return after;
    });
    log.info({ campaign: campaignId }, "announcement campaign activated");
    return row;
  }

  /**
   * THE RETIRE ACT: ACTIVE → RETIRED — the honest manual terminal
   * (published_at KEPT: the delivery evidence stands; every further
   * act is the typed ladder refusal).
   */
  async retire(campaignId: string): Promise<store.CampaignRow> {
    const row = await withPlatformScope(async (tx) => {
      const before = await store.findCampaignById(tx, campaignId);
      if (before === undefined) {
        throw new CampaignNotFoundError(campaignId);
      }
      if (before.status !== "ACTIVE") {
        throw new CampaignStatusInvalidError(
          `retire moves ACTIVE → RETIRED (the row is ${before.status})`,
        );
      }
      const after = await store.retireCampaign(tx, campaignId);
      if (after === undefined) {
        throw new CampaignStatusInvalidError(
          "retire moves ACTIVE → RETIRED (the row left ACTIVE mid-act)",
        );
      }
      return after;
    });
    log.info({ campaign: campaignId }, "announcement campaign retired");
    return row;
  }

  // -------------------------------------------------------------------------
  // THE DELIVERY ACT (D-16 — THE CAMPAIGN LAW's own core).

  /**
   * THE DELIVERY: iterate the matching tenants (the platform lane's
   * ACTIVE fleet; the segment's five arms), and per matching tenant —
   * through withTenantOnTx, on the tenant's OWN GUC — the InboxService
   * delivery to the tenant's OWNER users (the 'growth' category, the
   * per-user dedupe key) + where the channel says IN_APP_EMAIL the 041
   * outbox EMAIL enqueue (('GROWTH_CAMPAIGN', the campaign id) — the
   * delivery-evidence row). THE ISOLATION LAW: every tenant's act is
   * its OWN withPlatformScope commit (the matching + the rows + the
   * delivered_count increment atomically per tenant; one tenant's
   * failure never kills the batch).
   */
  async deliver(campaignId: string, now: Date = new Date()): Promise<CampaignDeliveryOutcome> {
    const campaign = await withPlatformScope((tx) => store.findCampaignById(tx, campaignId));
    if (campaign === undefined) {
      throw new CampaignNotFoundError(campaignId);
    }
    if (campaign.status !== "ACTIVE" && campaign.status !== "COMPLETED") {
      throw new CampaignStatusInvalidError(
        `deliver runs on an ACTIVE campaign (or a COMPLETED re-run — the idempotent re-delivery); the row is ${campaign.status}`,
      );
    }

    let matched = 0;
    let delivered = 0;
    let failed = 0;
    let allCovered = true;
    let after: { createdAt: string; tenantId: string } | undefined = undefined;
    for (;;) {
      const batch = await withPlatformScope((tx) =>
        store.readCampaignFleetBatch(tx, after, CAMPAIGN_DELIVERY_BATCH_SIZE),
      );
      if (batch.length === 0) break;
      for (const tenant of batch) {
        try {
          const outcome = await this.deliverToTenant(campaign, tenant, now);
          if (outcome !== null) {
            matched += 1;
            if (outcome.delivered) delivered += 1;
            if (!outcome.covered) allCovered = false;
          }
        } catch (error) {
          // THE ISOLATION LAW: the failed tenant's act rolled back on
          // its own; the batch continues (the standing sweep law).
          failed += 1;
          log.warn(
            { err: error, tenant_id: tenant.tenantId, campaign: campaignId },
            "campaign delivery failed for one tenant — the batch continues",
          );
        }
        after = { createdAt: tenant.createdAt, tenantId: tenant.tenantId };
      }
      if (batch.length < CAMPAIGN_DELIVERY_BATCH_SIZE) break;
    }

    // THE COMPLETED TRANSITION (disclosed at the service head): when
    // every matching tenant of the pass is covered and the register
    // carries at least one delivered tenant, the ACTIVE campaign lands
    // COMPLETED + completed_at (published_at KEPT).
    const row = await withPlatformScope(async (tx) => {
      const current = await store.findCampaignById(tx, campaignId);
      if (current === undefined) {
        throw new CampaignNotFoundError(campaignId);
      }
      if (
        current.status === "ACTIVE" &&
        allCovered &&
        matched > 0 &&
        current.deliveredCount + delivered > 0
      ) {
        const completed = await store.completeCampaign(tx, campaignId);
        return completed ?? current;
      }
      return current;
    });
    log.info(
      { campaign: campaignId, matched, delivered, failed, status: row.status },
      "campaign delivery pass complete",
    );
    return { campaignId, matched, delivered, failed, campaign: row };
  }

  /**
   * ONE TENANT'S DELIVERY ACT (its own withPlatformScope commit — the
   * isolation law): the segment match on the tenant lane, then — only
   * for a matching tenant — the per-owner inbox rows + the email leg.
   * Returns null when the tenant does NOT match (the honest no-op,
   * never an error).
   */
  private async deliverToTenant(
    campaign: store.CampaignRow,
    tenant: store.CampaignFleetRow,
    now: Date,
  ): Promise<TenantDeliveryOutcome | null> {
    const since30 = new Date(now.getTime() - CAMPAIGN_USAGE_WINDOW_DAYS * DAY_MS).toISOString();
    return withPlatformScope(async (tx) => {
      const matches = await withTenantOnTx(tenant.tenantId, tx, async () =>
        this.tenantMatchesSegment(tx, campaign.segment, tenant.kind, since30),
      );
      if (!matches) {
        return null;
      }
      const outcome = await withTenantOnTx(tenant.tenantId, tx, async () =>
        this.deliverToOwners(tx, campaign),
      );
      if (outcome.delivered) {
        // The evidence rows + the counter land atomically per tenant
        // (the same UoW — the count can never drift from the rows).
        await store.incrementCampaignDelivered(tx, campaign.id);
      }
      return { tenantId: tenant.tenantId, ...outcome };
    });
  }

  /** THE SEGMENT MATCH (the five arms AND together; every arm optional —
   * an absent arm matches everything). Runs on the caller's tx INSIDE
   * the tenant lane. */
  private async tenantMatchesSegment(
    tx: TenantDb,
    segment: store.CampaignSegment,
    tenantKind: string,
    since30: string,
  ): Promise<boolean> {
    // (1) THE KIND ARM (the platform dim the fleet read carries).
    if (
      segment.tenantKinds !== undefined &&
      !segment.tenantKinds.includes(tenantKind)
    ) {
      return false;
    }
    // (2) THE PLAN ARM (the tenant lane — subscriptions JOIN plans).
    if (segment.plans !== undefined) {
      const planKey = await store.readTenantPlanKey(tx);
      if (planKey === null || !segment.plans.includes(planKey)) {
        return false;
      }
    }
    // (3) THE LOCALE ARM (the tenant lane — the tenant's own
    // general.default_locale setting).
    if (segment.locales !== undefined) {
      const locale = await store.readTenantLocale(tx);
      if (!segment.locales.includes(locale)) {
        return false;
      }
    }
    // (4) THE USAGE ARM (the tenant lane — the W-273 module-breadth
    // read over the 30-day window, reused verbatim).
    if (segment.minUsageModules !== undefined) {
      const distinctModules = await store.readActiveModuleCount(tx, since30);
      if (distinctModules < segment.minUsageModules) {
        return false;
      }
    }
    // (5) THE FEATURE ARM (the tenant lane — the current plan's
    // feature_keys).
    if (segment.featureKeys !== undefined) {
      const featureKeys = await store.readTenantPlanFeatureKeys(tx);
      const owned = new Set(featureKeys);
      if (!segment.featureKeys.every((key) => owned.has(key))) {
        return false;
      }
    }
    return true;
  }

  /**
   * THE PER-OWNER DELIVERY (the caller's tx INSIDE the tenant lane):
   * every ACTIVE owner user's inbox row (the 'growth' category, the
   * per-user dedupe key — the structural idempotence) + the email leg
   * where the channel says IN_APP_EMAIL (the GROWTH_CAMPAIGN
   * delivery-evidence row, the probe-guarded enqueue). The per-user
   * channel preferences ride the 062 substrate's own law.
   */
  private async deliverToOwners(
    tx: TenantDb,
    campaign: store.CampaignRow,
  ): Promise<{ delivered: boolean; covered: boolean }> {
    const owners = await store.readTenantOwnerUsers(tx);
    let delivered = false;
    let covered = false;
    for (const owner of owners) {
      const prefs = await inbox.prefsFor(owner.userId, "growth");
      // (a) THE IN-APP LEG — the 062 InboxService row.
      if (prefs.inApp) {
        const outcome = await inbox.record({
          category: "growth",
          severity: "info",
          title: campaign.title,
          body: campaign.body,
          dedupeKey: `growth-campaign:${campaign.id}:${owner.userId}`,
          userId: owner.userId,
        });
        if (outcome.inserted) delivered = true;
        if (outcome.inserted || outcome.row !== undefined) covered = true;
      }
      // (b) THE EMAIL LEG — the 041 outbox enqueue (channel
      // IN_APP_EMAIL only; the probe-guarded idempotence).
      if (campaign.channel === "IN_APP_EMAIL" && prefs.email && owner.email !== "") {
        const already = await store.campaignEmailAlreadyEnqueued(tx, campaign.id, owner.email);
        if (!already) {
          const locale: "ar" | "en" = owner.locale === "en" ? "en" : "ar";
          await outbox.enqueue({
            channel: "EMAIL",
            recipient: owner.email,
            locale,
            templateKey: "growth.campaign",
            module: "growth",
            subject: campaign.title[locale],
            body: campaign.body[locale],
            recipientUserId: owner.userId,
            sourceType: "GROWTH_CAMPAIGN",
            sourceId: campaign.id,
          });
          delivered = true;
        }
      }
    }
    return { delivered, covered };
  }

  // -------------------------------------------------------------------------
  // THE SWEEP (the daily lane — the scheduled campaigns activate at
  // their scheduled_at, the ACTIVE campaigns deliver; the job
  // infrastructure registers THIS method, the console's manual acts call
  // the SAME writers — the F-7 one-path law).

  /**
   * THE DELIVERY SWEEP: (1) every SCHEDULED campaign whose scheduled_at
   * has arrived activates (each act its own UoW + the isolation law);
   * (2) every ACTIVE campaign delivers (each campaign's pass isolated —
   * one campaign's failure never kills the lane). Returns the counts.
   */
  async sweep(now: Date = new Date()): Promise<CampaignSweepOutcome> {
    let activated = 0;
    let deliveredCampaigns = 0;
    let failedCampaigns = 0;

    // (1) THE ACTIVATION LANE.
    const due = await withPlatformScope((tx) =>
      store.readDueScheduledCampaigns(tx, now.toISOString()),
    );
    for (const campaign of due) {
      try {
        await this.activate(campaign.id);
        activated += 1;
      } catch (error) {
        failedCampaigns += 1;
        log.warn(
          { err: error, campaign: campaign.id },
          "campaign activation failed at the sweep — the lane continues",
        );
      }
    }

    // (2) THE DELIVERY LANE (the freshly activated campaigns ride it
    // too — readDueScheduledCampaigns returned them, activate landed
    // them ACTIVE, and this read happens AFTER the activation lane).
    const activeCampaigns = await withPlatformScope((tx) =>
      store.listActiveCampaigns(tx),
    );
    for (const campaign of activeCampaigns) {
      try {
        const outcome = await this.deliver(campaign.id, now);
        if (outcome.delivered > 0) deliveredCampaigns += 1;
      } catch (error) {
        failedCampaigns += 1;
        log.warn(
          { err: error, campaign: campaign.id },
          "campaign delivery failed at the sweep — the lane continues",
        );
      }
    }

    if (activated + deliveredCampaigns + failedCampaigns > 0) {
      log.info(
        { action: "growth-campaigns-sweep", activated, deliveredCampaigns, failedCampaigns },
        "campaign sweep complete",
      );
    }
    return { activated, deliveredCampaigns, failedCampaigns };
  }
}

/** The schedule's own floor (a malformed timestamp is the typed
 * authoring refusal, never a guessed default). */
function parseSchedule(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new CampaignContentInvalidError(
      `scheduledAt must be an ISO timestamp ('${value}' does not parse)`,
    );
  }
  return parsed.toISOString();
}
