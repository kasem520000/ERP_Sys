import { beforeAll, describe, expect, it } from "vitest";

import {
  ensureTestDb,
  seedTenants,
  superuserClient,
  TENANT_A,
} from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { AuditService } from "../../modules/audit/application/audit.service";
import { ProviderConfigService } from "../../modules/communication/application/provider-config.service";
import { InboxService } from "../../modules/notifications/application/inbox-service";
import { OutboxService } from "../../modules/communication/application/outbox/outbox-service";
import { TemplateService } from "../../modules/communication/application/template-service";
import { AiSettingsService } from "../../modules/ai/application/ai-settings-service";
import { AiUsageService } from "../../modules/ai/application/ai-usage-service";
import {
  AiCostCapExceededError,
  AiNotOptedInError,
  AiProviderMisconfiguredError,
} from "../../modules/ai/domain/ai-errors";

/**
 * PHASE-064 (W-250 — T-03) · `ai-guardrails.db.spec` — THE INV-045
 * NEGATIVE TEETH over the REAL services (the four guardrail clauses as
 * executable invariants — acceptance #7 + the INV-045 canon row's own
 * test citations; the phase doc §6's negative tests):
 *
 * - N1 THE OPT-IN DEFAULT OFF on a fresh tenant (no settings row → the
 *   fail-closed shape: opt_in FALSE + cap 0; assertCanSpend refuses
 *   with the typed AiNotOptedInError);
 * - N2 THE COST HARD STOP (clause (4)): at the cap, assertCanSpend
 *   refuses with the typed AiCostCapExceededError; the crossing-edge
 *   notices land in the 041 outbox (THRESHOLD + CAP — at most once
 *   each per period by construction);
 * - N3 THE RECORDING LAW (clause (3)): every recordCall lands BOTH an
 *   ai_interactions row (actor/feature/provider/disposition) AND an
 *   ai_cost_ledgers row (the month-to-date source);
 * - N4 THE SETTINGS FLOORS (clause (1)'s config side): the
 *   no-training ack REQUIRED for the live provider; the unknown
 *   provider the typed refusal; the apiKey SEALED at write time (the
 *   view surfaces configured/unconfigured only — never the key; the
 *   persisted config carries the v1 envelope); every write audited.
 *
 * The permission-scoping refusal (acceptance #2) rides the tool
 * whitelist wave (W-251) over the real copilot service; the
 * no-auto-write proof (acceptance #3) rides the OCR/suggester waves —
 * each wave re-arms its own teeth at its claim site.
 */

const GUARD_ACTOR = "64020000-0000-4000-8000-000000000064";

const audit = new AuditService(new DrizzleAuditStore());
const settings = new AiSettingsService(audit);
const usage = new AiUsageService(
  settings,
  new OutboxService(new ProviderConfigService(), new InboxService()),
  new TemplateService(),
);

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  await seedTenants(su);
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, 'ai-guard-a@testerp.local', 'AI Guard A', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [GUARD_ACTOR],
  );
  // The owner membership (the crossing notices' recipient lookup — the
  // first owner-role membership; the cmms-expiry-sweep precedent: a
  // tenant-level owner role instance carrying the template's grants).
  const ownerTemplate = await su.query<{ id: string }>(
    `SELECT id FROM roles WHERE tenant_id IS NULL AND key = 'owner'`,
  );
  const tenantOwnerRoleId = "64020000-0000-4000-8000-0000000000bb";
  await su.query(
    `INSERT INTO roles (id, tenant_id, key, name, name_ar, is_system)
     VALUES ($1, $2, 'owner', 'Owner', 'المالك', false)
     ON CONFLICT (id) DO NOTHING`,
    [tenantOwnerRoleId, TENANT_A],
  );
  await su.query(
    `INSERT INTO role_permissions (role_id, tenant_id, permission_id)
     SELECT $1, $2, rp.permission_id FROM role_permissions rp
      JOIN roles r ON r.id = rp.role_id WHERE r.id = $3
       AND NOT EXISTS (
         SELECT 1 FROM role_permissions x
          WHERE x.role_id = $1 AND x.permission_id = rp.permission_id
       )`,
    [tenantOwnerRoleId, TENANT_A, ownerTemplate.rows[0]!.id],
  );
  await su.query(
    `INSERT INTO memberships (id, tenant_id, user_id, role_id)
     VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`,
    ["64020000-0000-4000-8000-0000000000aa", TENANT_A, GUARD_ACTOR, tenantOwnerRoleId],
  );
  await su.end();
});

