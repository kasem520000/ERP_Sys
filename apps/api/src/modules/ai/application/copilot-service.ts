/**
 * PHASE-064 (W-252 — T-04) — THE COPILOT SERVICE: the conversation
 * orchestration over the model-adapter port + the whitelisted tools
 * (D-04's tools-over-reports law + D-08's refusal contract). ONE ask =
 * the pre-call gate → the adapter resolution → the system prompt → the
 * tool loop → ONE audited + cost-accounted record (INV-045 clauses (3)+(4)).
 *
 * THE REFUSAL CONTRACT (the phase doc §2 item 1's own letter — facts
 * with provenance only, never advice, never improvisation):
 *
 * 1. EVERY ANSWER IS TOOL-BACKED (acceptance #4's refusal law): the
 *    service tracks whether ANY whitelisted tool executed; an answer
 *    with zero executed tools is NEVER relayed as an answer — the
 *    copilot composes its OWN deterministic out-of-coverage refusal and
 *    records disposition "refused" (an un-grounded model text would be
 *    improvisation wearing an answer's clothes).
 * 2. THE PERMISSION REFUSAL NEVER LEAKS (acceptance #2's answer-path
 *    arm): when assertToolPermission refuses, the tool NEVER executed —
 *    the model never saw the data — and the answer the user receives is
 *    the service's own refusal naming the tool + the missing permission
 *    (never the raw error, never the underlying record).
 * 3. MALFORMED TOOL INPUT NEVER EXECUTES: an unknown tool name, a
 *    non-JSON arguments payload, or a params-schema miss each compose
 *    the typed refusal answer — never a guessed execution.
 * 4. NO FINANCIAL ADVICE: the system prompt binds the model to the
 *    tools' facts with source citations, to refusing outside coverage,
 *    and to answering in the user's language; the refusal texts carry
 *    the same law on the answer plane.
 *
 * THE LOOP BUDGET: at most 4 adapter iterations per ask (a runaway
 * tool-loop guard — the 4th iteration without a final text composes the
 * honest loop-budget refusal, disposition "refused").
 */
import { Injectable } from "@nestjs/common";

import type { ChatMessage, ModelAdapterPort } from "../domain/model-adapter";
import { AiToolPermissionRefusedError } from "../domain/ai-errors";
import { AiSettingsService } from "./ai-settings-service";
import { AiUsageService } from "./ai-usage-service";
import { assertToolPermission, copilotToolDefinitions, findCopilotTool } from "./copilot-tools";

/** The tool-loop budget (a runaway guard — the copilot never spins). */
export const COPILOT_MAX_TOOL_ITERATIONS = 4;

export interface CopilotAskInput {
  readonly actorId: string | null;
  /** The acting user's OWN permission set (INV-045 clause (3) — every
   * tool call re-checks it; the controller resolves it from the
   * session, defaulting to the empty set when the guard carried none). */
  readonly identity: { readonly permissions: Set<string>; readonly locale: "ar" | "en" };
  readonly question: string;
}

export interface CopilotSourceLink {
  readonly label: string;
  readonly href: string;
}

export interface CopilotAskResult {
  readonly answer: string;
  readonly sources: readonly CopilotSourceLink[];
  readonly disposition: "answered" | "refused";
}

/** One executed tool's provenance (the tool result's own `source`
 * member — the report anchor + the exact params the executor ran). */
export interface CopilotToolSource {
  readonly reportKey: string;
  readonly params: Readonly<Record<string, unknown>>;
}

/**
 * THE SOURCE-LINK COMPOSITION (pure — the unit spec's own arm): every
 * executed tool's report anchor becomes a drill-down link into the
 * report workspace (`/{locale}/reports?report=…` + the params the
 * executor ran as the query args — the exact window the answer's facts
 * came from, never a generic report root). The label is the reportKey
 * (the registry's own stable id — identifiers never translate).
 */
