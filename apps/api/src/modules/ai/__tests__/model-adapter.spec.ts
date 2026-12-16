import { describe, expect, it } from "vitest";

import type {
  CompletionRequest,
  CompletionResponse,
  InvoiceExtraction,
  ModelAdapterPort,
} from "../domain/model-adapter";
import {
  AiProviderMisconfiguredError,
  AiProviderUnavailableError,
} from "../domain/ai-errors";
import { ScriptedModelAdapter, type ScriptedTurn } from "../application/model-adapters/scripted-adapter";
import {
  MODEL_ADAPTER_REGISTRY,
  findModelAdapterDescriptor,
  resolveAdapterFamily,
} from "../application/model-adapter-registry";

/**
 * PHASE-064 (T-02) — the model-adapter port + the scripted provider +
 * the registry spec, incl. THE TWO-PROVIDER GOLDEN ARM (acceptance #8):
 * the SAME golden conversation set passes under TWO different provider
 * configurations (scripted-A vs scripted-B — different fixture scripts
 * and response styles) with ZERO feature-code changes (the provider id
 * is data; the orchestrator under test is the same code object).
 */

// -- the golden conversation set (the two-provider acceptance arm) ------

/** The golden set's tools (the whitelist's own shape — DATA). */
const GOLDEN_TOOLS = [
  {
    name: "gl_balance",
    description: "The GL trial balance summary for a period",
    parameters: { type: "object", properties: { dateFrom: { type: "string" } } },
  },
] as const;

/** The golden conversation: an Arabic question → a tool call → the
 * tool's answer → the final composed answer with its source link. */
function goldenConversation(): CompletionRequest[] {
  return [
    {
      messages: [
        { role: "system", content: "You are the Arabic-first ERP copilot." },
        { role: "user", content: "ما رصيد الأستاذ لهذا الشهر؟" },
      ],
      tools: GOLDEN_TOOLS,
      toolChoice: "auto",
    },
    {
      messages: [
        { role: "system", content: "You are the Arabic-first ERP copilot." },
        { role: "user", content: "ما رصيد الأستاذ لهذا الشهر؟" },
        {
          role: "assistant",
          content: "",
          toolCalls: [
            {
              id: "call-1",
              name: "gl_balance",
              argumentsJson: '{"dateFrom":"2026-12-01"}',
            },
          ],
        },
        {
          role: "tool",
          name: "gl_balance",
          toolCallId: "call-1",
          content: '{"netDebit":"100000.0000","netCredit":"100000.0000"}',
        },
      ],
      tools: GOLDEN_TOOLS,
    },
  ];
}

/** The orchestrator under test — ONE code object, the provider is DATA
 * (the two-provider law: this function never changes between arms). */
async function runGoldenConversation(
  adapter: ModelAdapterPort,
): Promise<{ steps: CompletionResponse[]; usedTool: boolean; answered: boolean }> {
  const steps: CompletionResponse[] = [];
  for (const request of goldenConversation()) {
    steps.push(await adapter.complete(request));
  }
  return {
    steps,
    usedTool: steps[0]?.toolCalls?.some((call) => call.name === "gl_balance") ?? false,
    answered: /الرصيد|رصيد/.test(steps[1]?.content ?? "") || (steps[1]?.content.length ?? 0) > 0,
  };
}

// -- provider A: the concise fixtures -------------------------------------

const PROVIDER_A_SCRIPT: readonly ScriptedTurn[] = [
  {
    toolCalls: [{ id: "call-1", name: "gl_balance", argumentsJson: '{"dateFrom":"2026-12-01"}' }],
    finishReason: "tool_calls",
    usage: { promptTokens: 120, completionTokens: 12 },
  },
  {
    content: "الرصيد متوازن: المدين 100,000 والدائن 100,000 (المصدر: ميزان المراجعة).",
    finishReason: "stop",
    usage: { promptTokens: 210, completionTokens: 24 },
  },
];

// -- provider B: a DIFFERENT response style over the same golden set ------

const PROVIDER_B_SCRIPT: readonly ScriptedTurn[] = [
  {
    toolCalls: [
      { id: "b-1", name: "gl_balance", argumentsJson: '{"dateFrom":"2026-12-01"}' },
    ],
    finishReason: "tool_calls",
    usage: { promptTokens: 130, completionTokens: 15 },
  },
  {
    content:
      "تبين ميزان المراجعة أن المدين يساوي الدائن عند 100,000 — الرصيد متوازن بالكامل لهذا الشهر.",
    finishReason: "stop",
    usage: { promptTokens: 220, completionTokens: 30 },
  },
];

