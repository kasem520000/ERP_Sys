"use client";

/**
 * PHASE-064 (W-252 — T-04) THE AI COPILOT BOARD — the chat surface over
 * POST /api/v1/ai/copilot/ask (the family's first FEATURE plane): the
 * conversation of questions + answers, every answer card citing its
 * SOURCE LINKS (the executed tools' report anchors — the drill-down
 * target, acceptance #4), the refusal cards rendered with a distinct
 * style (the copilot refuses rather than improvises — never a dead
 * error where an honest refusal belongs), and the typed AI error
 * surfaces localized (the opt-in floor · the cost cap · the degraded
 * provider — INV-045's floors surfaced readably, never as raw codes).
 *
 * THE DISCIPLINE NOTES:
 * - RTL-NATIVE: the conversation renders `dir=auto` per message so an
 *   Arabic answer and an English answer both read correctly inside the
 *   RTL shell; the input rides the shell's own direction.
 * - THE NO-ADVICE CONTRACT (D-04/D-08): the board carries the standing
 *   disclaimer — facts with provenance only, never financial advice —
 *   and the audit transparency note (every ask lands in the tenant's
 *   ai_interactions ledger).
 * - THE ANSWER ARIA LIVE REGION: the answers announce politely
 *   (aria-live="polite" role="status") — the answers arrive
 *   asynchronously, never silently.
 */
import { useState } from "react";
import type { JSX } from "react";

import { Badge, Button, Textarea } from "@erp/ui";

import { getDictionary, type Dictionary, type Locale } from "../i18n/dictionaries";
import type { ApiErrorBody } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { formatMessage, localizedApiError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice, InfoNotice } from "./notices";

/** One completed exchange (the question + the service's own answer
 * shape — the answer + the sources + the disposition). */
interface CopilotTurn {
  readonly question: string;
  readonly answer: string;
  readonly sources: readonly { readonly label: string; readonly href: string }[];
  readonly disposition: "answered" | "refused";
}

/** The API's ask result (the envelope's data member verbatim). */
interface CopilotAskResult {
  readonly answer: string;
  readonly sources: readonly { readonly label: string; readonly href: string }[];
  readonly disposition: "answered" | "refused";
}

/**
 * THE TYPED ERROR SURFACES — the api's AI family maps its typed
 * refusals to stable codes (the W-252 error-filter arm); this board
 * localizes them, with the plain 403 (the surface permission) and the
 * network/validation shapes falling back to the shared planes.
 */
export function mapCopilotError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "AI_NOT_OPTED_IN":
      return d.aiCopilotErrNotOptedIn;
    case "AI_COST_CAP_EXCEEDED":
      return d.aiCopilotErrCostCap;
    case "AI_PROVIDER_UNAVAILABLE":
      return d.aiCopilotErrProviderUnavailable;
    case "AI_PROVIDER_MISCONFIGURED":
      return d.aiCopilotErrProviderMisconfigured;
    case "FORBIDDEN":
      return d.aiCopilotErrForbidden;
    case "NETWORK_ERROR":
      return d.aiCopilotErrNetwork;
    case "VALIDATION_ERROR":
      return d.aiCopilotErrValidation;
    case "INTERNAL_ERROR":
    case "SERVICE_UNAVAILABLE":
      return d.aiCopilotErrGeneric;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