export function composeSourceLinks(
  locale: "ar" | "en",
  executedTools: readonly CopilotToolSource[],
): CopilotSourceLink[] {
  const seen = new Set<string>();
  const links: CopilotSourceLink[] = [];
  for (const source of executedTools) {
    const search = new URLSearchParams();
    search.set("report", source.reportKey);
    for (const [key, value] of Object.entries(source.params)) {
      if (value === undefined) {
        continue;
      }
      search.set(key, Array.isArray(value) ? value.join(",") : String(value));
    }
    const href = `/${locale}/reports?${search.toString()}`;
    if (seen.has(href)) {
      continue; // the same tool at the same params cites once
    }
    seen.add(href);
    links.push({ label: source.reportKey, href });
  }
  return links;
}

/** The system prompt (Arabic-first — the refusal contract as the
 * model's own binding law; the EN mirror for the EN locale). */
export function copilotSystemPrompt(locale: "ar" | "en"): string {
  if (locale === "ar") {
    return [
      "أنت المساعد الذكي لنظام تخطيط موارد المؤسسات. تجيب فقط بالوقائع التي تعيدها الأدوات المتاحة لك",
      "(رصيد الأستاذ العام، كشف حساب العميل، توافر المخزون، أفضل الأصناف مبيعاً، ملخص أعمار الديون).",
      "القواعد الملزمة:",
      "١) لا تجيب أبداً من معرفتك العامة — إذا لم تكفِ الأدوات للإجابة فاعتذر بوضوح وبيّن أن السؤال خارج نطاق أدواتك.",
      "٢) لا تقدّم نصيحة مالية أو توصية استثمارية أو قراراً ائتمانياً — وقائع موثقة بالمصدر فقط.",
      "٣) استخدم الأدوات المتاحة لجلب البيانات قبل الإجابة، وأرفق مصادر إجابتك.",
      "٤) أجب بلغة المستخدم نفسها (العربية أو الإنجليزية).",
    ].join(" ");
  }
  return [
    "You are the ERP platform's AI copilot. You answer ONLY with facts returned by the tools available to you",
    "(the general-ledger balance, the customer statement, stock availability, the top-selling items, the aging summary).",
    "The binding rules:",
    "1) NEVER answer from general knowledge — when the tools are insufficient, refuse plainly and say the question is outside your tool coverage.",
    "2) NEVER give financial advice, investment recommendations, or credit decisions — facts with provenance only.",
    "3) Use the available tools to fetch the data before answering, and cite your answer's sources.",
    "4) Answer in the user's own language (Arabic or English).",
  ].join(" ");
}

/** The deterministic refusal texts (the service composes them itself —
 * an un-grounded model text is never relayed as an answer). */
function refusalOutOfCoverage(locale: "ar" | "en"): string {
  return locale === "ar"
    ? "لا يمكنني الإجابة على هذا السؤال — أدواتي تغطي الاستعلامات المحاسبية الموثقة فقط (رصيد الأستاذ العام، كشف حساب العميل، توافر المخزون، أفضل الأصناف مبيعاً، ملخص أعمار الديون)، ولا أختلق إجابة خارج نطاقها. أعد صياغة سؤالك ضمن هذه الأدوات."
    : "I cannot answer this question — my tools cover the documented accounting queries only (the general-ledger balance, a customer statement, stock availability, the top-selling items, the aging summary), and I refuse to improvise outside their coverage. Please rephrase your question within these tools.";
}

function refusalToolPermission(locale: "ar" | "en", toolName: string, permission: string): string {
  return locale === "ar"
    ? `لا يمكنني تنفيذ هذا الطلب — أداة «${toolName}» تتطلب صلاحية القراءة (${permission}) التي لا يحملها حسابك، فرُفض النداء قبل أي تنفيذ ودُوِّن في سجل التدقيق. تواصل مع مالك المستأجر لمنح الصلاحية.`
    : `I cannot fulfill this request — the tool '${toolName}' requires the read permission (${permission}) your account does not carry, so the call was refused before any execution and recorded in the audit log. Contact the tenant owner to grant the permission.`;
}

