/**
 * PHASE-061 (W-202 — T-11/T-12, D-11/D-10): THE HARDWARE PROFILE SERVICE —
 * the `pos_hardware_profiles` register's CRUD (the 0214 table's FIRST
 * writer): per station (the terminal FK, validated against the register
 * the cashier family already owns) × device kind
 * (PRINTER|DRAWER|DISPLAY|SCALE|LABEL — the LABEL kind carries the
 * raw-bytes path the 062 template designer consumes; the honest split
 * recorded: the HARDWARE path lands here, the TEMPLATE design stays
 * 062) × the connection config (WEBUSB|WEBSERIAL|BRIDGE — the enum
 * CHECK) · the vendor/product ids · the jsonb overrides (the command
 * dialect, the pin map, the baud — the W-200 service's own
 * HardwareDeviceProfile projection consumes exactly these).
 *
 * THE TYPED FAMILY (the W-186 same-increment law): the A7 not-found
 * (404 — unknown and foreign render identically) · the active-collision
 * (409 — the uq backstop's own catch: ONE ACTIVE profile per terminal ×
 * kind × serial path, never a silent twin) · the validation floors
 * (422 — the enum shapes, the terminal FK, the overrides' hard floors).
 *
 * THE SOFT-ACTIVE LAW: the deactivate is an UPDATE (is_active=false),
 * never a DELETE — the register is frozen evidence (the retired
 * hardware's history stays).
 */
import { DomainError } from "@erp/domain-core";
import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import * as posStore from "../infrastructure/pos.store";
import * as store from "../infrastructure/hardware-profiles.store";

// -- the typed error family -------------------------------------------------------

export class PosHardwareProfileNotFoundError extends DomainError {
  constructor(id: string) {
    super("POS_HARDWARE_PROFILE_NOT_FOUND", `hardware profile ${id} is not registered`);
  }
}

export class PosHardwareProfileInvalidError extends DomainError {
  constructor(message: string) {
    super("POS_HARDWARE_PROFILE_INVALID", message);
  }
}

export class PosHardwareProfileActiveExistsError extends DomainError {
  constructor(input: { deviceKind: string; terminalId: string; serialPath: string | null }) {
    super(
      "POS_HARDWARE_PROFILE_ACTIVE_EXISTS",
      `an ACTIVE ${input.deviceKind} profile already exists on this terminal` +
        (input.serialPath === null ? "" : ` at serial path ${input.serialPath}`) +
        " — deactivate it first (one active profile per terminal × kind × serial path)",
    );
  }
}

// -- the overrides' hard floors (the W-200 service consumes them verbatim) ---------

/** The validated override shape: the command dialect, the pin map (the
 * drawer kick connector + the pulse), the baud, the receipt width, the
 * display columns — unknown keys REFUSE typed (a typo'd override that
 * silently does nothing is the dishonest class). */
const OVERRIDE_KEYS: ReadonlySet<string> = new Set([
  "dialect",
  "drawerPin",
  "pulseOn",
  "pulseOff",
  "baudRate",
  "receiptSize",
  "displayColumns",
]);

function validateOverrides(overrides: Record<string, unknown>): Record<string, unknown> {
  for (const key of Object.keys(overrides)) {
    if (!OVERRIDE_KEYS.has(key)) {
      throw new PosHardwareProfileInvalidError(
        `unknown overrides key "${key}" — the supported keys: ${Array.from(OVERRIDE_KEYS).sort().join(", ")}`,
      );
    }
  }
  const drawerPin = overrides["drawerPin"];
  if (drawerPin !== undefined && drawerPin !== 2 && drawerPin !== 5) {
    throw new PosHardwareProfileInvalidError(`overrides.drawerPin must be 2 or 5 (the kick connector)`);
  }
  const receiptSize = overrides["receiptSize"];
  if (receiptSize !== undefined && receiptSize !== "80mm" && receiptSize !== "58mm") {
    throw new PosHardwareProfileInvalidError(`overrides.receiptSize must be "80mm" or "58mm"`);
  }
  return overrides;
}

