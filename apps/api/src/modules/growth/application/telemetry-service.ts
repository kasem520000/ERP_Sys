/**
 * PHASE-065 (W-272 — T-05, D-11 THE TELEMETRY PRIVACY LAW): the usage
 * telemetry emit service — THE EMIT ACT over the append-only usage_events
 * register (the closed event vocabulary + dimension columns ONLY; NO
 * payload column exists by construction, and this service has no payload
 * member to write even if it wanted to — the law is structural).
 *
 * THE THREE ACTS, in their lawful order:
 *
 * 1. `record({tenantId, eventKey, module, entityType, featureKey, locale,
 *    planKey})` — THE EMIT ACT:
 *    (a) THE OPT-OUT FLOOR FIRST — growth_settings.telemetry_opt_out read
 *        through a per-process tenant cache (TTL 60 s — the honest
 *        staleness bound: this process's own settings WRITE invalidates
 *        its entry immediately, so the tenant's own flip takes effect
 *        here at once; a foreign process's flip lands within the TTL;
 *        every other process holds its own cache). An opted-out tenant
 *        produces ZERO rows — the emit drops BEFORE any write, and the
 *        throttle is never even consulted.
 *    (b) THE THROTTLE — the per-(tenant, eventKey, dims-digest) 15-MINUTE
 *        window (an in-memory Map<string, timestamp>, the RateLimiter
 *        class shape: deliberately cheap, per-process by design — the
 *        PHASE-003 substrate note, NOT a DB write on the hot path). A
 *        module.activity burst writes ONE row per window; the window is
 *        consumed at ADMISSION (before the insert) — a failed insert
 *        honestly loses that window (advisory telemetry, never a
 *        retry-storm source).
 *    (c) THE INSERT — append-only, on the service's OWN withTenant unit
 *        of work (fire-and-forget safe: the write never rides the
 *        caller's transaction, so a caller rollback never eats a usage
 *        fact and the emit never extends a request's transaction).
 *
 *    The vocabulary is THE DB CHECK (0237): the service validates against
 *    the SAME closed set BEFORE the insert — the typed
 *    TelemetryEventKeyError for an unknown key (belt + braces, the
 *    closed-vocabulary law). The dims are closed sets owned by the EMIT
 *    POINTS (the interceptor's frozen route-family→module map; the
 *    reporting registry's DataSourceModule vocabulary; the feature
 *    catalog's flag keys) — the service passes them through, never
 *    fabricates them.
 *
 * 2. `settings()` — the tenant's own telemetry floor view (the ambient
 *    tenant UoW — the controller plane rides TenantContextInterceptor's
 *    withTenant): the opt-out state + the bilingual description of
 *    EXACTLY what is collected (the closed vocabulary + the dims, no
 *    payload ever — the trust-center mirror, D-17's content-as-code).
 *
 * 3. `setOptOut(tenantId, optOut, actor)` — THE TENANT'S OWN FLOOR ACT
 *    (an owner-surface act): ONE upserted growth_settings row per tenant
 *    (default telemetry_opt_out FALSE — telemetry ON), the process-wide
 *    opt-out cache invalidated for the tenant IMMEDIATELY, and the write
 *    AUDITED through the existing trail (the ai-settings precedent's
 *    standing law: every settings write audited — action
 *    `growth.telemetry.opt_out`, before/after, the attested actor).
 *
 * THE EMIT-POINT BINDINGS (this wave's arms, disclosed here as the
 * service's own contract):
 * - THE SESSION INTERCEPTOR (module.activity) — the Nest interceptor at
 *   modules/growth/infrastructure/telemetry-session.interceptor.ts,
 *   globally mounted as APP_INTERCEPTOR through GrowthModule's providers
 *   (the smallest diff — the repo's single existing interceptor mount is
 *   the APP_INTERCEPTOR row in app.module; registering in the family
 *   module keeps app.module untouched and the interceptor's dependency
 *   local). The interceptor is ORDER-INDEPENDENT by construction: record
 *   opens its OWN tenant UoW, so it neither depends on nor extends
 *   TenantContextInterceptor's transaction.
 * - THE REPORT-RUN ARM (report.run) — bound at the reporting engine's
 *   single run-request choke point (RunService.run, after the parameter
 *   validation, before the cache lookup — every accepted run passes it
 *   exactly once; the pg-boss worker path is the continuation of a run
 *   that already passed). The arm binds THIS module's TELEMETRY_EMITTER
 *   singleton (the quota-seams precedent: the emit seam outside the Nest
 *   plane is a plain module import, never a DI edge — reporting imports
 *   growth one-way; growth never imports reporting).
 * - THE ENTITY-CREATED ARM (entity.created) — DEFERRED, DISCLOSED: no
 *   single honest choke point exists for core-entity creates (every
 *   module's service owns its own writes and audits with heterogeneous
 *   action names — binding the audit trail's action strings would be a
 *   fabrication-prone parse, and no shared write-path helper exists). The
 *   arm rides the W-273/W-276 windows where its consumers live (the
 *   health-scoring + campaigns surfaces' own emit points); the service +
 *   the store + the vocabulary member are ready for it now.
 * - `planKey` is OMITTED at both live arms (disclosed): the session plane
 *   does not carry the plan key cheaply (the subscription projection is
 *   keyed by plan ID and only lazily fetched on state-changing routes),
 *   and the column is nullable by design for exactly this case.
 */
