import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import { parseSecretRef } from "../../secrets/secrets.port";
import { FileSecretsDriver } from "../../secrets/file-secrets.driver";
import { buildSecretsRegistry, resolveEnvSecretRefs } from "../../secrets/secrets";

/**
 * PHASE-059 (W-160 — T-08, D-08, dated 2026-12-10): THE FILE-MODE
 * ROTATION DRILL — the runbook §7 EXECUTED ONCE as the acceptance
 * #7's own evidence («rotation runbook executed once as evidence»)
 * and joined to the regression battery after (the PHASE-024
 * secrets-rotation drill's own cadence law: the drill spec re-runs
 * with every battery execution; the timings print below are the
 * drill's evidence lines, captured at the wave's head into
 * `audit-evidence/phase059-w160/`).
 *
 * THE PROCEDURE (docs/operations/SECRETS_ROTATION_RUNBOOK.md §7 —
 * the adapter-plane rotation, FILE MODE):
 * 1. PROVISION the sealed vault (0600, the flat string map) with
 *    the CURRENT secret under its standing key.
 * 2. BOOT 1: the file driver reads the snapshot; the standing
 *    reference materializes the CURRENT value.
 * 3. ROTATE: generate the NEW secret; rewrite the vault file under
 *    THE SAME KEY (the reference never changes — the VALUE behind
 *    it rotates); the retired value LEAVES the file (the store's
 *    history scope is the store's own).
 * 4. BOOT 2: a FRESH driver (the restart IS the pickup — the
 *    snapshot law) materializes the NEW value through the SAME
 *    reference.
 * 5. THE CANARY: the OLD value resolves NOWHERE (the fresh
 *    snapshot holds only the new value — a rotated credential is
 *    dead to the platform).
 *
 * THE HONEST TIMINGS (end-to-end, printed by this spec):
 * `[secrets-file-rotation-drill] timings (ms)` — the §6 drill
 * log's evidence shape (the PHASE-024 drill's own print law).
 */

const drillDir = mkdtempSync(join(tmpdir(), "erp-secrets-rotation-w160-"));

afterAll(() => {
  rmSync(drillDir, { recursive: true, force: true });
});

describe("the file-mode rotation drill (the runbook §7, executed once as evidence + the regression battery)", () => {
  it("provision → boot 1 → rotate → boot 2 → the canary — with the timings printed", async () => {
    const t0 = performance.now();
    const vaultPath = join(drillDir, "vault.json");

    // 1. PROVISION: the sealed vault (0600, the flat string map) with the CURRENT secret.
    const currentSecret = `sk_live_current_${randomBytes(12).toString("hex")}`;
    writeFileSync(vaultPath, JSON.stringify({ payments_moyasar: currentSecret }, null, 2) + "\n", {
      mode: 0o600,
    });
    expect(statSync(vaultPath).mode & 0o777).toBe(0o600);
    const provisionMs = performance.now() - t0;

    // 2. BOOT 1: the standing reference materializes the CURRENT value.
    const t1 = performance.now();
    const boot1Registry = buildSecretsRegistry({ SECRETS_VAULT_FILE: vaultPath });
    const boot1Container = {
      PAYMENTS_MOYASAR_SECRET_KEY: "secretref://file/payments_moyasar",
    } as Record<string, unknown>;
    const boot1Keys = await resolveEnvSecretRefs(boot1Container as never, boot1Registry);
    const boot1Value = boot1Container.PAYMENTS_MOYASAR_SECRET_KEY as string;
    expect(boot1Keys).toEqual(["PAYMENTS_MOYASAR_SECRET_KEY"]);
    expect(boot1Value).toBe(currentSecret);
    const boot1Ms = performance.now() - t1;

    // 3. ROTATE: the NEW secret under THE SAME KEY; the retired value leaves the file.
    const t2 = performance.now();
    const newSecret = `sk_live_rotated_${randomBytes(12).toString("hex")}`;
    expect(newSecret).not.toBe(currentSecret);
    writeFileSync(vaultPath, JSON.stringify({ payments_moyasar: newSecret }, null, 2) + "\n", {
      mode: 0o600,
    });
    const rotateMs = performance.now() - t2;

    // 4. BOOT 2: a FRESH driver (the restart IS the pickup) through the SAME reference.
    const t3 = performance.now();
    const boot2Registry = buildSecretsRegistry({ SECRETS_VAULT_FILE: vaultPath });
    const boot2Container = {
      PAYMENTS_MOYASAR_SECRET_KEY: "secretref://file/payments_moyasar",
    } as Record<string, unknown>;
    await resolveEnvSecretRefs(boot2Container as never, boot2Registry);
    const boot2Value = boot2Container.PAYMENTS_MOYASAR_SECRET_KEY as string;
    expect(boot2Value).toBe(newSecret);
    const boot2Ms = performance.now() - t3;

    // 5. THE CANARY: the OLD value resolves NOWHERE — the fresh snapshot holds only the new value.
    const freshDriver = new FileSecretsDriver(vaultPath);
    const canaryValue = await freshDriver.resolve(
      parseSecretRef("secretref://file/payments_moyasar"),
    );
    expect(canaryValue).toBe(newSecret);
    expect(canaryValue).not.toBe(currentSecret);

    const totalMs = performance.now() - t0;
    // The drill's evidence lines (the §6 drill log's print law).
    console.log("[secrets-file-rotation-drill] timings (ms)", {
      provision: provisionMs.toFixed(2),
      boot1: boot1Ms.toFixed(2),
      rotate: rotateMs.toFixed(2),
      boot2: boot2Ms.toFixed(2),
      total: totalMs.toFixed(2),
      key: "payments_moyasar",
      pickup: "boot-2 (the restart IS the pickup — the snapshot law)",
    });
  });

  it("the reference is STABLE across the rotation (the env key and the ref never change — only the value)", async () => {
    const vaultPath = join(drillDir, "vault-stable-ref.json");
    const reference = "secretref://file/billing_webhook";
    const first = "whsec_first_" + "a".repeat(16);
    writeFileSync(vaultPath, JSON.stringify({ billing_webhook: first }, null, 2) + "\n", {
      mode: 0o600,
    });
    const registry1 = buildSecretsRegistry({ SECRETS_VAULT_FILE: vaultPath });
    const container = { BILLING_WEBHOOK_SECRET: reference } as Record<string, unknown>;
    await resolveEnvSecretRefs(container as never, registry1);
    const second = "whsec_second_" + "b".repeat(16);
    writeFileSync(vaultPath, JSON.stringify({ billing_webhook: second }, null, 2) + "\n", {
      mode: 0o600,
    });
    const registry2 = buildSecretsRegistry({ SECRETS_VAULT_FILE: vaultPath });
    const nextContainer = { BILLING_WEBHOOK_SECRET: reference } as Record<string, unknown>;
    await resolveEnvSecretRefs(nextContainer as never, registry2);
    expect(container.BILLING_WEBHOOK_SECRET).toBe(first);
    expect(nextContainer.BILLING_WEBHOOK_SECRET).toBe(second);
    // The SAME reference, both boots — the rotation's whole point:
    // the declaration surface (the env key + the ref) is immutable.
    expect(nextContainer.BILLING_WEBHOOK_SECRET).not.toBe(container.BILLING_WEBHOOK_SECRET);
  });
});
