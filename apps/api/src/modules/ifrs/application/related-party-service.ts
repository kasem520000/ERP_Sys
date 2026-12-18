/**
 * PHASE-066 (W-287 — T-02, CR-42, L2-01/IAS 24) — THE RELATED-PARTY
 * GRAPH SERVICE: the IAS 24 relation register's own application service
 * + THE RP TRANSACTION/BALANCE DERIVATION (the master plan's W-287 row;
 * the work order's deliverable set):
 *
 * - `createRelation` — THE AUTHORING ACT: the closed taxonomy (party:
 *   partner/employee/group-entity × relation: ownership/control/KMP/
 *   family — the standard's own criteria, D-05's framework law), the
 *   share band (0..100, quantified where the relation is an OWNERSHIP —
 *   the migration's own letter), and **THE D-05 REQUIRES_VERIFICATION
 *   LAW: no relation without its cited source evidence — the typed
 *   refusal, zero writes**. The row lands DRAFT with created_by = the
 *   author (the SoD anchor).
 * - `approveRelation` — THE APPROVAL ACT (the DRAFT → ACTIVE move): **the
 *   SoD register floor — the author of a relation row can never be its
 *   approver** (the ISLAMIC_FINANCE_SOD_REFUSED precedent verbatim: the
 *   typed refusal with ZERO residue, the row stays DRAFT; a different
 *   approver holding ifrs.related-parties.manage activates it). The
 *   register floor is the SoD's second arm — the 0253 key set carries NO
 *   separate related-parties.approve key (the D-10 disclosure), so the
 *   service floor holds the separation alone, disclosed here.
 * - `updateRelation` — the DRAFT-only metadata edit (the authoring
 *   plane's own shape; an ACTIVE row's facts are frozen — corrections
 *   are new relations, never edits of approved facts).
 * - `retireRelation` — the terminal (ACTIVE → RETIRED; a retired
 *   relation never re-enters — the D-03 register law: terminals are
 *   UPDATEs, never deletes).
 * - `disclosure` — **THE RP TRANSACTION/BALANCE DERIVATION**: the IAS 24
 *   disclosure data per counterparty — the transaction totals + the
 *   balance totals — derived OVER THE PHASE-054 TP EXTRACT FEED
 *   (X-13) through its OWN API (the injected TaxStatementsService —
 *   NEVER a second extraction: the ifrs module owns ZERO journal_lines
 *   reads) + the balances from the partners module's STANDING
 *   partner_balances read model (the INV-009 subledger SUM the posting
 *   engine maintains — never a second balance derivation). An empty
 *   relation graph is the honest empty disclosure, never a fabricated
 *   counterparty.
 *
 * The later 066 waves (grants W-288, HFS/IP W-289, impairment W-290, …)
 * ship their own services in this module — this file is the related-
 * party family's own.
 */
import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import { TaxStatementsService } from "../../tax/application/tax-statements-service";
import * as store from "../infrastructure/related-party.store";
import {
  RelatedPartyCodeConflictError,
  RelatedPartyCodeInvalidError,
  RelatedPartyEvidenceRequiredError,
  RelatedPartyNotFoundError,
  RelatedPartyPartyTypeError,
  RelatedPartyRelationTypeError,
  RelatedPartyShareInvalidError,
  RelatedPartySodRefusedError,
  RelatedPartyStatusInvalidError,
} from "../domain/ifrs-errors";

// -- the pure validation floors (exported for the unit battery) ---------------

/** The register code's shape floor (0249's varchar(40) + the uq pair's
 * own tenant-unique reading — the PartnerCodeInvalidError class). */
export const RELATED_PARTY_CODE_SHAPE = /^[A-Z0-9._-]{2,40}$/;

/** The share band's numeric shape: 0..100 with at most two decimals
 * (numeric(5,2) — a canonical decimal string, never a JS float;
 * 0249's CHECK mirrored at the service). */
