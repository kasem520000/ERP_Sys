import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import {
  AccountNotFoundError,
  DimensionDefinitionNotFoundError,
} from "../domain/accounting-errors";
import type { DimensionHotSlot, DimensionValue } from "../domain/dimension-completeness";
import * as dimensionStore from "../infrastructure/dimension-store";
import * as store from "../infrastructure/accounting.store";

/**
 * PHASE-053 (W-53 — T-03, A-01/D-05): the analytic dimension definitions'
 * application service — the CRUD's typed validation face (every refusal
 * names its law BEFORE the SQL floors — the DB CHECK set is the
 * backstop, never the primary face) + the audit trail (the
 * audited-configuration register: deactivation via the status flag,
 * never deletion).
 *
 * THE SHAPE LAWS (0132's own floors, surfaced typed):
 * - the code: ^[a-z_][a-z0-9_]{0,39}$ (the entitlements key-shape
 *   convention's class — a stable machine identifier, never display);
 * - the bilingual names: non-empty, ≤ 200 chars, no newlines;
 * - THE HOT/BAG XOR: a HOT definition names its platform hot slot
 *   (DEPARTMENT/REGION/CHANNEL/EMPLOYEE); a BAG definition never does;
 * - THE EMPLOYEE-SLOT LAW: the employees registry is the value source —
 *   a tenant-defined values list on the EMPLOYEE slot is refused;
 * - the values registry: {code, name, nameAr?} rows, unique codes.
 */

const CODE_SHAPE = /^[a-z_][a-z0-9_]{0,39}$/;
const NAME_SHAPE = /^[^\n\r\t]{1,200}$/;
const VALUE_CODE_SHAPE = /^[a-z0-9_][a-z0-9_-]{0,63}$/;
const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HOT_SLOTS: readonly DimensionHotSlot[] = ["DEPARTMENT", "REGION", "CHANNEL", "EMPLOYEE"];

export class DimensionDefinitionValidationError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

function fail(code: string, message: string): never {
  throw new DimensionDefinitionValidationError(code, message);
}

function validateValues(
  values: readonly DimensionValue[],
  kind: "HOT" | "BAG",
): void {
  const seen = new Set<string>();
  for (const value of values) {
    if (!VALUE_CODE_SHAPE.test(value.code) && !(kind === "HOT" && UUID_SHAPE.test(value.code))) {
      fail(
        value.code || "<empty>",
        `the value code ${JSON.stringify(value.code)} must match ^[a-z0-9_][a-z0-9_-]{0,63}$ (a HOT slot's value code: a uuid — it rides the dedicated uuid column)`,
      );
    }
    if (seen.has(value.code)) {
      fail(value.code, `the value code ${value.code} is duplicated in the registry`);
    }
    seen.add(value.code);
    if (typeof value.name !== "string" || !NAME_SHAPE.test(value.name)) {
      fail(value.code, `the value ${value.code}'s name must be 1–200 chars without newlines`);
    }
    if (value.nameAr !== undefined && (typeof value.nameAr !== "string" || !NAME_SHAPE.test(value.nameAr))) {
      fail(value.code, `the value ${value.code}'s Arabic name must be 1–200 chars without newlines`);
    }
  }
}

function validateShape(input: {
  code: string;
  name: string;
  nameAr: string;
  kind: "HOT" | "BAG";
  hotSlot: DimensionHotSlot | null;
  values: readonly DimensionValue[];
}): void {
  if (!CODE_SHAPE.test(input.code)) {
    fail(input.code, `the code ${JSON.stringify(input.code)} must match ^[a-z_][a-z0-9_]{0,39}$`);
  }
  if (!NAME_SHAPE.test(input.name) || !NAME_SHAPE.test(input.nameAr)) {
    fail(input.code, "the bilingual names must be 1–200 chars without newlines");
  }
  if (input.kind === "HOT") {
    if (input.hotSlot === null || !HOT_SLOTS.includes(input.hotSlot)) {
      fail(input.code, `a HOT definition must name one of DEPARTMENT/REGION/CHANNEL/EMPLOYEE`);
    }
    if (input.hotSlot === "EMPLOYEE" && input.values.length > 0) {
      fail(
        input.code,
        "the EMPLOYEE slot's values live in the employees registry — a tenant-defined values list is refused",
      );
    }
  } else if (input.hotSlot !== null) {
    fail(input.code, "a BAG definition never names a platform hot slot");
  }
  validateValues(input.values, input.kind);
}