describe("PHASE-064 W-250 — THE INV-045 NEGATIVE TEETH (the guardrails as executable invariants)", () => {
  it("N1 THE OPT-IN DEFAULT OFF: a fresh tenant (no row) is OFF by construction; the pre-call gate refuses with the typed error", async () => {
    const su = await superuserClient();
    const rows = await su.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM ai_settings WHERE tenant_id = $1`,
      [TENANT_A],
    );
    // The fresh-tenant arm (this spec's TENANT_A carries no settings row
    // until N4 writes one — the order is the proof).
    expect(rows.rows[0]?.n).toBe(0);
    await su.end();
    await withTenant(TENANT_A, async () => {
      const guardrails = await settings.guardrails();
      expect(guardrails.optIn).toBe(false);
      expect(guardrails.cap).toBe("0");
      await expect(usage.assertCanSpend()).rejects.toBeInstanceOf(AiNotOptedInError);
    });
  });

  it("N4-first THE SETTINGS FLOORS: the no-training ack REQUIRED; the unknown provider the typed refusal; the apiKey SEALED (the view never returns it); every write audited", async () => {
    await withTenant(TENANT_A, async () => {
      // The unknown provider.
      await expect(
        settings.update(GUARD_ACTOR, {
          optIn: false,
          providerId: "vendor-x",
          providerConfig: {},
          monthlyCostCap: "0",
          alertThresholdPct: "80.00",
          costCurrency: "USD",
          noTrainingAck: true,
        }),
      ).rejects.toBeInstanceOf(AiProviderMisconfiguredError);
      // The live provider WITHOUT the no-training ack.
      await expect(
        settings.update(GUARD_ACTOR, {
          optIn: false,
          providerId: "http-openai",
          providerConfig: { model: "m", baseUrl: "https://x.test/v1", apiKey: "k" },
          monthlyCostCap: "0",
          alertThresholdPct: "80.00",
          costCurrency: "USD",
          noTrainingAck: false,
        }),
      ).rejects.toBeInstanceOf(AiProviderMisconfiguredError);
      // The live provider WITH the ack — the apiKey SEALED at write time.
      const view = await settings.update(GUARD_ACTOR, {
        optIn: true,
        providerId: "http-openai",
        providerConfig: {
          model: "gwb-erp-1",
          baseUrl: "https://ai.example.test/v1",
          apiKey: "the-plaintext-key",
          inputCostPer1kTokens: "0.0015",
          outputCostPer1kTokens: "0.006",
        },
        monthlyCostCap: "10.0000",
        alertThresholdPct: "80.00",
        costCurrency: "USD",
        noTrainingAck: true,
      });
      expect(view.optIn).toBe(true);
      expect(view.apiKeyConfigured).toBe(true);
      expect(view.monthlyCostCap).toBe("10.0000");
      // THE SEALED FLOOR: the view NEVER carries the key (the JSON of
      // the whole view must not contain it).
      expect(JSON.stringify(view)).not.toContain("the-plaintext-key");
    });
    const su = await superuserClient();
    const persisted = await su.query<{ provider_config: Record<string, unknown> }>(
      `SELECT provider_config FROM ai_settings WHERE tenant_id = $1`,
      [TENANT_A],
    );
    const envelope = persisted.rows[0]?.provider_config.apiKeyEnvelope;
    expect(typeof envelope).toBe("string");
    expect((envelope as string).startsWith("v1:")).toBe(true);
    expect(JSON.stringify(persisted.rows[0])).not.toContain("the-plaintext-key");
    // Every write audited (the standing law).
    const auditRow = await su.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM audit_events
        WHERE tenant_id = $1 AND action = 'ai.settings.updated'`,
      [TENANT_A],
    );
    expect(auditRow.rows[0]?.n).toBeGreaterThan(0);
    await su.end();
  });

  it("N3 THE RECORDING LAW: every recordCall lands BOTH the audit row and the cost row (the month-to-date source)", async () => {
    await withTenant(TENANT_A, async () => {
      const interactionId = await usage.recordCall({
        actorUserId: GUARD_ACTOR,
        feature: "copilot",
        providerId: "http-openai",
        model: "gwb-erp-1",
        promptTokens: 120,
        completionTokens: 45,
        toolCalls: [{ name: "gl_balance", outcome: "answered" }],
        outcome: { answerSha: "probe" },
        disposition: "answered",
        durationMs: 900,
        costAmount: "0.0045",
        currencyCode: "USD",
      });
      expect(interactionId).toMatch(/^[0-9a-f-]{36}$/);
      const month = await usage.monthToDate();
      expect(Number.parseFloat(month.spent)).toBeGreaterThan(0);
    });
    const su = await superuserClient();
    const interaction = await su.query<{
      actor_user_id: string;
      disposition: string;
      feature: string;
    }>(
      `SELECT actor_user_id, disposition, feature FROM ai_interactions
        WHERE tenant_id = $1 AND feature = 'copilot' ORDER BY created_at DESC LIMIT 1`,
      [TENANT_A],
    );
    expect(interaction.rows[0]?.actor_user_id).toBe(GUARD_ACTOR);
    expect(interaction.rows[0]?.disposition).toBe("answered");
    const cost = await su.query<{ cost_amount: string; period_start: string }>(
      `SELECT cost_amount, period_start FROM ai_cost_ledgers
        WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [TENANT_A],
    );
    expect(cost.rows[0]?.cost_amount).toBe("0.0045");
    // pg maps `date` to Date — the ISO slice is the canonical string.
    const periodStart = cost.rows[0]?.period_start as Date | string;
    const periodText =
      periodStart instanceof Date ? periodStart.toISOString().slice(0, 10) : String(periodStart);
    expect(periodText).toMatch(/^\d{4}-\d{2}-01$/);
    await su.end();
  });

  it("N2 THE COST HARD STOP: at the cap the pre-call gate refuses with the typed error; the crossing-edge notices land in the 041 outbox", async () => {
    // The cap is 10.0000 with 0.0045 spent (N3). Fill to the threshold
    // band (80% = 8.00) then the cap: one call at 7.996 crosses the
    // threshold edge; the next call's gate refuses only AT the cap.
    await withTenant(TENANT_A, async () => {
      // 0.0045 + 7.9960 = 8.0005 — crosses the threshold (the CAP
      // notice fires at the spend >= cap edge).
      await usage.recordCall({
        actorUserId: GUARD_ACTOR,
        feature: "copilot",
        providerId: "http-openai",
        model: "gwb-erp-1",
        promptTokens: 100,
        completionTokens: 30,
        disposition: "answered",
        costAmount: "7.9960",
        currencyCode: "USD",
      });
      // The spend (8.0005) is under the cap (10) — the gate allows.
      await expect(usage.assertCanSpend()).resolves.toEqual({ allowed: true });
      // The threshold notice landed in the outbox.
    });
    let su = await superuserClient();
    const thresholdNotice = await su.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM outbound_messages
        WHERE tenant_id = $1 AND source_type = 'AI_COST_ALERT'
          AND payload->'data'->>'alert_kind' = 'THRESHOLD'`,
      [TENANT_A],
    );
    expect(thresholdNotice.rows[0]?.n).toBeGreaterThanOrEqual(1);
    await su.end();
    // The final call crosses the cap (8.0005 + 2.00 ≥ 10) — the CAP
    // notice; the NEXT gate refuses.
    await withTenant(TENANT_A, async () => {
      await usage.recordCall({
        actorUserId: GUARD_ACTOR,
        feature: "copilot",
        providerId: "http-openai",
        model: "gwb-erp-1",
        promptTokens: 100,
        completionTokens: 30,
        disposition: "answered",
        costAmount: "2.0000",
        currencyCode: "USD",
      });
      await expect(usage.assertCanSpend()).rejects.toBeInstanceOf(AiCostCapExceededError);
    });
    su = await superuserClient();
    const capNotice = await su.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM outbound_messages
        WHERE tenant_id = $1 AND source_type = 'AI_COST_ALERT'
          AND payload->'data'->>'alert_kind' = 'CAP'`,
      [TENANT_A],
    );
    expect(capNotice.rows[0]?.n).toBe(1);
    const thresholdOnly = await su.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM outbound_messages
        WHERE tenant_id = $1 AND source_type = 'AI_COST_ALERT'
          AND payload->'data'->>'alert_kind' = 'THRESHOLD'`,
      [TENANT_A],
    );
    // THE CROSSING-EDGE LAW: the threshold notice fired EXACTLY once.
    expect(thresholdOnly.rows[0]?.n).toBe(1);
    await su.end();
  });
});
