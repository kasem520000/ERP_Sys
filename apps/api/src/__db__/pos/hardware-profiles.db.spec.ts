/**
 * PHASE-061 (W-202 — T-11/T-12, dated 2026-12-13) ·
 * `hardware-profiles.db.spec` — THE HARDWARE PROFILE REGISTER SUITE
 * (MASTER-PLAN §1 D-11: "per station (terminal FK) × device kind × the
 * connection config · the vendor/product ids · the jsonb overrides · the
 * soft active flag"), against the REAL embedded PostgreSQL + the REAL
 * HardwareProfileService (the 0214 register's FIRST writer — never a
 * mocked seam):
 *
 * - H1 THE CREATE + THE REGISTER: a PRINTER profile over the fixture's
 *   terminal lands ACTIVE with the connection/vendor/product/overrides
 *   verbatim; the register lists it.
 * - H2 THE TERMINAL FK FLOOR: a create naming an unregistered terminal
 *   refuses the typed 422 (the validation class).
 * - H3 THE ACTIVE-COLLISION LAW: a second ACTIVE PRINTER on the SAME
 *   terminal refuses the typed 409 (the uq backstop's own catch — ONE
 *   active profile per terminal × kind × serial path, never a silent
 *   twin); a DIFFERENT kind (DISPLAY) co-exists fine.
 * - H4 THE SOFT-ACTIVE LAW: the deactivate is an UPDATE (is_active=false
 *   — the row stays, frozen evidence); the freed slot accepts a new
 *   ACTIVE twin.
 * - H5 THE TEST-ACK STAMP: the panel's test report stamps
 *   lastTestedAt/lastTestResult (the W-200 service's typed ack verbatim
 *   to 200 chars).
 * - H6 THE A7 NOT-FOUND: an update naming an unknown id refuses the
 *   typed 404 (unknown and foreign render identically).
 * - H7 THE OVERRIDES FLOORS: an unknown overrides key refuses the typed
 *   422 (a typo'd override that silently does nothing is the dishonest
 *   class); a bad drawerPin (7 — not a kick connector) refuses too.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import {
  HardwareProfileService,
  PosHardwareProfileActiveExistsError,
  PosHardwareProfileInvalidError,
  PosHardwareProfileNotFoundError,
} from "../../modules/pos/application/hardware-profile-service";
import {
  S_ACTOR,
  TENANT_S,
  setupSalesFixture,
  type SalesFixture,
} from "../sales/fixtures";

let fixture: SalesFixture;
let profiles: HardwareProfileService;
let terminalId = "";

const audit = new AuditService(new DrizzleAuditStore());

beforeAll(async () => {
  fixture = await setupSalesFixture();
  profiles = new HardwareProfileService(audit);

  // The dedicated terminal (independent of the other pos suites').
  await withTenant(TENANT_S, async () => {
    const { sql } = await import("drizzle-orm");
    const { requireTenantContext } = await import("../../infra/db/tenant-context");
    const tx = requireTenantContext().tx!;
    const id = "dddddddd-0000-4000-8000-0000000000b1";
    await tx.execute(sql`
      INSERT INTO pos_terminals (id, tenant_id, code, name, branch_id, cash_account_id,
                                 warehouse_id, receipt_size, status)
      VALUES (${id}, erp.current_tenant_id(), 'HW1', 'Hardware Panel Terminal', ${fixture.branchId},
              ${fixture.cashAccountId}, ${fixture.warehouseId}, '80mm', 'ACTIVE')
      ON CONFLICT (id) DO UPDATE SET status = 'ACTIVE'
    `);
    terminalId = id;
  });
}, 180_000);

describe("PHASE-061 W-202 the hardware profile register (T-11/T-12, D-11)", () => {
  it("H1: THE CREATE + THE REGISTER — the profile lands ACTIVE with every field verbatim", async () => {
    const row = await withTenant(TENANT_S, () =>
      profiles.create(S_ACTOR, {
        terminalId,
        deviceKind: "PRINTER",
        connection: "WEBUSB",
        vendorId: 0x04b8,
        productId: 0x0e03,
        serialPath: null,
        label: "Counter printer",
        labelAr: "طابعة الكاشير",
        overrides: { receiptSize: "80mm", drawerPin: 2 },
        note: null,
        noteAr: null,
      }),
    );
    expect(row).toMatchObject({
      terminalId,
      deviceKind: "PRINTER",
      connection: "WEBUSB",
      vendorId: 0x04b8,
      productId: 0x0e03,
      label: "Counter printer",
      labelAr: "طابعة الكاشير",
      isActive: true,
      overrides: { receiptSize: "80mm", drawerPin: 2 },
    });
    const register = await withTenant(TENANT_S, () => profiles.list(TENANT_S, terminalId, 100));
    expect(register.some((entry) => entry.id === row.id)).toBe(true);
  });

  it("H2: THE TERMINAL FK FLOOR — an unregistered terminal refuses the typed 422", async () => {
    await expect(
      withTenant(TENANT_S, () =>
        profiles.create(S_ACTOR, {
          terminalId: "dddddddd-0000-4000-8000-0000000000b9",
          deviceKind: "PRINTER",
          connection: "BRIDGE",
          vendorId: null,
          productId: null,
          serialPath: null,
          label: "Ghost printer",
          labelAr: null,
          overrides: {},
          note: null,
          noteAr: null,
        }),
      ),
    ).rejects.toBeInstanceOf(PosHardwareProfileInvalidError);
  });

  it("H3: THE ACTIVE-COLLISION LAW — a second ACTIVE twin refuses 409; a different kind co-exists", async () => {
    await expect(
      withTenant(TENANT_S, () =>
        profiles.create(S_ACTOR, {
          terminalId,
          deviceKind: "PRINTER",
          connection: "WEBSERIAL",
          vendorId: null,
          productId: null,
          serialPath: null,
          label: "Second printer",
          labelAr: null,
          overrides: {},
          note: null,
          noteAr: null,
        }),
      ),
    ).rejects.toBeInstanceOf(PosHardwareProfileActiveExistsError);
    // The DISPLAY kind is a DIFFERENT station slot — it co-exists.
    const display = await withTenant(TENANT_S, () =>
      profiles.create(S_ACTOR, {
        terminalId,
        deviceKind: "DISPLAY",
        connection: "WEBSERIAL",
        vendorId: null,
        productId: null,
        serialPath: null,
        label: "Pole display",
        labelAr: "شاشة العميل",
        overrides: { displayColumns: 20 },
        note: null,
        noteAr: null,
      }),
    );
    expect(display.deviceKind).toBe("DISPLAY");
  });

  it("H4: THE SOFT-ACTIVE LAW — the deactivate is an UPDATE (the row stays); the freed slot accepts a new ACTIVE twin", async () => {
    const register = await withTenant(TENANT_S, () => profiles.list(TENANT_S, terminalId, 100));
    const printer = register.find((row) => row.deviceKind === "PRINTER" && row.isActive);
    if (printer === undefined) throw new Error("the H1 printer is missing from the register");
    const flipped = await withTenant(TENANT_S, () =>
      profiles.update(S_ACTOR, printer.id, { isActive: false }),
    );
    expect(flipped.isActive).toBe(false);
    // The row is STILL in the register (frozen evidence, never a DELETE).
    const after = await withTenant(TENANT_S, () => profiles.list(TENANT_S, terminalId, 100));
    expect(after.some((row) => row.id === printer.id && !row.isActive)).toBe(true);
    // The freed slot accepts a new ACTIVE twin.
    const twin = await withTenant(TENANT_S, () =>
      profiles.create(S_ACTOR, {
        terminalId,
        deviceKind: "PRINTER",
        connection: "BRIDGE",
        vendorId: null,
        productId: null,
        serialPath: null,
        label: "Replacement printer",
        labelAr: null,
        overrides: {},
        note: null,
        noteAr: null,
      }),
    );
    expect(twin.isActive).toBe(true);
    // Clean the twin for the later cases' determinism.
    await withTenant(TENANT_S, () => profiles.update(S_ACTOR, twin.id, { isActive: false }));
  });

  it("H5: THE TEST-ACK STAMP — the panel's test report lands on the row (lastTestedAt + lastTestResult verbatim)", async () => {
    const register = await withTenant(TENANT_S, () => profiles.list(TENANT_S, terminalId, 100));
    const display = register.find((row) => row.deviceKind === "DISPLAY" && row.isActive);
    if (display === undefined) throw new Error("the H3 display is missing from the register");
    const stamped = await withTenant(TENANT_S, () =>
      profiles.recordTestResult(S_ACTOR, display.id, "WEBUSB ok — 2 rows written (42 bytes)"),
    );
    expect(stamped.lastTestResult).toBe("WEBUSB ok — 2 rows written (42 bytes)");
    expect(stamped.lastTestedAt === null).toBe(false);
  });

  it("H6: THE A7 NOT-FOUND — an update naming an unknown id refuses the typed 404", async () => {
    await expect(
      withTenant(TENANT_S, () =>
        profiles.update(S_ACTOR, "dddddddd-0000-4000-8000-0000000000bf", { label: "Ghost" }),
      ),
    ).rejects.toBeInstanceOf(PosHardwareProfileNotFoundError);
  });

  it("H7: THE OVERRIDES FLOORS — an unknown key refuses 422; a bad drawerPin refuses too (never a silently-dead override)", async () => {
    await expect(
      withTenant(TENANT_S, () =>
        profiles.create(S_ACTOR, {
          terminalId,
          deviceKind: "DRAWER",
          connection: "BRIDGE",
          vendorId: null,
          productId: null,
          serialPath: null,
          label: "Drawer",
          labelAr: null,
          overrides: { dialict: "escpos" } as Record<string, unknown>,
          note: null,
          noteAr: null,
        }),
      ),
    ).rejects.toBeInstanceOf(PosHardwareProfileInvalidError);
    await expect(
      withTenant(TENANT_S, () =>
        profiles.create(S_ACTOR, {
          terminalId,
          deviceKind: "DRAWER",
          connection: "BRIDGE",
          vendorId: null,
          productId: null,
          serialPath: null,
          label: "Drawer",
          labelAr: null,
          overrides: { drawerPin: 7 },
          note: null,
          noteAr: null,
        }),
      ),
    ).rejects.toBeInstanceOf(PosHardwareProfileInvalidError);
  });
});