import { Injectable } from "@nestjs/common";

import type { AuditEventInput } from "../../audit/application/audit.service";
import { requireTenantContext, withTenant } from "../../../infra/db/tenant-context";
import { childLogger } from "../../../infra/observability/logger";
import * as store from "../infrastructure/growth.store";
import { TelemetryEventKeyError } from "../domain/growth-errors";
import {
  TELEMETRY_OPT_OUT_CACHE_TTL_MS,
  TELEMETRY_THROTTLE_WINDOW_MS,
} from "./growth-config";

const log = childLogger({ module: "growth-telemetry" });

/**
 * THE CLOSED EVENT VOCABULARY (0237's CHECK constraint, mirrored at the
 * service — belt + braces; the DB constraint is the final floor). The
 * vocabulary's growth is its own dated migration, never a code edit
 * alone.
 */
export const TELEMETRY_EVENT_KEYS = [
  "module.activity",
  "report.run",
  "entity.created",
  "feature.adopted",
] as const;

export type TelemetryEventKey = (typeof TELEMETRY_EVENT_KEYS)[number];

const EVENT_KEY_SET: ReadonlySet<string> = new Set(TELEMETRY_EVENT_KEYS);

/** The injectable window clock (the RateLimiter's Clock shape, local and
 * minimal — the throttle's OWN axis; the opt-out cache below rides the
 * wall clock, disclosed at its own declaration). */
export interface TelemetryClock {
  now(): Date;
}

const systemTelemetryClock: TelemetryClock = { now: () => new Date() };

/** The settings write's audit port (the existing trail — never a second
 * audit engine; the GrowthModule factory injects the real AuditService). */
export type TelemetryAuditPort = {
  record(event: AuditEventInput): Promise<void>;
};

/** The emit act's input: the tenant + the vocabulary member + the closed
 * dims (nullable by design; NO payload member — there is no payload
 * column to write, structurally). */
export interface TelemetryEmitInput {
  tenantId: string;
  eventKey: string;
  module: string | null;
  entityType: string | null;
  featureKey: string | null;
  /** The request plane's locale (normalized: trimmed, lower-cased, capped
   * at the column's 8-char width). */
  locale: string | null;
  planKey: string | null;
}

/** The emit act's non-throwing verdict (the emit is ADVISORY by law —
 * the outcome tells the caller whether a row landed, never throws at
 * the caller's request plane). */
export interface TelemetryEmitOutcome {
  readonly emitted: boolean;
  readonly reason?: "opted-out" | "throttled";
}

/** The tenant's own telemetry floor view — the trust-center mirror: the
 * state + EXACTLY what is collected, nothing else (D-11's public letter
 * as code — the same content W-277's trust page renders). */
export interface TelemetrySettingsView {
  telemetryOptOut: boolean;
  collected: {
    /** The closed event-key vocabulary, verbatim. */
    eventKeys: readonly TelemetryEventKey[];
    /** The five dimension columns — the ONLY shape an event carries. */
    dimensions: readonly string[];
    /** "none" — there is no payload column AT ALL (structural, proven
     * by the payload-inspection spec: the column set is introspected). */
    payload: "none";
    /** The per-(tenant, key, dims) write window — one row per window. */
    throttleWindowMinutes: number;
    description: { readonly en: string; readonly ar: string };
  };
}

const TELEMETRY_DIMENSIONS = [
  "module",
  "entityType",
  "featureKey",
  "locale",
  "planKey",
] as const;