const SHARE_PCT_SHAPE = /^(100(?:\.0{1,2})?|\d{1,2}(?:\.\d{1,2})?)$/;

const UUID_SHAPE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** The party taxonomy floor (IAS 24: the party is a partner, an
 * employee, or a group entity — 0249's CHECK mirrored at the service
 * BEFORE the insert; the typed refusal at the seam, the constraint as
 * the final floor). */
export function relatedPartyPartyTypeFloor(partyType: string): asserts partyType is store.RelatedPartyPartyType {
  if (!["PARTNER", "EMPLOYEE", "GROUP_ENTITY"].includes(partyType)) {
    throw new RelatedPartyPartyTypeError(partyType);
  }
}

/** The relation taxonomy floor (IAS 24: ownership, control,
 * key-management personnel, or family — the standard's own four
 * relation natures; 0249's CHECK mirrored at the service). */
export function relatedPartyRelationTypeFloor(
  relatedType: string,
): asserts relatedType is store.RelatedPartyRelationType {
  if (!["OWNERSHIP", "CONTROL", "KMP", "FAMILY"].includes(relatedType)) {
    throw new RelatedPartyRelationTypeError(relatedType);
  }
}

/**
 * THE SHARE FLOOR (0249's band mirrored at the service): the share must
 * be a 0..100 decimal with at most two decimals — and an OWNERSHIP
 * relation carries its quantified interest (the migration's own letter
 * «present where the relation is an OWNERSHIP»; a control/KMP/family
 * relation MAY quantify a concurrent interest but is never required
 * to — never an invented threshold beyond the band, the D-05 law).
 */
export function relatedPartyShareFloor(
  sharePct: string | null | undefined,
  relatedType: store.RelatedPartyRelationType,
): string | null {
  if ((sharePct ?? null) === null) {
    if (relatedType === "OWNERSHIP") {
      throw new RelatedPartyShareInvalidError(
        "an OWNERSHIP relation carries its quantified share (sharePct is required for OWNERSHIP relations)",
      );
    }
    return null;
  }
  const trimmed = sharePct!.trim();
  if (!SHARE_PCT_SHAPE.test(trimmed)) {
    throw new RelatedPartyShareInvalidError(
      `'${trimmed}' is not a 0..100 decimal with at most two decimals`,
    );
  }
  return trimmed;
}

/** **THE D-05 EVIDENCE FLOOR** — the REQUIRES_VERIFICATION law at the
 * IAS 24 plane: every relation carries its cited source (a documented
 * citation — the register, contract, or disclosure that evidences the
 * relationship); absent/blank is the typed refusal, zero writes. */
export function relatedPartyEvidenceFloor(evidence: string | null | undefined, code: string): string {
  const trimmed = (evidence ?? "").trim();
  if (trimmed.length === 0) {
    throw new RelatedPartyEvidenceRequiredError(code);
  }
  if (trimmed.length > 2_000) {
    throw new RelatedPartyEvidenceRequiredError(code);
  }
  return trimmed;
}

function relatedPartyRefFloor(ref: string | null | undefined, field: string): string | null {
  if ((ref ?? null) === null) {
    return null;
  }
  if (!UUID_SHAPE.test(ref!)) {
    throw new RelatedPartyCodeInvalidError(`the ${field} must be a uuid — received '${ref}'`);
  }
  return ref!;
}

// -- the service --------------------------------------------------------------

/** The authoring act's input shape (the wire carries the loose zod
 * shape; the floors here hold the real validation). */
export interface CreateRelationInput {
  code: string;
  partyType: string;
  partyRef: string;
  relatedType: string;
  relatedPartyRef?: string | null;
  relationDetails?: string | null;
  sharePct?: string | null;
  evidence?: string | null;
}

export interface UpdateRelationInput {
  relatedPartyRef?: string | null;
  relationDetails?: string | null;
  sharePct?: string | null;
  evidence?: string;
}

