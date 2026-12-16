import { describe, expect, it } from "vitest";
import type { HttpProviderRequest } from "../../communication/application/providers/provider-http";

import {
  HttpOpenAiAdapter,
  HttpOpenAiExtractionAdapter,
  type OpenAiAdapterConfig,
} from "../application/model-adapters/http-openai-adapter";
import { AiProviderMisconfiguredError, AiProviderUnavailableError } from "../domain/ai-errors";

/**
 * PHASE-064 (T-02) — the http-openai wire-format spec behind a FAKE
 * transport (the 041 adapter-contract suite's own shape): the exact
 * wire (URL, the Bearer header, the body's messages/tools mapping),
 * the success/tool_calls/usage paths, and the failure paths (non-2xx,
 * the network throw, the non-JSON body) — the network is NEVER touched
 * from the test battery.
 */

interface Captured {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string;
}

function fakeTransport(status: number, body: string): {
  transport: (request: HttpProviderRequest) => Promise<{ status: number; body: string }>;
  calls: Captured[];
} {
  const calls: Captured[] = [];
  return {
    calls,
    transport: async (request) => {
      calls.push({
        url: request.url,
        method: request.method,
        headers: { ...(request.headers ?? {}) },
        body: request.body ?? "",
      });
      if (status === -1) {
        throw new Error("network unreachable (the fake transport's poison path)");
      }
      return { status, body };
    },
  };
}

const CONFIG: OpenAiAdapterConfig = {
  model: "gwb-erp-1",
  baseUrl: "https://ai.example.test/v1",
  apiKey: "resolved-key",
};

function successBody(): string {
  return JSON.stringify({
    choices: [
      {
        message: {
          content: "الرصيد متوازن عند 100,000",
          tool_calls: [
            {
              id: "call-9",
              type: "function",
              function: { name: "gl_balance", arguments: '{"dateFrom":"2026-12-01"}' },
            },
          ],
        },
        finish_reason: "tool_calls",
      },
    ],
    usage: { prompt_tokens: 150, completion_tokens: 22 },
  });
}