function telemetrySettingsView(telemetryOptOut: boolean): TelemetrySettingsView {
  return {
    telemetryOptOut,
    collected: {
      eventKeys: [...TELEMETRY_EVENT_KEYS],
      dimensions: [...TELEMETRY_DIMENSIONS],
      payload: "none",
      throttleWindowMinutes: TELEMETRY_THROTTLE_WINDOW_MS / 60_000,
      description: {
        en:
          "Product telemetry records only which module was used, which report was run, and when, in which locale and plan — as closed-vocabulary event keys with a small fixed set of dimension columns. No record payloads, no document content, no user content, and no free-text column exists at all (the table structure itself enforces this). Each event shape is recorded at most once per 15-minute window per tenant. Opting out stops every telemetry row for this tenant.",
        ar:
          "يجمع قياس الاستخدام فقط أي وحدة استُخدمت وأي تقرير شُغِّل ومتى وبأي لغة وأي خطة — بمفاتيح أحداث من مفردات مغلقة مع مجموعة صغيرة ثابتة من أعمدة الأبعاد. لا حمولات سجلات ولا محتوى مستندات ولا محتوى مستخدم ولا أي عمود نص حر إطلاقاً (بنية الجدول نفسها تفرض ذلك). يُسجَّل كل شكل حدث مرة واحدة على الأكثر لكل نافذة ١٥ دقيقة لكل مستأجر. إيقاف القياس يمنع كل صفوف القياس لهذا المستأجر.",
      },
    },
  };
}

// ---------------------------------------------------------------------------
// The process-wide opt-out cache (shared by EVERY service instance — the
// settings write invalidates the tenant's entry process-wide, so the
// flip is immediate for the interceptor's instance, the report-run seam's
// singleton, and any spec-constructed instance alike). The TTL axis is
// the WALL clock (Date.now) — the injected TelemetryClock governs the
// throttle window only, so a spec's manual window clock cannot fake the
// staleness bound.
// ---------------------------------------------------------------------------

interface OptOutCacheEntry {
  optOut: boolean;
  readAt: number;
}

const optOutCache = new Map<string, OptOutCacheEntry>();

/**
 * @internal TEST-ONLY: zero the shared opt-out cache (the RateLimiter
 * resetAll / __resetRegistrationLimitersForTests class — the DB suite
 * runs sequentially in ONE process with isolate:false, so specs sharing
 * the module state reset it around their files). Never called outside
 * the test harness.
 */
export function __resetTelemetryStateForTests(): void {
  optOutCache.clear();
}

/** Normalizes the locale dim (trimmed, lower-cased, capped at the
 * column's 8-char width — 'ar'/'en' pass verbatim; an empty value is
 * the honest NULL, never a fabricated locale). */
function normalizeLocale(locale: string | null | undefined): string | null {
  if (typeof locale !== "string") return null;
  const trimmed = locale.trim().toLowerCase();
  return trimmed === "" ? null : trimmed.slice(0, 8);
}

/** The throttle key's dims digest: the five dims joined, NULL as the
 * empty member (the digest's own shape — a different dim combination is
 * a DIFFERENT window by construction). */
function dimsDigest(input: TelemetryEmitInput): string {
  return [input.module, input.entityType, input.featureKey, input.locale, input.planKey]
    .map((dim) => dim ?? "")
    .join("|");
}

@Injectable()
export class TelemetryService {
  /**
   * The per-instance throttle windows (Map<string, admitted-at>, the
   * RateLimiter's Map shape). Per-instance by design + disclosed: the
   * live emit arms' event keys are DISJOINT (the session interceptor
   * emits module.activity on the Nest instance; the report-run seam emits
   * report.run on the TELEMETRY_EMITTER singleton below), so separate
   * maps are correct by construction — each arm throttles its own key
   * space, and a spec's instance is its own clean room.
   */
  private readonly throttle = new Map<string, number>();

  constructor(
    /** The settings write's audit port (undefined on the emit-only
     * singleton — setOptOut fails closed there, never silently
     * unaudited). */
    private readonly audit?: TelemetryAuditPort,
    /** The throttle window's clock (the window-boundary specs' injected
     * axis). */
    private readonly clock: TelemetryClock = systemTelemetryClock,
  ) {}

  // -------------------------------------------------------------------------
  // THE EMIT ACT (the three-law order: the floor, the throttle, the insert).