/** The derivation's own input: the disclosure window + the TP feed's
 * own passthrough filters (the dual-book clause absent = IFRS; the
 * segment picker's both-or-neither law lives at the 054 service —
 * never re-implemented here). */
export interface DisclosureInput {
  fromDate: string;
  toDate: string;
  book?: "IFRS" | "ZAKAT";
  dimensionCode?: string;
  valueId?: string;
}

/** One counterparty's disclosure row — the IAS 24 disclosure format the
 * W-295 report contract renders: the relation graph entry + the
 * transaction totals (the TP extract's own per-partner-year folds) +
 * the balance totals (the standing partner_balances read model). */
export interface RelatedPartyCounterpartyDisclosure {
  partnerId: string;
  /** The extract feed's own code/name when the partner carries stamped
   * lines in-window; null when the extract never saw it (the honest
   * absence — never a fabricated name; the register carries the ref
   * only). */
  partnerCode: string | null;
  partnerName: string | null;
  /** The ACTIVE relations that make this partner a related party. */
  relations: readonly {
    code: string;
    partyType: store.RelatedPartyPartyType;
    relatedType: store.RelatedPartyRelationType;
    sharePct: string | null;
    relationDetails: string | null;
    evidence: string | null;
  }[];
  /** The per-fiscal-year transaction totals (the 054 TP extract's own
   * fold — the SQL's own sums, never a JS-side recomputation). */
  years: readonly {
    yearName: string;
    lineCount: number;
    debitTotal: string;
    creditTotal: string;
  }[];
  /** The standing open balance (the partners module's own read model —
   * the INV-009 subledger SUM; null = no subledger row exists, the
   * honest absence, never a fabricated zero). */
  balance: string | null;
}

/** The disclosure data shape (per counterparty — the W-295 contract's
 * own feed). */
export interface RelatedPartyDisclosure {
  fromDate: string;
  toDate: string;
  /** The counterparties with partner-stamped transactions and/or
   * balances (every ACTIVE partner-typed relation's partner — a
   * partner with no stamped lines renders with the honest empty years
   * fold: the RELATIONSHIP itself is disclosed; a partner with stamped
   * lines but NO active relation appears NOWHERE — the derivation's
   * own scoping law). */
  counterparties: readonly RelatedPartyCounterpartyDisclosure[];
  /** The non-partner relations (employee/KMP + group-entity) — the
   * relationship graph's own disclosure plane (no transaction fold:
   * the TP extract's counterparty axis is the partner; the KMP
   * compensation plane is the W-295 contract's own family). */
  nonPartnerRelations: readonly {
    code: string;
    partyType: store.RelatedPartyPartyType;
    partyRef: string;
    relatedType: store.RelatedPartyRelationType;
    relatedPartyRef: string | null;
    sharePct: string | null;
    relationDetails: string | null;
    evidence: string | null;
  }[];
}

