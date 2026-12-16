/**
 * PHASE-064 (W-250 — T-03) — the tenant AI settings service: the
 * opt-in (DEFAULT OFF — INV-045's own floor), the provider
 * configuration as data (the port law — secret fields SEALED at write
 * time per the 041 envelope discipline, never returned to the client),
 * and the cost caps. Every write audited (the standing law).
 */
import { Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/application/audit.service";
import * as store from "../infrastructure/ai.store";
import {
  findModelAdapterDescriptor,
  resolveAdapterFamily,
  type ResolvedAdapterFamily,
} from "./model-adapter-registry";
import {
  AiProviderMisconfiguredError,
} from "../domain/ai-errors";
import { openSecret, sealSecret } from "../../identity/infrastructure/secret-envelope";

/** The write shape (the controller's zod validates; the service
 * enforces the provider-law floors). */
export interface UpdateAiSettingsInput {
  readonly optIn: boolean;
  readonly providerId: string;
  readonly providerConfig: {
    readonly model?: string;
    readonly baseUrl?: string;
    /** A PLAINTEXT apiKey arrives here and is SEALED before persistence. */
    readonly apiKey?: string;
    readonly inputCostPer1kTokens?: string;
    readonly outputCostPer1kTokens?: string;
    readonly extractionCostPerCall?: string;
    readonly transcriptionCostPerCall?: string;
    readonly notes?: string;
  };
  readonly monthlyCostCap: string;
  readonly alertThresholdPct: string;
  readonly costCurrency: string;
  readonly noTrainingAck: boolean;
  readonly note?: string;
  readonly noteAr?: string;
}

/** The READ shape — secrets NEVER returned: the apiKey surfaces only as
 * a configured/unconfigured flag (the 041 provider-catalog law). */
export interface AiSettingsView {
  readonly optIn: boolean;
  readonly providerId: string;
  readonly providerLabel: string;
  readonly providerLabelAr: string;
  readonly model: string;
  readonly baseUrl: string | null;
  readonly apiKeyConfigured: boolean;
  readonly monthlyCostCap: string;
  readonly alertThresholdPct: string;
  readonly costCurrency: string;
  readonly note: string | null;
  readonly noteAr: string | null;
  readonly requiresNoTrainingAck: boolean;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class AiSettingsService {
  constructor(private readonly audit: AuditService) {}

  /** The settings view (the fail-closed default when no row exists). */
  async view(): Promise<AiSettingsView> {
    const row = await store.readSettings();
    const providerId = row?.provider_id ?? "scripted";
    const descriptor = findModelAdapterDescriptor(providerId);
    const config = (row?.provider_config ?? {}) as Record<string, unknown>;
    return {
      optIn: row?.opt_in ?? false,
      providerId,
      providerLabel: descriptor?.label ?? providerId,
      providerLabelAr: descriptor?.labelAr ?? providerId,
      model: typeof config.model === "string" ? config.model : "",
      baseUrl: typeof config.baseUrl === "string" ? config.baseUrl : null,
      apiKeyConfigured: typeof config.apiKeyEnvelope === "string" && config.apiKeyEnvelope !== "",
      monthlyCostCap: row?.monthly_cost_cap ?? "0",
      alertThresholdPct: row?.alert_threshold_pct ?? "80.00",
      costCurrency: row?.cost_currency ?? "USD",
      note: row?.note ?? null,
      noteAr: row?.note_ar ?? null,
      requiresNoTrainingAck: descriptor?.requiresNoTrainingAck ?? false,
    };
  }

  /** The opt-in + cap floor the usage plane asserts before every call
   * (INV-045's clauses 1/4 — the fail-closed default honored when the
   * row is absent: a fresh tenant is OFF by construction). */
  async guardrails(): Promise<{ optIn: boolean; cap: string; thresholdPct: string; currency: string }> {
    const row = await store.readSettings();
    return {
      optIn: row?.opt_in ?? false,
      cap: row?.monthly_cost_cap ?? "0",
      thresholdPct: row?.alert_threshold_pct ?? "80.00",
      currency: row?.cost_currency ?? "USD",
    };
  }

  /** The owner's write (the controller enforces ai.settings.manage).
   * The no-training clause ack is REQUIRED for the live provider; the
   * apiKey is SEALED at write time; the misconfigured provider is the
   * typed refusal. */
  async update(actorId: string, input: UpdateAiSettingsInput): Promise<AiSettingsView> {
    const descriptor = findModelAdapterDescriptor(input.providerId);
    if (descriptor === undefined) {
      throw new AiProviderMisconfiguredError(`unknown provider id '${input.providerId}'`);
    }
    if (descriptor.requiresNoTrainingAck && !input.noTrainingAck) {
      throw new AiProviderMisconfiguredError(
        "the no-training clause acknowledgment is required for this provider (the adapter contract clause 1)",
      );
    }
    if (descriptor.requiresBaseUrl && (input.providerConfig.baseUrl ?? "") === "") {
      throw new AiProviderMisconfiguredError("this provider requires baseUrl");
    }
    if (descriptor.requiresApiKey && (input.providerConfig.apiKey ?? "") === "") {
      throw new AiProviderMisconfiguredError("this provider requires apiKey");
    }
    // The sealed envelope: the plaintext key never persists (the 041
    // law). A missing apiKey on update KEEPS the existing envelope.
    const existing = await store.readSettings();
    const existingConfig = (existing?.provider_config ?? {}) as Record<string, unknown>;
    const apiKeyEnvelope =
      input.providerConfig.apiKey !== undefined && input.providerConfig.apiKey !== ""
        ? sealSecret(input.providerConfig.apiKey)
        : typeof existingConfig.apiKeyEnvelope === "string" && input.providerId === existing?.provider_id
          ? existingConfig.apiKeyEnvelope
          : null;
    const persistedConfig: Record<string, unknown> = {
      model: input.providerConfig.model ?? "",
      baseUrl: input.providerConfig.baseUrl ?? "",
      ...(apiKeyEnvelope !== null ? { apiKeyEnvelope } : {}),
      ...(input.providerConfig.inputCostPer1kTokens !== undefined
        ? { inputCostPer1kTokens: input.providerConfig.inputCostPer1kTokens }
        : {}),
      ...(input.providerConfig.outputCostPer1kTokens !== undefined
        ? { outputCostPer1kTokens: input.providerConfig.outputCostPer1kTokens }
        : {}),
      ...(input.providerConfig.extractionCostPerCall !== undefined
        ? { extractionCostPerCall: input.providerConfig.extractionCostPerCall }
        : {}),
      ...(input.providerConfig.transcriptionCostPerCall !== undefined
        ? { transcriptionCostPerCall: input.providerConfig.transcriptionCostPerCall }
        : {}),
      ...(input.providerConfig.notes !== undefined ? { notes: input.providerConfig.notes } : {}),
    };
    const before = await this.view();
    const row = await store.upsertSettings({
      optIn: input.optIn,
      providerId: input.providerId,
      providerConfig: persistedConfig,
      monthlyCostCap: input.monthlyCostCap,
      alertThresholdPct: input.alertThresholdPct,
      costCurrency: input.costCurrency,
      note: input.note ?? null,
      noteAr: input.noteAr ?? null,
    });
    await this.audit.record({
      action: "ai.settings.updated",
      entityType: "ai_settings",
      entityId: row.id,
      actorId,
      before: {
        optIn: before.optIn,
        providerId: before.providerId,
        monthlyCostCap: before.monthlyCostCap,
      },
      after: {
        optIn: input.optIn,
        providerId: input.providerId,
        monthlyCostCap: input.monthlyCostCap,
        apiKeyConfigured: apiKeyEnvelope !== null,
      },
    });
    return this.view();
  }

  /** Resolve the adapter family for the tenant's CURRENT provider
   * config (the usage plane's entry point — the port law). */
  async resolveAdapters(): Promise<ResolvedAdapterFamily> {
    const row = await store.readSettings();
    const config = (row?.provider_config ?? {}) as Record<string, unknown>;
    const envelope = typeof config.apiKeyEnvelope === "string" ? config.apiKeyEnvelope : undefined;
    let apiKey: string | undefined;
    if (envelope !== undefined) {
      try {
        apiKey = openSecret(envelope);
      } catch {
        throw new AiProviderMisconfiguredError(
          "the sealed apiKey envelope does not open (rotate the key at the settings plane)",
        );
      }
    }
    return resolveAdapterFamily({
      providerId: row?.provider_id ?? "scripted",
      model: typeof config.model === "string" ? config.model : "",
      baseUrl: typeof config.baseUrl === "string" ? config.baseUrl : undefined,
      apiKeyEnvelope: apiKey,
      secretOpener: (key) => key,
    });
  }

  /** The cost floors for the usage accounting (the D-19 inputs). */
  async costFloors(): Promise<{
    inputPer1k: string;
    outputPer1k: string;
    extractionPerCall: string;
    transcriptionPerCall: string;
  }> {
    const row = await store.readSettings();
    const config = (row?.provider_config ?? {}) as Record<string, unknown>;
    const str = (key: string, fallback: string): string =>
      typeof config[key] === "string" ? (config[key] as string) : fallback;
    return {
      inputPer1k: str("inputCostPer1kTokens", "0"),
      outputPer1k: str("outputCostPer1kTokens", "0"),
      extractionPerCall: str("extractionCostPerCall", "0"),
      transcriptionPerCall: str("transcriptionCostPerCall", "0"),
    };
  }

  /** True when the actor id is a uuid (the store's FK floor). */
  static isActorId(value: string | null | undefined): value is string {
    return typeof value === "string" && UUID_RE.test(value);
  }
}
