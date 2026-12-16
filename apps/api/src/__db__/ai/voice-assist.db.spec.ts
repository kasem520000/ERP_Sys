import { beforeAll, describe, expect, it } from "vitest";

import { ensureTestDb, superuserClient } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { VoiceService } from "../../modules/ai/application/voice-service";
import { AiSettingsService } from "../../modules/ai/application/ai-settings-service";
import { AiUsageService } from "../../modules/ai/application/ai-usage-service";
import { ScriptedSttAdapter } from "../../modules/ai/application/model-adapters/scripted-adapter";
import { OutboxService } from "../../modules/communication/application/outbox/outbox-service";
import { TemplateService } from "../../modules/communication/application/template-service";
import { AiNotOptedInError } from "../../modules/ai/domain/ai-errors";
import * as store from "../../modules/ai/infrastructure/ai.store";

/**
 * PHASE-064 (W-262 — T-14) · `voice-assist.db.spec` — THE VOICE ENTRY
 * ASSIST over the REAL registers (the master plan's D-13; the phase
 * doc §2 item 4 + DF-33 + acceptance #9):
 *
 * - (i) THE FAIL-CLOSED FLOOR FIRST: the tenant BEFORE the opt-in
 *   (no ai_settings row — the fail-closed default OFF) → the typed
 *   AiNotOptedInError + ZERO rows (nothing was spent).
 * - (ii) THE TRANSCRIBE ACT after the owner's opt-in: the scripted
 *   STT adapter's transcript SUGGESTION + ONE audited
 *   ai_interactions row (feature "voice", disposition "answered",
 *   the outcome's locale + mimeType + textLength — never the audio
 *   bytes) + ONE ai_cost_ledgers row (the transcriptionPerCall floor
 *   — D-19: a transcription IS a model call).
 * - (iii) THE AUDIO-BYTES LAW (D-13): the stored outcome carries NO
 *   audio member (the transcript is the record).
 */
const TENANT_VO = "640d0000-0000-4000-8000-000000000001";
const VO_ACTOR = "640d0000-0000-4000-8000-000000000064";
const VO_AUDIO = "dm9pY2UtZml4dHVyZS1hdWRpby1ieXRlcy1hYmNkZWY";

const audit = new AuditService(new DrizzleAuditStore());
const settings = new AiSettingsService(audit);
const usage = new AiUsageService(settings, {} as OutboxService, {} as TemplateService);
const voice = new VoiceService(settings, usage);

/** The tests' provider (the D-03 law): a scripted STT adapter whose
 * single fixture echoes the transcript. */
const scriptedSpeech = new ScriptedSttAdapter(
  { [VO_AUDIO]: { text: "دفعة مستهدفة للمورد شركة الوحدة", confidence: 0.92, usageTokens: 42 } },
  "scripted-voice",
);

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'AI Voice (test)', 'الملء الصوتي (فحص)', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_VO],
  );
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, 'voice-actor@testerp.local', 'AI Voice Actor', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [VO_ACTOR],
  );
  await su.end();
}, 240_000);

describe("PHASE-064 W-262 — the voice entry assist over the REAL registers", () => {
  it("(i) THE FAIL-CLOSED FLOOR: the tenant BEFORE the opt-in → the typed refusal, ZERO rows", async () => {
    await expect(
      withTenant(TENANT_VO, () =>
        voice.transcribe(
          {
            actorId: VO_ACTOR,
            mimeType: "audio/webm",
            audioBase64: VO_AUDIO,
            locale: "ar",
          },
          scriptedSpeech,
        ),
      ),
    ).rejects.toBeInstanceOf(AiNotOptedInError);
    const su = await superuserClient();
    const rows = await su.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM ai_interactions WHERE tenant_id = $1`,
      [TENANT_VO],
    );
    expect(rows.rows[0]?.n).toBe("0");
    await su.end();
  });

  it("(ii) THE TRANSCRIBE ACT after the owner's opt-in: the transcript SUGGESTION + ONE interaction + ONE cost row (feature voice, the transcriptionPerCall floor)", async () => {
    await withTenant(TENANT_VO, () =>
      store.upsertSettings({
        optIn: true,
        providerId: "scripted",
        providerConfig: {
          model: "scripted-voice",
          transcriptionCostPerCall: "0.0025",
        },
        monthlyCostCap: "100.0000",
        alertThresholdPct: "80.00",
        costCurrency: "USD",
        note: null,
        noteAr: null,
      }),
    );

    const transcript = await withTenant(TENANT_VO, () =>
      voice.transcribe(
        {
          actorId: VO_ACTOR,
          mimeType: "audio/webm",
          audioBase64: VO_AUDIO,
          locale: "ar",
        },
        scriptedSpeech,
      ),
    );
    // THE SUGGESTION (the user confirms at the form — never
    // auto-applied).
    expect(transcript.text).toBe("دفعة مستهدفة للمورد شركة الوحدة");
    expect(transcript.confidence).toBe(0.92);

    const su = await superuserClient();
    const interactions = await su.query<{
      feature: string;
      disposition: string;
      outcome: Record<string, unknown>;
      prompt_tokens: number | null;
      completion_tokens: number | null;
    }>(
      `SELECT feature, disposition, outcome, prompt_tokens, completion_tokens
         FROM ai_interactions WHERE tenant_id = $1 ORDER BY created_at`,
      [TENANT_VO],
    );
    expect(interactions.rows).toHaveLength(1);
    expect(interactions.rows[0]?.feature).toBe("voice");
    expect(interactions.rows[0]?.disposition).toBe("answered");
    expect(interactions.rows[0]?.outcome).toEqual({
      locale: "ar",
      mimeType: "audio/webm",
      textLength: "دفعة مستهدفة للمورد شركة الوحدة".length,
    });
    expect(interactions.rows[0]?.prompt_tokens).toBeNull();
    expect(interactions.rows[0]?.completion_tokens).toBe(42);
    const costs = await su.query<{ feature: string; cost_amount: string; currency_code: string }>(
      `SELECT feature, cost_amount::text, currency_code FROM ai_cost_ledgers WHERE tenant_id = $1`,
      [TENANT_VO],
    );
    expect(costs.rows).toHaveLength(1);
    expect(costs.rows[0]?.feature).toBe("voice");
    expect(costs.rows[0]?.cost_amount).toBe("0.0025");
    expect(costs.rows[0]?.currency_code).toBe("USD");
    await su.end();
  });

  it("(iii) THE AUDIO-BYTES LAW (D-13): the stored outcome carries NO audio member — the transcript is the record", async () => {
    const su = await superuserClient();
    const interactions = await su.query<{ outcome: Record<string, unknown> }>(
      `SELECT outcome FROM ai_interactions WHERE tenant_id = $1`,
      [TENANT_VO],
    );
    const outcome = interactions.rows[0]!.outcome;
    expect(Object.keys(outcome).sort()).toEqual(["locale", "mimeType", "textLength"]);
    const serialized = JSON.stringify(outcome);
    expect(serialized).not.toContain(VO_AUDIO);
    expect(serialized).not.toContain("audioBase64");
    await su.end();
  });
});