@Injectable()
export class RelatedPartyService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    // THE 054 TP EXTRACT FEED (X-13) — the ONLY transaction-read seam
    // this family owns: the derivation calls the existing service's own
    // API (never a second extraction, never a journal_lines read in
    // the ifrs module); injected through TaxModule's export, the
    // PostingService-at-localization precedent (imported + injected,
    // never re-implemented).
    @Inject(TaxStatementsService)
    private readonly taxStatements: TaxStatementsService,
  ) {}

  // -- the relation register (the authoring plane) --------------------------

  async createRelation(
    input: CreateRelationInput,
    actorId: string | null,
  ): Promise<store.RelatedPartyRelationRow> {
    const code = input.code.trim();
    if (!RELATED_PARTY_CODE_SHAPE.test(code)) {
      throw new RelatedPartyCodeInvalidError(input.code);
    }
    relatedPartyPartyTypeFloor(input.partyType);
    relatedPartyRelationTypeFloor(input.relatedType);
    const partyRef = relatedPartyRefFloor(input.partyRef, "partyRef");
    if (partyRef === null) {
      throw new RelatedPartyCodeInvalidError("the partyRef is required (the relation's own party)");
    }
    const relatedPartyRef = relatedPartyRefFloor(input.relatedPartyRef, "relatedPartyRef");
    const sharePct = relatedPartyShareFloor(input.sharePct, input.relatedType);
    // THE D-05 LAW (the evidence citation — the typed refusal without
    // it, zero writes; the relation never lands DRAFT unaudited).
    const evidence = relatedPartyEvidenceFloor(input.evidence, code);
    const existing = await store.findRelationByCode(code);
    if (existing !== undefined) {
      throw new RelatedPartyCodeConflictError(code);
    }
    const relation = await store.insertRelation({
      code,
      partyType: input.partyType,
      partyRef,
      relatedType: input.relatedType,
      relatedPartyRef,
      relationDetails: input.relationDetails?.trim() === "" ? null : (input.relationDetails ?? null),
      sharePct,
      evidence,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "ifrs.related_party_created",
      entityType: "related_party_relation",
      entityId: relation.id,
      actorId: actorId ?? undefined,
      after: {
        code: relation.code,
        partyType: relation.partyType,
        partyRef: relation.partyRef,
        relatedType: relation.relatedType,
        sharePct: relation.sharePct,
        status: relation.status,
      },
    });
    return relation;
  }

  /**
   * THE APPROVAL ACT (DRAFT → ACTIVE) — **the SoD register floor**: the
   * author of a relation row can never be its approver (the typed
   * refusal with ZERO residue — the row stays DRAFT; the
   * ISLAMIC_FINANCE_SOD_REFUSED precedent's register floor verbatim).
   */
  async approveRelation(
    id: string,
    actorId: string | null,
  ): Promise<store.RelatedPartyRelationRow> {
    const relation = await store.findRelationById(id);
    if (relation === undefined) {
      throw new RelatedPartyNotFoundError(id);
    }
    if (relation.status !== "DRAFT") {
      throw new RelatedPartyStatusInvalidError(relation.status, "ACTIVE");
    }
    // THE SoD FLOOR: the relation's OWN AUTHOR never approves what they
    // authored (a different approver holding the family's manage key
    // activates it).
    if (relation.createdBy !== null && relation.createdBy === actorId) {
      throw new RelatedPartySodRefusedError({
        relationId: id,
        createdBy: relation.createdBy,
        actorId: actorId!,
      });
    }
    const approved = await store.approveRelation(id);
    if (approved === undefined) {
      // The guarded UPDATE's own belt (a concurrent status move): the
      // honest ladder verdict, never a fabricated success.
      throw new RelatedPartyStatusInvalidError("DRAFT", "ACTIVE");
    }
    await this.audit.record({
      action: "ifrs.related_party_approved",
      entityType: "related_party_relation",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: relation.status, version: relation.version },
      after: { status: approved.status, version: approved.version },
    });
    return approved;
  }

  /** The DRAFT-only metadata edit (the authoring plane's own shape — an
   * APPROVED row's facts are frozen; corrections are new relations). */
  async updateRelation(
    id: string,
    input: UpdateRelationInput,
    actorId: string | null,
  ): Promise<store.RelatedPartyRelationRow> {
    const relation = await store.findRelationById(id);
    if (relation === undefined) {
      throw new RelatedPartyNotFoundError(id);
    }
    if (relation.status !== "DRAFT") {
      throw new RelatedPartyStatusInvalidError(relation.status, "DRAFT (metadata edit)");
    }
    const relatedPartyRef =
      input.relatedPartyRef === undefined
        ? undefined
        : relatedPartyRefFloor(input.relatedPartyRef, "relatedPartyRef");
    const sharePct =
      input.sharePct === undefined
        ? undefined
        : relatedPartyShareFloor(input.sharePct, relation.relatedType);
    const evidence =
      input.evidence === undefined
        ? undefined
        : relatedPartyEvidenceFloor(input.evidence, relation.code);
    const updated = await store.updateRelation(id, {
      ...(relatedPartyRef === undefined ? {} : { relatedPartyRef }),
      ...(input.relationDetails === undefined
        ? {}
        : { relationDetails: input.relationDetails?.trim() === "" ? null : input.relationDetails }),
      ...(sharePct === undefined ? {} : { sharePct }),
      ...(evidence === undefined ? {} : { evidence }),
    });
    if (updated === undefined) {
      throw new RelatedPartyStatusInvalidError(relation.status, "DRAFT (metadata edit)");
    }
    await this.audit.record({
      action: "ifrs.related_party_updated",
      entityType: "related_party_relation",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { version: relation.version },
      after: { version: updated.version },
    });
    return updated;
  }

  /** The terminal move (ACTIVE → RETIRED — the D-03 register law: the
   * terminal is an UPDATE, never a delete; a retired relation never
   * re-enters the ladder). */
  async retireRelation(
    id: string,
    actorId: string | null,
  ): Promise<store.RelatedPartyRelationRow> {
    const relation = await store.findRelationById(id);
    if (relation === undefined) {
      throw new RelatedPartyNotFoundError(id);
    }
    if (relation.status !== "ACTIVE") {
      throw new RelatedPartyStatusInvalidError(relation.status, "RETIRED");
    }
    const retired = await store.retireRelation(id);
    if (retired === undefined) {
      throw new RelatedPartyStatusInvalidError(relation.status, "RETIRED");
    }
    await this.audit.record({
      action: "ifrs.related_party_retired",
      entityType: "related_party_relation",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: relation.status, version: relation.version },
      after: { status: retired.status, version: retired.version },
    });
    return retired;
  }

  async getRelation(id: string): Promise<store.RelatedPartyRelationRow> {
    const relation = await store.findRelationById(id);
    if (relation === undefined) {
      throw new RelatedPartyNotFoundError(id);
    }
    return relation;
  }

  async listRelations(filter: {
    status?: string;
    partyType?: string;
    relatedType?: string;
  }): Promise<store.RelatedPartyRelationRow[]> {
    // The filters' own vocabulary floors (a bad status/party/relation
    // filter refuses typed — never an empty-board silent pass).
    if (filter.status !== undefined) {
      if (!["DRAFT", "ACTIVE", "RETIRED"].includes(filter.status)) {
        throw new RelatedPartyStatusInvalidError(filter.status, "the filter's own vocabulary");
      }
    }
    if (filter.partyType !== undefined) {
      relatedPartyPartyTypeFloor(filter.partyType);
    }
    if (filter.relatedType !== undefined) {
      relatedPartyRelationTypeFloor(filter.relatedType);
    }
    return store.listRelations({
      ...(filter.status === undefined ? {} : { status: filter.status as store.RelatedPartyStatus }),
      ...(filter.partyType === undefined
        ? {}
        : { partyType: filter.partyType as store.RelatedPartyPartyType }),
      ...(filter.relatedType === undefined
        ? {}
        : { relatedType: filter.relatedType as store.RelatedPartyRelationType }),
    });
  }

  // -- THE RP TRANSACTION/BALANCE DERIVATION (the IAS 24 disclosure) ---------

  /**
   * THE DISCLOSURE DERIVATION — per counterparty: the relation graph
   * + the transaction totals (the 054 TP extract's own per-partner-year
   * folds — called through the EXISTING service's API, never a second
   * extraction) + the balance totals (the partners module's standing
   * partner_balances read model, never a second balance derivation).
   * An empty relation graph is the honest empty disclosure.
   */
  async disclosure(input: DisclosureInput): Promise<RelatedPartyDisclosure> {
    // 1) THE GRAPH — the tenant's own ACTIVE relations (the register's
    //    own read; DRAFT rows never disclose — unapproved facts are not
    //    facts).
    const relations = await store.listRelations({ status: "ACTIVE" });
    const partnerRelations = relations.filter((relation) => relation.partyType === "PARTNER");
    const nonPartnerRelations = relations.filter((relation) => relation.partyType !== "PARTNER");

    // 2) THE COUNTERPARTY SET — the distinct partner refs (deduped; the
    //    TP feed's own counterparty axis).
    const partnerIds = [...new Set(partnerRelations.map((relation) => relation.partyRef))];

    // 3) THE TRANSACTION FOLD — the 054 TP EXTRACT FEED through its
    //    own API (X-13: the per-counterparty fold over the
    //    partner-stamped journal lines, grouped by the entry's OWN
    //    fiscal year — the SQL's own sums; NO band ladder: the single
    //    ALL band, never an invented threshold, the D-05 law).
    const extract =
      partnerIds.length === 0
        ? { rows: [], partnerYearTotals: [], bandThresholds: [] }
        : await this.taxStatements.transferPricingExtract({
            fromDate: input.fromDate,
            toDate: input.toDate,
            partnerIds,
            ...(input.book === undefined ? {} : { book: input.book }),
            ...(input.dimensionCode === undefined ? {} : { dimensionCode: input.dimensionCode }),
            ...(input.valueId === undefined ? {} : { valueId: input.valueId }),
          });

    // The per-partner year folds (the extract's partnerYearTotals — the
    // per-partner-year SUMs; the rows stay the 054 contract's own).
    const yearsByPartner = new Map<
      string,
      {
        yearName: string;
        lineCount: number;
        debitTotal: string;
        creditTotal: string;
      }[]
    >();
    for (const total of extract.partnerYearTotals) {
      const list = yearsByPartner.get(total.partnerId) ?? [];
      list.push({
        yearName: total.yearName,
        lineCount: total.lineCount,
        debitTotal: total.debitTotal,
        creditTotal: total.creditTotal,
      });
      yearsByPartner.set(total.partnerId, list);
    }
    const partnerNames = new Map(
      extract.partnerYearTotals.map((total) => [
        total.partnerId,
        { partnerCode: total.partnerCode, partnerName: total.partnerName },
      ]),
    );

    // 4) THE BALANCE FOLD — the partners module's STANDING read model
    //    (the INV-009 subledger SUM the posting engine recomputes at
    //    every append; never a second derivation here).
    const balances = await store.findPartnerOpenBalances(partnerIds);

    // 5) THE SHAPE — per counterparty: the relations + the year folds +
    //    the standing balance. A partner with no stamped lines renders
    //    with the honest empty years fold (the relationship itself is
    //    disclosed); its code/name are the register's own honest
    //    absence markers when the extract never saw it (null, never a
    //    fabricated name).
    const counterparties = partnerIds.map((partnerId) => {
      const names = partnerNames.get(partnerId);
      return {
        partnerId,
        partnerCode: names?.partnerCode ?? null,
        partnerName: names?.partnerName ?? null,
        relations: partnerRelations
          .filter((relation) => relation.partyRef === partnerId)
          .map((relation) => ({
            code: relation.code,
            partyType: relation.partyType,
            relatedType: relation.relatedType,
            sharePct: relation.sharePct,
            relationDetails: relation.relationDetails,
            evidence: relation.evidence,
          })),
        years: yearsByPartner.get(partnerId) ?? [],
        balance: balances.get(partnerId) ?? null,
      };
    });

    return {
      fromDate: input.fromDate,
      toDate: input.toDate,
      counterparties,
      nonPartnerRelations: nonPartnerRelations.map((relation) => ({
        code: relation.code,
        partyType: relation.partyType,
        partyRef: relation.partyRef,
        relatedType: relation.relatedType,
        relatedPartyRef: relation.relatedPartyRef,
        sharePct: relation.sharePct,
        relationDetails: relation.relationDetails,
        evidence: relation.evidence,
      })),
    };
  }
}
