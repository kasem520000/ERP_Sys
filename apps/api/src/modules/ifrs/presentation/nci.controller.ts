/**
 * PHASE-067 (W-310 — T-09, CR-43, L2-16/IFRS 10/IFRS 3) — THE NCI
 * ROUTES (the hyperinflation/actuarial controller precedents — the
 * family's own plane):
 *
 * - POST /api/v1/ifrs/nci/group-entities/:id/formalize — **THE
 *   OWNERSHIP FORMALIZATION ACT** (the three 0264 §3 additive columns:
 *   the NCI percentage + the D-05 ownership evidence citation + the
 *   formalization date; **THE DR-006 COMPLEMENT LAW** — the NCI is the
 *   register's own ownership's exact complement; **THE
 *   PARTIAL-GOODWILL CONSISTENCY GATE** — the acquiree of a COMPLETED
 *   PARTIAL-arm combination never formalizes a drifted NCI)
 * - POST /api/v1/ifrs/nci/group-entities/:id/revoke — the honest return
 *   to the not-yet-formalized NULL state (never a fabricated zero; the
 *   no-op refusal when nothing is formalized)
 * - GET  /api/v1/ifrs/nci/group-entities — **THE OWNERSHIP BOARD** (the
 *   per-entity ownership list with its evidence — the 034 machinery's
 *   OWN group register read through the ownership plane)
 * - GET  /api/v1/ifrs/nci/group-entities/:id — the single register row
 *   read
 * - GET  /api/v1/ifrs/nci/groups/:groupId/periods/:fiscalPeriodId/
 *   consolidated-split — **THE NCI SHARE OF PROFIT AND EQUITY** (the
 *   consolidated statements' ownership split computed read-only over
 *   the 034 machinery's OWN folds — the latest COMPLETED run's
 *   immutable snapshot; ADDITIVE-ONLY presentation, never a second
 *   fold)
 * - GET  /api/v1/ifrs/nci/goodwill-consistency — **THE PARTIAL-GOODWILL
 *   CONSISTENCY BOARD** (the read-only probe: every COMPLETED
 *   PARTIAL-election combination re-derived through the W-304 pure
 *   fold + the 066 register's own gross + the formalized ownership —
 *   the verdicts listed, never fabricated)
 *
 * THE GATES: every route rides the 0265-seeded family flag ifrs.ownership
 * (the ownership family's closed-catalog flag — ENTERPRISE, consumed
 * never re-registered) + the 0265-seeded key ifrs.nci.manage (matrix
 * §3.43: OWNER + ACCOUNTANT — the D-12 tenant-plane accountant-work
 * law; the matrix binds the ownership register + the NCI split
 * presentation + the partial-goodwill consistency probe to this key).
 * Foreign/unknown ids are 404-shaped (A7 — RLS makes them
 * indistinguishable).
 *
 * ROUTE_PERMISSIONS 1,957 → 1,963 (+6 — this wave's family, the dated
 * note at the rows; the standing pin sites re-anchored in the SAME
 * increment).
 */
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { envelope } from "../../../infra/http/envelope";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { UnauthenticatedError } from "../../identity/api/identity";
import { IFRS_OWNERSHIP_FEATURE_FLAG } from "./combination.controller";
import { NciService } from "../application/nci-service";

/** The 0265-seeded family key (matrix §3.43; CONSUMED never re-registered —
 * the drift 503 stays). */
export const IFRS_NCI_MANAGE_KEY = "ifrs.nci.manage";

function requireTenantIdentity(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

const UUID = z.string().uuid();

/** The formalization act's wire shape (the loose form — the service
 * floor holds the real validation incl. **THE D-05 OWNERSHIP EVIDENCE
 * LAW** + the percentage band + the DR-006 complement law + the
 * partial-goodwill consistency gate). */
const formalizeSchema = z.object({
  nciPercentage: z.string().min(1).max(20),
  ownershipEvidence: z.string().min(1).max(2_000),
  ownershipFormalizedAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "an ISO date (YYYY-MM-DD)")
    .nullable()
    .optional(),
});

@Controller("api/v1/ifrs/nci")
export class NciController {
  constructor(@Inject(NciService) private readonly nci: NciService) {}

  /** **THE OWNERSHIP FORMALIZATION ACT** — the three 0264 §3 additive
   * columns: the NCI percentage + the D-05 ownership evidence citation +
   * the formalization date (the DR-006 complement law + the
   * partial-goodwill consistency gate at the service floor — the typed
   * refusals carry ZERO residue). */
  @Post("group-entities/:id/formalize")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_NCI_MANAGE_KEY)
  async formalizeOwnership(
    @Req() request: Request,
    @Param("id") entityId: unknown,
    @Body() body: unknown,
  ) {
    const identity = requireTenantIdentity(request);
    return envelope(
      await this.nci.formalizeOwnership(
        UUID.parse(entityId),
        formalizeSchema.parse(body),
        identity.userId,
      ),
    );
  }

  /** **THE REVOKE ACT** — the honest return to the not-yet-formalized
   * NULL state (the three columns back to NULL — never a fabricated
   * zero). */
  @Post("group-entities/:id/revoke")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_NCI_MANAGE_KEY)
  async revokeOwnership(@Req() request: Request, @Param("id") entityId: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.nci.revokeOwnership(UUID.parse(entityId), identity.userId));
  }

  /** **THE OWNERSHIP BOARD** — the per-entity ownership list with its
   * evidence (the 034 machinery's OWN group register read through the
   * ownership plane; the board NEVER writes). */
  @Get("group-entities")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_NCI_MANAGE_KEY)
  async ownershipBoard() {
    return envelope(await this.nci.ownershipBoard());
  }

  /** The single register row read (A7: unknown and foreign render
   * identically under RLS). */
  @Get("group-entities/:id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_NCI_MANAGE_KEY)
  async ownershipRow(@Param("id") entityId: unknown) {
    return envelope(await this.nci.ownershipRow(UUID.parse(entityId)));
  }

  /** **THE NCI SHARE OF PROFIT AND EQUITY** — the consolidated
   * statements' ownership split computed read-only over the 034
   * machinery's OWN folds (the latest COMPLETED run's immutable
   * snapshot — the same reading the standing statement contracts ride;
   * ADDITIVE-ONLY presentation). */
  @Get("groups/:groupId/periods/:fiscalPeriodId/consolidated-split")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_NCI_MANAGE_KEY)
  async consolidatedSplit(
    @Param("groupId") groupId: unknown,
    @Param("fiscalPeriodId") fiscalPeriodId: unknown,
  ) {
    return envelope(
      await this.nci.consolidatedSplit(UUID.parse(groupId), UUID.parse(fiscalPeriodId)),
    );
  }

  /** **THE PARTIAL-GOODWILL CONSISTENCY BOARD** — the read-only probe
   * (every COMPLETED PARTIAL-election combination re-derived through
   * the W-304 pure fold + the 066 register's own gross + the formalized
   * ownership; the verdicts listed, never fabricated). */
  @Get("goodwill-consistency")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_NCI_MANAGE_KEY)
  async goodwillConsistencyBoard() {
    return envelope(await this.nci.goodwillConsistencyBoard());
  }
}
