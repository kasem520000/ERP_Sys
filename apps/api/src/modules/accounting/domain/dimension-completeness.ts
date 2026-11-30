/**
 * PHASE-053 (W-52 — the unit-first law, 2026-11-30) THE
 * DIMENSION-COMPLETENESS FOLD (A-01/D-05, INV-038 — a PURE fold: no
 * infrastructure, no SQL, zero Date.now()): the posting engine's own
 * completeness evaluator for the analytic dimensions.
 *
 * THE LAW (INV-038 — the acceptance #2 arm): a journal line missing a
 * REQUIRED dimension (per the account's `required_dimensions`
 * configuration) is REFUSED by the posting engine with a typed refusal
 * naming the missing dimension BY PATH — never a silent default, never
 * a fabricated stamp.
 *
 * THE RESOLUTION: `resolveRequiredDimensions` folds the account's
 * `required_dimensions` jsonb (an array of dimension codes) against
 * the definitions register — an unknown code, an INACTIVE definition,
 * or a non-array shape is a typed resolution failure (the config
 * surface fails closed; the flag-OFF path never calls this fold — the
 * W-53 wiring's own law).
 *
 * THE XOR LAW (D-05's structural face, checked here as typed law): a
 * HOT dimension's value rides its dedicated journal-line column
 * (department_id/region_id/channel_id/employee_id) and NEVER the jsonb
 * bag; a BAG dimension's value rides the bag's {code: valueId} key and
 * NEVER a hot column (the slot-mismatch refusal).
 *
 * THE VALUE REGISTRY: a HOT DEPARTMENT/REGION/CHANNEL stamp must be a
 * registered value of its definition; a BAG stamp likewise. The
 * EMPLOYEE slot's values live in the employees registry — the value
 * check is the service layer's own read (an FK-class verification,
 * never this fold's).
 */

/** The four platform hot slots (the 0132 floor's own vocabulary). */
export type DimensionHotSlot = "DEPARTMENT" | "REGION" | "CHANNEL" | "EMPLOYEE";

/** The dimension kinds (the 0132 XOR floor). */
export type DimensionKind = "HOT" | "BAG";

/** A registered value row (the values jsonb list's own shape). */
export interface DimensionValue {
  readonly code: string;
  readonly name: string;
  readonly nameAr?: string;
}

/** The definitions-register row this fold consumes (the service layer
 * reads the table; the fold stays pure over the shape). */
export interface DimensionDefinition {
  readonly code: string;
  readonly kind: DimensionKind;
  readonly hotSlot: DimensionHotSlot | null;
  readonly status: "ACTIVE" | "INACTIVE";
  readonly values: readonly DimensionValue[];
}

/** A journal line's dimension stamps (the additive columns' shape). */
export interface LineDimensionStamps {
  readonly departmentId?: string | null;
  readonly regionId?: string | null;
  readonly channelId?: string | null;
  readonly employeeId?: string | null;
  /** The BAG dimension stamps: {definitionCode: valueId}. */
  readonly dimensions?: Readonly<Record<string, string>> | null;
}

/** The typed resolution failures (fail-closed — the config surface
 * never guesses; every failure names the offending code BY NAME). */
export type DimensionResolutionFailure =
  | { readonly kind: "DIMENSION_CONFIG_SHAPE"; readonly reason: string }
  | { readonly kind: "DIMENSION_UNKNOWN"; readonly code: string }
  | { readonly kind: "DIMENSION_INACTIVE"; readonly code: string };

/** The typed completeness failures (INV-038's own refusals — every
 * failure names the missing/mismatched dimension BY PATH, the
 * line-addressable shape the posting engine's error surface renders). */
export type DimensionCompletenessFailure =
  | {
      readonly kind: "DIMENSION_REQUIRED";
      readonly dimensionCode: string;
      readonly path: string;
    }
  | {
      readonly kind: "DIMENSION_VALUE_UNKNOWN";
      readonly dimensionCode: string;
      readonly valueId: string;
      readonly path: string;
    }
  | {
      readonly kind: "DIMENSION_SLOT_MISMATCH";
      readonly dimensionCode: string;
      readonly path: string;
    };

/**
 * Resolve the account's `required_dimensions` configuration against
 * the definitions register. The input is the RAW jsonb value (unknown
 * at the fold boundary — the fail-closed parse): an array of strings
 * whose every member must resolve to an ACTIVE definition.
 */