@Injectable()
export class DimensionDefinitionsService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  async list() {
    return dimensionStore.listDimensionDefinitions();
  }

  async get(id: string) {
    const found = await dimensionStore.findDimensionDefinitionById(id);
    if (found === undefined) {
      throw new DimensionDefinitionNotFoundError(id);
    }
    return found;
  }

  /**
   * PHASE-053 (W-63 — T-13): the dimensions ADMIN's bilingual read face —
   * the names + the optimistic version beside the registry shape (the
   * W-55 picker precedent: a PRESENTATION read, its shape its own; the
   * fold's name-free DimensionDefinition stays the posting engine's own
   * input, untouched).
   */
  async listView(id: string) {
    const found = await dimensionStore.findDimensionDefinitionViewById(id);
    if (found === undefined) {
      throw new DimensionDefinitionNotFoundError(id);
    }
    return found;
  }

  async listViews() {
    return dimensionStore.listDimensionDefinitionViews();
  }

  async create(
    actorId: string | null,
    input: {
      code: string;
      name: string;
      nameAr: string;
      kind: "HOT" | "BAG";
      hotSlot: DimensionHotSlot | null;
      values: readonly DimensionValue[];
    },
  ): Promise<{ id: string; code: string }> {
    validateShape(input);
    const created = await dimensionStore.insertDimensionDefinition({
      ...input,
      status: "ACTIVE",
      createdBy: actorId,
    });
    await this.audit.record({
      action: "accounting.dimension_definition_created",
      entityType: "analytic_dimension_definition",
      entityId: created.id,
      actorId: actorId ?? undefined,
      after: { code: input.code, kind: input.kind, hotSlot: input.hotSlot, values: input.values.length },
    });
    return created;
  }

  async update(
    actorId: string | null,
    id: string,
    patch: {
      name: string;
      nameAr: string;
      kind: "HOT" | "BAG";
      hotSlot: DimensionHotSlot | null;
      values: readonly DimensionValue[];
      status: "ACTIVE" | "INACTIVE";
      version?: number;
    },
  ): Promise<void> {
    const existing = await dimensionStore.findDimensionDefinitionById(id);
    if (existing === undefined) {
      throw new DimensionDefinitionNotFoundError(id);
    }
    validateShape({ ...patch, code: existing.code });
    const updated = await dimensionStore.updateDimensionDefinition(id, {
      ...patch,
      updatedBy: actorId,
    });
    if (!updated) {
      fail(existing.code, "the definition was concurrently modified — re-read and retry (the version check)");
    }
    await this.audit.record({
      action: "accounting.dimension_definition_updated",
      entityType: "analytic_dimension_definition",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: existing.status, values: existing.values.length },
      after: { status: patch.status, values: patch.values.length, kind: patch.kind, hotSlot: patch.hotSlot },
    });
  }

  /** The INV-038 configuration surface: an account's required_dimensions
   * array (the codes the posting engine enforces). Fails typed on any
   * unknown code BEFORE the write (the fold's own resolution is the
   * posting-time backstop — the config surface never guesses). */
  async setAccountRequiredDimensions(
    actorId: string | null,
    accountId: string,
    requiredDimensions: readonly string[],
  ): Promise<void> {
    const account = await store.findAccountById(accountId);
    if (account === undefined) {
      throw new AccountNotFoundError(accountId);
    }
    const definitions = await dimensionStore.listDimensionDefinitions();
    const byCode = new Map(definitions.map((definition) => [definition.code, definition]));
    const seen = new Set<string>();
    for (const code of requiredDimensions) {
      if (typeof code !== "string" || code.length === 0) {
        fail(code || "<empty>", "the required-dimensions entries must be non-empty strings");
      }
      if (seen.has(code)) {
        fail(code, `the dimension ${code} is listed twice`);
      }
      seen.add(code);
      const definition = byCode.get(code);
      if (definition === undefined) {
        fail(code, `the dimension ${code} is not in the definitions register`);
      }
      if (definition.status !== "ACTIVE") {
        fail(code, `the dimension ${code} is INACTIVE — an inactive definition cannot be required`);
      }
    }
    const { setAccountRequiredDimensions: write } = await import(
      "../infrastructure/dimension-store"
    );
    await write(accountId, requiredDimensions, actorId);
    await this.audit.record({
      action: "accounting.account_required_dimensions_set",
      entityType: "account",
      entityId: accountId,
      actorId: actorId ?? undefined,
      before: { requiredDimensions: account.requiredDimensions },
      after: { requiredDimensions },
    });
  }
}
