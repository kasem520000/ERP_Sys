import { Inject, Injectable } from "@nestjs/common";

import { withPlatformScope } from "../../../infra/db/tenant-context";
import { childLogger } from "../../../infra/observability/logger";
import { AuditService } from "../../audit/api/audit";
import {
  ReferralConsoleInvalidError,
  ReferralTenantNotFoundError,
} from "../domain/growth-errors";
import * as store from "../infrastructure/growth.store";
import { ReferralService } from "./referral-service";

/**
 * PHASE-065 (W-281 — T-14, dated 2026-12-18) · THE REFERRALS CONSOLE
 * SERVICE — the W-269 referral engine's own deferred console wave (the
 * referral-service header's own letter «the console routes ride their
 * own console waves»; the growth.referrals.manage key was seeded at
 * 0239 — this wave adds ZERO keys):
 *
 * - `register(limit)` — THE CROSS-TENANT REGISTER READ (D-04): every
 *   code row across the fleet with the referrer tenant's own credit
 *   SUM (the D-07 fold over the append-only reward_credits ledger —
 *   grants positive, applications negative, never a mutated balance
 *   column), through the 0248 SECURITY DEFINER projection
 *   erp.platform_referral_register — NEVER a policy widening on the
 *   tenant-scoped 0236 registers, never an app-level tenant iteration;
 *   the created_at DESC order with the id tiebreak; the limit law
 *   1..100 whole with the 50 default (the 0247 board's own belt: the
 *   seam validates typed first, the function clamps second).
 * - `generate(actorId, input)` — THE GENERATE ACT: the pass-through to
 *   the W-269 service's own generateCode (its platform UoW + the
 *   target tenant's withTenantOnTx lane inside — RLS admits the insert
 *   by construction, the D-04 per-tenant-act reading, which is why
 *   this wave ships NO definer write function), with the console's own
 *   typed floors (the label cap — 0236's varchar(120) mirrored at the
 *   seam; the tenant shape) + THE TENANT PRE-CHECK (the
 *   HealthTenantNotFoundError precedent class: the register never
 *   fabricates a code for a tenant that does not exist, never surfaces
 *   the raw FK violation) + THE AUDITED TRAIL (the platform ledger's
 *   platform.referrals.generated row — the feedback transition
 *   precedent: the write act carries the audit row, the read carries
 *   none, the SLO law).
 */
const log = childLogger({ module: "growth-referrals-console" });

const REGISTER_LIMIT_MAX = 100;
const LABEL_MAX = 120;

const UUID_SHAPE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const REFERRALS_GENERATED_AUDIT_ACTION = "platform.referrals.generated";

/**
 * THE LIMIT LAW (the feedback board's normalizeBoardLimit class): absent
 * → the 50 default; a whole 1..100 passes; everything else is the
 * typed refusal — never a guessed default, never a silent clamp at the
 * seam (the in-function clamp stays the second belt).
 */
export function normalizeRegisterLimit(value: unknown): number {
  const raw = value === undefined || value === null || value === "" ? "50" : value;
  if (typeof raw === "number") {
    if (!Number.isInteger(raw) || raw < 1 || raw > REGISTER_LIMIT_MAX) {
      throw new ReferralConsoleInvalidError(
        `limit must be a whole number 1–${REGISTER_LIMIT_MAX}`,
      );
    }
    return raw;
  }
  if (typeof raw !== "string" || !/^[0-9]{1,3}$/.test(raw)) {
    throw new ReferralConsoleInvalidError(
      `limit must be a whole number 1–${REGISTER_LIMIT_MAX}`,
    );
  }
  const parsed = Number.parseInt(raw, 10);
  if (parsed < 1 || parsed > REGISTER_LIMIT_MAX) {
    throw new ReferralConsoleInvalidError(
      `limit must be a whole number 1–${REGISTER_LIMIT_MAX}`,
    );
  }
  return parsed;
}

@Injectable()
export class ReferralConsoleService {
  constructor(
    @Inject(ReferralService) private readonly referrals: ReferralService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  /**
   * THE CONSOLE REGISTER READ — the cross-tenant board through the 0248
   * definer projection (the platform UoW inside the store call: the
   * function's in-body platform-scope guard reads the caller's GUC).
   */
  async register(
    limit: unknown,
  ): Promise<readonly store.PlatformReferralRegisterRow[]> {
    return store.platformReferralRegister(normalizeRegisterLimit(limit));
  }

  /**
   * THE GENERATE ACT — the console's typed floors, the tenant
   * pre-check, then the pass-through to the W-269 service act (its own
   * platform UoW with the target tenant's lane inside), then the
   * audited trail on the platform ledger.
   */
  async generate(
    actorId: string | null,
    input: {
      tenantId: unknown;
      label?: unknown;
      maxRedemptions?: unknown;
    },
  ): Promise<store.ReferralCodeRow> {
    const tenantId = typeof input.tenantId === "string" ? input.tenantId : undefined;
    if (tenantId === undefined || !UUID_SHAPE.test(tenantId)) {
      throw new ReferralConsoleInvalidError(
        "tenantId must be a well-formed tenant uuid",
      );
    }
    let label: string | null = null;
    if (input.label !== undefined && input.label !== null) {
      if (typeof input.label !== "string") {
        throw new ReferralConsoleInvalidError("label must be a string when present");
      }
      label = input.label.trim() === "" ? null : input.label;
    }
    if (label !== null && label.length > LABEL_MAX) {
      // 0236's varchar(120) floor mirrored at the seam (the belt +
      // braces law: the typed refusal here, the register's own CHECK
      // as the final floor).
      throw new ReferralConsoleInvalidError(`label must be at most ${LABEL_MAX} chars`);
    }
    // THE TENANT PRE-CHECK (the honest typed not-found — never the raw
    // FK violation the insert would surface for a tenant that does not
    // exist; the health recompute's own precedent).
    const exists = await withPlatformScope((tx) => store.platformTenantExists(tx, tenantId));
    if (!exists) {
      throw new ReferralTenantNotFoundError(tenantId);
    }
    // THE PASS-THROUGH: the W-269 act owns its own platform UoW + the
    // target tenant's withTenantOnTx lane (RLS admits the insert by
    // construction — no definer write, disclosed at the 0248 slot) +
    // its own typed max-redemptions floor.
    const row = await this.referrals.generateCode({
      tenantId,
      label,
      maxRedemptions: input.maxRedemptions as number | null | undefined,
    });
    // THE AUDITED TRAIL (the feedback transition's own class — the
    // write act carries the platform-ledger row; the read never does).
    await withPlatformScope(() =>
      this.audit.recordPlatform({
        action: REFERRALS_GENERATED_AUDIT_ACTION,
        entityType: "referral_code",
        entityId: row.id,
        actorId: actorId ?? undefined,
        after: {
          code: row.code,
          tenantId: row.tenantId,
          maxRedemptions: row.maxRedemptions,
          label: row.label,
        },
      }),
    );
    log.info(
      { tenant_id: row.tenantId, code: row.code, actor: actorId ?? "system" },
      "referral code generated (console)",
    );
    return row;
  }
}
