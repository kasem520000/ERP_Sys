import { Inject, Injectable } from "@nestjs/common";

import { Decimal } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import { SelfApprovalBlockedError } from "../../accounting/domain/accounting-errors";
import * as custodyStore from "../infrastructure/custody.store";
import * as store from "../infrastructure/spend.store";
import {
  SpendRateUnresolvedError,
  TravelRequestInputInvalidError,
  TravelRequestNotFoundError,
  TravelRequestStateError,
} from "../domain/treasury-errors";
import { moneyMultiply, requirePositiveAmount } from "./document-support";

/** The trip's calendar days (inclusive) — exact integer arithmetic over
 * UTC midnights (never a float rounding: ADR-0009 governs money, and the
 * day count stays pure-integer here by construction). */
function calendarDaysInclusive(from: string, to: string): number {
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  return (Date.UTC(ty!, tm! - 1, td!) - Date.UTC(fy!, fm! - 1, fd!)) / 86_400_000 + 1;
}

/**
 * PHASE-053 (W-61 — T-11 + items 13–15, D-13): THE EMPLOYEE-SPEND SERVICE
 * — the travel requests + the per-diem/mileage rate registers + the
 * per-diem settlement reconciliation:
 *
 * - THE BR-023 BRIDGED LIFECYCLE (the 052 bridge's compatibility law):
 *   travel_request is NOT a trigger-registry member (the phase doc's own
 *   letter), so the approval POLICY gates — the `approval_policies` read
 *   on doc_type 'travel_request': a 'none' policy approves at submit; any
 *   other mode (or NO policy row at all — the fail-closed default) routes
 *   through PENDING_APPROVAL with the SoD-guarded approve/reject acts.
 *
 * - THE RATE REGISTERS (BR-055's own law): destination × grade × day rates
 *   and the per-kilometre register — TENANT DATA with MANDATORY documented
 *   sources; an unresolvable rate is the typed SPEND_RATE_UNRESOLVED
 *   refusal, never a fabricated one; audited configuration (the upsert
 *   maintains, effective dating deactivates, never deletion).
 *
 * - THE SETTLEMENT RECONCILIATION READ (the 038 pattern's own variance
 *   law): advance ↔ claims ↔ entitlement — the claims linked through the
 *   0145 travel_request_id join (the POSTED face separate from the
 *   in-flight faces, never silently merged); the entitlement = the trip's
 *   calendar days (return − departure + 1, inclusive) × the resolved
 *   policy rate at the departure date — the grade caller-declared (the
 *   employees registry carries no grade, never invented); the variance:
 *   the unspent advance (the refund due from the employee) and the claims
 *   beyond the advance (the additional payout through the normal expense
 *   path). Same-currency reconciliation only (the cross-currency a
 *   declared future composition — the typed refusal, never fabricated).
 *
 * - THE COMPLETION GATE: a request never completes over an open advance —
 *   the linked custody must be SETTLED (or none linked at all).
 *
 * Ledger-free by design (red line §6.3): the registers GATE and RECORD;
 * the claims engine posts.
 */