  async record(input: TelemetryEmitInput): Promise<TelemetryEmitOutcome> {
    // THE VOCABULARY (0237's CHECK mirrored — the typed refusal BEFORE any
    // store touch; the DB constraint stays the final guard).
    if (!EVENT_KEY_SET.has(input.eventKey)) {
      throw new TelemetryEventKeyError(input.eventKey);
    }
    // (a) THE OPT-OUT FLOOR — FIRST (an opted-out tenant produces ZERO
    // rows: the drop happens before the throttle is even consulted).
    const optOut = await this.resolveOptOut(input.tenantId);
    if (optOut) {
      return { emitted: false, reason: "opted-out" };
    }
    // (b) THE THROTTLE — the per-(tenant, eventKey, dims-digest) window.
    // The window is consumed at ADMISSION: a burst admits exactly ONE
    // emit, and a failed insert honestly loses the window (advisory
    // telemetry — never a retry storm).
    const key = `${input.tenantId}|${input.eventKey}|${dimsDigest(input)}`;
    const now = this.clock.now().getTime();
    const admittedAt = this.throttle.get(key);
    if (admittedAt !== undefined && now - admittedAt < TELEMETRY_THROTTLE_WINDOW_MS) {
      return { emitted: false, reason: "throttled" };
    }
    this.throttle.set(key, now);
    this.pruneThrottle(now);
    // (c) THE INSERT — append-only, on the service's OWN unit of work
    // (fire-and-forget safe: never the caller's transaction).
    await withTenant(input.tenantId, () =>
      store.insertUsageEvent({
        eventKey: input.eventKey,
        module: input.module,
        entityType: input.entityType,
        featureKey: input.featureKey,
        locale: normalizeLocale(input.locale),
        planKey: input.planKey,
      }),
    );
    log.debug(
      { tenant_id: input.tenantId, event_key: input.eventKey, module: input.module },
      "usage event emitted",
    );
    return { emitted: true };
  }

  // -------------------------------------------------------------------------
  // The tenant's own telemetry floor (the controller plane — the ambient
  // tenant UoW the TenantContextInterceptor establishes).

  /** The opt-out state + EXACTLY what is collected (the trust mirror). */
  async settings(): Promise<TelemetrySettingsView> {
    const row = await store.findGrowthSettings();
    return telemetrySettingsView(row?.telemetryOptOut ?? false);
  }

  /** THE TENANT'S OWN FLOOR ACT: the upsert + the process-wide cache
   * invalidation + the AUDITED write (the ai-settings law). */
  async setOptOut(input: {
    tenantId: string;
    optOut: boolean;
    actor: string;
  }): Promise<TelemetrySettingsView> {
    if (this.audit === undefined) {
      // Fail closed: the emit-only singleton never writes settings
      // (an unaudited settings write is a law violation, never a
      // silent path).
      throw new Error(
        "telemetry settings writes require the audited service instance (the Nest provider)",
      );
    }
    const ambient = requireTenantContext();
    if (ambient.tenantId !== input.tenantId) {
      throw new Error(
        "telemetry settings writes require the caller's own tenant scope (the active-tenant floor)",
      );
    }
    const before = await store.findGrowthSettings();
    const row = await store.upsertGrowthSettings(input.optOut);
    // The flip is IMMEDIATE for this process (every emit arm reads the
    // same shared cache below).
    optOutCache.delete(input.tenantId);
    await this.audit.record({
      action: "growth.telemetry.opt_out",
      entityType: "growth_settings",
      entityId: row.id,
      actorId: input.actor,
      before: { telemetryOptOut: before?.telemetryOptOut ?? false },
      after: { telemetryOptOut: input.optOut },
    });
    log.info(
      { tenant_id: input.tenantId, actor: input.actor, opt_out: input.optOut },
      "telemetry opt-out set",
    );
    return telemetrySettingsView(row.telemetryOptOut);
  }

  // -------------------------------------------------------------------------
  // The opt-out floor's shared cache (every instance reads/writes the same
  // Map; the TTL axis is the wall clock, disclosed at the cache's own
  // declaration).

  private async resolveOptOut(tenantId: string): Promise<boolean> {
    const now = Date.now();
    const cached = optOutCache.get(tenantId);
    if (cached !== undefined && now - cached.readAt < TELEMETRY_OPT_OUT_CACHE_TTL_MS) {
      return cached.optOut;
    }
    const row = await withTenant(tenantId, () => store.findGrowthSettings());
    const optOut = row?.telemetryOptOut ?? false;
    optOutCache.set(tenantId, { optOut, readAt: now });
    return optOut;
  }

  /** Opportunistic hygiene: drop expired windows when the map grows past
   * the bound (the throttle keys are bounded by tenants × keys × dims;
   * the sweep keeps a long-lived process's map honest without a timer). */
  private pruneThrottle(now: number): void {
    if (this.throttle.size < 4096) return;
    for (const [key, admittedAt] of this.throttle) {
      if (now - admittedAt >= TELEMETRY_THROTTLE_WINDOW_MS) {
        this.throttle.delete(key);
      }
    }
  }
}

/**
 * THE PROCESS-WIDE EMIT SINGLETON for the arms outside the Nest plane
 * (the quota-seams precedent: a plain module-level instance bound by a
 * direct import — the report-run seam in the reporting engine's run
 * path). Emit-only by construction: record() needs no dependencies, and
 * the settings acts fail closed on it (no audit port). The opt-out
 * cache it reads is the SAME shared Map the Nest instance reads.
 */
export const TELEMETRY_EMITTER = new TelemetryService();