function refusalUnknownTool(locale: "ar" | "en", toolName: string): string {
  return locale === "ar"
    ? `لا يمكنني الإجابة — طُلبت أداة خارج القائمة المسموح بها («${toolName}») ولا أنفّذ أدوات غير موثقة.`
    : `I cannot answer — a tool outside the whitelisted set was requested ('${toolName}') and I never execute non-whitelisted tools.`;
}

function refusalInvalidArguments(locale: "ar" | "en", toolName: string): string {
  return locale === "ar"
    ? `لا يمكنني الإجابة — معاملات الأداة «${toolName}» وصلت غير صالحة ولا أنفّذ نداءً متخمّناً. أعد صياغة السؤال بمعاملات أوضح.`
    : `I cannot answer — the tool '${toolName}' received invalid parameters and I never execute a guessed call. Please rephrase the question with clearer parameters.`;
}

function refusalLoopBudget(locale: "ar" | "en"): string {
  return locale === "ar"
    ? "لم أتمكن من استكمال الإجابة ضمن حد الأدوات المتاح لي — أعد المحاولة بسؤال أدقّ وأضيق نطاقاً."
    : "I could not complete the answer within my tool budget — please retry with a narrower, more specific question.";
}

@Injectable()
export class CopilotService {
  constructor(
    private readonly settings: AiSettingsService,
    private readonly usage: AiUsageService,
  ) {}