describe("PHASE-064 T-02 — the model-adapter port + the scripted provider", () => {
  it("the scripted adapter replays its fixture turns deterministically (the tests' provider)", async () => {
    const adapter = new ScriptedModelAdapter(PROVIDER_A_SCRIPT, "scripted-a");
    const first = await adapter.complete(goldenConversation()[0]!);
    expect(first.toolCalls).toHaveLength(1);
    expect(first.toolCalls[0]?.name).toBe("gl_balance");
    expect(first.finishReason).toBe("tool_calls");
    expect(first.usage.promptTokens).toBe(120);
    const second = await adapter.complete(goldenConversation()[1]!);
    expect(second.content).toContain("الرصيد متوازن");
    expect(second.finishReason).toBe("stop");
  });

  it("the DEGRADED FLOOR: without a script the adapter throws the typed unconfigured refusal — NEVER a fabricated answer", async () => {
    const degraded = new ScriptedModelAdapter();
    await expect(degraded.complete(goldenConversation()[0]!)).rejects.toBeInstanceOf(
      AiProviderUnavailableError,
    );
    const exhausted = new ScriptedModelAdapter(PROVIDER_A_SCRIPT);
    await exhausted.complete(goldenConversation()[0]!);
    await exhausted.complete(goldenConversation()[1]!);
    await expect(exhausted.complete(goldenConversation()[0]!)).rejects.toBeInstanceOf(
      AiProviderUnavailableError,
    );
  });

  it("the scripted extraction adapter: a fixture extracts its golden invoice; an unknown document FAILS CLOSED", async () => {
    const { ScriptedExtractionAdapter } = await import(
      "../application/model-adapters/scripted-adapter"
    );
    const invoice: InvoiceExtraction = {
      supplierName: "شركة التوريدات الخليجية",
      supplierNameConfidence: 0.97,
      supplierTaxId: "300012345600003",
      supplierTaxIdConfidence: 0.93,
      invoiceNo: "INV-2026-118",
      invoiceNoConfidence: 0.98,
      invoiceDate: "2026-12-01",
      invoiceDateConfidence: 0.95,
      dueDate: "2027-01-01",
      dueDateConfidence: 0.9,
      currencyCode: "SAR",
      currencyCodeConfidence: 0.99,
      lines: [
        {
          description: "ورق تصوير A4",
          descriptionConfidence: 0.95,
          qty: "20",
          qtyConfidence: 0.96,
          unitPrice: "125.0000",
          unitPriceConfidence: 0.94,
        },
      ],
      vatTotal: "157.5000",
      vatTotalConfidence: 0.92,
      netTotal: "2500.0000",
      netTotalConfidence: 0.93,
      grossTotal: "2657.5000",
      grossTotalConfidence: 0.93,
      usageTokens: 880,
    };
    const adapter = new ScriptedExtractionAdapter({ "fixture-invoice-1": invoice });
    const extracted = await adapter.extractInvoice({
      mimeType: "image/png",
      dataBase64: "fixture-invoice-1",
    });
    expect(extracted.supplierName).toBe("شركة التوريدات الخليجية");
    expect(extracted.lines[0]?.unitPrice).toBe("125.0000");
    await expect(
      adapter.extractInvoice({ mimeType: "image/png", dataBase64: "unknown-doc" }),
    ).rejects.toBeInstanceOf(AiProviderUnavailableError);
  });

  it("the registry: the closed catalog carries the two shipped providers; the unknown id is the typed error", () => {
    expect(MODEL_ADAPTER_REGISTRY.map((d) => d.id)).toEqual(["scripted", "http-openai"]);
    expect(findModelAdapterDescriptor("http-openai")?.requiresNoTrainingAck).toBe(true);
    expect(findModelAdapterDescriptor("scripted")?.requiresNoTrainingAck).toBe(false);
    expect(() =>
      resolveAdapterFamily({ providerId: "vendor-x", model: "m" }),
    ).toThrow(AiProviderMisconfiguredError);
  });

  it("the registry resolves the scripted family (the degraded default: every arm fails closed)", async () => {
    const family = resolveAdapterFamily({ providerId: "scripted", model: "scripted-default" });
    await expect(
      family.chat.complete(goldenConversation()[0]!),
    ).rejects.toBeInstanceOf(AiProviderUnavailableError);
  });

  it("the registry resolves the http-openai family through the sealed-envelope opener (never a plaintext key in config)", async () => {
    const family = resolveAdapterFamily({
      providerId: "http-openai",
      model: "gwb-erp-1",
      baseUrl: "https://example.invalid/v1",
      apiKeyEnvelope: "v1:sealed",
      secretOpener: (envelope) => {
        expect(envelope).toBe("v1:sealed");
        return "resolved-key";
      },
    });
    expect(family.chat.id).toBe("http-openai");
    expect(family.chat.model).toBe("gwb-erp-1");
    // The misconfigured live provider is the typed error (missing baseUrl / envelope).
    expect(() =>
      resolveAdapterFamily({ providerId: "http-openai", model: "m" }),
    ).toThrow(AiProviderMisconfiguredError);
    expect(() =>
      resolveAdapterFamily({ providerId: "http-openai", model: "m", baseUrl: "https://x" }),
    ).toThrow(AiProviderMisconfiguredError);
  });

  it("THE TWO-PROVIDER GOLDEN ARM (acceptance #8): the same golden conversation passes under two provider configurations with ZERO feature-code changes", async () => {
    // Provider A: the concise fixtures.
    const providerA = new ScriptedModelAdapter(PROVIDER_A_SCRIPT, "scripted-a");
    const resultA = await runGoldenConversation(providerA);
    expect(resultA.usedTool).toBe(true);
    expect(resultA.answered).toBe(true);
    expect(resultA.steps).toHaveLength(2);

    // Provider B: a different response style over the SAME golden set —
    // the SAME runGoldenConversation code object (the feature code
    // NEVER changed between the arms; the provider is data).
    const providerB = new ScriptedModelAdapter(PROVIDER_B_SCRIPT, "scripted-b");
    const resultB = await runGoldenConversation(providerB);
    expect(resultB.usedTool).toBe(true);
    expect(resultB.answered).toBe(true);

    // Both arms answered through the SAME tool with DIFFERENT texts
    // (the port law proven: providers are interchangeable data).
    expect(resultA.steps[0]?.toolCalls[0]?.name).toBe(
      resultB.steps[0]?.toolCalls[0]?.name,
    );
    expect(resultA.steps[1]?.content).not.toBe(resultB.steps[1]?.content);
  });
});