@Injectable()
export class HardwareProfileService {
  constructor(
    // PHASE-061 (W-199 — the honest DI repair, carried): the EXPLICIT
    // @Inject on every constructor param.
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async list(
    tenantId: string,
    terminalId: string | null,
    limit: number,
  ): Promise<readonly store.PosHardwareProfileRow[]> {
    void tenantId; // the ambient UoW is the tenant floor (the RLS grants)
    return store.listProfiles(terminalId, limit);
  }

  async create(
    actorId: string | null,
    input: Omit<store.InsertProfileInput, "createdBy">,
  ): Promise<store.PosHardwareProfileRow> {
    const terminal = await posStore.findTerminalById(input.terminalId);
    if (terminal === undefined) {
      throw new PosHardwareProfileInvalidError(`terminal ${input.terminalId} is not registered`);
    }
    validateOverrides(input.overrides);
    const twin = (await store.listProfiles(input.terminalId, 500)).find(
      (row) =>
        row.isActive &&
        row.deviceKind === input.deviceKind &&
        (row.serialPath ?? null) === (input.serialPath ?? null),
    );
    if (twin !== undefined) {
      throw new PosHardwareProfileActiveExistsError({
        deviceKind: input.deviceKind,
        terminalId: input.terminalId,
        serialPath: input.serialPath,
      });
    }
    let id = "";
    try {
      id = await store.insertProfile({ ...input, createdBy: actorId });
    } catch (cause) {
      // The uq backstop's own catch — the race lost to a concurrent twin.
      if (cause instanceof Error && cause.message.includes("uq_pos_hardware_profiles_active")) {
        throw new PosHardwareProfileActiveExistsError({
          deviceKind: input.deviceKind,
          terminalId: input.terminalId,
          serialPath: input.serialPath,
        });
      }
      throw cause;
    }
    await this.audit.record({
      action: "pos.hardware_profile_created",
      entityType: "pos_hardware_profile",
      entityId: id,
      actorId: actorId ?? undefined,
      after: { deviceKind: input.deviceKind, connection: input.connection, terminalId: input.terminalId },
    });
    const row = await store.findProfileById(id);
    if (row === undefined) {
      throw new PosHardwareProfileNotFoundError(id);
    }
    return row;
  }

  async update(
    actorId: string | null,
    id: string,
    input: store.UpdateProfileInput,
  ): Promise<store.PosHardwareProfileRow> {
    const existing = await store.findProfileById(id);
    if (existing === undefined) {
      throw new PosHardwareProfileNotFoundError(id);
    }
    if (input.overrides !== undefined) {
      validateOverrides(input.overrides);
    }
    try {
      await store.updateProfile(id, input);
    } catch (cause) {
      if (cause instanceof Error && cause.message.includes("uq_pos_hardware_profiles_active")) {
        throw new PosHardwareProfileActiveExistsError({
          deviceKind: existing.deviceKind,
          terminalId: existing.terminalId,
          serialPath: input.serialPath ?? existing.serialPath,
        });
      }
      throw cause;
    }
    await this.audit.record({
      action: "pos.hardware_profile_updated",
      entityType: "pos_hardware_profile",
      entityId: id,
      actorId: actorId ?? undefined,
      after: { isActive: input.isActive ?? existing.isActive },
    });
    const row = await store.findProfileById(id);
    if (row === undefined) {
      throw new PosHardwareProfileNotFoundError(id);
    }
    return row;
  }

  /** The panel's test-ack stamp: the W-200 browser service's typed ack
   * (transport + detail) lands on the row — the register keeps the
   * physical evidence trail (the headless sandbox proves the bytes; the
   * owner's on-site checklist rides the physical acks, disclosed). */
  async recordTestResult(
    actorId: string | null,
    id: string,
    result: string,
  ): Promise<store.PosHardwareProfileRow> {
    const existing = await store.findProfileById(id);
    if (existing === undefined) {
      throw new PosHardwareProfileNotFoundError(id);
    }
    await store.stampTestResult(id, result.slice(0, 200));
    await this.audit.record({
      action: "pos.hardware_profile_tested",
      entityType: "pos_hardware_profile",
      entityId: id,
      actorId: actorId ?? undefined,
      after: { lastTestResult: result.slice(0, 200) },
    });
    const row = await store.findProfileById(id);
    if (row === undefined) {
      throw new PosHardwareProfileNotFoundError(id);
    }
    return row;
  }
}