export function AiCopilotBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const [turns, setTurns] = useState<readonly CopilotTurn[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedQuestion, setLastFailedQuestion] = useState<string | null>(null);

  const trimmed = question.trim();
  const tooShort = trimmed.length > 0 && trimmed.length < 2;

  async function send(nextQuestion: string): Promise<void> {
    const trimmedQuestion = nextQuestion.trim();
    if (busy || trimmedQuestion.length < 2) {
      return;
    }
    setBusy(true);
    setError(null);
    setLastFailedQuestion(null);
    const result = await bffFetch<CopilotAskResult>("ai/copilot/ask", {
      method: "POST",
      body: { question: trimmedQuestion, locale },
    });
    setBusy(false);
    if (!result.ok) {
      setError(mapCopilotError(d, result.error, result.retryAfterSeconds));
      setLastFailedQuestion(trimmedQuestion);
      return;
    }
    setTurns((current) => [
      ...current,
      {
        question: trimmedQuestion,
        answer: result.data.answer,
        sources: result.data.sources,
        disposition: result.data.disposition,
      },
    ]);
    setQuestion("");
  }

  /** The network-class retry: re-send the last failed question. */
  async function retry(): Promise<void> {
    if (lastFailedQuestion === null) {
      return;
    }
    await send(lastFailedQuestion);
  }

  const examples: readonly string[] = [
    d.aiCopilotExampleGlBalance,
    d.aiCopilotExampleCustomerStatement,
    d.aiCopilotExampleStock,
    d.aiCopilotExampleTopItems,
    d.aiCopilotExampleAging,
  ];

  return (
    <div className="flex flex-col gap-4">
      <Card title={d.aiCopilotTitle} description={d.aiCopilotSubtitle}>
        <p className="text-sm text-gray-600">{d.aiCopilotHint}</p>
        <div className="mt-2">
          <InfoNotice>{d.aiCopilotAuditNote}</InfoNotice>
        </div>
      </Card>

      <Card
        title={d.aiCopilotConversationTitle}
        ariaLabel={d.aiCopilotConversationAriaLabel}
        actions={
          turns.length > 0 ? (
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => {
                setTurns([]);
                setError(null);
                setLastFailedQuestion(null);
              }}
            >
              {d.aiCopilotClearAction}
            </Button>
          ) : undefined
        }
      >
        {turns.length === 0 ? (
          <p data-testid="copilot-empty" className="text-sm text-gray-500">
            {d.aiCopilotEmpty}
          </p>
        ) : (
          <div
            role="status"
            aria-live="polite"
            aria-label={d.aiCopilotAnswerAriaLabel}
            className="flex flex-col gap-4"
          >
            {turns.map((turn, index) => (
              <div
                key={`${index}-${turn.question}`}
                data-testid={`copilot-turn-${index}`}
                className="flex flex-col gap-2"
              >
                <div className="rounded-md border border-subtle bg-surface px-3 py-2">
                  <p className="text-xs text-gray-500">{d.aiCopilotYouLabel}</p>
                  <p dir="auto" className="mt-1 text-sm text-gray-900">
                    {turn.question}
                  </p>
                </div>
                {turn.disposition === "answered" ? (
                  <div
                    aria-label={d.aiCopilotQuestionAriaLabel}
                    className="rounded-md border border-subtle bg-surface-card px-3 py-2"
                  >
                    <p className="text-xs text-gray-500">
                      {d.aiCopilotAssistantLabel}
                      {" · "}
                      <Badge tone="primary">{d.aiCopilotDispositionAnswered}</Badge>
                      {" · "}
                      {d.aiCopilotGeneratedLabel}
                    </p>
                    <p dir="auto" className="mt-1 text-sm text-gray-900">
                      {turn.answer}
                    </p>
                    {turn.sources.length > 0 ? (
                      <div className="mt-2 border-t border-subtle pt-2">
                        <p className="text-xs text-gray-500">{d.aiCopilotSourcesTitle}</p>
                        <ul className="mt-1 flex flex-wrap gap-2" dir="ltr">
                          {turn.sources.map((source) => (
                            <li key={source.href}>
                              <a
                                href={source.href}
                                className="inline-flex items-center rounded-md border border-primary-300 bg-primary-50 px-2 py-1 text-sm text-primary-700 underline-offset-2 hover:underline"
                                aria-label={formatMessage(d.aiCopilotSourceOpenLabel, {
                                  label: source.label,
                                })}
                              >
                                <span className="font-mono" dir="ltr">
                                  {source.label}
                                </span>
                              </a>
                            </li>
                          ))}
                        </ul>
                        <p className="mt-1 text-xs text-gray-500">{d.aiCopilotAnsweredNote}</p>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div
                    data-testid={`copilot-refusal-${index}`}
                    className="rounded-md border-2 border-dashed border-warning-border bg-warning-bg px-3 py-2"
                  >
                    <p className="text-xs text-gray-600">
                      {d.aiCopilotAssistantLabel}
                      {" · "}
                      {/* The warning chip composed inline — the Badge
                       * catalog ships neutral/primary only (statuses
                       * compose their own tone classes — the closing
                       * console / intercompany board precedent). */}
                      <span className="inline-flex w-fit items-center gap-1 rounded-sm border border-warning-border bg-warning-bg px-1.5 py-0.5 text-xs leading-4 text-warning-text">
                        {d.aiCopilotDispositionRefused}
                      </span>
                    </p>
                    <p className="mt-1 text-sm font-semibold text-gray-900">{d.aiCopilotRefusalTitle}</p>
                    <p dir="auto" className="mt-1 text-sm text-gray-700">
                      {turn.answer}
                    </p>
                    <p className="mt-1 text-xs text-gray-500">{d.aiCopilotRefusalNote}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        {busy ? (
          <div className="mt-3 flex items-center gap-2" aria-live="polite" aria-label={d.aiCopilotBusyAriaLabel}>
            <span
              aria-hidden="true"
              className="inline-block size-4 animate-spin rounded-full border-2 border-primary-500 border-t-transparent"
            />
            <span className="text-sm text-gray-600">{d.aiCopilotAsking}</span>
          </div>
        ) : null}
        {error !== null ? (
          <div className="mt-3" role="alert">
            <p className="text-sm font-semibold text-gray-900">{d.aiCopilotErrorTitle}</p>
            <div className="mt-1">
              <ErrorNotice>{error}</ErrorNotice>
            </div>
            {lastFailedQuestion !== null ? (
              <div className="mt-2">
                <Button variant="secondary" size="sm" disabled={busy} onClick={() => void retry()}>
                  {d.aiCopilotRetryAction}
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </Card>

      <Card title={d.aiCopilotExamplesTitle} description={d.aiCopilotExamplesHint}>
        <div className="flex flex-wrap gap-2">
          {examples.map((example) => (
            <Button
              key={example}
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => void send(example)}
            >
              {example}
            </Button>
          ))}
        </div>
      </Card>

      <Card>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void send(question);
          }}
        >
          <div className="flex flex-col gap-2">
            <div className="flex flex-1 flex-col">
              <Textarea
                id="copilot-question"
                label={d.aiCopilotInputLabel}
                rows={3}
                maxLength={2000}
                value={question}
                onValueChange={setQuestion}
                placeholder={d.aiCopilotInputPlaceholder}
                disabled={busy}
                error={tooShort ? d.aiCopilotQuestionTooShort : undefined}
                hint={d.aiCopilotMaxLengthNote}
                aria-label={d.aiCopilotInputAriaLabel}
              />
            </div>
            <div className="flex items-center gap-2">
              <Button type="submit" size="sm" disabled={busy || trimmed.length < 2}>
                {d.aiCopilotAskAction}
              </Button>
              <span className="text-xs text-gray-500">{d.aiCopilotInputDescription}</span>
            </div>
          </div>
        </form>
      </Card>

      <Card title={d.aiCopilotDisclaimerTitle}>
        <p className="text-sm text-gray-700">{d.aiCopilotDisclaimer}</p>
      </Card>
    </div>
  );
}