export function resolveRequiredDimensions(
  requiredDimensions: unknown,
  definitions: readonly DimensionDefinition[],
): { readonly required: readonly DimensionDefinition[]; readonly failures: readonly DimensionResolutionFailure[] } {
  if (requiredDimensions === null || requiredDimensions === undefined) {
    return { required: [], failures: [] };
  }
  if (!Array.isArray(requiredDimensions)) {
    return {
      required: [],
      failures: [
        { kind: "DIMENSION_CONFIG_SHAPE", reason: "accounts.required_dimensions must be a jsonb array of dimension codes" },
      ],
    };
  }
  const byCode = new Map(definitions.map((definition) => [definition.code, definition]));
  const required: DimensionDefinition[] = [];
  const failures: DimensionResolutionFailure[] = [];
  for (const entry of requiredDimensions) {
    if (typeof entry !== "string" || entry.length === 0) {
      failures.push({
        kind: "DIMENSION_CONFIG_SHAPE",
        reason: `required_dimensions entries must be non-empty strings (got ${JSON.stringify(entry)})`,
      });
      continue;
    }
    const definition = byCode.get(entry);
    if (definition === undefined) {
      failures.push({ kind: "DIMENSION_UNKNOWN", code: entry });
      continue;
    }
    if (definition.status !== "ACTIVE") {
      failures.push({ kind: "DIMENSION_INACTIVE", code: entry });
      continue;
    }
    required.push(definition);
  }
  return { required, failures };
}

function hotStampOf(stamps: LineDimensionStamps, slot: DimensionHotSlot): string | null | undefined {
  switch (slot) {
    case "DEPARTMENT":
      return stamps.departmentId;
    case "REGION":
      return stamps.regionId;
    case "CHANNEL":
      return stamps.channelId;
    case "EMPLOYEE":
      return stamps.employeeId;
  }
}

/**
 * INV-038's own check: every required dimension must be stamped on the
 * line — a HOT dimension on its dedicated column (never the bag: the
 * XOR law's slot-mismatch refusal), a BAG dimension in the bag — and
 * every stamp must be a REGISTERED value of its definition (the
 * EMPLOYEE slot excepted: the employees registry is its source).
 */
export function checkDimensionCompleteness(
  line: { readonly lineNo: number; readonly stamps: LineDimensionStamps },
  required: readonly DimensionDefinition[],
): readonly DimensionCompletenessFailure[] {
  const failures: DimensionCompletenessFailure[] = [];
  const bag = line.stamps.dimensions ?? {};
  for (const definition of required) {
    if (definition.kind === "HOT") {
      // THE XOR LAW: a HOT dimension's value on the bag is a slot
      // mismatch — the dedicated column is the only legal seat.
      if (definition.code in bag) {
        failures.push({
          kind: "DIMENSION_SLOT_MISMATCH",
          dimensionCode: definition.code,
          path: `line[${line.lineNo}].dimensions.${definition.code}`,
        });
        continue;
      }
      const stamp = hotStampOf(line.stamps, definition.hotSlot ?? "DEPARTMENT");
      if (stamp === undefined || stamp === null || stamp === "") {
        failures.push({
          kind: "DIMENSION_REQUIRED",
          dimensionCode: definition.code,
          path: `line[${line.lineNo}].${definition.hotSlot?.toLowerCase() ?? "department"}_id`,
        });
        continue;
      }
      if (definition.hotSlot !== "EMPLOYEE") {
        const registered = definition.values.some((value) => value.code === stamp);
        if (!registered) {
          failures.push({
            kind: "DIMENSION_VALUE_UNKNOWN",
            dimensionCode: definition.code,
            valueId: stamp,
            path: `line[${line.lineNo}].${(definition.hotSlot ?? "DEPARTMENT").toLowerCase()}_id`,
          });
        }
      }
    } else {
      const stamp = bag[definition.code];
      if (stamp === undefined || stamp === null || stamp === "") {
        failures.push({
          kind: "DIMENSION_REQUIRED",
          dimensionCode: definition.code,
          path: `line[${line.lineNo}].dimensions.${definition.code}`,
        });
        continue;
      }
      const registered = definition.values.some((value) => value.code === stamp);
      if (!registered) {
        failures.push({
          kind: "DIMENSION_VALUE_UNKNOWN",
          dimensionCode: definition.code,
          valueId: stamp,
          path: `line[${line.lineNo}].dimensions.${definition.code}`,
        });
      }
    }
  }
  return failures;
}