describe("PHASE-064 T-02 — the http-openai adapter wire format (the fake-transport law)", () => {
  it("the chat adapter posts the OpenAI wire shape: the URL, the Bearer header, the messages/tools mapping", async () => {
    const fake = fakeTransport(200, successBody());
    const adapter = new HttpOpenAiAdapter(CONFIG, fake.transport);
    const response = await adapter.complete({
      messages: [
        { role: "system", content: "sys" },
        { role: "user", content: "ما الرصيد؟" },
        {
          role: "assistant",
          content: "",
          toolCalls: [{ id: "call-1", name: "gl_balance", argumentsJson: "{}" }],
        },
        { role: "tool", name: "gl_balance", toolCallId: "call-1", content: "{}" },
      ],
      tools: [
        {
          name: "gl_balance",
          description: "The GL trial balance summary",
          parameters: { type: "object", properties: {} },
        },
      ],
      toolChoice: "auto",
      maxTokens: 500,
      temperature: 0.2,
    });
    expect(fake.calls).toHaveLength(1);
    const call = fake.calls[0]!;
    expect(call.url).toBe("https://ai.example.test/v1/chat/completions");
    expect(call.method).toBe("POST");
    expect(call.headers.authorization).toBe("Bearer resolved-key");
    expect(call.headers["content-type"]).toBe("application/json");
    const body = JSON.parse(call.body) as Record<string, unknown>;
    expect(body.model).toBe("gwb-erp-1");
    expect(body.max_tokens).toBe(500);
    expect(body.temperature).toBe(0.2);
    const messages = body.messages as { role: string; tool_calls?: unknown; tool_call_id?: string }[];
    expect(messages).toHaveLength(4);
    expect(messages[2]?.tool_calls).toEqual([
      {
        id: "call-1",
        type: "function",
        function: { name: "gl_balance", arguments: "{}" },
      },
    ]);
    expect(messages[3]?.role).toBe("tool");
    expect(messages[3]?.tool_call_id).toBe("call-1");
    const tools = body.tools as { type: string; function: { name: string } }[];
    expect(tools[0]?.function.name).toBe("gl_balance");
    // The port-normalized response.
    expect(response.content).toContain("متوازن");
    expect(response.toolCalls[0]?.name).toBe("gl_balance");
    expect(response.finishReason).toBe("tool_calls");
    expect(response.usage.promptTokens).toBe(150);
    expect(response.usage.completionTokens).toBe(22);
  });

  it("the failure paths: non-2xx, the network throw, and the non-JSON body are the TYPED unavailability — never a fabricated answer", async () => {
    const http500 = fakeTransport(500, '{"error":"boom"}');
    const adapter500 = new HttpOpenAiAdapter(CONFIG, http500.transport);
    await expect(
      adapter500.complete({ messages: [{ role: "user", content: "x" }] }),
    ).rejects.toBeInstanceOf(AiProviderUnavailableError);

    const network = fakeTransport(-1, "");
    const adapterNetwork = new HttpOpenAiAdapter(CONFIG, network.transport);
    await expect(
      adapterNetwork.complete({ messages: [{ role: "user", content: "x" }] }),
    ).rejects.toBeInstanceOf(AiProviderUnavailableError);

    const notJson = fakeTransport(200, "not-json-at-all");
    const adapterJson = new HttpOpenAiAdapter(CONFIG, notJson.transport);
    await expect(
      adapterJson.complete({ messages: [{ role: "user", content: "x" }] }),
    ).rejects.toBeInstanceOf(AiProviderUnavailableError);
  });

  it("the misconfigured construction is the typed error (model + baseUrl + apiKey all required)", () => {
    expect(
      () => new HttpOpenAiAdapter({ model: "", baseUrl: "https://x", apiKey: "k" }),
    ).toThrow(AiProviderMisconfiguredError);
    expect(
      () => new HttpOpenAiAdapter({ model: "m", baseUrl: "", apiKey: "k" }),
    ).toThrow(AiProviderMisconfiguredError);
    expect(
      () => new HttpOpenAiAdapter({ model: "m", baseUrl: "https://x", apiKey: "" }),
    ).toThrow(AiProviderMisconfiguredError);
  });

  it("the extraction adapter parses the structured JSON answer into the per-field confidence shape (money as STRINGS)", async () => {
    const body = JSON.stringify({
      choices: [
        {
          message: {
            content: JSON.stringify({
              supplierName: "Gulf Supplies Co.",
              supplierNameConfidence: 0.96,
              invoiceNo: "INV-9",
              invoiceNoConfidence: 0.9,
              invoiceDate: "2026-12-01",
              invoiceDateConfidence: 0.9,
              currencyCode: "SAR",
              currencyCodeConfidence: 0.99,
              lines: [
                {
                  description: "Paper",
                  descriptionConfidence: 0.9,
                  qty: 20,
                  qtyConfidence: 0.9,
                  unitPrice: 125.5,
                  unitPriceConfidence: 0.88,
                },
              ],
              vatTotal: 157.5,
              vatTotalConfidence: 0.9,
              netTotal: 2510,
              netTotalConfidence: 0.9,
              grossTotal: 2667.5,
              grossTotalConfidence: 0.9,
            }),
          },
        },
      ],
      usage: { total_tokens: 900 },
    });
    const fake = fakeTransport(200, body);
    const adapter = new HttpOpenAiExtractionAdapter(CONFIG, fake.transport);
    const extracted = await adapter.extractInvoice({
      mimeType: "application/pdf",
      dataBase64: "Zml4dHVyZQ==",
    });
    // The money-decimals law: every numeric a canonical STRING.
    expect(extracted.vatTotal).toBe("157.5");
    expect(extracted.lines[0]?.qty).toBe("20");
    expect(extracted.lines[0]?.unitPrice).toBe("125.5");
    expect(extracted.supplierNameConfidence).toBe(0.96);
    expect(extracted.usageTokens).toBe(900);
    // A non-JSON answer stages NOTHING (the typed refusal).
    const badJson = fakeTransport(200, JSON.stringify({ choices: [{ message: { content: "{oops" } }] }));
    const badAdapter = new HttpOpenAiExtractionAdapter(CONFIG, badJson.transport);
    await expect(
      badAdapter.extractInvoice({ mimeType: "application/pdf", dataBase64: "eA==" }),
    ).rejects.toBeInstanceOf(AiProviderUnavailableError);
  });
});