@Injectable()
export class SpendService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  // -- the travel requests (L1-07 — the BR-023 bridged path) ------------------

  async listTravel(filter: { employeeId?: string; status?: string }) {
    return store.listTravelRequests(filter);
  }

  async getTravel(id: string): Promise<store.TravelRequestRow> {
    const row = await store.findTravelRequestById(id);
    if (row === undefined) throw new TravelRequestNotFoundError(id);
    return row;
  }

  async createTravel(
    actorId: string | null,
    input: {
      requestNo: string;
      employeeId: string;
      destination: string;
      destinationCountry: string | null;
      purpose: string;
      departureDate: string;
      returnDate: string;
      estimatedAmount: string | null;
      estimatedCurrency: string | null;
      note: string | null;
    },
  ): Promise<store.TravelRequestRow> {
    if (!/^[A-Za-z0-9_.:/-]{1,60}$/.test(input.requestNo)) {
      throw new TravelRequestInputInvalidError(
        `requestNo must match [A-Za-z0-9_.:/-]{1,60} (got ${input.requestNo})`,
      );
    }
    if (input.destination.trim().length < 1 || input.destination.length > 200) {
      throw new TravelRequestInputInvalidError("destination is 1–200 characters");
    }
    if (input.purpose.trim().length < 1 || input.purpose.length > 500) {
      throw new TravelRequestInputInvalidError("purpose is 1–500 characters");
    }
    for (const date of [input.departureDate, input.returnDate]) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        throw new TravelRequestInputInvalidError(`dates must be ISO: ${date}`);
      }
    }
    if (input.returnDate < input.departureDate) {
      throw new TravelRequestInputInvalidError(
        `returnDate ${input.returnDate} precedes departureDate ${input.departureDate} (the window law)`,
      );
    }
    if ((input.estimatedAmount === null) !== (input.estimatedCurrency === null)) {
      throw new TravelRequestInputInvalidError(
        "the estimate pair is both-or-neither (estimatedAmount ⇔ estimatedCurrency)",
      );
    }
    if (input.estimatedAmount !== null) {
      requirePositiveAmount(input.estimatedAmount, "estimated amount");
    }
    if (input.destinationCountry !== null && !/^[A-Z]{2}$/.test(input.destinationCountry)) {
      throw new TravelRequestInputInvalidError(
        `destinationCountry must be ISO-2 uppercase: ${input.destinationCountry}`,
      );
    }
    const employee = await store.findEmployeeById(input.employeeId);
    if (employee === undefined) {
      throw new TravelRequestInputInvalidError(
        `employee ${input.employeeId} does not exist in this tenant`,
      );
    }
    const created = await store.insertTravelRequest({
      requestNo: input.requestNo,
      employeeId: input.employeeId,
      destination: input.destination,
      destinationCountry: input.destinationCountry,
      purpose: input.purpose,
      departureDate: input.departureDate,
      returnDate: input.returnDate,
      estimatedAmount: input.estimatedAmount,
      estimatedCurrency: input.estimatedCurrency,
      note: input.note,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "treasury.travel_request_created",
      entityType: "travel_request",
      entityId: created.id,
      actorId: actorId ?? undefined,
      after: {
        requestNo: created.requestNo,
        destination: created.destination,
        window: `${created.departureDate}..${created.returnDate}`,
        estimatedAmount: created.estimatedAmount,
      },
    });
    return created;
  }

  /** THE BR-023 BRIDGED SUBMIT: the approval-policy machinery gates when NO
   * chain exists (travel_request is not a trigger-registry member — the
   * phase doc's own letter; the 052 bridge's compatibility law). */
  async submitTravel(actorId: string | null, id: string): Promise<store.TravelRequestRow> {
    const row = await this.getTravel(id);
    if (row.status !== "DRAFT") {
      throw new TravelRequestStateError({
        requestId: id,
        reason: `travel request ${row.requestNo} is ${row.status} — only DRAFT requests submit`,
      });
    }
    const policy = await store.findApprovalPolicy("travel_request");
    const next = policy?.mode === "none" ? "APPROVED" : "PENDING_APPROVAL";
    const updated = await store.updateTravelRequestStatus({
      id,
      status: next,
      actorId,
    });
    await this.audit.record({
      action: "treasury.travel_request_submitted",
      entityType: "travel_request",
      entityId: id,
      actorId: actorId ?? undefined,
      after: {
        status: next,
        policyMode: policy?.mode ?? "(no policy — the fail-closed single-approver default)",
      },
    });
    return updated!;
  }

  async approveTravel(actorId: string | null, id: string): Promise<store.TravelRequestRow> {
    const row = await this.getTravel(id);
    if (row.status !== "PENDING_APPROVAL") {
      throw new TravelRequestStateError({
        requestId: id,
        reason: `travel request ${row.requestNo} is ${row.status} — only PENDING_APPROVAL requests approve`,
      });
    }
    if (row.createdBy !== null && row.createdBy === actorId) {
      throw new SelfApprovalBlockedError();
    }
    const updated = await store.updateTravelRequestStatus({ id, status: "APPROVED", actorId });
    await this.audit.record({
      action: "treasury.travel_request_approved",
      entityType: "travel_request",
      entityId: id,
      actorId: actorId ?? undefined,
    });
    return updated!;
  }

  async rejectTravel(
    actorId: string | null,
    id: string,
    reason: string,
  ): Promise<store.TravelRequestRow> {
    const row = await this.getTravel(id);
    if (row.status !== "PENDING_APPROVAL") {
      throw new TravelRequestStateError({
        requestId: id,
        reason: `travel request ${row.requestNo} is ${row.status} — only PENDING_APPROVAL requests reject`,
      });
    }
    if (reason.trim().length === 0) {
      throw new TravelRequestInputInvalidError("a rejection reason is required");
    }
    const updated = await store.updateTravelRequestStatus({ id, status: "REJECTED", actorId });
    await this.audit.record({
      action: "treasury.travel_request_rejected",
      entityType: "travel_request",
      entityId: id,
      actorId: actorId ?? undefined,
      after: { reason },
    });
    return updated!;
  }

  async cancelTravel(
    actorId: string | null,
    id: string,
    reason: string,
  ): Promise<store.TravelRequestRow> {
    const row = await this.getTravel(id);
    if (row.status === "COMPLETED" || row.status === "CANCELLED" || row.status === "REJECTED") {
      throw new TravelRequestStateError({
        requestId: id,
        reason: `travel request ${row.requestNo} is ${row.status} — a terminal state never cancels`,
      });
    }
    if (row.advanceCustodyId !== null) {
      throw new TravelRequestStateError({
        requestId: id,
        reason: `travel request ${row.requestNo} carries its advance — the custody's own lifecycle owns the unwind (never a request-side cancel)`,
      });
    }
    if (reason.trim().length === 0) {
      throw new TravelRequestInputInvalidError("a cancel reason is required");
    }
    const updated = await store.updateTravelRequestStatus({ id, status: "CANCELLED", actorId });
    await this.audit.record({
      action: "treasury.travel_request_cancelled",
      entityType: "travel_request",
      entityId: id,
      actorId: actorId ?? undefined,
      after: { reason },
    });
    return updated!;
  }

  /** THE COMPLETION GATE: a request never completes over an open advance. */
  async completeTravel(actorId: string | null, id: string): Promise<store.TravelRequestRow> {
    const row = await this.getTravel(id);
    if (row.status !== "APPROVED") {
      throw new TravelRequestStateError({
        requestId: id,
        reason: `travel request ${row.requestNo} is ${row.status} — only APPROVED requests complete`,
      });
    }
    if (row.advanceCustodyId !== null) {
      const custody = await custodyStore.findCustodyById(row.advanceCustodyId);
      if (custody === undefined || custody.status !== "SETTLED") {
        throw new TravelRequestStateError({
          requestId: id,
          reason:
            `travel request ${row.requestNo} carries an UNSATISFIED advance — settle the custody ` +
            `(the claims' applications + the refund) before completing the trip`,
        });
      }
    }
    const updated = await store.updateTravelRequestStatus({
      id,
      status: "COMPLETED",
      completed: true,
      actorId,
    });
    await this.audit.record({
      action: "treasury.travel_request_completed",
      entityType: "travel_request",
      entityId: id,
      actorId: actorId ?? undefined,
      after: { advanceSettled: row.advanceCustodyId !== null },
    });
    return updated!;
  }

  /**
   * THE PER-DIEM SETTLEMENT RECONCILIATION READ (the 038 pattern's own
   * variance law): advance ↔ claims ↔ entitlement with the refund due /
   * additional payout handling. The grade is caller-declared (the
   * employees registry carries no grade); an unresolvable rate is the
   * typed refusal (BR-055 — never fabricated).
   */
  async travelSettlement(
    id: string,
    input: { grade: string },
  ): Promise<{
    request: store.TravelRequestRow;
    advance: {
      custodyId: string;
      docNo: string;
      amount: string;
      settledAmount: string;
      remaining: string;
      status: string;
      currencyCode: string;
    } | null;
    claims: { posted: store.TravelClaimsTotalRow; inFlight: store.TravelClaimsTotalRow };
    entitlement: {
      days: number;
      dailyRate: string;
      currencyCode: string;
      amount: string;
      sourceDocument: string;
      grade: string;
    };
    variance: {
      /** claims − advance.amount (positive → additional payout due). */
      claimsVsAdvance: string | null;
      /** the unspent advance the employee still owes back. */
      refundDue: string | null;
      /** entitlement − claims (the under/over-claim vs the policy). */
      entitlementVsClaims: string | null;
    };
  }> {
    const row = await this.getTravel(id);
    if (input.grade.trim().length === 0) {
      throw new TravelRequestInputInvalidError(
        "the settlement reconciliation requires the traveling grade (caller-declared — the employees registry carries no grade)",
      );
    }
    // THE ENTITLEMENT: the trip's calendar days (inclusive) × the resolved
    // policy rate at the departure date.
    if (row.destinationCountry === null) {
      throw new TravelRequestInputInvalidError(
        `travel request ${row.requestNo} carries no destination_country — the per-diem policy cannot resolve (the ISO-2 country is required)`,
      );
    }
    const policy = await store.resolvePerDiemPolicy({
      destinationCountry: row.destinationCountry,
      grade: input.grade,
      atDate: row.departureDate,
    });
    if (policy === undefined) {
      throw new SpendRateUnresolvedError({
        kind: "per_diem",
        reason:
          `no per-diem policy resolves for ${row.destinationCountry} × grade "${input.grade}" at ` +
          `${row.departureDate} — define the tenant policy with its documented source (BR-055: never a fabricated rate)`,
      });
    }
    const days = calendarDaysInclusive(row.departureDate, row.returnDate);
    const entitlementAmount = moneyMultiply(String(days), policy.dailyRate);

    // THE ADVANCE face (the linked custody, when one exists).
    let advance: {
      custodyId: string;
      docNo: string;
      amount: string;
      settledAmount: string;
      remaining: string;
      status: string;
      currencyCode: string;
    } | null = null;
    if (row.advanceCustodyId !== null) {
      const custody = await custodyStore.findCustodyById(row.advanceCustodyId);
      if (custody !== undefined) {
        const remaining = new Decimal(custody.amount).minus(new Decimal(custody.settledAmount));
        advance = {
          custodyId: custody.id,
          docNo: custody.docNo,
          amount: custody.amount,
          settledAmount: custody.settledAmount,
          remaining: remaining.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
          status: custody.status,
          currencyCode: custody.currencyCode,
        };
      }
    }

    // THE CLAIMS face (the 0145 join — POSTED separate from in-flight).
    const claims = await store.travelClaimsTotals(id);

    // THE VARIANCE (the same-currency law): computed only when the
    // families' currencies align; the cross-currency reconciliation is a
    // declared future composition (the typed figures stay null, never a
    // fabricated conversion).
    const variance: {
      claimsVsAdvance: string | null;
      refundDue: string | null;
      entitlementVsClaims: string | null;
    } = { claimsVsAdvance: null, refundDue: null, entitlementVsClaims: null };
    if (
      advance !== null &&
      (claims.posted.currencyCode === null || claims.posted.currencyCode === advance.currencyCode)
    ) {
      const claimsVsAdvance = new Decimal(claims.posted.total).minus(new Decimal(advance.amount));
      variance.claimsVsAdvance = claimsVsAdvance.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
      variance.refundDue = advance.remaining;
    }
    if (
      claims.posted.currencyCode === null ||
      claims.posted.currencyCode === policy.currencyCode
    ) {
      const entitlementVsClaims = new Decimal(entitlementAmount).minus(
        new Decimal(claims.posted.total),
      );
      variance.entitlementVsClaims = entitlementVsClaims
        .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
        .toFixed(4);
    }
    return {
      request: row,
      advance,
      claims,
      entitlement: {
        days,
        dailyRate: policy.dailyRate,
        currencyCode: policy.currencyCode,
        amount: entitlementAmount,
        sourceDocument: policy.sourceDocument,
        grade: policy.grade,
      },
      variance,
    };
  }

  // -- the per-diem policies register (L1-07 — BR-055) ------------------------

  async listPerDiem(filter: { destinationCountry?: string; grade?: string }) {
    return store.listPerDiemPolicies(filter);
  }

  async upsertPerDiem(
    actorId: string | null,
    input: {
      destinationCountry: string;
      grade: string;
      dailyRate: string;
      currencyCode: string;
      effectiveFrom: string;
      effectiveTo: string | null;
      sourceDocument: string;
      note: string | null;
    },
  ) {
    if (!/^[A-Z]{2}$/.test(input.destinationCountry)) {
      throw new TravelRequestInputInvalidError(
        `destinationCountry must be ISO-2 uppercase: ${input.destinationCountry}`,
      );
    }
    if (input.grade.trim().length < 1 || input.grade.length > 60) {
      throw new TravelRequestInputInvalidError("grade is 1–60 characters");
    }
    const dailyRate = requirePositiveAmount(input.dailyRate, "daily rate");
    if (input.sourceDocument.trim().length < 1 || input.sourceDocument.length > 500) {
      throw new TravelRequestInputInvalidError(
        "the documented source is MANDATORY (BR-055: 1–500 characters, never a fabricated rate)",
      );
    }
    if (input.effectiveTo !== null && input.effectiveTo < input.effectiveFrom) {
      throw new TravelRequestInputInvalidError("effective_to precedes effective_from (the window law)");
    }
    const upserted = await store.upsertPerDiemPolicy({ ...input, dailyRate, actorId });
    await this.audit.record({
      action: "treasury.per_diem_policy_upserted",
      entityType: "per_diem_policy",
      entityId: upserted.id,
      actorId: actorId ?? undefined,
      after: {
        destinationCountry: upserted.destinationCountry,
        grade: upserted.grade,
        dailyRate: upserted.dailyRate,
        effectiveFrom: upserted.effectiveFrom,
        sourceDocument: upserted.sourceDocument,
      },
    });
    return upserted;
  }

  // -- the mileage rates register (L1-08 — the effective-dated register) -------

  async listMileage() {
    return store.listMileageRates();
  }

  async upsertMileage(
    actorId: string | null,
    input: {
      ratePerKm: string;
      currencyCode: string;
      effectiveFrom: string;
      effectiveTo: string | null;
      vehicleKind: string | null;
      sourceDocument: string;
      note: string | null;
    },
  ) {
    const ratePerKm = requirePositiveAmount(input.ratePerKm, "rate per km");
    if (input.sourceDocument.trim().length < 1 || input.sourceDocument.length > 500) {
      throw new TravelRequestInputInvalidError(
        "the documented source is MANDATORY (BR-055: 1–500 characters, never a fabricated rate)",
      );
    }
    if (
      input.vehicleKind !== null &&
      (input.vehicleKind.trim().length < 1 || input.vehicleKind.length > 60)
    ) {
      throw new TravelRequestInputInvalidError("vehicleKind is 1–60 characters when present");
    }
    if (input.effectiveTo !== null && input.effectiveTo < input.effectiveFrom) {
      throw new TravelRequestInputInvalidError("effective_to precedes effective_from (the window law)");
    }
    const upserted = await store.upsertMileageRate({ ...input, ratePerKm, actorId });
    await this.audit.record({
      action: "treasury.mileage_rate_upserted",
      entityType: "mileage_rate",
      entityId: upserted.id,
      actorId: actorId ?? undefined,
      after: {
        ratePerKm: upserted.ratePerKm,
        effectiveFrom: upserted.effectiveFrom,
        vehicleKind: upserted.vehicleKind,
        sourceDocument: upserted.sourceDocument,
      },
    });
    return upserted;
  }
}