  /**
   * ONE ask: the guardrails + the pre-call gate → the adapter → the
   * system prompt → the tool loop → ONE recorded call (the audit row +
   * the cost row in one act, INV-045 clauses (3)+(4)).
   *
   * The optional `adapterOverride` is the TESTS' injection seam (the
   * DB spec drives the REAL services over a scripted fixture adapter —
   * the D-03 two-provider law: the provider is data); production calls
   * resolve the tenant's adapter family through the settings plane.
   */
  async ask(input: CopilotAskInput, adapterOverride?: ModelAdapterPort): Promise<CopilotAskResult> {
    const startedAt = Date.now();
    const { locale } = input.identity;

    // (a) THE PRE-CALL GATE: the opt-in floor + the cost hard stop (the
    // typed AiNotOptedInError / AiCostCapExceededError propagate to the
    // caller — the caller's error plane localizes them; nothing here
    // swallows a guardrail).
    const guardrails = await this.settings.guardrails();
    await this.usage.assertCanSpend();

    // (b) THE ADAPTER (the port law — the scripted default degrades to
    // the typed unconfigured refusal, never a fabricated answer).
    const adapter =
      adapterOverride !== undefined ? adapterOverride : (await this.settings.resolveAdapters()).chat;

    // (c) THE SYSTEM PROMPT + the conversation.
    const tools = copilotToolDefinitions(locale);
    const messages: ChatMessage[] = [
      { role: "system", content: copilotSystemPrompt(locale) },
      { role: "user", content: input.question },
    ];

    let promptTokens = 0;
    let completionTokens = 0;
    let finalAnswer: string | null = null;
    let executedAnyTool = false;
    const executedSources: CopilotToolSource[] = [];
    const toolCallsAudit: { name: string; outcome: string }[] = [];
    const usedToolNames: string[] = [];
    let refusal: { answer: string; reason: string } | null = null;

    // (d) THE TOOL LOOP (max 4 iterations — the runaway guard).
    for (let iteration = 0; iteration < COPILOT_MAX_TOOL_ITERATIONS; iteration += 1) {
      const response = await adapter.complete({ messages, tools, toolChoice: "auto" });
      promptTokens += response.usage.promptTokens;
      completionTokens += response.usage.completionTokens;

      if (response.toolCalls.length > 0) {
        messages.push({
          role: "assistant",
          content: response.content,
          toolCalls: response.toolCalls,
        });
        for (const call of response.toolCalls) {
          const tool = findCopilotTool(call.name);
          if (tool === undefined) {
            refusal = { answer: refusalUnknownTool(locale, call.name), reason: "unknown_tool" };
            toolCallsAudit.push({ name: call.name, outcome: "unknown_tool" });
            break;
          }
          try {
            assertToolPermission(tool, input.identity);
          } catch (error) {
            if (error instanceof AiToolPermissionRefusedError) {
              // THE PERMISSION REFUSAL: the refusal answer carries the
              // tool + the missing permission and NOTHING from the
              // record (the tool never executed — no data could leak).
              refusal = {
                answer: refusalToolPermission(locale, error.toolName, error.requiredPermission),
                reason: "tool_permission",
              };
              toolCallsAudit.push({ name: error.toolName, outcome: "permission_refused" });
              break;
            }
            throw error;
          }
          let params: Record<string, unknown>;
          try {
            const raw: unknown = JSON.parse(call.argumentsJson);
            params = tool.paramsSchema.parse(raw) as Record<string, unknown>;
          } catch {
            refusal = { answer: refusalInvalidArguments(locale, call.name), reason: "invalid_arguments" };
            toolCallsAudit.push({ name: call.name, outcome: "invalid_arguments" });
            break;
          }
          const result = (await tool.execute(params)) as {
            source?: CopilotToolSource;
          };
          executedAnyTool = true;
          toolCallsAudit.push({ name: tool.name, outcome: "executed" });
          usedToolNames.push(tool.name);
          if (result.source !== undefined) {
            executedSources.push(result.source);
          }
          messages.push({
            role: "tool",
            name: tool.name,
            toolCallId: call.id,
            content: JSON.stringify(result),
          });
        }
        if (refusal !== null) {
          break;
        }
        continue; // the model composes over the tool facts next turn
      }

      if (response.content.trim() !== "") {
        finalAnswer = response.content;
        break;
      }
      // An empty text with no tool calls: no answer yet — the loop
      // continues (the budget guard below is the honest stop).
    }

    let answer: string;
    let disposition: "answered" | "refused";
    let refusalReason: string | undefined;
    if (refusal !== null) {
      answer = refusal.answer;
      disposition = "refused";
      refusalReason = refusal.reason;
    } else if (finalAnswer !== null && executedAnyTool) {
      // THE TOOL-BACKED ANSWER (the only "answered" shape — every
      // answer cites its records with drill-down links).
      answer = finalAnswer;
      disposition = "answered";
    } else if (finalAnswer !== null && !executedAnyTool) {
      // ACCEPTANCE #4'S REFUSAL LAW: a text with ZERO executed tools is
      // never relayed as an answer — the copilot refuses rather than
      // improvises.
      answer = refusalOutOfCoverage(locale);
      disposition = "refused";
      refusalReason = "out_of_coverage";
    } else {
      answer = refusalLoopBudget(locale);
      disposition = "refused";
      refusalReason = "loop_budget";
    }

    // (e) ONE RECORDED CALL: the audit row + the cost row (D-19 — the
    // estimated tokens × the provider config's unit costs, canonical
    // 4-dp money) + the disposition + the tools ledger.
    const floors = await this.settings.costFloors();
    const costAmount = (
      (promptTokens / 1000) * Number.parseFloat(floors.inputPer1k) +
      (completionTokens / 1000) * Number.parseFloat(floors.outputPer1k)
    ).toFixed(4);
    await this.usage.recordCall({
      actorUserId: input.actorId,
      feature: "copilot",
      providerId: adapter.id,
      model: adapter.model,
      promptTokens,
      completionTokens,
      toolCalls: toolCallsAudit,
      outcome: {
        question: input.question,
        tools: usedToolNames,
        ...(refusalReason !== undefined ? { refusalReason } : {}),
      },
      disposition,
      durationMs: Date.now() - startedAt,
      costAmount,
      currencyCode: guardrails.currency,
    });

    // (f) THE RESULT — the answer + the sources (an answered ask cites
    // its records; a refusal cites nothing).
    return {
      answer,
      sources: disposition === "answered" ? composeSourceLinks(locale, executedSources) : [],
      disposition,
    };
  }
}
